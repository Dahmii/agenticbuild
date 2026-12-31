// Adding, removing and reusing rooms. Visitors say which room they want, and this finds
// sensible places for it by trying many and scoring each one.
import {
  INNER, SMALLEST, countBedrooms, draw, everyRoom, floorsOf, matchStairs, upstairsFor, insideSize, isSplit, listWords, measure, near, plots, resizeRoom, sharedWall, stretch, tidy, touchesOutside, OUTER,
} from './plan'
import type { Dir, Kind, Node, Plan, PlotId, Room } from './plan'
import { lookOfRoom } from './taste'

type RoomType = { name: string; kind: Kind; short: number; long: number; near: Kind[] }

export const roomTypes = {
  laundry: { name: 'Laundry', kind: 'utility', short: 1.9, long: 2.4, near: ['kitchen', 'hall', 'dining'] },
  study: { name: 'Study', kind: 'study', short: 2.6, long: 3.2, near: ['hall', 'living', 'dining'] },
  prayer: { name: 'Prayer room', kind: 'study', short: 2.4, long: 2.6, near: ['hall', 'living', 'dining'] },
  pantry: { name: 'Pantry', kind: 'store', short: 1.5, long: 2, near: ['kitchen', 'dining'] },
  store: { name: 'Store', kind: 'store', short: 1.5, long: 2, near: ['hall', 'kitchen', 'dining'] },
  toilet: { name: 'Visitors’ toilet', kind: 'bath', short: 1.4, long: 2, near: ['living', 'hall', 'dining'] },
  bathroom: { name: 'Bathroom', kind: 'bath', short: 1.8, long: 2.4, near: ['hall', 'dining'] },
  bedroom: { name: 'Bedroom', kind: 'bedroom', short: 3.3, long: 3.8, near: ['hall', 'living', 'dining'] },
  lounge: { name: 'Family lounge', kind: 'living', short: 3.6, long: 4.2, near: ['hall', 'living', 'dining'] },
  dining: { name: 'Dining', kind: 'dining', short: 2.8, long: 3.4, near: ['living', 'hall', 'kitchen'] },
  kitchen: { name: 'Kitchen', kind: 'kitchen', short: 2.6, long: 3.4, near: ['dining', 'hall', 'living'] },
  balcony: { name: 'Balcony', kind: 'balcony', short: 1.5, long: 3.6, near: ['living', 'bedroom', 'hall'] },
} satisfies Record<string, RoomType>
const stairs: RoomType = { name: 'Stairs', kind: 'stairs', short: 2.4, long: 3.6, near: ['hall', 'living', 'dining'] }
export type RoomTypeId = keyof typeof roomTypes
export const roomTypeIds = Object.keys(roomTypes) as RoomTypeId[]
// Balconies only make sense upstairs, and the kitchen and dining stay on the ground floor.
export const roomTypesOn = (level: 0 | 1) => roomTypeIds.filter(id => level ? !['kitchen', 'dining', 'toilet', 'pantry'].includes(id) : id !== 'balcony')

export type Spot = { plan: Plan; id: string; beside: string; grew: number }

const newWallId = (plan: Plan) => `w${Math.max(-1, ...measure(plan).splits.map(({ split }) => Number(split.id.slice(1)))) + 1}`

function splitRoom(node: Node, host: string, id: string, wall: string, dir: Dir, pos: number, first: boolean): Node {
  if (isSplit(node)) return { ...node, a: splitRoom(node.a, host, id, wall, dir, pos, first), b: splitRoom(node.b, host, id, wall, dir, pos, first) }
  if (node.room !== host) return node
  return { id: wall, dir, pos, a: { room: first ? id : host }, b: { room: first ? host : id } }
}

