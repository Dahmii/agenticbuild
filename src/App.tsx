import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, Check, ClipboardList, Compass, HardHat, ShieldCheck } from 'lucide-react'

type Brief = {
  projectType: string
  projectName: string
  location: string
  stage: string
  description: string
  services: string[]
  budget: string
  timeline: string
  name: string
  email: string
  phone: string
}

const initialBrief: Brief = {
  projectType: '', projectName: '', location: '', stage: '', description: '',
  services: [], budget: '', timeline: '', name: '', email: '', phone: '',
}

// Saving an AI key reloads the page, so keep the project details for this browser tab.
// Contact details are never stored: the visitor enters them again after a reload.
const DRAFT_KEY = 'agenticbuild:draft'

type Draft = { project: Omit<Brief, 'name' | 'email' | 'phone'>; step: number }

function loadDraft(): { brief: Brief; step: number } {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    if (draft?.project && Array.isArray(draft.project.services)) {
      return { brief: { ...initialBrief, ...draft.project }, step: Number(draft.step) || 0 }
    }
  } catch {
    // Storage is blocked or the draft is unreadable: start with an empty brief.
  }
  return { brief: initialBrief, step: 0 }
}

function saveDraft(brief: Brief, step: number) {
  const { name, email, phone, ...project } = brief
  // Steps after the contact step need contact details, so return there at the latest.
  const draft: Draft = { project, step: Math.min(step, 3) }
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Storage is blocked: the brief still works until the page reloads.
  }
}

const serviceOptions = [
  'Architecture & design', 'Structural engineering', 'Quantity surveying',
  'Construction & project delivery', 'Building services (MEP)', 'Interior design',
  'Land surveying & geotechnical investigation',
]

const steps = ['Project basics', 'Scope & services', 'Budget & timeline', 'Your details', 'Review']

declare global {
  interface Window {
    AgenticBuildPage?: {
      getProjectBrief: () => {
        status: 'in_progress' | 'ready_for_review'
        project: Omit<Brief, 'name' | 'email' | 'phone'>
      }
    }
  }
}

