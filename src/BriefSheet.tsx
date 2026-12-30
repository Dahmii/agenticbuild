import type { Brief } from './brief'
import { PlanView } from './sketch/PlanView'
import { countBedrooms, facts, floorsOf, showArea } from './sketch/plan'
import { floorName, useSketch } from './sketch/store'
import { tasteLines } from './sketch/taste'

type Cell = { label: string; value: string; step: number; wide?: boolean; optional?: boolean }

// The project on one page, laid out like the title block on an architect's drawing.
// Unanswered cells are hatched, and each cell opens the question that fills it.
export function BriefSheet({ brief, onEdit }: { brief: Brief; onEdit: (step: number) => void }) {
  const { plan, plot, unit, onBrief } = useSketch()
  const taste = tasteLines(plan)
  const contact = [brief.name, brief.email, brief.phone].map(x => x.trim()).filter(Boolean).join('\n')
  const cells: Cell[] = [
    { label: 'Type', value: brief.projectType, step: 0 },
    { label: 'Stage', value: brief.stage, step: 0 },
    { label: 'Location', value: brief.location.trim(), step: 0, wide: true },
    { label: 'What’s being built', value: brief.description.trim(), step: 1, wide: true },
    { label: 'Help needed', value: brief.services.join('\n'), step: 1, wide: true },
    { label: 'Budget', value: brief.budget, step: 2 },
    { label: 'Start', value: brief.timeline, step: 2 },
    { label: 'Contact', value: contact, step: 3, wide: true, optional: true },
  ]
  const required = cells.filter(cell => !cell.optional)
  const answered = required.filter(cell => cell.value).length

  return (
    <aside className="sheet" aria-label="Your project brief so far">
      <button type="button" className="sheet-title" onClick={() => onEdit(0)}>
        <span className="sheet-label">Project brief</span>
        <span className="sheet-name">{brief.projectName.trim() || 'Your project'}</span>
      </button>
      <div className="sheet-grid">
        {cells.map(cell => (
          <button
            type="button" key={cell.label} onClick={() => onEdit(cell.step)}
            className={`cell${cell.wide ? ' cell-wide' : ''}${cell.value ? ' cell-filled' : ''}`}
          >
            <span className="sheet-label">{cell.label}</span>
            <span className="cell-value">{cell.value || (cell.optional ? 'Optional' : 'Not answered yet')}</span>
          </button>
        ))}
      </div>
      {onBrief && (
        <figure className={plan.other ? 'sheet-sketch sheet-two-floors' : 'sheet-sketch'}>
          <div className="sheet-plans">
            {floorsOf(plan).map(floor => (
              <div key={floor.level}>
                <PlanView plan={floor} unit={unit} label={`${floorName(floor.level)} on the brief`} />
                {plan.other && <span className="sheet-label">{floorName(floor.level)}</span>}
              </div>
            ))}
          </div>
          <figcaption>
            <span className="sheet-label">House sketch</span>
            <strong>{countBedrooms(plan)} {countBedrooms(plan) === 1 ? 'bedroom' : 'bedrooms'}, {showArea(facts(plan, plot).floorArea, unit)}{plan.other ? ' on two floors' : ''}</strong>
            <span>For discussion. Not a building plan.</span>
            <a className="screen-only" href="#assistant">Change the house</a>
          </figcaption>
        </figure>
      )}
      {onBrief && taste.length > 0 && (
        <div className="sheet-taste">
          <span className="sheet-label">What I’d like</span>
          <ul>{taste.map(line => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      <p className="sheet-count">
        {answered === required.length ? 'All answered' : `${answered} of ${required.length} answered`}
        <span className="screen-only">Select any part to change it</span>
      </p>
    </aside>
  )
}