function newRoom(plan: Plan, type: RoomTypeId, name?: string): { id: string; room: Room } {
  const { kind, name: usual } = roomTypes[type]
  const all = everyRoom(plan)
  let id = `new-${type}`
  for (let n = 2; all.some(([key]) => key === id); n++) id = `new-${type}-${n}`
  const taken = new Set(all.map(([, room]) => room.name))
  const label = kind === 'bedroom' ? `Bedroom ${countBedrooms(plan) + 1}` : usual
  let title = name?.trim() || label
  for (let n = 2; taken.has(title); n++) title = `${name?.trim() || usual} ${n}`
  return { id, room: { name: title, kind, doors: [], ...(plan.look ? lookOfRoom(plan.look, kind) : {}) } }
}

export function neighbours(plan: Plan, id: string): string[] {
  const { rects } = measure(plan)
  return Object.keys(rects).filter(other => other !== id && sharedWall(rects[id], rects[other]))
}

const ENOUGH: Partial<Record<Kind, number>> = { bedroom: 10, living: 17, kitchen: 7, dining: 7.5, study: 6 }

// Lower is better. The big numbers rule out houses nobody would want, such as a bedroom
// with no window or a room you can't get into.
function score(before: Plan, after: Plan, id: string, host: string, type: RoomType, plot: PlotId): number {
  const drawing = draw(after)
  const old = measure(before).rects
  const rect = drawing.rects[id]
  const size = insideSize(after, rect)
  let total = drawing.noDoor.length * 400

  for (const key of Object.keys(old)) {
    const kind = before.rooms[key].kind
    if (touchesOutside(before, old, key) && !touchesOutside(after, drawing.rects, key) && kind !== 'store' && kind !== 'hall') total += kind === 'bath' ? 25 : 150
  }
  if (!touchesOutside(after, drawing.rects, id)) total += { bedroom: 300, living: 60, kitchen: 200, bath: 22, study: 40, utility: 14, dining: 6, store: 0, hall: 0, stairs: 10, balcony: 500 }[type.kind]

  const ratio = Math.max(size.width, size.depth) / Math.min(size.width, size.depth)
  total += Math.max(0, ratio - 1.7) * 22
  total += Math.abs(Math.log(size.area / (type.short * type.long))) * 26
  total += (after.w * after.d - before.w * before.d) * 1.5 * (after.other ? 2 : 1)

  const left = insideSize(after, drawing.rects[host])
  const was = insideSize(before, old[host])
  const hostKind = before.rooms[host].kind
  total += Math.max(0, 1 - left.area / was.area) * 30
  total += Math.max(0, Math.max(left.width, left.depth) / Math.min(left.width, left.depth) - 2) * (hostKind === 'hall' ? 0 : 15)
  if (left.area < (ENOUGH[hostKind] ?? 0) && left.area < was.area - 0.1) total += 30
  if (hostKind === 'hall') total += 45
  if (hostKind === 'bath') total += 35

  const width = after.w + OUTER
  if (width > plots[plot].w || after.d + OUTER > plots[plot].d) total += 200
  else if ((plots[plot].w - width) / 2 < 1.2) total += 18
  return total
}

type Options = { beside?: string; name?: string }

export function findSpots(plan: Plan, type: RoomTypeId, plot: PlotId, options: Options = {}): Spot[] {
  const { id, room } = newRoom(plan, type, options.name)
  return search(plan, roomTypes[type], id, room, plot, options, 6)
}

