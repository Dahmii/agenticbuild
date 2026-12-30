import { useState } from 'react'
import { Pencil, Redo2, Undo2 } from 'lucide-react'
import { HouseView } from './HouseView'
import { Inspector } from './Inspector'
import { PlanView } from './PlanView'
import { OUTER, bedroomChoices, countBedrooms, facts, plots, showArea, showLength } from './plan'
import type { PlotId } from './plan'
import { floorCount, floorName, sketch, useSketch } from './store'

function PlotPicture({ plot, w, d }: { plot: PlotId; w: number; d: number }) {
  const size = plots[plot]
  const front = Math.max(size.d - d, 0) * 0.45
  return (
    <svg className="plot-picture" viewBox={`-0.5 -0.5 ${size.w + 1} ${size.d + 1}`} aria-hidden>
      <rect className="plot-land" width={size.w} height={size.d} />
      <rect className="plot-house" x={(size.w - w) / 2} y={size.d - front - d} width={w} height={d} />
    </svg>
  )
}

export function FloorSwitch({ name }: { name: string }) {
  const { plan } = useSketch()
  return (
    <div className="floor-switch segments" role="group" aria-label="Floor on screen">
      {([0, 1] as const).map(level => (
        <label key={level}>
          <input type="radio" name={name} checked={plan.level === level} onChange={() => sketch.showFloor(level)} />
          <span>{floorName(level)}</span>
        </label>
      ))}
    </div>
  )
}

// Every drawing tool, for people who want to change the house by hand.
export function Studio({ onDone }: { onDone: () => void }) {
  const { plan, plot, unit, selected, past, future } = useSketch()
  const [view, setView] = useState<'plan' | '3d'>('plan')
  const numbers = facts(plan, plot)
  const floors = floorCount(plan)

  return (
    <section className="studio wrap" id="sketch" aria-labelledby="sketch-heading">
      <div className="studio-head">
        <h2 id="sketch-heading" tabIndex={-1}>Edit your house by hand</h2>
        <button type="button" className="button button-quiet" onClick={onDone}>Done</button>
      </div>
      <div className="tools">
        <fieldset className="tool">
          <legend>Bedrooms</legend>
          <div className="segments">
            {bedroomChoices[floors].map(count => (
              <label key={count}>
                <input type="radio" name="bedrooms" checked={countBedrooms(plan) === count} onChange={() => sketch.start(count)} />
                <span>{count}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="tool">
          <legend>Floors</legend>
          <div className="segments">
            {([1, 2] as const).map(count => (
              <label key={count}>
                <input type="radio" name="floors" checked={floors === count} onChange={() => sketch.start(countBedrooms(plan), count)} />
                <span>{count}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="tool">
          <span>Plot</span>
          <select value={plot} onChange={event => sketch.setPlot(event.target.value as PlotId)}>
            {Object.entries(plots).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <fieldset className="tool">
          <legend>Units</legend>
          <div className="segments">
            {(['m', 'ft'] as const).map(option => (
              <label key={option}>
                <input type="radio" name="unit" checked={unit === option} onChange={() => sketch.setUnit(option)} />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="tool-end">
          <button type="button" className="icon-button" disabled={!past.length} onClick={() => sketch.undo()}><Undo2 size={18} aria-hidden /> Undo</button>
          <button type="button" className="icon-button" disabled={!future.length} onClick={() => sketch.redo()} aria-label="Redo"><Redo2 size={18} aria-hidden /></button>
        </div>
      </div>

      {floors === 2 && <FloorSwitch name="floor-on-stage" />}
      <div className="view-switch segments">
        {([['plan', 'Floor plan'], ['3d', '3D view']] as const).map(([id, label]) => (
          <label key={id}><input type="radio" name="view" checked={view === id} onChange={() => setView(id)} /><span>{label}</span></label>
        ))}
      </div>

      <div className="stage" data-view={view}>
        <div className="stage-plan"><PlanView plan={plan} unit={unit} selected={selected} interactive label="Floor plan. Move a wall with its handle or the arrow keys." /></div>
        <HouseView plan={plan} plot={plot} selected={selected} />
        <Inspector />
      </div>

      <div className="readouts">
        <div className="readout">
          <h2>{showArea(numbers.floorArea, unit)} <span>floor area</span></h2>
          <dl>
            {floors === 2 && <div><dt>Each floor</dt><dd>{showArea(numbers.floorArea / 2, unit)}</dd></div>}
            <div><dt>House</dt><dd>{showLength(numbers.width, unit)} × {showLength(numbers.depth, unit)}</dd></div>
            <div><dt>9-inch blocks</dt><dd>about {numbers.outerBlocks.toLocaleString()}</dd></div>
            <div><dt>6-inch blocks</dt><dd>about {numbers.innerBlocks.toLocaleString()}</dd></div>
          </dl>
          <p className="basis">Walls 3 m high, openings taken out. No waste, foundation or fence.</p>
        </div>
        <div className="readout readout-plot">
          <div>
            <h2>{Math.round(numbers.covered * 100)}% <span>of the plot</span></h2>
            <dl>
              <div><dt>Each side</dt><dd>{numbers.sideSpace < 0 ? 'Too wide' : showLength(numbers.sideSpace, unit)}</dd></div>
              <div><dt>Front and back</dt><dd>{numbers.endSpace < 0 ? 'Too deep' : showLength(numbers.endSpace, unit)}</dd></div>
            </dl>
          </div>
          <PlotPicture plot={plot} w={plan.w + OUTER} d={plan.d + OUTER} />
        </div>
        <div className="readout">
          <h2>{numbers.checks.length ? 'Check these' : 'No problems spotted'}</h2>
          {numbers.checks.length
            ? <ul>{numbers.checks.slice(0, 4).map(check => <li key={check}>{check}</li>)}</ul>
            : <p>We look at doors, room sizes, air in bathrooms and space on the plot.</p>}
        </div>
      </div>

      <div className="studio-end">
        <button type="button" className="button" onClick={onDone}>Done</button>
        <p>This is a sketch to talk over with an architect. It isn’t a building plan.</p>
      </div>
    </section>
  )
}

// The visitor's house beside the chat. It draws itself when the assistant makes a new one.
export function HouseCard({ onEdit }: { onEdit: () => void }) {
  const { plan, plot, unit, selected, change, past, built } = useSketch()
  const [view, setView] = useState<'3d' | 'plan'>('3d')
  return (
    <div className="house-card">
      <div className="house-card-top">
        <div className="segments" role="group" aria-label="How to see the house">
          {([['3d', '3D'], ['plan', 'Floor plan']] as const).map(([id, label]) => (
            <label key={id}><input type="radio" name="card-view" checked={view === id} onChange={() => setView(id)} /><span>{label}</span></label>
          ))}
        </div>
        {plan.other && <FloorSwitch name="card-floor" />}
      </div>
      <div className="house-card-view">
        {view === '3d'
          ? <HouseView plan={plan} plot={plot} selected={selected} play={built} />
          : <PlanView plan={plan} unit={unit} selected={selected} label="Floor plan of your house" />}
      </div>
      <div className="house-card-end">
        <p key={change?.key} role="status">{change?.text ?? 'Your house'}</p>
        <button type="button" className="icon-button" disabled={!past.length} onClick={() => sketch.undo()}><Undo2 size={18} aria-hidden /> Undo</button>
        <button type="button" className="icon-button" onClick={onEdit}><Pencil size={18} aria-hidden /> Edit by hand</button>
      </div>
    </div>
  )
}
