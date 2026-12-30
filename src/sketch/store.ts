// Holds the sketch outside React, so the visitor's drags, the buttons and the assistant's
// actions all change the same plan through the same functions.
import { useSyncExternalStore } from 'react'
import {
  bedroomChoices, draw, facts, insideSize, measure, moveWall, planSentence, plots, resizeRoom, starterPlan, wallPosition,
} from './plan'
import type { Plan, PlotId, Unit, WallId } from './plan'

type Snapshot = { plan: Plan; plot: PlotId }
export type Change = { text: string; by: 'visitor' | 'assistant'; key: number }
export type SketchState = Snapshot & {
  unit: Unit
  onBrief: boolean
  selected: string | null
  past: Snapshot[]
  future: Snapshot[]
  change: Change | null
}

// Bump the number when starter layouts or wall ids change, so old saved sketches are ignored.
const KEY = 'agenticbuild:sketch:1'

function load(): SketchState {
  const fresh: SketchState = {
    plan: starterPlan(3), plot: '50x100', unit: 'm', onBrief: false, selected: null, past: [], future: [], change: null,
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (saved && plots[saved.plot as PlotId]) {
      const restored = { ...fresh, plan: saved.plan, plot: saved.plot, unit: saved.unit === 'ft' ? 'ft' as const : 'm' as const, onBrief: saved.onBrief === true }
      facts(restored.plan, restored.plot) // throws if the saved plan is damaged
      return restored
    }
  } catch {
    // Storage is blocked or the saved sketch is unreadable: start fresh.
  }
  return fresh
}

let state = load()
let changes = 0
const listeners = new Set<() => void>()

function set(next: Partial<SketchState>) {
  state = { ...state, ...next }
  try {
    const { plan, plot, unit, onBrief } = state
    sessionStorage.setItem(KEY, JSON.stringify({ plan, plot, unit, onBrief }))
  } catch {
    // Storage is blocked: the sketch still works until the page reloads.
  }
  listeners.forEach(listener => listener())
}

export const useSketch = () => useSyncExternalStore(
  listener => { listeners.add(listener); return () => listeners.delete(listener) },
  () => state,
)

function record(before: Snapshot, next: Partial<SketchState>, text: string, by: Change['by']) {
  set({ ...next, past: [...state.past, before].slice(-60), future: [], change: { text, by, key: ++changes } })
}
const now = (): Snapshot => ({ plan: state.plan, plot: state.plot })

/* ---------- What the visitor and the assistant can do ---------- */

export const sketch = {
  get: () => state,
  select: (selected: string | null) => set({ selected }),
  setUnit: (unit: Unit) => set({ unit }),
  putOnBrief: (onBrief: boolean) => set({ onBrief }),

  setPlot(plot: PlotId, by: Change['by'] = 'visitor') {
    if (plot !== state.plot) record(now(), { plot }, `Plot changed to ${plots[plot].label}`, by)
  },

  start(bedrooms: number, by: Change['by'] = 'visitor') {
    record(now(), { plan: starterPlan(bedrooms), selected: null }, `New ${bedrooms}-bedroom layout`, by)
  },

  // A drag shows every step but adds one undo step, when the wall is let go.
  drag(wall: WallId, to: number) { set({ plan: moveWall(state.plan, wall, to) }) },
  endDrag(before: Plan) {
    if (before !== state.plan) record({ plan: before, plot: state.plot }, {}, 'Wall moved', 'visitor')
  },
  nudge(wall: WallId, by: number) {
    const plan = moveWall(state.plan, wall, wallPosition(state.plan, wall) + by)
    record(now(), { plan }, 'Wall moved', 'visitor')
  },

  resize(id: string, size: { width?: number; depth?: number }, by: Change['by'] = 'visitor') {
    let plan = state.plan
    if (size.width !== undefined) plan = resizeRoom(plan, id, 'x', size.width)
    if (size.depth !== undefined) plan = resizeRoom(plan, id, 'y', size.depth)
    const inside = insideSize(plan, measure(plan).rects[id])
    const text = `${plan.rooms[id].name} is now ${inside.width.toFixed(1)}\u00a0×\u00a0${inside.depth.toFixed(1)}\u00a0m`
    record(now(), { plan, selected: id }, text, by)
  },

  undo(by: Change['by'] = 'visitor') {
    const last = state.past.at(-1)
    if (!last) return false
    set({
      ...last, past: state.past.slice(0, -1), future: [now(), ...state.future],
      selected: state.selected && last.plan.rooms[state.selected] ? state.selected : null,
      change: { text: 'Last change undone', by, key: ++changes },
    })
    return true
  },
  redo() {
    const [next, ...rest] = state.future
    if (next) set({ ...next, past: [...state.past, now()], future: rest, selected: null, change: null })
  },
}