function search(plan: Plan, wanted: RoomType, id: string, room: Room, plot: PlotId, options: Options, limit: number, fits?: (plan: Plan) => boolean): Spot[] {
  const { rects } = measure(plan)
  const wall = newWallId(plan)
  const found: (Spot & { score: number })[] = []

  for (const [host, r] of Object.entries(rects)) {
    if (host === 'stairs') continue
    for (const dir of ['x', 'y'] as const) {
      const [low, high] = dir === 'x' ? [r.x0, r.x1] : [r.y0, r.y1]
      const cross = dir === 'x' ? r.y1 - r.y0 : r.x1 - r.x0
      if (cross < SMALLEST[wanted.kind]) continue
      const size = tidy(Math.min(Math.max((wanted.short * wanted.long) / (cross - INNER), wanted.short), wanted.long) + INNER)
      for (const share of [0, 0.4, 0.7, 1]) {
        // Take the space from this room, make the house longer here, or do some of each.
        const extra = tidy(size * share)
        if (high + extra - low - size < SMALLEST[plan.rooms[host].kind]) continue
        const base = extra ? stretch(plan, dir, high, extra) : plan
        const end = tidy(high + extra)
        if (extra && !near(base.w + base.d, tidy(plan.w + plan.d + extra))) continue // the house can't grow that far
        for (const first of [true, false]) {
          const root = splitRoom(base.root, host, id, wall, dir, tidy(first ? low + size : end - size), first)
          const bare: Plan = { ...base, root, rooms: { ...base.rooms, [id]: room } }
          const next = neighbours(bare, id)
          if (options.beside && options.beside !== id && !next.includes(options.beside)) continue
          const door = wanted.near.flatMap(kind => next.filter(key => bare.rooms[key].kind === kind))[0]
          const after = door ? { ...bare, rooms: { ...bare.rooms, [id]: { ...room, doors: [door] } } } : bare
          const rank = door ? wanted.near.indexOf(plan.rooms[door].kind) * 9 : 45
          const total = score(plan, after, id, host, wanted, plot) + rank
          if (total < (fits ? 400 : 170) && (!fits || fits(after))) found.push({ plan: after, id, beside: listWords(next.slice(0, 2).map(key => after.rooms[key].name)), grew: (after.w * after.d - plan.w * plan.d) * floorsOf(plan).length, score: total })
        }
      }
    }
  }

  // Keep the best few that are really different places.
  const spots: (Spot & { score: number })[] = []
  for (const spot of found.sort((a, b) => a.score - b.score)) {
    const next = neighbours(spot.plan, spot.id).sort().join()
    if (!spots.some(other => neighbours(other.plan, other.id).sort().join() === next)) spots.push(spot)
    if (spots.length === limit) break
  }
  return spots
}

type Result = { plan: Plan } | { reason: string }

function without(node: Node, id: string): Node | null {
  if (!isSplit(node)) return node.room === id ? null : node
  const a = without(node.a, id)
  const b = without(node.b, id)
  return a && b ? { ...node, a, b } : a ?? b
}

export function removeRoom(plan: Plan, id: string): Result {
  const { name } = plan.rooms[id]
  if (id === 'living') return { reason: 'The front door opens into the sitting room, so it has to stay.' }
  if (id === 'stairs') return { reason: 'The stairs lead to the upstairs. Remove the upstairs to take them out.' }
  const { [id]: _removed, ...rooms } = plan.rooms
  const root = without(plan.root, id)
  if (!root) return { reason: `${name} is the only room left.` }
  const after = matchStairs({ ...plan, root, rooms })
  if (!after) return { reason: `Removing ${name} would move the stairs away from the floor above or below, so it has to stay.` }
  const lost = draw(after).noDoor.filter(key => !draw(plan).noDoor.includes(key))
  if (lost.length) return { reason: `${listWords(lost.map(key => rooms[key].name))} can only be reached through ${name}, so it has to stay.` }
  return { plan: after }
}

