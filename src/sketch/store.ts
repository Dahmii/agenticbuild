// Holds the sketch outside React, so the visitor's drags, the buttons and the assistant's
// actions all change the same plan through the same functions.
import { useSyncExternalStore } from 'react'
import {
  bedroomChoices, countBedrooms, everyRoom, facts, flip, floorsOf, insideSize, measure, moveWall, planSentence, plots, resizeRoom, starterPlan, wallPosition,
} from './plan'
import type { Floors, Plan, PlotId, Room, Unit, WallId } from './plan'
import { addUpstairs, findSpots, neighbours, removeRoom, removeUpstairs, roomTypeIds, roomTypes, roomTypesOn, useRoomAs } from './rooms'
import type { RoomTypeId, Spot } from './rooms'
import { applyLook, colours, floors, lookIds, looks, wishesFor } from './taste'
import type { ColourId, FloorId, LookId, WishId } from './taste'

type Snapshot = { plan: Plan; plot: PlotId }
export type Change = { text: string; by: 'visitor' | 'assistant'; key: number }
// The places a new room could go, kept until the visitor changes something else.
export type Placement = { id: string; before: Snapshot; spots: Spot[]; at: number }
export type SketchState = Snapshot & {
  unit: Unit
  onBrief: boolean
  selected: string | null
  past: Snapshot[]
  future: Snapshot[]
  change: Change | null
  placement: Placement | null
  built: number // goes up each time a whole house is made, so the page can show it being drawn
}

// Bump the number when starter layouts or wall ids change, so old saved sketches are ignored.
const KEY = 'agenticbuild:sketch:3'

