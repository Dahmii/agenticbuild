import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check } from 'lucide-react'
import { BriefSheet } from './BriefSheet'
import { SketchBesideChat, Studio } from './sketch/Studio'
import { planSentence } from './sketch/plan'
import { loadSiteLinks, saveShareSummary } from './share'
import { tasteLines } from './sketch/taste'
import { assistantSketch, sketch, useSketch } from './sketch/store'
import { Choice, FieldError, TextField } from './fields'
import {
  NOT_SURE, briefAsText, budgets, checkStep, emptyBrief, loadDraft, projectTypes,
  saveDraft, services, stages, timelines, toggleService,
} from './brief'
import type { Brief, FieldErrors, Project } from './brief'

const steps = ['Basics', 'Scope', 'Budget and time', 'Contact']

const questions = [
  'Add a laundry room near the kitchen.',
  'Turn my house into a duplex.',
  'What is still missing from my brief?',
]

declare global {
  interface Window {
    AgenticBuildPage?: typeof assistantSketch & {
      getProjectBrief: () => {
        status: 'in_progress' | 'ready_for_review'
        project: Project
      }
    }
  }
}

function askAssistant(question: string) {
  const input = document.querySelector<HTMLInputElement>('#agent-app .ns-input')
  if (!input) return
  input.value = question
  input.focus()
}