export function useRoomAs(plan: Plan, id: string, type: RoomTypeId, name?: string): Result {
  if (id === 'living') return { reason: 'The front door opens into the sitting room, so it stays a sitting room.' }
  if (id === 'stairs') return { reason: 'The stairs have to stay as stairs.' }
  const { [id]: _this, ...others } = plan.rooms
  const { room } = newRoom({ ...plan, rooms: others }, type, name)
  const old = plan.rooms[id]
  let after: Plan = { ...plan, rooms: { ...plan.rooms, [id]: { ...old, name: room.name, kind: room.kind, floor: room.floor ?? old.floor, walls: room.walls ?? old.walls } } }
  for (const dir of ['x', 'y'] as const) {
    const r = measure(after).rects[id]
    if ((dir === 'x' ? r.x1 - r.x0 : r.y1 - r.y0) < SMALLEST[room.kind]) after = resizeRoom(after, id, dir, SMALLEST[room.kind])
  }
  const { x0, x1, y0, y1 } = measure(after).rects[id]
  if (Math.min(x1 - x0, y1 - y0) < SMALLEST[room.kind] - 0.01) return { reason: `${old.name} is too small for that. Make it bigger first, or add a new room.` }
  const lost = draw(after).noDoor.filter(key => !draw(plan).noDoor.includes(key))
  if (lost.length) return { reason: `${listWords(lost.map(key => after.rooms[key].name))} can only be reached through ${old.name}, so it has to stay as it is.` }
  return { plan: after }
}

// Keeps the ground floor as it is, finds a place for stairs, and lays out rooms above.
export function addUpstairs(plan: Plan, plot: PlotId, bedrooms = 3): Result {
  if (plan.other) return { reason: 'This house already has an upstairs.' }
  const room: Room = { name: 'Stairs', kind: 'stairs', doors: [], ...(plan.look ? lookOfRoom(plan.look, 'stairs') : {}) }
  const bySide = (after: Plan) => { const r = measure(after).rects.stairs; return near(r.x0, 0) || near(r.x1, after.w) }
  let best: { plan: Plan; cost: number } | null = null
  search(plan, stairs, 'stairs', room, plot, {}, 40, bySide).forEach((spot, i) => {
    for (const option of [spot.plan, ...storeBesideStairs(spot.plan)]) {
      const other = upstairsFor(option, bedrooms)
      if (!other || draw(option).noDoor.length) continue
      const { width, depth, area } = insideSize(option, measure(option).rects.stairs)
      if (Math.max(width, depth) < 3) continue
      const cost = (option.w * option.d - plan.w * plan.d) * 1.5 + Math.max(0, area - 9) * 3 + i
      if (!best || cost < best.cost) best = { plan: { ...option, other }, cost }
    }
  })
  if (!best) return { reason: 'There’s no good place for stairs in this layout. Try making the house wider, or start from a two-floor layout.' }
  return { plan: (best as { plan: Plan }).plan }
}

// Stairs that got more space than they need give the rest to a store.
function storeBesideStairs(plan: Plan): Plan[] {
  const r = measure(plan).rects.stairs
  const dir: Dir = r.x1 - r.x0 >= r.y1 - r.y0 ? 'x' : 'y'
  const [low, high] = dir === 'x' ? [r.x0, r.x1] : [r.y0, r.y1]
  const long = stairs.long + INNER
  if (high - low - long < SMALLEST.store) return []
  const { id, room } = newRoom(plan, 'store')
  return [true, false].map(first => ({
    ...plan, rooms: { ...plan.rooms, [id]: room },
    root: splitRoom(plan.root, 'stairs', id, newWallId(plan), dir, tidy(first ? high - long : low + long), first),
  }))
}

export function removeUpstairs(plan: Plan): Result {
  if (!plan.other) return { reason: 'This house has no upstairs.' }
  const ground: Plan = { ...floorsOf(plan)[0], other: undefined }
  const root = without(ground.root, 'stairs')
  const { stairs: old, ...rooms } = ground.rooms
  if (root) {
    const after = { ...ground, root, rooms }
    if (!draw(after).noDoor.length) return { plan: after }
  }
  // Other rooms need that space, so it becomes a store.
  const store = newRoom(ground, 'store')
  const rename = (node: Node): Node => isSplit(node) ? { ...node, a: rename(node.a), b: rename(node.b) } : node.room === 'stairs' ? { room: store.id } : node
  return { plan: { ...ground, root: rename(ground.root), rooms: { ...rooms, [store.id]: { ...store.room, doors: old.doors } } } }
}
