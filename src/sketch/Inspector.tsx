import { useId } from 'react'
import { ArrowLeft, Minus, Plus, Shuffle, Trash2 } from 'lucide-react'
import { insideSize, measure, showArea, showLength } from './plan'
import { roomTypes, roomTypesOn } from './rooms'
import type { RoomTypeId } from './rooms'
import { sketch, useSketch } from './store'
import { colours, floorOf, floors, lookIds, looks, wishes, wishesFor } from './taste'
import type { ColourId, FloorId, WishId } from './taste'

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

function Swatches<Id extends string>({ legend, options, value, onPick }: {
  legend: string; options: Record<Id, { name: string; hex: string }>; value?: Id; onPick: (id: Id) => void
}) {
  const name = useId()
  return (
    <fieldset className="pick">
      <legend>{legend} <span>{value ? options[value].name : 'Not chosen'}</span></legend>
      <div className="swatches">
        {(Object.keys(options) as Id[]).map(id => (
          <label key={id} title={options[id].name}>
            <input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} aria-label={options[id].name} />
            <span style={{ background: options[id].hex }} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Saves when the visitor leaves the box, so one note is one undo step.
function NoteBox({ label, hint, value, onSave }: { label: string; hint: string; value: string; onSave: (text: string) => void }) {
  const id = useId()
  return (
    <div className="pick">
      <label htmlFor={id}>{label}</label>
      <textarea key={value} id={id} rows={3} maxLength={600} defaultValue={value} placeholder={hint}
        onBlur={event => { const text = event.target.value.trim(); if (text !== value) onSave(text) }} />
    </div>
  )
}

function RoomPanel({ id }: { id: string }) {
  const { plan, unit, placement } = useSketch()
  const room = plan.rooms[id]
  const size = insideSize(plan, measure(plan).rects[id])
  const step = unit === 'm' ? 0.1 : 0.1524 // 10 cm or 6 inches
  const wants = room.wishes ?? []
  const toggle = (wish: WishId) => sketch.tasteRoom(id, { wishes: wants.includes(wish) ? wants.filter(item => item !== wish) : [...wants, wish] })
  const fixed = id === 'living' || id === 'stairs' || room.kind === 'hall'
  const types = roomTypesOn(plan.level)
  const current = types.find(type => roomTypes[type].kind === room.kind && room.name.startsWith(roomTypes[type].name))

  return (
    <>
      <button type="button" className="back" onClick={() => sketch.select(null)}><ArrowLeft size={18} aria-hidden /> Whole house</button>
      <div className="room-head">
        <input key={`${id}-${room.name}`} className="room-title" aria-label="Room name" defaultValue={room.name} maxLength={30}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
          onBlur={event => { const name = event.target.value.trim(); if (name && name !== room.name) sketch.tasteRoom(id, { name }); else event.target.value = room.name }} />
        <span>{showArea(size.area, unit)}</span>
      </div>

      {placement?.id === id && placement.spots.length > 1 && (
        <button type="button" className="button another" onClick={() => sketch.tryAnotherSpot()}>
          <Shuffle size={18} aria-hidden /> Try another spot <span>{placement.at + 1} of {placement.spots.length}</span>
        </button>
      )}

      <div className="pick">
        <Stepper label="Width" text={showLength(size.width, unit)} onStep={by => sketch.resize(id, { width: size.width + by * step })} />
        <Stepper label="Depth" text={showLength(size.depth, unit)} onStep={by => sketch.resize(id, { depth: size.depth + by * step })} />
      </div>

      <fieldset className="pick">
        <legend>What matters here?</legend>
        <div className="chips">
          {wishesFor(room.kind).map(wish => (
            <label key={wish} className="chip">
              <input type="checkbox" checked={wants.includes(wish)} onChange={() => toggle(wish)} />
              <span>{wishes[wish].name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Swatches<FloorId> legend="Floor" options={floors} value={floorOf(room.kind, room.floor)} onPick={floor => sketch.tasteRoom(id, { floor })} />
      <Swatches<ColourId> legend="Walls" options={colours} value={room.walls ?? 'white'} onPick={walls => sketch.tasteRoom(id, { walls })} />
      <NoteBox label="Anything else about this room?" hint="A gas cooker by the window, space for a big fridge" value={room.note ?? ''} onSave={note => sketch.tasteRoom(id, { note })} />

      {!fixed && (
        <div className="pick room-end">
          <label>
            Use this room as
            <select value={current ?? ''} onChange={event => sketch.useAs(id, event.target.value as RoomTypeId)}>
              {!current && <option value="">{room.name}</option>}
              {types.map(type => <option key={type} value={type}>{roomTypes[type].name}</option>)}
            </select>
          </label>
          <button type="button" className="icon-button" onClick={() => sketch.remove(id)}><Trash2 size={18} aria-hidden /> Remove</button>
        </div>
      )}
    </>
  )
}

function HousePanel() {
  const { plan } = useSketch()
  const lookName = useId()
  return (
    <>
      <h2>Make it yours</h2>
      <div className="pick">
        <h3>{plan.other ? (plan.level ? 'Add a room upstairs' : 'Add a room on the ground floor') : 'Add a room'}</h3>
        <p>We’ll find a good place for it. Select any room to change it.</p>
        <div className="chips">
          {roomTypesOn(plan.level).map(type => (
            <button type="button" key={type} className="chip-button" onClick={() => sketch.add(type)}><Plus size={16} aria-hidden /> {roomTypes[type].name}</button>
          ))}
        </div>
      </div>
      <div className="pick">
        {plan.other
          ? <button type="button" className="icon-button" onClick={() => sketch.removeUpstairs()}><Trash2 size={18} aria-hidden /> Remove the upstairs</button>
          : <button type="button" className="icon-button wide-button" onClick={() => sketch.addUpstairs()}><Plus size={18} aria-hidden /> Add an upstairs</button>}
        {!plan.other && <p className="pick-note">Keeps this floor, and adds stairs with bedrooms above.</p>}
      </div>
      <fieldset className="pick">
        <legend>Choose a look</legend>
        <div className="looks">
          {lookIds.map(id => {
            const look = looks[id]
            return (
              <label key={id}>
                <input type="radio" name={lookName} checked={plan.look === id} onChange={() => sketch.setLook(id)} />
                <span>
                  <span className="look-colours" aria-hidden>
                    <i style={{ background: colours[look.outside].hex }} /><i style={{ background: colours[look.feature].hex }} /><i style={{ background: floors[look.floor].hex }} />
                  </span>
                  {look.name}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <Swatches<ColourId> legend="Outside walls" options={colours} value={plan.outside} onPick={outside => sketch.tasteHouse({ outside })} />
      <NoteBox label="What else would you love?" hint="A mango tree in front, a big gate, a kitchen that catches the breeze" value={plan.note ?? ''} onSave={note => sketch.tasteHouse({ note })} />
      <p className="pick-note">Your architect sees this on the brief, even when the sketch can’t show it.</p>
    </>
  )
}

export function Inspector() {
  const { plan, selected, change } = useSketch()
  const id = selected && plan.rooms[selected] ? selected : null
  return (
    <div className="inspector" role="region" aria-label={id ? `${plan.rooms[id].name} options` : 'House options'}>
      <p className="change" role="status" key={change?.key}>{change?.text}</p>
      {id ? <RoomPanel id={id} key={id} /> : <HousePanel />}
    </div>
  )
}