function App() {
  const { plan, plot, onBrief, past } = useSketch()
  const [financeUrl, setFinanceUrl] = useState('')
  const [draft] = useState(loadDraft)
  const [brief, setBrief] = useState<Brief>(draft.brief)
  const [step, setStep] = useState(draft.step)
  const [finished, setFinished] = useState(draft.finished)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [copied, setCopied] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const moveFocus = useRef(false)
  const showFirstError = useRef(false)

  // The assistant's action reads the same live state as the form.
  const briefRef = useRef(brief)
  const finishedRef = useRef(finished)
  briefRef.current = brief
  finishedRef.current = finished

  useEffect(() => {
    window.AgenticBuildPage = {
      ...assistantSketch,
      getProjectBrief: () => {
        // The visitor's name, email and phone number never leave the form.
        const { name, email, phone, ...project } = briefRef.current
        return {
          status: finishedRef.current ? 'ready_for_review' : 'in_progress',
          project: { ...project, services: [...project.services] },
        }
      },
    }
    return () => { delete window.AgenticBuildPage }
  }, [])

  useEffect(() => saveDraft(brief, step, finished), [brief, step, finished])

  // After a step changes, move to its heading so keyboard and phone users land there.
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    headingRef.current?.focus({ preventScroll: true })
    document.getElementById('brief')?.scrollIntoView({ block: 'start' })
  }, [step, finished])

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
    setFinished(false)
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
    setFinished(true)
  }

  const started = past.length > 0 || onBrief || Boolean(brief.projectType || brief.location || brief.description)
  useEffect(() => saveShareSummary(brief, plan, plot, started), [brief, plan, plot, started])
  useEffect(() => { loadSiteLinks().then(links => setFinanceUrl(links?.finance ?? '')) }, [])

  // Keep the description we wrote from the sketch up to date, until the visitor edits it.
  const sentence = planSentence(plan, plot)
  const written = useRef(sentence)
  useEffect(() => {
    const before = written.current
    written.current = sentence
    if (onBrief && before !== sentence) {
      setBrief(previous => previous.description === before ? { ...previous, description: sentence } : previous)
    }
  }, [sentence, onBrief])

  // The visitor decides when the sketch joins the brief. Their own words are never replaced.
  const useSketchOnBrief = () => {
    if (!onBrief) {
      sketch.putOnBrief(true)
      setBrief(previous => ({
        ...previous,
        projectType: previous.projectType || 'Residential building',
        description: previous.description.trim() ? previous.description : sentence,
      }))
    }
    moveFocus.current = false
    headingRef.current?.focus({ preventScroll: true })
    document.getElementById('brief')?.scrollIntoView({ block: 'start' })
  }

  const startAgain = () => {
    if (!window.confirm('Clear this brief and start again?')) return
    setBrief(emptyBrief)
    sketch.putOnBrief(false)
    goTo(0)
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
      <a className="skip" href="#sketch">Skip to the house sketch</a>
      <header className="top wrap">
        <a className="wordmark" href="#top">AgenticBuild</a>
        <nav aria-label="Main">
          <a href="#assistant">Assistant</a>
          <a href="#brief">Your brief</a>
          <a href="#who">Who does what</a>
        </nav>
      </header>

      <main id="top">
        <section className="intro wrap">
          <h1>See your house before you build it</h1>
          <p>Add rooms, move walls and pick a look you love. Then show it to an architect.</p>
        </section>

        <Studio onUse={useSketchOnBrief} />


        <section className="assistant" id="assistant" aria-labelledby="assistant-heading">
          <div className="wrap">
            <div className="assistant-intro">
              <h2 id="assistant-heading">Just say what you want</h2>
              <p>Describe the house you’d like and the assistant changes the sketch for you. You can undo anything it does. It can’t see your contact details or contact anyone.</p>
              <p id="assistant-status" role="status">Loading the assistant. You can keep working on your sketch.</p>
            </div>
            <div className="questions" aria-label="Questions to try">
              {questions.map(question => <button type="button" key={question} onClick={() => askAssistant(question)}>{question}</button>)}
            </div>
            <div id="agent-app">
              <div data-ns-slot="header"></div>
              <div className="assistant-panels">
                <div data-ns-slot="chat"></div>
                <div className="assistant-side">
                  <SketchBesideChat />
                  <div data-ns-slot="settings"></div>
                  <div data-ns-slot="agents"></div>
                </div>
              </div>
            </div>
            <p className="assistant-note">Your messages, sketch and project details go to the AI provider you connect.</p>
          </div>
        </section>

        <section className="share" id="share" aria-labelledby="share-heading">
          <div className="wrap">
            <h2 id="share-heading">Use your house on other websites</h2>
            <p>An assistant on another website can ask to see your house. A window opens here on AgenticBuild, and you tick what to share or say no. Your name, email and phone number are never included.</p>
            {financeUrl && <a className="button button-quiet" href={financeUrl} target="_blank" rel="noopener">Try it on our finance demo</a>}
          </div>
        </section>

        <section className="brief-band" id="brief" aria-label="Your project brief">
          <div className="wrap brief-intro">
            <h2>Turn it into a one-page brief</h2>
            <p>Answer four short sets of questions, then print the page or send it to an architect, engineer or builder.</p>
          </div>
          <div className="workspace wrap">
          <div className="form-side">
            {finished ? (
              <div className="done">
                {heading('Your brief is ready')}
                <p>Nothing has been sent to anyone. Take the brief with you, or ask the assistant to check it for gaps.</p>
                <div className="actions">
                  <button type="button" className="button" onClick={() => window.print()}>Print or save as PDF</button>
                  <button type="button" className="button button-quiet" onClick={copyBrief}>Copy as text</button>
                  <a className="button button-quiet" href="#assistant">Ask the assistant</a>
                </div>
                <p className="copied" role="status">{copied}</p>
                <button type="button" className="link" onClick={startAgain}>Start a new brief</button>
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
        </section>

        <section className="who wrap" id="who">
          <h2>Who does what on a building project</h2>
          <p>Listed in the order a new building usually needs them. Smaller jobs may not need everyone.</p>
          <ul>
            {services.map(service => {
              const added = brief.services.includes(service.name)
              return (
                <li key={service.name}>
                  <h3>{service.name}</h3>
                  <p>{service.does}</p>
                  <p className="when">{service.when}</p>
                  <button type="button" className={added ? 'add added' : 'add'} aria-pressed={added} onClick={() => update('services', toggleService(brief.services, service.name))}>
                    {added ? <><Check size={16} strokeWidth={3} aria-hidden /> In your brief</> : 'Add to brief'}
                    <span className="sr-only">: {service.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </main>

      <footer className="wrap">
        <p>AgenticBuild is a prototype. It helps you explore and prepare. It doesn’t replace a qualified architect, engineer or quantity surveyor, and its sketches aren’t building plans.</p>
      </footer>
    </>
  )
}

export default App