/* ---------- Plain data for the assistant ---------- */

const round = (value: number, places = 1) => Number(value.toFixed(places))

export function describeSketch() {
  const { plan, plot, past } = state
  const numbers = facts(plan, plot)
  const { rects } = measure(plan)
  return {
    summary: planSentence(plan, plot),
    floors: 1,
    bedrooms: plan.bedrooms,
    house: { width_m: round(numbers.width), depth_m: round(numbers.depth), floor_area_m2: round(numbers.floorArea) },
    plot: { size: plots[plot].label, covered_percent: Math.round(numbers.covered * 100), space_each_side_m: round(numbers.sideSpace), space_front_and_back_m: round(numbers.endSpace) },
    rooms: Object.entries(rects).map(([id, rect]) => {
      const size = insideSize(plan, rect)
      return { id, name: plan.rooms[id].name, width_m: round(size.width), depth_m: round(size.depth), area_m2: round(size.area) }
    }),
    rough_block_count: {
      nine_inch: numbers.outerBlocks, six_inch: numbers.innerBlocks,
      basis: '3 m high walls, 10 blocks per square metre, openings taken out, no waste, foundation or fence',
    },
    things_to_check: numbers.checks,
    can_undo: past.length > 0,
    note: 'A sketch for discussion. It is not a building plan and has not been checked by a professional.',
  }
}

type Refusal = { ok: false; reason: string; field?: string }
type Done = { ok: true; changed: string; sketch: ReturnType<typeof describeSketch> }
const refuse = (reason: string, field?: string): Refusal => ({ ok: false, reason, field })
const done = (): Done => ({ ok: true, changed: state.change?.text ?? '', sketch: describeSketch() })

export const assistantSketch = {
  getHouseSketch: () => ({ ok: true as const, ...describeSketch() }),

  startHouseSketch({ bedrooms, plot }: { bedrooms: number; plot?: string }): Refusal | Done {
    if (!bedroomChoices.includes(bedrooms)) return refuse(`Choose ${bedroomChoices[0]} to ${bedroomChoices.at(-1)} bedrooms.`, 'bedrooms')
    if (plot && !(plot in plots)) return refuse(`Choose a plot from ${Object.keys(plots).join(', ')}.`, 'plot')
    record(now(), { plan: starterPlan(bedrooms), plot: (plot as PlotId) ?? state.plot, selected: null }, `New ${bedrooms}-bedroom layout`, 'assistant')
    return done()
  },

  setRoomSize({ room, width_m, depth_m }: { room: string; width_m?: number; depth_m?: number }): Refusal | (Done & { asked_for: object; reached_exactly: boolean }) {
    if (!state.plan.rooms[room]) return refuse(`This sketch has no "${room}". Rooms: ${Object.keys(state.plan.rooms).join(', ')}.`, 'room')
    if (width_m === undefined && depth_m === undefined) return refuse('Give a width, a depth or both.', 'width_m')
    sketch.resize(room, { width: width_m, depth: depth_m }, 'assistant')
    const size = insideSize(state.plan, draw(state.plan).rects[room])
    const reached = (asked: number | undefined, got: number) => asked === undefined || Math.abs(asked - got) < 0.06
    return { ...done(), asked_for: { width_m, depth_m }, reached_exactly: reached(width_m, size.width) && reached(depth_m, size.depth) }
  },

  undoHouseChange: (): Refusal | Done => (sketch.undo('assistant') ? done() : refuse('There is nothing to undo.')),
}
