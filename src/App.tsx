import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check } from 'lucide-react'
import { BriefSheet } from './BriefSheet'
import { HouseCard, Studio } from './sketch/Studio'
import { HouseView } from './sketch/HouseView'
import { flip, planSentence } from './sketch/plan'
import { loadSiteLinks, saveShareSummary } from './share'
import { applyLook, tasteLines } from './sketch/taste'
import { assistantSketch, newLayout, sketch, useSketch } from './sketch/store'
import { Choice, FieldError, TextField } from './fields'
import {
  NOT_SURE, applyUpdate, briefAsText, budgets, checkStep, emptyBrief, loadDraft, projectTypes,
  saveDraft, services, stages, stillMissing, timelines, toggleService,
} from './brief'
import type { Brief, BriefUpdate, FieldErrors, Project } from './brief'

const steps = ['Basics', 'Scope', 'Budget and time', 'Contact']

// The house in the opening animation: a duplex, seen with its upstairs on top.
const example = flip(applyLook(newLayout(4, 2), 'warm'))

const gapNames: Record<string, string> = {
  location: 'Where it is', stage: 'How far along you are', budget: 'Your budget, roughly', start: 'When you want to start', help: 'Who you need help from',
}

const ideas = [
  'A 4-bedroom duplex in Ibadan with a laundry and a balcony',
  'A simple 3-bedroom bungalow that feels warm',
  'A house for my parents, easy to walk around, with a prayer room',
]
const changes = ['Make the kitchen bigger', 'Add a study', 'What is still missing from my brief?']

type AssistantApi = Omit<typeof assistantSketch, 'getHouseSketch' | 'createHouse'> & {
  getProject: () => object
  createHouse: (request: Parameters<typeof assistantSketch.createHouse>[0] & { location?: string }) => object
  updateBrief: (update: BriefUpdate) => object
}

declare global {
  interface Window { AgenticBuildPage?: AssistantApi }
}

// Opens the chat, ready to type. An idea is filled in for the visitor to change or send.
function openChat(message?: string) {
  document.getElementById('assistant')?.scrollIntoView({ block: 'start' })
  const input = document.querySelector<HTMLInputElement>('#agent-app .ns-input')
  if (!input) return
  if (message) input.value = message
  input.focus({ preventScroll: true })
}

