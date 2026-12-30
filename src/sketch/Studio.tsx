import { useState } from 'react'
import { Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { HouseView } from './HouseView'
import { PlanView } from './PlanView'
import { OUTER, bedroomChoices, facts, insideSize, measure, plots, showArea, showLength } from './plan'
import type { PlotId } from './plan'
import { sketch, useSketch } from './store'

function Stepper({ label, text, onStep }: { label: string; text: string; onStep: (direction: 1 | -1) => void }) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button type="button" aria-label={`Less ${label.toLowerCase()}`} onClick={() => onStep(-1)}><Minus size={18} aria-hidden /></button>
      <output>{text}</output>
      <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => onStep(1)}><Plus size={18} aria-hidden /></button>
    </div>
  )
}

function RoomEditor() {
  const { plan, unit, selected } = useSketch()
  const rect = selected ? measure(plan).rects[selected] : undefined
  if (!selected || !rect) {
    return (
      <div className="readout">
        <h2>Change a room</h2>
        <p>Drag any wall by its yellow handle, or select a room to set its size here.</p>
      </div>
    )
  }
  const size = insideSize(plan, rect)
  const step = unit === 'm' ? 0.1 : 0.1524 // 10 cm or 6 inches
  return (
    <div className="readout">
      <h2>{plan.rooms[selected].name} <span>{showArea(size.area, unit)}</span></h2>
      <Stepper label="Width" text={showLength(size.width, unit)} onStep={by => sketch.resize(selected, { width: size.width + by * step })} />
      <Stepper label="Depth" text={showLength(size.depth, unit)} onStep={by => sketch.resize(selected, { depth: size.depth + by * step })} />
    </div>
  )
}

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

export function Studio({ onUse }: { onUse: () => void }) {
  const { plan, plot, unit, selected, past, future, change, onBrief } = useSketch()
  const [view, setView] = useState<'plan' | '3d'>('plan')
  const numbers = facts(plan, plot)

  return (
    <section className="studio wrap" id="sketch" aria-label="House sketch">
      <div className="tools">
        <fieldset className="tool">
          <legend>Bedrooms</legend>
          <div className="segments">
            {bedroomChoices.map(count => (
              <label key={count}>
                <input type="radio" name="bedrooms" checked={plan.bedrooms === count} onChange={() => sketch.start(count)} />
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

      <div className="view-switch segments">
        {([['plan', 'Floor plan'], ['3d', '3D view']] as const).map(([id, label]) => (
          <label key={id}><input type="radio" name="view" checked={view === id} onChange={() => setView(id)} /><span>{label}</span></label>
        ))}
      </div>

      <div className="stage" data-view={view}>
        <div className="stage-plan"><PlanView plan={plan} unit={unit} selected={selected} interactive label="Floor plan. Move a wall with its handle or the arrow keys." /></div>
        <HouseView plan={plan} plot={plot} selected={selected} />
      </div>
      <p className="sr-only" role="status">{change?.text}</p>

      <div className="readouts">
        <RoomEditor />
        <div className="readout">
          <h2>{showArea(numbers.floorArea, unit)} <span>floor area</span></h2>
          <dl>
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
            ? <ul>{numbers.checks.slice(0, 3).map(check => <li key={check}>{check}</li>)}</ul>
            : <p>We look at doors, room sizes, air in bathrooms and space on the plot.</p>}
        </div>
      </div>

      <div className="studio-end">
        <button type="button" className="button" onClick={onUse}>{onBrief ? 'Go to my brief' : 'Put this on my brief'}</button>
        <p>This is a sketch to talk over with an architect. It isn’t a building plan.</p>
      </div>
    </section>
  )
}

// A small copy beside the chat, so the visitor sees what the assistant changed.
export function SketchBesideChat() {
  const { plan, unit, selected, change, past } = useSketch()
  return (
    <div className="chat-sketch">
      <PlanView plan={plan} unit={unit} selected={selected} label="Your sketch as it is now" />
      <p key={change?.key} className={change?.by === 'assistant' ? 'chat-change chat-change-new' : 'chat-change'}>
        {change ? change.text : 'Changes the assistant makes show here.'}
      </p>
      <button type="button" className="icon-button" disabled={!past.length} onClick={() => sketch.undo()}><Undo2 size={18} aria-hidden /> Undo</button>
    </div>
  )
}
