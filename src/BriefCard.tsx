import type { Brief } from './brief'
import type { Question } from './Questions'
import { PlanView } from './sketch/PlanView'
import { countBedrooms, facts, floorsOf, planSentence, plots } from './sketch/plan'
import { floorName, useSketch } from './sketch/store'
import { tasteLines } from './sketch/taste'

// The finished brief, on screen and on paper. Every row opens its own question.
export function BriefCard({ brief, onEdit }: { brief: Brief; onEdit: (question: Question) => void }) {
  const { plan, plot } = useSketch()
  const { floorArea, width, depth } = facts(plan, plot)
  const bedrooms = countBedrooms(plan)
  const taste = tasteLines(plan)
  const sentence = planSentence(plan, plot)
  const own = brief.description.startsWith(sentence) ? brief.description.slice(sentence.length).trim() : brief.description.trim()
  const contact = [brief.name, brief.phone, brief.email].map(part => part.trim()).filter(Boolean).join('\n')
  const rows: [string, string, Question, string?][] = [
    ['Location', brief.location.trim(), 'location'],
    ['Stage', brief.stage, 'stage'],
    ['Budget', brief.budget, 'budget'],
    ['Start', brief.timeline, 'timeline'],
    ['Team', brief.services.join('\n'), 'services'],
    ['Notes', own, 'description', 'Add a note'],
    ['Contact', contact, 'contact', 'Add your details'],
  ]

  return (
    <article className="brief-card" aria-label="Your project brief">
      <header>
        <p>Project brief</p>
        <h2>{bedrooms}-bedroom {plan.other ? 'duplex' : 'bungalow'}</h2>
      </header>
      <dl className="brief-facts">
        <div><dt>Area</dt><dd>{Math.round(floorArea)} m²</dd></div>
        <div><dt>House</dt><dd>{width.toFixed(1)} × {depth.toFixed(1)} m</dd></div>
        <div><dt>Plot</dt><dd>{plots[plot].label}</dd></div>
      </dl>
      <div className="brief-plans">
        {floorsOf(plan).map(floor => (
          <figure key={floor.level}>
            <PlanView plan={floor} unit="m" label={`Plan of the ${floorName(floor.level).toLowerCase()}`} />
            {plan.other && <figcaption>{floorName(floor.level)}</figcaption>}
          </figure>
        ))}
      </div>
      <div className="brief-rows">
        {rows.map(([label, value, question, empty]) => (
          <button type="button" key={label} className={value ? '' : 'brief-empty'} onClick={() => onEdit(question)}>
            <span>{label}</span><strong>{value || empty || 'Not answered yet'}</strong><span className="sr-only">Change</span>
          </button>
        ))}
        {taste.length > 0 && <div><span>Style</span><strong>{taste.join('\n')}</strong></div>}
      </div>
      <p className="brief-small">A sketch to discuss with your architect. It isn’t a building plan.</p>
    </article>
  )
}
