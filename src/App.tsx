import { ArrowUpRight, Building2, ClipboardList, Compass, HardHat, ShieldCheck } from 'lucide-react'

const services = [
  { icon: Building2, title: 'Architecture & design', detail: 'Shape the brief, spaces and design direction.' },
  { icon: HardHat, title: 'Structural engineering', detail: 'Plan safe, buildable structural solutions.' },
  { icon: ClipboardList, title: 'Quantity surveying', detail: 'Understand scope, quantities and cost.' },
  { icon: Compass, title: 'Construction & project delivery', detail: 'Find the right expertise to move work forward.' },
]

function App() {
  return (
    <main className="site-shell">
      <nav className="nav">
        <a className="brand" href="/" aria-label="AgenticBuild home">
          <span className="brand-mark"><Building2 size={19} strokeWidth={2.2} /></span>
          <span>agentic<span className="brand-light">build</span></span>
        </a>
        <div className="nav-links">
          <a href="#how-it-works">How it works</a>
          <a href="#services">Services</a>
        </div>
        <a className="nav-cta" href="#start">Start a project <ArrowUpRight size={16} /></a>
      </nav>

      <section className="hero" id="start">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A clearer way to build</div>
          <h1>Good projects<br />start with <em>clarity.</em></h1>
          <p className="hero-description">From the first idea to the right expertise, bring your construction project into focus — and make the next step a little easier.</p>
          <div className="hero-actions">
            <a className="primary-button" href="#services">Explore expertise <ArrowUpRight size={17} /></a>
            <a className="text-button" href="#how-it-works">See how it works <span>↓</span></a>
          </div>
          <div className="hero-note"><ShieldCheck size={16} /> You stay in control of every decision.</div>
        </div>
        <div className="hero-visual" aria-label="Architectural building visualization">
          <div className="visual-grid" />
          <div className="visual-label visual-label-top">01 / THE BIG PICTURE</div>
          <div className="building-art">
            <div className="building-shadow" />
            <div className="building-main">
              <div className="building-roof" />
              <div className="building-floor floor-one"><i /><i /><i /></div>
              <div className="building-floor floor-two"><i /><i /><i /></div>
              <div className="building-floor floor-three"><i /><i /><i /></div>
              <div className="building-base" />
            </div>
            <div className="building-side" />
          </div>
          <div className="visual-caption"><span>DESIGN WITH INTENTION</span><span>BUILD WITH CONFIDENCE</span></div>
          <div className="visual-index">AB—001</div>
        </div>
        <div className="hero-bottom"><span>BUILT AROUND YOUR PROJECT</span><span>01 — 04</span></div>
      </section>

      <section className="services-section" id="services">
        <div className="section-heading">
          <div><div className="eyebrow">THE RIGHT PEOPLE, CLEARER STEPS</div><h2>Expertise for every<br /><em>stage of the build.</em></h2></div>
          <p>Construction brings many moving parts together. Start by understanding the expertise your project needs.</p>
        </div>
        <div className="service-grid">
          {services.map(({ icon: Icon, title, detail }, index) => (
            <article className="service-card" key={title}>
              <div className="service-card-top"><span>0{index + 1}</span><Icon size={21} strokeWidth={1.6} /></div>
              <h3>{title}</h3>
              <p>{detail}</p>
              <span className="card-arrow"><ArrowUpRight size={18} /></span>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro"><div className="eyebrow">A MORE THOUGHTFUL PROCESS</div><h2>Less guesswork.<br /><em>Better groundwork.</em></h2></div>
        <div className="process-steps">
          <div><span>01</span><h3>Describe your project</h3><p>Share what you want to build, where you are, and what you already know.</p></div>
          <div><span>02</span><h3>Get your brief in order</h3><p>Turn scattered ideas into a clearer scope and a structured request.</p></div>
          <div><span>03</span><h3>Choose your next step</h3><p>Review suggested expertise and decide what happens next. You remain in control.</p></div>
        </div>
      </section>

      <footer className="footer"><a className="brand" href="/"><span className="brand-mark"><Building2 size={18} /></span><span>agentic<span className="brand-light">build</span></span></a><span>BUILD WITH CLARITY. MOVE WITH CONFIDENCE.</span><span>© 2026 AGENTICBUILD</span></footer>
    </main>
  )
}

export default App