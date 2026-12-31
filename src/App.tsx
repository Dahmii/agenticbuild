import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BriefCard } from './BriefCard'
import { Hero } from './Hero'
import { Questions } from './Questions'
import type { Question } from './Questions'
import { applyUpdate, checkStep, emptyBrief, loadDraft, notesIn, saveDraft, stillMissing } from './brief'
import type { Brief, BriefUpdate, Project } from './brief'
import { guessHouse } from './guess'
import { loadSiteLinks, saveShareSummary } from './share'
import { HouseStage } from './sketch/HouseStage'
import { FloorSwitch, Studio } from './sketch/Studio'
import { planSentence } from './sketch/plan'
import { assistantSketch, sketch, useSketch } from './sketch/store'

// One screen at a time: home, say what you want, watch it go up, a few questions, the result.
type Screen = 'home' | 'describe' | 'building' | 'questions' | 'result'
const SCREEN = 'agenticbuild:screen:1'
const SAY = 'agenticbuild:say:1' // a sentence waiting for an AI to be connected

const ideas = ['A 4-bedroom duplex in Ibadan with a laundry and a balcony', 'A simple 3-bedroom bungalow that feels warm']

const remember = (key: string, value: string | null) => {
  try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value) } catch { /* storage is blocked */ }
}
const recall = (key: string) => { try { return sessionStorage.getItem(key) } catch { return null } }

type AssistantApi = Omit<typeof assistantSketch, 'getHouseSketch' | 'createHouse'> & {
  getProject: () => object
  createHouse: (request: Parameters<typeof assistantSketch.createHouse>[0] & { location?: string }) => object
  updateBrief: (update: BriefUpdate) => object
}

declare global {
  interface Window { AgenticBuildPage?: AssistantApi }
}

const chatInput = () => document.querySelector<HTMLInputElement>('#agent-app .ns-input')
const needsKey = () => document.querySelector('#agent-app')?.hasAttribute('data-needs-key') ?? false
const say = (words: string) => {
  const input = chatInput()
  if (!input) return
  input.value = words
  document.querySelector<HTMLButtonElement>('#agent-app .ns-send')?.click()
}

const unanswered = (brief: Brief): Question[] => {
  const names: Record<string, Question> = { location: 'location', stage: 'stage', budget: 'budget', start: 'timeline', help: 'services' }
  return stillMissing(brief).map(gap => names[gap.split(/[ :]/)[0]])
}