function App() {
  const { plan, plot, onBrief, past, built } = useSketch()
  const [financeUrl, setFinanceUrl] = useState('')
  const [draft] = useState(loadDraft)
  const [brief, setBrief] = useState<Brief>(draft.brief)
  const [step, setStep] = useState(draft.step)
  const [filling, setFilling] = useState(false) // the brief's questions are open
  const [editing, setEditing] = useState(false) // the drawing tools are open
  const [errors, setErrors] = useState<FieldErrors>({})
  const [copied, setCopied] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const moveFocus = useRef(false)
  const showFirstError = useRef(false)

  const started = onBrief || past.length > 0 || Boolean(brief.location || brief.description)
  const missing = stillMissing(brief)
  const ready = started && !missing.length && !steps.some((_, index) => Object.keys(checkStep(brief, index)).length)

  // The assistant reads and changes the same live state as the page.
  const live = useRef({ brief, started })
  live.current = { brief, started }
  const written = useRef('') // the description we wrote from the sketch

  useEffect(() => {
    // Actions can follow each other before the page redraws, so keep the newest brief at hand.
    const put = (next: Brief) => { live.current = { brief: next, started: true }; setBrief(next) }
    const needed = (now: Brief) => {
      const list = stillMissing(now)
      return list.length ? { brief_still_needs: list } : { brief_finished: true }
    }
    const { getHouseSketch, createHouse, ...rest } = assistantSketch
    window.AgenticBuildPage = {
      ...rest,
      getProject: () => {
        const { brief: now, started: begun } = live.current
        if (!begun) return { ok: true, brief: 'empty', sketch: 'none yet', next: 'Ask what house they want, then use create_house.' }
        // The visitor's name, email and phone number never leave the page.
        const { name, email, phone, ...project } = now
        return { ok: true, brief: project satisfies Project, ...needed(now), sketch: getHouseSketch() }
      },
      createHouse: ({ location, ...request }) => {
        const result = createHouse(request)
        if (!result.ok) return result
        const { brief: now } = live.current
        const sentence = String(result.summary)
        const own = now.description && now.description !== written.current
        written.current = own ? written.current : sentence
        const next = {
          ...now, projectType: now.projectType || 'Residential building',
          location: location?.trim() || now.location, description: own ? now.description : sentence,
        }
        put(next)
        return { ...result, ...needed(next) }
      },
      updateBrief: update => {
        const next = applyUpdate(live.current.brief, update)
        if ('reason' in next) return { ok: false, ...next }
        put(next)
        return { ok: true, ...needed(next) }
      },
    }
    return () => { delete window.AgenticBuildPage }
  }, [])

  useEffect(() => saveDraft(brief, step, ready), [brief, step, ready])

  // After a step changes, move to its heading so keyboard and phone users land there.
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    headingRef.current?.focus({ preventScroll: true })
    document.getElementById('brief')?.scrollIntoView({ block: 'start' })
  }, [step, filling])

  // Take the visitor to the first answer that needs attention.
  useEffect(() => {
    if (!showFirstError.current) return
    showFirstError.current = false
    formRef.current?.querySelector<HTMLElement>('[data-invalid]')?.focus()
  }, [errors])

  const update = <K extends keyof Brief>(key: K, value: Brief[K]) => {
    setBrief(previous => ({ ...previous, [key]: value }))
    setErrors(({ [key]: _fixed, ...rest }) => rest)
    setCopied('')
  }

  const reportErrors = (found: FieldErrors) => {
    showFirstError.current = true
    setErrors(found)
  }

  const goTo = (target: number) => {
    moveFocus.current = true
    setErrors({})
    setFilling(true)
    setStep(target)
  }

  const submitStep = (event: FormEvent) => {
    event.preventDefault()
    const found = checkStep(brief, step)
    if (Object.keys(found).length) return reportErrors(found)
    if (step < steps.length - 1) return goTo(step + 1)
    // The last step finishes the brief, so send the visitor to any gap they skipped.
    const gap = steps.findIndex((_, index) => Object.keys(checkStep(brief, index)).length)
    if (gap >= 0) {
      goTo(gap)
      return reportErrors(checkStep(brief, gap))
    }
    moveFocus.current = true
    setErrors({})
    setFilling(false)
  }

  useEffect(() => saveShareSummary(brief, plan, plot, started), [brief, plan, plot, started])
  useEffect(() => { loadSiteLinks().then(links => setFinanceUrl(links?.finance ?? '')) }, [])

  // Keep the part we wrote from the sketch up to date. The visitor's own words are never replaced.
  const sentence = planSentence(plan, plot)
  const previousSentence = useRef(sentence)
  useEffect(() => {
    const before = previousSentence.current
    previousSentence.current = sentence
    if (!onBrief || before === sentence) return
    setBrief(old => old.description.startsWith(before) ? { ...old, description: sentence + old.description.slice(before.length) } : old)
  }, [sentence, onBrief])

  // On a phone the house sits above the chat, so bring a new one into view.
  useEffect(() => {
    if (built) document.querySelector('.house-card')?.scrollIntoView({ block: 'nearest' })
  }, [built])

  // The way in without AI: a ready-made house to change by hand.
  const startByHand = () => {
    window.AgenticBuildPage?.createHouse({ bedrooms: 3, floors: 1 })
    openTools()
  }
  const openTools = () => {
    setEditing(true)
    requestAnimationFrame(() => document.getElementById('sketch')?.scrollIntoView({ block: 'start' }))
  }
  const closeTools = () => {
    setEditing(false)
    document.getElementById('assistant')?.scrollIntoView({ block: 'start' })
  }

  const startAgain = () => {
    if (!window.confirm('Clear this house and brief, and start again?')) return
    setBrief(emptyBrief)
    sketch.reset()
    setEditing(false)
    setFilling(false)
    setStep(0)
    openChat()
  }

  const copyBrief = async () => {
    try {
      await navigator.clipboard.writeText(briefAsText(brief, onBrief ? tasteLines(plan) : []))
      setCopied('Brief copied')
    } catch {
      setCopied('Copying is blocked in this browser. Use Print or save as PDF.')
    }
  }

  const text = (key: 'projectName' | 'location' | 'description' | 'name' | 'email' | 'phone') => ({
    id: key,
    value: brief[key],
    onChange: (event: { target: { value: string } }) => update(key, event.target.value),
    'data-invalid': errors[key] ? true : undefined,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${key}-error` : undefined,
  })

  const heading = (title: string) => <h3 className="form-heading" ref={headingRef} tabIndex={-1}>{title}</h3>

  return (
    <>
      <a className="skip" href="#assistant">Skip to the assistant</a>
      <header className="top wrap">
        <a className="wordmark" href="#top">AgenticBuild</a>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap">
            <h1>See your house before you build it</h1>
            <p>Say what you want. AI draws it, then writes the brief for your architect.</p>
            <button type="button" className="button button-big" onClick={() => openChat()}>{started ? 'Back to my house' : 'Describe your house'}</button>
          </div>
          <div className="hero-house"><HouseView plan={example} plot="50x100" selected={null} play={0} show /></div>
        </section>

        <section className="assistant" id="assistant" aria-labelledby="assistant-heading">
          <div className="wrap">
            <div className="assistant-top"><h2 id="assistant-heading">{ready ? 'Your house is ready to show' : started ? 'Your house so far' : 'What kind of house do you want?'}</h2>
              {started && <a className={ready ? 'button' : 'button button-quiet'} href="#brief">See the brief</a>}</div>
            <p id="assistant-status" role="status">Loading the assistant…</p>
            <div id="agent-app">
              <div className={started ? 'assistant-panels has-house' : 'assistant-panels'}>
                <div className="chat-side">
                  <div data-ns-slot="settings"></div>
                  <div data-ns-slot="chat"></div>
                </div>
                {started ? <HouseCard onEdit={openTools} /> : (
                  <div className="house-empty">
                    <p>Your house will appear here. Try one of these:</p>
                    <div className="questions">
                      {ideas.map(idea => <button type="button" key={idea} onClick={() => openChat(idea)}>{idea}</button>)}
                    </div>
                    <button type="button" className="link" onClick={startByHand}>Start without AI</button>
                  </div>
                )}
              </div>
              {started && (
                <div className="questions" role="group" aria-label="Things to ask">
                  {changes.map(change => <button type="button" key={change} onClick={() => openChat(change)}>{change}</button>)}
                </div>
              )}
              <details className="behind">
                <summary>How the assistant works</summary>
                <p>Your messages, house and project details go to the AI provider you connect. The assistant can’t see your contact details, and it can’t contact anyone.</p>
                <div data-ns-slot="header"></div>
                <div data-ns-slot="agents"></div>
              </details>
            </div>
          </div>
        </section>

        {editing && <Studio onDone={closeTools} />}

        {started && <section className="brief-band" id="brief" aria-label="Your project brief">
          <div className="workspace wrap">
          <div className="form-side">
            {!filling ? (
              <div className="done">
                {ready ? <>
                  {heading('Your brief is ready')}
                  <p>Print it or send it to an architect. Nothing has been sent to anyone.</p>
                  <div className="actions">
                    <button type="button" className="button" onClick={() => window.print()}>Print or save as PDF</button>
                    <button type="button" className="button button-quiet" onClick={copyBrief}>Copy as text</button>
                  </div>
                  <p className="copied" role="status">{copied}</p>
                  {financeUrl && (
                    <div className="next-site">
                      <h3>Next, see what a loan would cost</h3>
                      <p>Kobo & Key is a separate demo finance site. Its assistant can ask to see this house, and you choose what to share.</p>
                      <a className="button" href={financeUrl} target="_blank" rel="noopener">Explore financing</a>
                    </div>
                  )}
                </> : <>
                  {heading('Almost a brief')}
                  <p>Tell the assistant these, or fill them in yourself:</p>
                  <ul className="gaps">{missing.map(gap => <li key={gap}>{gapNames[gap.split(/[ :]/)[0]]}</li>)}</ul>
                  <div className="actions">
                    <button type="button" className="button" onClick={() => openChat()}>Tell the assistant</button>
                    <button type="button" className="button button-quiet" onClick={() => goTo(Math.max(0, steps.findIndex((_, index) => Object.keys(checkStep(brief, index)).length)))}>Fill in myself</button>
                  </div>
                </>}
                <button type="button" className="link" onClick={startAgain}>Start again</button>
              </div>
            ) : (
              <form ref={formRef} onSubmit={submitStep} noValidate>
                <ol className="steps">
                  {steps.map((label, index) => {
                    const complete = index < step && !Object.keys(checkStep(brief, index)).length
                    return (
                      <li key={label}>
                        <button type="button" disabled={index > step} aria-current={index === step ? 'step' : undefined} onClick={() => goTo(index)}>
                          <span className="step-mark">{complete ? <Check size={15} strokeWidth={3} aria-label="Done" /> : index + 1}</span>
                          <span className="step-name">{label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ol>

                {step === 0 && <>
                  {heading('What are you planning?')}
                  <Choice legend="Project type" name="projectType" options={projectTypes} value={brief.projectType} error={errors.projectType} onChange={value => update('projectType', value)} />
                  <div className="pair">
                    <TextField label="Where is it?" id="location" error={errors.location}>
                      <input {...text('location')} placeholder="Akobo, Ibadan" autoComplete="off" />
                    </TextField>
                    <TextField label="Project name" id="projectName" optional>
                      <input {...text('projectName')} placeholder="Family house" autoComplete="off" />
                    </TextField>
                  </div>
                  <Choice legend="How far along are you?" name="stage" options={stages} value={brief.stage} error={errors.stage} onChange={value => update('stage', value)} />
                </>}

                {step === 1 && <>
                  {heading('What needs to be done?')}
                  <TextField label="Describe the project" id="description" error={errors.description} hint="Size, number of rooms or floors, and anything you already have, such as land or drawings.">
                    <textarea {...text('description')} rows={4} placeholder="A four-bedroom duplex on a plot I already own. No drawings yet." />
                  </TextField>
                  <fieldset className="field" aria-describedby={errors.services ? 'services-error' : undefined}>
                    <legend>What help do you need?</legend>
                    <div className="services">
                      {[...services, { name: NOT_SURE, does: 'Leave it open and ask the assistant' }].map(service => (
                        <label className="service" key={service.name}>
                          <input type="checkbox" checked={brief.services.includes(service.name)} onChange={() => update('services', toggleService(brief.services, service.name))} data-invalid={errors.services ? true : undefined} />
                          <span><strong>{service.name}</strong>{service.does}</span>
                        </label>
                      ))}
                    </div>
                    <FieldError id="services-error" message={errors.services} />
                  </fieldset>
                </>}

                {step === 2 && <>
                  {heading('What’s your budget and start date?')}
                  <Choice legend="Total budget" name="budget" options={budgets} value={brief.budget} error={errors.budget} onChange={value => update('budget', value)} />
                  <Choice legend="When do you want to start?" name="timeline" options={timelines} value={brief.timeline} error={errors.timeline} onChange={value => update('timeline', value)} />
                </>}

                {step === 3 && <>
                  {heading('Who should they contact?')}
                  <p className="step-intro">These go on your printed brief. They stay on this page: the assistant can’t read them, and they clear when you reload.</p>
                  <TextField label="Name" id="name" optional><input {...text('name')} autoComplete="name" /></TextField>
                  <div className="pair">
                    <TextField label="Email" id="email" optional error={errors.email}><input {...text('email')} type="email" autoComplete="email" /></TextField>
                    <TextField label="Phone" id="phone" optional><input {...text('phone')} type="tel" autoComplete="tel" /></TextField>
                  </div>
                </>}

                <div className="actions">
                  <button type="submit" className="button">{step === steps.length - 1 ? 'Finish brief' : 'Continue'}</button>
                  {step > 0 && <button type="button" className="button button-quiet" onClick={() => goTo(step - 1)}>Back</button>}
                </div>
              </form>
            )}
          </div>
          <BriefSheet brief={brief} onEdit={goTo} />
          </div>
        </section>}
      </main>

      <footer className="wrap">
        <p>AgenticBuild is a prototype. It helps you explore and prepare. It doesn’t replace a qualified architect, engineer or quantity surveyor, and its sketches aren’t building plans.</p>
      </footer>
    </>
  )
}

export default App