function App() {
  const [initialDraft] = useState(loadDraft)
  const [brief, setBrief] = useState<Brief>(initialDraft.brief)
  const [submitted, setSubmitted] = useState(false)
  const briefRef = useRef(brief)
  const submittedRef = useRef(submitted)
  briefRef.current = brief
  submittedRef.current = submitted

  useEffect(() => {
    window.AgenticBuildPage = {
      getProjectBrief: () => {
        const { name, email, phone, ...project } = briefRef.current
        return {
          status: submittedRef.current ? 'ready_for_review' : 'in_progress',
          project: { ...project, services: [...project.services] },
        }
      },
    }

    return () => {
      delete window.AgenticBuildPage
    }
  }, [])
  const [step, setStep] = useState(initialDraft.step)
  const [error, setError] = useState('')

  useEffect(() => saveDraft(brief, step), [brief, step])

  const update = <K extends keyof Brief>(key: K, value: Brief[K]) =>
    setBrief(previous => ({ ...previous, [key]: value }))

  const toggleService = (service: string) => {
    update('services', brief.services.includes(service)
      ? brief.services.filter(item => item !== service)
      : [...brief.services, service])
  }

  const canContinue = useMemo(() => {
    if (step === 0) return Boolean(brief.projectType && brief.location.trim() && brief.stage)
    if (step === 1) return Boolean(brief.description.trim() && brief.services.length)
    if (step === 2) return Boolean(brief.budget && brief.timeline)
    if (step === 3) return Boolean(brief.name.trim() && /^\S+@\S+\.\S+$/.test(brief.email))
    return true
  }, [brief, step])

  const next = () => {
    if (!canContinue) {
      setError('Please complete the required fields before continuing.')
      return
    }
    setError('')
    setStep(current => Math.min(current + 1, steps.length - 1))
  }

  const back = () => {
    setError('')
    setStep(current => Math.max(current - 1, 0))
  }

  const submitBrief = () => {
    // This milestone keeps the brief in this browser session only.
    // No provider is contacted and no personal data is sent to a server.
    setSubmitted(true)
  }

  const startBrief = () => {
    setStep(0)
    setError('')
    document.getElementById('project-brief')?.scrollIntoView({ behavior: 'smooth' })
  }

  const summaryRows = [
    ['Project type', brief.projectType],
    ['Project name', brief.projectName || 'Not provided'],
    ['Location', brief.location],
    ['Current stage', brief.stage],
    ['Project description', brief.description],
    ['Services needed', brief.services.join(', ')],
    ['Budget', brief.budget],
    ['Timeline', brief.timeline],
    ['Contact', brief.name],
    ['Email', brief.email],
    ['Phone', brief.phone || 'Not provided'],
  ]

  return (
    <main className="site-shell">
      <nav className="nav">
        <a className="brand" href="/" aria-label="AgenticBuild home">
          <span className="brand-mark"><Building2 size={19} strokeWidth={2.2} /></span>
          <span>agentic<span className="brand-light">build</span></span>
        </a>
        <div className="nav-links"><a href="#how-it-works">How it works</a><a href="#services">Services</a></div>
        <button className="nav-cta" onClick={startBrief}>Start a project <ArrowUpRight size={16} /></button>
      </nav>

      <section className="hero" id="start">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A clearer way to build</div>
          <h1>Good projects<br />start with <em>clarity.</em></h1>
          <p className="hero-description">From the first idea to the right expertise, bring your construction project into focus — and make the next step a little easier.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={startBrief}>Create your project brief <ArrowUpRight size={17} /></button>
            <a className="text-button" href="#how-it-works">See how it works <span>↓</span></a>
          </div>
          <div className="hero-note"><ShieldCheck size={16} /> You stay in control of every decision.</div>
        </div>
        <div className="hero-visual" aria-label="Architectural building visualization">
          <div className="visual-grid" /><div className="visual-label visual-label-top">01 / THE BIG PICTURE</div>
          <div className="building-art"><div className="building-shadow" /><div className="building-main"><div className="building-roof" /><div className="building-floor floor-one"><i /><i /><i /></div><div className="building-floor floor-two"><i /><i /><i /></div><div className="building-floor floor-three"><i /><i /><i /></div><div className="building-base" /></div><div className="building-side" /></div>
          <div className="visual-caption"><span>DESIGN WITH INTENTION</span><span>BUILD WITH CONFIDENCE</span></div><div className="visual-index">AB—001</div>
        </div>
        <div className="hero-bottom"><span>BUILT AROUND YOUR PROJECT</span><span>01 — 04</span></div>
      </section>

      <section className="brief-section" id="project-brief">
        <div className="brief-heading">
          <div><div className="eyebrow">YOUR PROJECT, IN YOUR WORDS</div><h2>Let's shape your<br /><em>project brief.</em></h2></div>
          <p>A few details will help organise what you need. You can review everything before taking any next step.</p>
        </div>

        {submitted ? (
          <div className="success-panel">
            <div className="success-icon"><Check size={24} /></div>
            <div className="eyebrow">BRIEF REVIEWED</div>
            <h3>Your project brief is ready.</h3>
            <p>This is a local prototype. No construction provider has been contacted, and your brief has not been saved to a server.</p>
            <button className="primary-button" onClick={() => { setSubmitted(false); setStep(4) }}>View your brief <ArrowRight size={16} /></button>
            <button className="text-button" onClick={() => { setSubmitted(false); setBrief(initialBrief); setStep(0) }}>Start a new brief</button>
          </div>
        ) : (
          <div className="brief-card">
            <div className="step-sidebar">
              <div className="step-count">PROJECT BRIEF <span>0{step + 1} / 05</span></div>
              {steps.map((label, index) => (
                <button key={label} className={`step-link ${step === index ? 'active' : ''} ${step > index ? 'complete' : ''}`} onClick={() => index < step && setStep(index)} disabled={index > step}>
                  <span className="step-number">{step > index ? <Check size={13} /> : `0${index + 1}`}</span>{label}
                </button>
              ))}
              <div className="privacy-note"><ShieldCheck size={16} /><span>Your project details are shared with the AI provider only when the assistant reads them. The contact fields in this form are excluded from the project data action.</span></div>
            </div>

            <div className="brief-form">
              <div className="progress-track"><span style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
              {step === 0 && <>
                <div className="form-kicker">STEP 01 — THE BASICS</div><h3>Tell us what you're planning.</h3><p className="form-intro">Start with the essentials. It's okay if some details are still taking shape.</p>
                <label>What kind of project is it? <span>*</span>
                  <select value={brief.projectType} onChange={e => update('projectType', e.target.value)}><option value="">Select project type</option>{['Residential building','Commercial building','Renovation or remodelling','Infrastructure or civil works','Industrial project','Other'].map(x => <option key={x}>{x}</option>)}</select>
                </label>
                <label>Project name <small>Optional</small><input value={brief.projectName} onChange={e => update('projectName', e.target.value)} placeholder="e.g. Family home, Ibadan" /></label>
                <label>Where is the project located? <span>*</span><input value={brief.location} onChange={e => update('location', e.target.value)} placeholder="City, state or specific area" /></label>
                <label>What stage are you at? <span>*</span>
                  <select value={brief.stage} onChange={e => update('stage', e.target.value)}><option value="">Select current stage</option>{['Just an idea','Planning and feasibility','Design in progress','Ready to build','Construction in progress','Renovation or upgrade'].map(x => <option key={x}>{x}</option>)}</select>
                </label>
              </>}

              {step === 1 && <>
                <div className="form-kicker">STEP 02 — SCOPE & SERVICES</div><h3>What do you need help with?</h3><p className="form-intro">Describe the work in your own words, then select the expertise you think you need. You can choose more than one.</p>
                <label>Briefly describe your project <span>*</span><textarea rows={5} value={brief.description} onChange={e => update('description', e.target.value)} placeholder="What do you want to build or achieve? Include any important requirements you already know." /></label>
                <div className="field-label">Which services might you need? <span>*</span></div>
                <div className="service-options">{serviceOptions.map(service => <button type="button" key={service} className={brief.services.includes(service) ? 'service-option selected' : 'service-option'} onClick={() => toggleService(service)}><span className="option-check">{brief.services.includes(service) && <Check size={13} />}</span>{service}</button>)}</div>
              </>}

              {step === 2 && <>
                <div className="form-kicker">STEP 03 — EXPECTATIONS</div><h3>Set a budget and timeline.</h3><p className="form-intro">These are starting estimates, not commitments. Choose the closest range if you are unsure.</p>
                <label>What is your estimated budget? <span>*</span><select value={brief.budget} onChange={e => update('budget', e.target.value)}><option value="">Select budget range</option>{['Below ₦5 million','₦5m – ₦20m','₦20m – ₦50m','₦50m – ₦100m','₦100m – ₦250m','Above ₦250m','Not sure yet'].map(x => <option key={x}>{x}</option>)}</select></label>
                <label>When would you like to begin? <span>*</span><select value={brief.timeline} onChange={e => update('timeline', e.target.value)}><option value="">Select expected timeline</option>{['As soon as possible','Within 1–3 months','Within 3–6 months','Within 6–12 months','More than a year from now','Still exploring'].map(x => <option key={x}>{x}</option>)}</select></label>
              </>}

              {step === 3 && <>
                <div className="form-kicker">STEP 04 — CONTACT</div><h3>How can we reach you?</h3><p className="form-intro">Add contact details so your brief can be associated with you. This prototype does not send messages.</p>
                <label>Your name <span>*</span><input value={brief.name} onChange={e => update('name', e.target.value)} placeholder="Full name" /></label>
                <label>Email address <span>*</span><input type="email" value={brief.email} onChange={e => update('email', e.target.value)} placeholder="you@example.com" /></label>
                <label>Phone number <small>Optional</small><input type="tel" value={brief.phone} onChange={e => update('phone', e.target.value)} placeholder="e.g. 080..." /></label>
              </>}

              {step === 4 && <>
                <div className="form-kicker">STEP 05 — FINAL REVIEW</div><h3>Take a look before you finish.</h3><p className="form-intro">Check that the information below is accurate. You can go back to any section to make changes.</p>
                <div className="review-list">{summaryRows.map(([label, value]) => <div className="review-row" key={label}><span>{label}</span><strong>{value || 'Not provided'}</strong></div>)}</div>
                <p className="review-disclaimer"><ShieldCheck size={16} /> Finishing this step only marks the brief as ready in this prototype. It will not contact providers or submit an enquiry.</p>
              </>}

              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="form-actions">
                {step > 0 && <button className="back-button" onClick={back}><ArrowLeft size={16} /> Back</button>}
                <button className="primary-button" onClick={step === 4 ? submitBrief : next}>{step === 4 ? 'Finish brief' : 'Continue'} <ArrowRight size={16} /></button>
              </div>
              <div className="required-note"><span>*</span> Required fields</div>
            </div>
          </div>
        )}
      </section>

      <section id="assistant" className="assistant" aria-labelledby="assistant-heading">
        <div className="assistant-heading">
          <div className="eyebrow">YOUR PROJECT, WITH AN AI ASSISTANT</div>
          <h2 id="assistant-heading">Ask AgenticBuild.</h2>
          <p>Ask questions about the project brief you have entered. The assistant reads the same project details shown in the form.</p>
          <p className="assistant-note">Your messages and the project details the assistant reads are sent to the AI provider selected in the settings. The contact fields in this form are excluded from the project data action.</p>
          <p id="assistant-status" role="status">Connecting the assistant… The project form remains available if the assistant cannot load.</p>
        </div>
        <div id="agent-app">
          <div data-ns-slot="header"></div>
          <div className="assistant-panels">
            <div data-ns-slot="chat"></div>
            <div data-ns-slot="agents"></div>
          </div>
          <div data-ns-slot="settings"></div>
        </div>
      </section>

      <section className="services-section" id="services">
        <div className="section-heading"><div><div className="eyebrow">THE RIGHT PEOPLE, CLEARER STEPS</div><h2>Expertise for every<br /><em>stage of the build.</em></h2></div><p>Construction brings many moving parts together. Start by understanding the expertise your project needs.</p></div>
        <div className="service-grid">
          {[{ icon: Building2, title: 'Architecture & design', detail: 'Shape the brief, spaces and design direction.' }, { icon: HardHat, title: 'Structural engineering', detail: 'Plan safe, buildable structural solutions.' }, { icon: ClipboardList, title: 'Quantity surveying', detail: 'Understand scope, quantities and cost.' }, { icon: Compass, title: 'Construction & project delivery', detail: 'Find the right expertise to move work forward.' }].map(({ icon: Icon, title, detail }, index) => <article className="service-card" key={title}><div className="service-card-top"><span>0{index + 1}</span><Icon size={21} strokeWidth={1.6} /></div><h3>{title}</h3><p>{detail}</p><span className="card-arrow"><ArrowUpRight size={18} /></span></article>)}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro"><div className="eyebrow">A MORE THOUGHTFUL PROCESS</div><h2>Less guesswork.<br /><em>Better groundwork.</em></h2></div>
        <div className="process-steps"><div><span>01</span><h3>Describe your project</h3><p>Share what you want to build, where you are, and what you already know.</p></div><div><span>02</span><h3>Get your brief in order</h3><p>Turn scattered ideas into a clearer scope and a structured request.</p></div><div><span>03</span><h3>Choose your next step</h3><p>Review suggested expertise and decide what happens next. You remain in control.</p></div></div>
      </section>
      <footer className="footer"><a className="brand" href="/"><span className="brand-mark"><Building2 size={18} /></span><span>agentic<span className="brand-light">build</span></span></a><span>BUILD WITH CLARITY. MOVE WITH CONFIDENCE.</span><span>© 2026 AGENTICBUILD</span></footer>
    </main>
  )
}

export default App