export default function App() {
  const { plan, plot, onBrief, past, built, change } = useSketch()
  const [brief, setBrief] = useState<Brief>(() => loadDraft().brief)
  const [screen, setScreen] = useState<Screen>(() => {
    const last = recall(SCREEN) as Screen | null
    if (!last || (last !== 'describe' && !onBrief)) return last === 'building' ? 'describe' : 'home'
    return last === 'building' || last === 'questions' ? (unanswered(loadDraft().brief).length ? 'questions' : 'result') : last
  })
  const [asking, setAsking] = useState<Question[]>(() => unanswered(loadDraft().brief))
  const [rebuild, setRebuild] = useState(0)
  const [editing, setEditing] = useState(false) // the drawing tools
  const [connecting, setConnecting] = useState(false) // the AI settings
  const [more, setMore] = useState(false) // the less common ways to connect
  const [waiting, setWaiting] = useState(() => recall(SAY) ?? '')
  const [financeUrl, setFinanceUrl] = useState('')
  const wide = screen === 'building' || screen === 'questions' || screen === 'result'

  const ready = onBrief && ![0, 1, 2, 3].some(step => Object.keys(checkStep(brief, step)).length)

  // The browser's Back button steps through the screens.
  const go = useCallback((next: Screen, replace = false) => {
    setScreen(next)
    history[replace ? 'replaceState' : 'pushState']({ screen: next }, '')
    window.scrollTo(0, 0)
  }, [])
  const now = useRef({ screen, brief, onBrief, thinking: false })
  now.current = { ...now.current, screen, brief, onBrief }
  useEffect(() => {
    history.replaceState({ screen: now.current.screen }, '')
    const back = (event: PopStateEvent) => {
      const to = (event.state?.screen ?? 'home') as Screen
      setEditing(false)
      setScreen(to === 'building' || (to !== 'home' && to !== 'describe' && !now.current.onBrief) ? 'describe' : to)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => remember(SCREEN, screen), [screen])
  useEffect(() => { if (screen === 'describe' && !connecting) chatInput()?.focus({ preventScroll: true }) }, [screen, connecting])

  const hint = onBrief ? 'Ask for a change' : 'Describe your house'
  useEffect(() => { chatInput()?.setAttribute('placeholder', hint) }, [hint])

  // While the AI window is open, the page behind it stays still and Escape closes it.
  useEffect(() => {
    if (!connecting) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setConnecting(false) }
    document.documentElement.classList.add('still')
    document.addEventListener('keydown', close)
    document.querySelector<HTMLInputElement>('#agent-app #ns-key')?.focus({ preventScroll: true })
    return () => {
      document.documentElement.classList.remove('still')
      document.removeEventListener('keydown', close)
      setMore(false)
    }
  }, [connecting])

  /* What the assistant can read and change. */
  const sentence = planSentence(plan, plot)
  const previousSentence = useRef(sentence)
  const latest = useRef(sentence) // right even before the page redraws
  latest.current = sentence
  const written = useRef('') // the description we wrote from the sketch
  useLayoutEffect(() => {
    // Actions can follow each other before the page redraws, so keep the newest brief at hand.
    const put = (next: Brief) => { now.current = { ...now.current, brief: next, onBrief: true }; setBrief(next) }
    const needed = (current: Brief) => {
      const list = stillMissing(current)
      return list.length ? { brief_still_needs: list } : { brief_finished: true }
    }
    const { getHouseSketch, createHouse, ...rest } = assistantSketch
    window.AgenticBuildPage = {
      ...rest,
      getProject: () => {
        if (!now.current.onBrief) return { ok: true, brief: 'empty', sketch: 'none yet', next: 'Ask what house they want, then use create_house.' }
        // The visitor's name, email and phone number never leave the page.
        const { name, email, phone, ...project } = now.current.brief
        return { ok: true, brief: project satisfies Project, ...needed(now.current.brief), sketch: getHouseSketch() }
      },
      createHouse: ({ location, ...request }) => {
        const result = createHouse(request)
        if (!result.ok) return result
        const current = now.current.brief
        const sentence = String(result.summary)
        latest.current = sentence
        const own = current.description && current.description !== written.current
        if (!own) written.current = sentence
        const next = {
          ...current, projectType: current.projectType || 'Residential building',
          location: location?.trim() || current.location, description: own ? current.description : sentence,
        }
        put(next)
        return { ...result, ...needed(next), next: 'The page now asks for what is missing. Do not ask for it yourself.' }
      },
      updateBrief: ({ details, ...update }) => {
        // The page already describes the house, so only keep details that say something new.
        const extra = details && notesIn(details, latest.current)
        const next = applyUpdate(now.current.brief, { ...update, details: extra })
        if ('reason' in next) return { ok: false, ...next }
        put(next)
        return { ok: true, ...needed(next) }
      },
    }
    return () => { delete window.AgenticBuildPage }
  }, [])

  // Keep the part we wrote from the sketch up to date. The visitor's own words are never replaced.
  useEffect(() => {
    const before = previousSentence.current
    previousSentence.current = sentence
    if (!onBrief || before === sentence) return
    setBrief(old => old.description.startsWith(before) ? { ...old, description: sentence + old.description.slice(before.length) } : old)
  }, [sentence, onBrief])

  useEffect(() => saveDraft(brief, 0, ready), [brief, ready])
  useEffect(() => saveShareSummary(brief, plan, plot, onBrief), [brief, plan, plot, onBrief])
  useEffect(() => { loadSiteLinks().then(links => setFinanceUrl(links?.finance ?? '')) }, [])

  /* The official chat does the talking. The page follows what it is doing. */
  useEffect(() => {
    const app = document.getElementById('agent-app')!
    const follow = () => {
      const busy = app.querySelector('.ns-inputbar')?.getAttribute('data-turn-active') === 'true'
      if (busy === now.current.thinking) return
      now.current.thinking = busy
      if (!busy) chatInput()?.setAttribute('placeholder', now.current.onBrief ? 'Ask for a change' : 'Describe your house')
      if (busy && now.current.screen === 'describe') go('building', true)
      // It answered without drawing anything, so show the visitor what it said.
      if (!busy && now.current.screen === 'building' && !drawing.current) {
        go('describe', true)
        // Keep their words, so they can change them or try again.
        const input = chatInput()
        const words = [...app.querySelectorAll('.ns-msg.user')].pop()?.textContent
        if (input && words) input.value = words
      }
    }
    const watch = new MutationObserver(follow)
    watch.observe(app, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-turn-active'] })

    // Without a connected AI, keep the words and ask for one.
    const hold = (event: Event) => {
      if (!needsKey()) return
      const target = event.target as Element
      const sending = event.type === 'click' ? target.closest('.ns-send') : (event as KeyboardEvent).key === 'Enter' && target.closest('.ns-input')
      if (!sending) return
      event.preventDefault()
      event.stopPropagation()
      const words = chatInput()?.value.trim() ?? ''
      if (!words) return
      remember(SAY, words)
      setWaiting(words)
      setConnecting(true)
    }
    app.addEventListener('click', hold, true)
    app.addEventListener('keydown', hold, true)

    // Saving a key reloads the page. Then carry on with the words that were waiting.
    const resume = () => {
      chatInput()?.setAttribute('placeholder', now.current.onBrief ? 'Ask for a change' : 'Describe your house')
      const words = recall(SAY)
      if (!words) return
      if (needsKey()) { const input = chatInput(); if (input) input.value = words; return }
      remember(SAY, null)
      setWaiting('')
      say(words)
    }
    window.addEventListener('agenticbuild:assistant', resume)
    return () => {
      watch.disconnect()
      app.removeEventListener('click', hold, true)
      app.removeEventListener('keydown', hold, true)
      window.removeEventListener('agenticbuild:assistant', resume)
    }
  }, [go])

  // A new house was made, by the assistant or without it.
  const drawing = useRef(false)
  const standing = useRef(built)
  const lastBuilt = useRef(built)
  useLayoutEffect(() => {
    if (built === lastBuilt.current) return
    lastBuilt.current = built
    drawing.current = true
    if (now.current.screen === 'describe') go('building', true)
  }, [built, go])

  const houseIsUp = () => {
    drawing.current = false
    standing.current = lastBuilt.current
    if (now.current.screen !== 'building') return
    const gaps = unanswered(now.current.brief)
    setAsking(gaps)
    go(gaps.length ? 'questions' : 'result', true)
  }

  const withoutAi = () => {
    const words = waiting || chatInput()?.value || ''
    remember(SAY, null)
    setWaiting('')
    setConnecting(false)
    const input = chatInput()
    if (input) input.value = ''
    window.AgenticBuildPage?.createHouse(guessHouse(words))
  }

  const full = useRef(true) // answering the whole set, not changing one row
  const finishQuestions = () => {
    if (full.current) setRebuild(count => count + 1)
    full.current = true
    go('result', true)
  }
  const editRow = (question: Question) => {
    full.current = false
    setAsking([question])
    go('questions')
  }
  const startAgain = () => {
    if (!window.confirm('Clear this house and brief, and start again?')) return
    setBrief(emptyBrief)
    sketch.reset()
    document.querySelector<HTMLButtonElement>('#agent-app #ns-newchat')?.click()
    go('describe')
  }

  return (
    <>
      <header className="top">
        <button type="button" className="wordmark" onClick={() => go('home')}>AgenticBuild</button>
      </header>

      <main data-screen={screen}>
        {screen === 'home' && <Hero label={onBrief ? 'Continue' : 'Design my house'} onStart={() => go(onBrief ? (unanswered(brief).length ? 'questions' : 'result') : 'describe')} />}

        <div className="work" hidden={screen === 'home' || editing}>
          <div className="work-left">
            {wide && !editing && <HouseStage working={screen === 'building'} standing={standing.current} rebuild={rebuild} onBuilt={houseIsUp} />}
            {screen === 'building' && <div className="building" role="status">
              <h2>Building your house.</h2>
              <p className="lead">This takes a few seconds.</p>
            </div>}
            {screen === 'result' && <div className="stage-tools">
              {plan.other && <FloorSwitch name="stage-floor" />}
              <p key={change?.key}>{change?.by === 'visitor' && change.text}{past.length > 1 && <> <button type="button" className="link" onClick={() => sketch.undo()}>Undo</button></>}</p>
            </div>}

            {/* The official chat stays on the page. Each screen shows the part it needs. */}
            <section id="assistant" className="assistant" aria-label="Assistant" hidden={screen === 'building' || screen === 'questions'}>
              {screen === 'describe' && <>
                <h2>What would you like to build?</h2>
                <p className="lead">Say it in your own words. Rooms, floors, style, where it is.</p>
              </>}
              <div id="agent-app">
                <div data-ns-slot="chat"></div>
                <div id="ai-settings" className="sheet" role="dialog" aria-modal="true" aria-labelledby="ai-settings-heading" hidden={!connecting} data-more={more || undefined} onClick={event => { if (event.target === event.currentTarget) setConnecting(false) }}>
                  <div className="sheet-body">
                    <h2 id="ai-settings-heading">{needsKey() ? 'Connect an AI.' : 'Your AI.'}</h2>
                    <p className="lead">Paste a key from your AI account. Your messages and house details go to that provider.</p>
                    <div data-ns-slot="settings"></div>
                    <div className="sheet-end">
                      <button type="button" className="link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer options' : 'More options'}</button>
                      {waiting && !onBrief
                        ? <button type="button" className="link" onClick={withoutAi}>Continue without AI</button>
                        : <button type="button" className="link" onClick={() => setConnecting(false)}>Close</button>}
                    </div>
                    <details className="behind">
                      <summary>Who’s doing the work</summary>
                      <div data-ns-slot="header"></div>
                      <div data-ns-slot="agents"></div>
                    </details>
                  </div>
                </div>
              </div>
              {screen === 'describe' && <ul className="ideas">
                {ideas.map(idea => <li key={idea}><button type="button" className="link" onClick={() => { const input = chatInput(); if (input) { input.value = idea; input.focus() } }}>{idea}</button></li>)}
              </ul>}
              <p id="assistant-status" role="status"></p>
              <p className="assistant-links">
                <button type="button" className="link" aria-controls="ai-settings" onClick={() => setConnecting(true)}>AI settings</button>
                {screen === 'result' && <button type="button" className="link" onClick={() => setEditing(true)}>Edit by hand</button>}
              </p>
            </section>
          </div>

          {screen === 'questions' && <Questions
            key={asking.join()} brief={brief} asking={asking.length ? asking : ['location']}
            onAnswer={part => setBrief(old => ({ ...old, ...part }))} onDone={finishQuestions} onBack={() => (full.current ? go('describe') : go('result', true))}
          />}

          {screen === 'result' && <div className="work-right">
            <BriefCard brief={brief} onEdit={editRow} />
            <div className="brief-next">
              {financeUrl && <a className="button" href={financeUrl} target="_blank" rel="noopener">Explore financing</a>}
              <button type="button" className="link" onClick={() => window.print()}>Save as PDF</button>
              <button type="button" className="link" onClick={startAgain}>Start again</button>
            </div>
            {financeUrl && <p className="brief-small">Kobo & Key is a separate demo site. It can ask to see this house, and you choose what to share.</p>}
          </div>}
        </div>

        {editing && <div className="studio-screen"><Studio onDone={() => setEditing(false)} /></div>}
      </main>
    </>
  )
}