function load(): SketchState {
  const fresh: SketchState = {
    plan: starterPlan(3), plot: '50x100', unit: 'm', onBrief: false, selected: null, past: [], future: [], change: null, placement: null, built: 0,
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
  set({ placement: null, ...next, past: [...state.past, before].slice(-60), future: [], change: { text, by, key: ++changes } })
}

// A new layout keeps the look and wishes for the whole house.
export function newLayout(bedrooms: number, floors: Floors): Plan {
  const { look, outside, note } = state.plan
  const plan = starterPlan(bedrooms, floors)
  return { ...(look ? applyLook(plan, look) : plan), outside, note }
}

export const floorCount = (plan: Plan): Floors => (plan.other ? 2 : 1)
export const floorName = (level: 0 | 1) => (level ? 'Upstairs' : 'Ground floor')
const layoutName = (bedrooms: number, floors: Floors) => `New ${bedrooms}-bedroom ${floors === 2 ? 'duplex' : 'bungalow'}`

const placed = (spot: Spot) => {
  const grew = Math.round(spot.grew)
  return `${spot.plan.rooms[spot.id].name} added beside ${spot.beside}. ${grew ? `The house grew by ${grew} m².` : 'The house stayed the same size.'}`
}

export type HouseRequest = {
  bedrooms: number; floors: Floors; plot?: PlotId; rooms?: RoomTypeId[]; look?: LookId; outside?: ColourId; wish?: string
}
export type RoomTaste = Partial<Pick<Room, 'name' | 'floor' | 'walls' | 'wishes' | 'note'>>
export type HouseTaste = Partial<Pick<Plan, 'outside' | 'note'>>

const now = (): Snapshot => ({ plan: state.plan, plot: state.plot })

/* ---------- What the visitor and the assistant can do ---------- */

export const sketch = {
  get: () => state,
  select: (selected: string | null) => set({ selected }),
  setUnit: (unit: Unit) => set({ unit }),
  reset() {
    set({ ...load(), plan: newLayout(3, 1), onBrief: false, selected: null, past: [], future: [], change: null, placement: null, built: state.built })
  },


  setPlot(plot: PlotId, by: Change['by'] = 'visitor') {
    if (plot !== state.plot) record(now(), { plot }, `Plot changed to ${plots[plot].label}`, by)
  },

  // Starts a new layout, with the nearest number of bedrooms that has one.
  start(bedrooms: number, floors: Floors = floorCount(state.plan), by: Change['by'] = 'visitor', plot = state.plot) {
    const choices: readonly number[] = bedroomChoices[floors]
    const count = Math.min(Math.max(bedrooms, choices[0]), choices[choices.length - 1])
    record(now(), { plan: newLayout(count, floors), plot, selected: null }, layoutName(count, floors), by)
  },

  // Builds a whole house from a description, as one undo step.
  create({ bedrooms, floors: storeys, plot = state.plot, rooms = [], look, outside, wish }: HouseRequest, by: Change['by'] = 'visitor') {
    const choices: readonly number[] = bedroomChoices[storeys]
    const start = Math.min(Math.max(bedrooms, choices[0]), choices[choices.length - 1])
    let plan = newLayout(start, storeys)
    if (look) plan = applyLook(plan, look)
    const here: string[] = []
    const noPlace: string[] = []
    const wanted = [...Array.from({ length: Math.max(0, bedrooms - start) }, (): RoomTypeId => 'bedroom'), ...rooms]
    for (const type of wanted) {
      const { name, kind } = roomTypes[type]
      const have = everyRoom(plan).some(([id, room]) => id.startsWith(type) || room.name === name || (kind === 'balcony' && room.kind === kind))
      if (type !== 'bedroom' && have) { here.push(name); continue }
      const upstairs = plan.other !== undefined && (type === 'bedroom' || type === 'lounge' || type === 'balcony')
      if (plan.other && plan.level !== Number(upstairs)) plan = flip(plan)
      const spot = roomTypesOn(plan.level).includes(type) ? findSpots(plan, type, plot)[0] : undefined
      if (spot) plan = spot.plan
      else noPlace.push(name)
    }
    if (plan.level) plan = flip(plan)
    plan = { ...plan, ...(outside ? { outside } : {}), note: wish?.trim().slice(0, 600) || undefined }
    record(now(), { plan, plot, selected: null, onBrief: true, built: state.built + 1 }, `New ${countBedrooms(plan)}-bedroom ${storeys === 2 ? 'duplex' : 'bungalow'}`, by)
    return { here, noPlace }
  },

  // Takes the example house the visitor changed on the opening page.
  adopt(plan: Plan) {
    record(now(), { plan, plot: '50x100', selected: null, onBrief: true, built: state.built + 1 }, 'The house you changed at the top of the page', 'visitor')
  },

  // Changes which floor is on screen. It isn't an edit, so it adds no undo step.
  showFloor(level: 0 | 1) {
    if (state.plan.other && state.plan.level !== level) set({ plan: flip(state.plan), selected: null, placement: null, change: null })
  },
  addUpstairs(by: Change['by'] = 'visitor'): string | null {
    const result = addUpstairs(state.plan, state.plot)
    if ('reason' in result) { set({ change: { text: result.reason, by, key: ++changes } }); return result.reason }
    const { look } = state.plan
    const upstairs = flip(result.plan)
    const grew = Math.round(result.plan.w * result.plan.d - state.plan.w * state.plan.d)
    // Paint only the new floor, so choices on the ground floor stay as they are.
    const plan = look ? { ...upstairs, rooms: applyLook({ ...upstairs, other: undefined }, look).rooms } : upstairs
    record(now(), { plan, selected: null }, `Upstairs added${grew ? `. The ground floor grew by ${grew} m² to fit the stairs` : ''}.`, by)
    return null
  },
  removeUpstairs(by: Change['by'] = 'visitor'): string | null {
    const result = removeUpstairs(state.plan)
    if ('reason' in result) return result.reason
    record(now(), { plan: result.plan, selected: null }, 'Upstairs removed', by)
    return null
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

  add(type: RoomTypeId, options: { beside?: string; name?: string } = {}, by: Change['by'] = 'visitor'): boolean {
    const before = now()
    const spots = findSpots(state.plan, type, state.plot, options)
    if (!spots.length) {
      set({ change: { text: `There’s no good place for ${roomTypes[type].name.toLowerCase()} here. Make a room bigger, or remove one first.`, by, key: ++changes } })
      return false
    }
    record(before, { plan: spots[0].plan, selected: spots[0].id, placement: { id: spots[0].id, before, spots, at: 0 } }, placed(spots[0]), by)
    return true
  },

  // Swaps in the next place without adding an undo step, so one undo removes the room.
  tryAnotherSpot(by: Change['by'] = 'visitor'): boolean {
    const { placement } = state
    if (!placement || placement.spots.length < 2) return false
    const at = (placement.at + 1) % placement.spots.length
    const spot = placement.spots[at]
    set({ plan: spot.plan, selected: spot.id, placement: { ...placement, at }, change: { text: placed(spot), by, key: ++changes } })
    return true
  },

  // These return a reason when the change would leave a house that doesn't work.
  remove(id: string, by: Change['by'] = 'visitor'): string | null {
    const result = removeRoom(state.plan, id)
    if ('reason' in result) { set({ change: { text: result.reason, by, key: ++changes } }); return result.reason }
    record(now(), { plan: result.plan, selected: null }, `${state.plan.rooms[id].name} removed`, by)
    return null
  },
  useAs(id: string, type: RoomTypeId, name?: string, by: Change['by'] = 'visitor'): string | null {
    const result = useRoomAs(state.plan, id, type, name)
    if ('reason' in result) { set({ change: { text: result.reason, by, key: ++changes } }); return result.reason }
    record(now(), { plan: result.plan, selected: id }, `${state.plan.rooms[id].name} is now ${result.plan.rooms[id].name}`, by)
    return null
  },

  tasteRoom(id: string, taste: RoomTaste, by: Change['by'] = 'visitor') {
    const { plan } = state
    const room = { ...plan.rooms[id], ...taste }
    record(now(), { plan: { ...plan, rooms: { ...plan.rooms, [id]: room } }, selected: id }, `${room.name} updated`, by)
  },
  tasteHouse(taste: HouseTaste, by: Change['by'] = 'visitor') {
    record(now(), { plan: { ...state.plan, ...taste } }, 'Your wishes are saved', by)
  },
  setLook(look: LookId, by: Change['by'] = 'visitor') {
    record(now(), { plan: applyLook(state.plan, look) }, `Look changed to ${looks[look].name.toLowerCase()}`, by)
  },

  undo(by: Change['by'] = 'visitor') {
    const last = state.past.at(-1)
    if (!last) return false
    set({
      ...last, past: state.past.slice(0, -1), future: [now(), ...state.future],
      selected: state.selected && last.plan.rooms[state.selected] ? state.selected : null,
      change: { text: 'Last change undone', by, key: ++changes }, placement: null,
    })
    return true
  },
  redo() {
    const [next, ...rest] = state.future
    if (next) set({ ...next, past: [...state.past, now()], future: rest, selected: null, change: null, placement: null })
  },
}

/* ---------- Plain data for the assistant ---------- */

const round = (value: number, places = 1) => Number(value.toFixed(places))

const describeRoom = (plan: Plan, id: string) => {
  const size = insideSize(plan, measure(plan).rects[id])
  const { name, wishes: wants, note, floor, walls } = plan.rooms[id]
  return {
    id, name, width_m: round(size.width), depth_m: round(size.depth), area_m2: round(size.area),
    ...(wants?.length ? { wishes: wants } : {}), ...(note ? { visitor_note: note } : {}), ...(floor ? { floor } : {}), ...(walls ? { walls } : {}),
  }
}

const listRooms = (floor: Plan) => Object.keys(floor.rooms).map(id => describeRoom(floor, id))

export function describeSketch() {
  const { plan, plot, past } = state
  const numbers = facts(plan, plot)
  return {
    summary: planSentence(plan, plot),
    floors: floorCount(plan),
    floor_on_screen: floorName(plan.level),
    bedrooms: countBedrooms(plan),
    house: { width_m: round(numbers.width), depth_m: round(numbers.depth), floor_area_m2: round(numbers.floorArea) },
    plot: { size: plots[plot].label, covered_percent: Math.round(numbers.covered * 100), space_each_side_m: round(numbers.sideSpace), space_front_and_back_m: round(numbers.endSpace) },
    ...(plan.other
      ? { ground_floor: listRooms(floorsOf(plan)[0]), upstairs: listRooms(floorsOf(plan)[1]) }
      : { rooms: listRooms(plan) }),
    look: plan.look ? looks[plan.look].name : 'not chosen',
    outside_walls: plan.outside ? colours[plan.outside].name : 'not chosen',
    visitor_wishes: plan.note ?? '',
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
type Done = { ok: true; changed: string } & Record<string, unknown>
const refuse = (reason: string, field?: string): Refusal => ({ ok: false, reason, field })

// Reports only what changed. Free AI plans limit how much text they can read each minute.
function done(before: Plan, extra: object = {}): Done {
  const { plan, plot, change } = state
  const numbers = facts(plan, plot)
  const rooms = Object.keys(plan.rooms).filter(id =>
    !before.rooms[id] || JSON.stringify(describeRoom(before, id)) !== JSON.stringify(describeRoom(plan, id)))
  return {
    ok: true, changed: change?.text ?? '', ...(plan.other ? { floor: floorName(plan.level) } : {}), rooms_that_changed: rooms.map(id => describeRoom(plan, id)),
    house_area_m2: round(numbers.floorArea), house_area_before_m2: round(facts(before, plot).floorArea), things_to_check: numbers.checks, ...extra,
  }
}

const noRoom = (room: string) => refuse(`This sketch has no "${room}". ${floorsOf(state.plan).map(floor => `${floorName(floor.level)}: ${Object.entries(floor.rooms).map(([id, r]) => `${id} (${r.name})`).join(', ')}`).join('. ')}.`, 'room')
// Finds the room on either floor, and shows that floor so the visitor sees the change.
function has(room: string): boolean {
  if (Object.hasOwn(state.plan.rooms, room)) return true
  if (!state.plan.other || !Object.hasOwn(state.plan.other.rooms, room)) return false
  sketch.showFloor(state.plan.level ? 0 : 1)
  return true
}
const isType = (type: string): type is RoomTypeId => (roomTypeIds as string[]).includes(type)
const joinNotes = (old: string | undefined, added: string) => [old, added.trim()].filter(Boolean).join(old?.endsWith('.') ? ' ' : '. ').slice(0, 600)

export const assistantSketch = {
  getHouseSketch: () => ({ ok: true as const, ...describeSketch() }),

  createHouse({ bedrooms, floors: storeys = 1, plot, rooms = [], look, outside, wish }: {
    bedrooms: number; floors?: number; plot?: string; rooms?: string[]; look?: string; outside?: string; wish?: string
  }): Refusal | Done {
    if (storeys !== 1 && storeys !== 2) return refuse('A sketch can have 1 or 2 floors.', 'floors')
    if (!Number.isInteger(bedrooms) || bedrooms < 1 || bedrooms > 8) return refuse('Choose 1 to 8 bedrooms.', 'bedrooms')
    if (plot && !(plot in plots)) return refuse(`Choose a plot from ${Object.keys(plots).join(', ')}.`, 'plot')
    if (look && !(lookIds as string[]).includes(look)) return refuse(`Choose a look from ${lookIds.join(', ')}.`, 'look')
    if (outside && !(outside in colours)) return refuse(`Choose a colour from ${Object.keys(colours).join(', ')}.`, 'outside')
    const unknown = rooms.filter(type => !isType(type))
    if (unknown.length) return refuse(`Choose rooms from ${roomTypeIds.join(', ')}.`, 'rooms')
    const { here, noPlace } = sketch.create({
      bedrooms, floors: storeys, plot: plot as PlotId | undefined, rooms: rooms as RoomTypeId[], look: look as LookId | undefined, outside: outside as ColourId | undefined, wish,
    }, 'assistant')
    const made = countBedrooms(state.plan)
    return {
      ok: true, changed: state.change?.text ?? '', summary: planSentence(state.plan, state.plot),
      rooms: floorsOf(state.plan).map(floor => `${floorName(floor.level)}: ${Object.values(floor.rooms).map(item => item.name).join(', ')}`),
      ...(here.length ? { already_included: here } : {}), ...(noPlace.length ? { no_good_place_for: noPlace } : {}),
      ...(made !== bedrooms ? { bedrooms_made: made, why: storeys === 2 ? 'Two-floor layouts start with 3 bedrooms.' : 'Some bedrooms did not fit.' } : {}),
      ...(wish?.trim() ? { not_drawn: `${wish.trim()}. Saved as a wish for the architect. Tell the visitor it is not in the sketch.` } : {}),
      things_to_check: facts(state.plan, state.plot).checks,
    }
  },

  setUpstairs({ upstairs }: { upstairs: boolean }): Refusal | Done {
    const reason = upstairs ? sketch.addUpstairs('assistant') : sketch.removeUpstairs('assistant')
    if (reason) return refuse(reason)
    return {
      ok: true, changed: state.change?.text ?? '', summary: planSentence(state.plan, state.plot),
      ...(upstairs ? { upstairs_rooms: Object.values(state.plan.rooms).map(item => item.name) } : {}),
    }
  },

  addRoom({ type, name, beside, floor }: { type: string; name?: string; beside?: string; floor?: string }): Refusal | Done {
    if (!isType(type)) return refuse(`Choose a type from ${roomTypeIds.join(', ')}. Use the closest one and give a name.`, 'type')
    if (beside && !has(beside)) return noRoom(beside)
    if ((floor === 'upstairs' || type === 'balcony') && !state.plan.other) return refuse('This house has no upstairs yet. Add one with set_upstairs first.', 'floor')
    if (!beside && floor) sketch.showFloor(floor === 'upstairs' ? 1 : 0)
    if (!roomTypesOn(state.plan.level).includes(type)) sketch.showFloor(state.plan.level ? 0 : 1)
    const before = state.plan
    if (!sketch.add(type, { name, beside }, 'assistant')) return refuse(state.change?.text ?? 'There is no good place for it.')
    const { placement, plan } = state
    return done(before, {
      new_room: placement?.id, next_to: placement ? neighbours(plan, placement.id).map(id => plan.rooms[id].name) : [],
      other_spots: (placement?.spots.length ?? 1) - 1,
    })
  },

  tryAnotherSpot(): Refusal | Done {
    const before = state.placement?.before.plan
    if (!before || !sketch.tryAnotherSpot('assistant')) return refuse('There is no other spot to try. This works just after a room is added.')
    return done(before, { new_room: state.placement?.id })
  },

  changeRoom({ room, width_m, depth_m, use, name, wishes: wants, note, floor, walls }: { room: string; width_m?: number; depth_m?: number; use?: string; name?: string; wishes?: string[]; note?: string; floor?: string; walls?: string }): Refusal | Done {
    if (!has(room)) return noRoom(room)
    if (use !== undefined && !isType(use)) return refuse(`Choose a use from ${roomTypeIds.join(', ')}.`, 'use')
    if (floor && !(floor in floors)) return refuse(`Choose a floor from ${Object.keys(floors).join(', ')}.`, 'floor')
    if (walls && !(walls in colours)) return refuse(`Choose a wall colour from ${Object.keys(colours).join(', ')}.`, 'walls')
    const before = state.plan
    if (use) {
      const reason = sketch.useAs(room, use, name, 'assistant')
      if (reason) return refuse(reason, 'use')
    }
    const current = state.plan.rooms[room]
    const allowed = wishesFor(current.kind)
    const unknown = wants?.filter(wish => !(allowed as string[]).includes(wish)) ?? []
    if (unknown.length && !use) return refuse(`Wishes for this room can be ${allowed.join(', ')}. Put anything else in note.`, 'wishes')
    const taste: RoomTaste = {
      ...(name?.trim() && !use ? { name: name.trim() } : {}),
      ...(wants ? { wishes: [...new Set([...(current.wishes ?? []), ...wants.filter(wish => (allowed as string[]).includes(wish)) as WishId[]])] } : {}),
      ...(note?.trim() ? { note: joinNotes(current.note, note) } : {}),
      ...(floor ? { floor: floor as FloorId } : {}), ...(walls ? { walls: walls as ColourId } : {}),
    }
    const sized = width_m !== undefined || depth_m !== undefined
    if (!use && !sized && !Object.keys(taste).length) return refuse('Say what to change about the room.')
    if (Object.keys(taste).length) sketch.tasteRoom(room, taste, 'assistant')
    if (!sized) return done(before)
    sketch.resize(room, { width: width_m, depth: depth_m }, 'assistant')
    const size = insideSize(state.plan, measure(state.plan).rects[room])
    const reached = (asked: number | undefined, got: number) => asked === undefined || Math.abs(asked - got) < 0.06
    return done(before, { reached_exactly: reached(width_m, size.width) && reached(depth_m, size.depth) })
  },

  removeRoom({ room }: { room: string }): Refusal | Done {
    if (!has(room)) return noRoom(room)
    const before = state.plan
    const reason = sketch.remove(room, 'assistant')
    return reason ? refuse(reason, 'room') : done(before)
  },

  setHouseStyle({ look, outside, wish }: { look?: string; outside?: string; wish?: string }): Refusal | Done {
    if (look && !(lookIds as string[]).includes(look)) return refuse(`Choose a look from ${lookIds.join(', ')}.`, 'look')
    if (outside && !(outside in colours)) return refuse(`Choose a colour from ${Object.keys(colours).join(', ')}.`, 'outside')
    if (!look && !outside && !wish?.trim()) return refuse('Give a look, an outside colour or a wish.')
    if (look) sketch.setLook(look as LookId, 'assistant')
    if (outside || wish?.trim()) {
      sketch.tasteHouse({ ...(outside ? { outside: outside as ColourId } : {}), ...(wish?.trim() ? { note: joinNotes(state.plan.note, wish) } : {}) }, 'assistant')
    }
    return { ok: true, changed: 'House style saved', look: state.plan.look ?? 'not chosen', outside_walls: state.plan.outside ?? 'not chosen', visitor_wishes: state.plan.note ?? '', ...(wish?.trim() ? { not_drawn: `${wish.trim()}. Saved as a wish for the architect. Tell the visitor it is not in the sketch.` } : {}) }
  },

  undoHouseChange(): Refusal | Done {
    if (!sketch.undo('assistant')) return refuse('There is nothing to undo.')
    return { ok: true, changed: 'Last change undone', summary: planSentence(state.plan, state.plot) }
  },
}
