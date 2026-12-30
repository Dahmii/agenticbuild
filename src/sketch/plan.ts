// The house sketch: one floor, cut into rooms by walls.
//
// A plan is a tree. Each split is one wall that divides a rectangle in two, and each leaf
// is a room. Rooms therefore always fill the house with no gaps or overlaps, however the
// walls move. Positions are in metres from the back-left corner, x across and y towards the
// road, and are measured to the middle of each wall.

import type { ColourId, FloorId, LookId, WishId } from './taste'

export type Kind = 'bedroom' | 'living' | 'dining' | 'kitchen' | 'bath' | 'store' | 'hall' | 'utility' | 'study'
export type Dir = 'x' | 'y'
export type Taste = { floor?: FloorId; walls?: ColourId; wishes?: WishId[]; note?: string }
export type Room = { name: string; kind: Kind; doors: string[] } & Taste
export type Split = { id: string; dir: Dir; pos: number; a: Node; b: Node }
export type Node = { room: string } | Split
export type Plan = {
  w: number; d: number; root: Node; rooms: Record<string, Room>
  look?: LookId; outside?: ColourId; note?: string
}
export type Rect = { x0: number; y0: number; x1: number; y1: number }

export const OUTER = 0.225 // 9-inch block
export const INNER = 0.15 // 6-inch block
export const WALL_HEIGHT = 3
export const DOOR_HEIGHT = 2.1
const BLOCKS_PER_M2 = 10 // a 450 x 225 mm block face
const MAX_HOUSE = 26

// The smallest each kind of room can be dragged to, wall centre to wall centre.
export const SMALLEST: Record<Kind, number> = {
  bedroom: 2.7, living: 3.3, dining: 2.2, kitchen: 2.1, bath: 1.3, store: 1.2, hall: 1.1,
  utility: 1.5, study: 2.2,
}

export const plots = {
  '50x100': { label: '50 × 100 ft', w: 15.24, d: 30.48 },
  '60x120': { label: '60 × 120 ft', w: 18.29, d: 36.58 },
  '100x100': { label: '100 × 100 ft', w: 30.48, d: 30.48 },
} as const
export type PlotId = keyof typeof plots

export const isSplit = (node: Node): node is Split => 'dir' in node

/* ---------- Starter layouts ---------- */

type Build = (x: number, y: number) => Node
let nextId = 0
const room = (id: string): Build => () => ({ room: id })

// Cuts a rectangle into parts along one direction. The last part takes what is left.
const cut = (dir: Dir, parts: [number, Build][]): Build => (x, y) => {
  const [[size, first], ...rest] = parts
  if (!rest.length) return first(x, y)
  const pos = (dir === 'x' ? x : y) + size
  return {
    id: `w${nextId++}`, dir, pos, a: first(x, y),
    b: cut(dir, rest)(dir === 'x' ? pos : x, dir === 'y' ? pos : y),
  }
}

const bed = (n: number, doors: string[]): Room => ({ name: n === 1 ? 'Main bedroom' : `Bedroom ${n}`, kind: 'bedroom', doors })
const bath = (name: string, doors: string[]): Room => ({ name, kind: 'bath', doors })
const living = (doors: string[]): Room => ({ name: 'Sitting room', kind: 'living', doors })
const dining = (doors: string[]): Room => ({ name: 'Dining', kind: 'dining', doors })
const kitchen: Room = { name: 'Kitchen', kind: 'kitchen', doors: ['dining'] }
const store = (doors: string[]): Room => ({ name: 'Store', kind: 'store', doors })
const corridor = (doors: string[]): Room => ({ name: 'Corridor', kind: 'hall', doors })

const twoBedroomsWithBaths = (left: number, middle: number): Build => cut('x', [
  [left, room('bed1')],
  [middle, cut('y', [[2.3, cut('x', [[middle / 2, room('bath1')], [0, room('bath2')]])], [0, room('store')]])],
  [0, room('bed2')],
])

const starters: Record<number, { w: number; d: number; build: Build; rooms: Record<string, Room> }> = {
  1: {
    w: 8.6, d: 8.2,
    build: cut('y', [
      [3.8, cut('x', [[4.2, room('bed1')], [1.9, cut('y', [[2.2, room('bath1')], [0, room('store')]])], [0, room('kitchen')]])],
      [0, cut('x', [[5.4, room('living')], [0, room('dining')]])],
    ]),
    rooms: { living: living(['dining']), dining: dining([]), kitchen, bed1: bed(1, ['living']), bath1: bath('Bath 1', ['bed1']), store: store(['living']) },
  },
  2: {
    w: 10, d: 10,
    build: cut('y', [
      [4, twoBedroomsWithBaths(3.7, 2.9)],
      [1.2, room('corridor')],
      [0, cut('x', [
        [5.4, room('living')],
        [0, cut('y', [[2.3, cut('x', [[3, room('kitchen')], [0, room('toilet')]])], [0, room('dining')]])],
      ])],
    ]),
    rooms: {
      living: living(['corridor', 'dining']), dining: dining([]), kitchen, corridor: corridor([]),
      bed1: bed(1, ['corridor']), bed2: bed(2, ['corridor']), bath1: bath('Bath 1', ['bed1']), bath2: bath('Bath 2', ['bed2']),
      store: store(['corridor']), toilet: bath('Toilet', ['corridor']),
    },
  },
  3: {
    w: 11.2, d: 12.6,
    build: cut('y', [
      [4, twoBedroomsWithBaths(4, 3.1)],
      [1.2, room('corridor')],
      [0, cut('x', [
        [5.7, cut('y', [[2.2, cut('x', [[2.3, room('bath3')], [0, room('lobby')]])], [0, room('living')]])],
        [0, cut('y', [[3.6, room('bed3')], [0, cut('x', [[2.7, room('dining')], [0, room('kitchen')]])]])],
      ])],
    ]),
    rooms: {
      living: living(['lobby', 'dining']), dining: dining([]), kitchen, corridor: corridor([]),
      lobby: { name: 'Lobby', kind: 'hall', doors: ['corridor'] },
      bed1: bed(1, ['corridor']), bed2: bed(2, ['corridor']), bed3: bed(3, ['corridor']),
      bath1: bath('Bath 1', ['bed1']), bath2: bath('Bath 2', ['bed2']), bath3: bath('Bath 3', ['corridor']), store: store(['corridor']),
    },
  },
  4: {
    w: 12, d: 14,
    build: cut('y', [
      [4, twoBedroomsWithBaths(4.4, 3.2)],
      [1.2, room('corridor')],
      [0, cut('x', [
        [6.3, cut('y', [[3.6, cut('x', [[3, room('kitchen')], [0, room('dining')]])], [0, room('living')]])],
        [0, cut('y', [
          [3.6, room('bed3')],
          [1.7, cut('x', [[2.4, room('toilet')], [0, room('bath3')]])],
          [0, room('bed4')],
        ])],
      ])],
    ]),
    rooms: {
      living: living(['dining']), dining: dining(['corridor']), kitchen, corridor: corridor([]),
      bed1: bed(1, ['corridor']), bed2: bed(2, ['corridor']), bed3: bed(3, ['corridor']), bed4: bed(4, ['living']),
      bath1: bath('Bath 1', ['bed1']), bath2: bath('Bath 2', ['bed2']), bath3: bath('Bath 3', ['bed3', 'bed4']),
      toilet: bath('Toilet', ['living']), store: store(['corridor']),
    },
  },
}

export const bedroomChoices = Object.keys(starters).map(Number)

export function starterPlan(bedrooms: number): Plan {
  const { w, d, build, rooms } = starters[bedrooms]
  nextId = 0
  return { w, d, root: build(0, 0), rooms }
}

export const countBedrooms = (plan: Plan) => Object.values(plan.rooms).filter(item => item.kind === 'bedroom').length

/* ---------- Geometry ---------- */

const EPS = 0.001

export type SplitArea = { split: Split; area: Rect }

export function measure(plan: Plan): { rects: Record<string, Rect>; splits: SplitArea[] } {
  const rects: Record<string, Rect> = {}
  const splits: SplitArea[] = []
  const visit = (node: Node, area: Rect) => {
    if (!isSplit(node)) { rects[node.room] = area; return }
    splits.push({ split: node, area })
    if (node.dir === 'x') { visit(node.a, { ...area, x1: node.pos }); visit(node.b, { ...area, x0: node.pos }) }
    else { visit(node.a, { ...area, y1: node.pos }); visit(node.b, { ...area, y0: node.pos }) }
  }
  visit(plan.root, { x0: 0, y0: 0, x1: plan.w, y1: plan.d })
  return { rects, splits }
}

export const near = (a: number, b: number) => Math.abs(a - b) < EPS

// Wall-to-wall size inside the room, which is what people measure.
export function insideSize(plan: Plan, rect: Rect): { width: number; depth: number; area: number } {
  const half = (edge: number, outer: number) => (near(edge, 0) || near(edge, outer) ? OUTER : INNER) / 2
  const width = rect.x1 - rect.x0 - half(rect.x0, plan.w) - half(rect.x1, plan.w)
  const depth = rect.y1 - rect.y0 - half(rect.y0, plan.d) - half(rect.y1, plan.d)
  return { width, depth, area: width * depth }
}

/* ---------- Moving walls ---------- */

// Only the rooms that touch a wall change when it moves. These two find how far the wall
// can go before one of those rooms becomes too small.
function lowestEnd(plan: Plan, node: Node, dir: Dir, start: number): number {
  if (!isSplit(node)) return start + SMALLEST[plan.rooms[node.room].kind]
  if (node.dir === dir) return lowestEnd(plan, node.b, dir, node.pos)
  return Math.max(lowestEnd(plan, node.a, dir, start), lowestEnd(plan, node.b, dir, start))
}
function highestStart(plan: Plan, node: Node, dir: Dir, end: number): number {
  if (!isSplit(node)) return end - SMALLEST[plan.rooms[node.room].kind]
  if (node.dir === dir) return highestStart(plan, node.a, dir, node.pos)
  return Math.min(highestStart(plan, node.a, dir, end), highestStart(plan, node.b, dir, end))
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)
export const tidy = (value: number) => Math.round(value * 1000) / 1000

function replaceSplit(node: Node, id: string, pos: number): Node {
  if (!isSplit(node)) return node
  if (node.id === id) return { ...node, pos }
  return { ...node, a: replaceSplit(node.a, id, pos), b: replaceSplit(node.b, id, pos) }
}

// A wall is an inside wall's id, or 'right' or 'front' for the two outside walls that move.
export type WallId = string

export function wallRange(plan: Plan, wall: WallId): [number, number] {
  if (wall === 'right') return [lowestEnd(plan, plan.root, 'x', 0), MAX_HOUSE]
  if (wall === 'front') return [lowestEnd(plan, plan.root, 'y', 0), MAX_HOUSE]
  const found = measure(plan).splits.find(item => item.split.id === wall)
  if (!found) return [0, 0]
  const { split, area } = found
  const [start, end] = split.dir === 'x' ? [area.x0, area.x1] : [area.y0, area.y1]
  return [lowestEnd(plan, split.a, split.dir, start), highestStart(plan, split.b, split.dir, end)]
}

export function wallPosition(plan: Plan, wall: WallId): number {
  if (wall === 'right') return plan.w
  if (wall === 'front') return plan.d
  return measure(plan).splits.find(item => item.split.id === wall)?.split.pos ?? 0
}

export function moveWall(plan: Plan, wall: WallId, to: number): Plan {
  const [low, high] = wallRange(plan, wall)
  const pos = tidy(clamp(to, low, high))
  if (wall === 'right') return { ...plan, w: pos }
  if (wall === 'front') return { ...plan, d: pos }
  return { ...plan, root: replaceSplit(plan.root, wall, pos) }
}

function wallsAround(plan: Plan, id: string, dir: Dir): { before?: WallId; after?: WallId } {
  let before: WallId | undefined
  let after: WallId | undefined
  const visit = (node: Node): boolean => {
    if (!isSplit(node)) return node.room === id
    if (visit(node.a)) { if (node.dir === dir) after ??= node.id; return true }
    if (visit(node.b)) { if (node.dir === dir) before ??= node.id; return true }
    return false
  }
  visit(plan.root)
  return { before, after }
}

// Makes the house longer in one direction by pushing every wall from `start` onwards along.
export function stretch(plan: Plan, dir: Dir, start: number, by: number): Plan {
  const house = dir === 'x' ? plan.w : plan.d
  const extra = tidy(Math.min(by, MAX_HOUSE - house))
  if (extra <= 0) return plan
  const push = (node: Node): Node => isSplit(node)
    ? { ...node, pos: node.dir === dir && node.pos >= start - EPS ? tidy(node.pos + extra) : node.pos, a: push(node.a), b: push(node.b) }
    : node
  return { ...plan, w: dir === 'x' ? plan.w + extra : plan.w, d: dir === 'y' ? plan.d + extra : plan.d, root: push(plan.root) }
}

// Moves the room's own walls first. The house itself grows only when they can't go further.
export function resizeRoom(plan: Plan, id: string, dir: Dir, inside: number): Plan {
  const { before, after } = wallsAround(plan, id, dir)
  const size = (p: Plan) => { const s = insideSize(p, measure(p).rects[id]); return dir === 'x' ? s.width : s.depth }
  let next = plan
  if (after) next = moveWall(next, after, wallPosition(next, after) + inside - size(next))
  if (before && !near(size(next), inside)) next = moveWall(next, before, wallPosition(next, before) - (inside - size(next)))
  if (!after && !near(size(next), inside)) {
    const edge = dir === 'x' ? 'right' : 'front'
    next = moveWall(next, edge, wallPosition(next, edge) + inside - size(next))
  }
  if (after && inside - size(next) > EPS) next = stretch(next, dir, wallPosition(next, after), inside - size(next))
  return next
}

/* ---------- Doors, windows and walls ---------- */

export type Opening = {
  kind: 'door' | 'gap' | 'window' | 'entrance'
  dir: Dir // the direction the wall is crossed: 'x' means the wall runs front to back
  at: number // position of the wall
  from: number
  to: number
  into: 1 | -1 // which side a door swings to
  sill: number
  top: number
}
export type Wall = { id: WallId; dir: Dir; at: number; from: number; to: number; thickness: number; openings: Opening[] }

// Rooms people walk through to get somewhere else.
const isWay = (kind: Kind) => kind === 'hall' || kind === 'living' || kind === 'dining'
const leadsTo = (from: Kind, to: Kind) => isWay(from) || from === 'kitchen'
  || ((from === 'bedroom' || from === 'study') && (to === 'bath' || to === 'store'))

export function sharedWall(a: Rect, b: Rect): { dir: Dir; at: number; from: number; to: number; into: 1 | -1 } | null {
  const overlap = (dir: Dir, at: number, into: 1 | -1) => {
    const [from, to] = dir === 'x'
      ? [Math.max(a.y0, b.y0), Math.min(a.y1, b.y1)] : [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)]
    return to - from > 1 ? { dir, at, from, to, into } : null
  }
  if (near(a.x1, b.x0)) return overlap('x', a.x1, -1)
  if (near(a.x0, b.x1)) return overlap('x', a.x0, 1)
  if (near(a.y1, b.y0)) return overlap('y', a.y1, -1)
  if (near(a.y0, b.y1)) return overlap('y', a.y0, 1)
  return null
}

export type Drawing = { rects: Record<string, Rect>; walls: Wall[]; noDoor: string[] }

export const touchesOutside = (plan: Plan, r: Rect) => near(r.x0, 0) || near(r.y0, 0) || near(r.x1, plan.w) || near(r.y1, plan.d)

export function draw(plan: Plan): Drawing {
  const { rects, splits } = measure(plan)
  const openings: Opening[] = []
  const links: [string, string][] = []

  const link = (id: string, target: string): boolean => {
    if (!rects[target]) return false
    const wall = sharedWall(rects[id], rects[target])
    if (!wall) return false
    const length = wall.to - wall.from
    const open = plan.rooms[id].wishes?.includes('open') === true
    const gap = open || (isWay(plan.rooms[id].kind) && isWay(plan.rooms[target].kind))
    const width = gap ? Math.min(open ? 2.8 : 1.8, length - 0.4) : plan.rooms[id].kind === 'bath' ? 0.75 : 0.9
    const from = gap ? wall.from + (length - width) / 2 : wall.from + Math.min(0.2, (length - width) / 2)
    openings.push({ ...wall, kind: gap ? 'gap' : 'door', from, to: from + width, sill: 0, top: DOOR_HEIGHT })
    links.push([id, target])
    return true
  }

  for (const [id, item] of Object.entries(plan.rooms)) item.doors.forEach(target => link(id, target))

  // Walk through the house from the front door, and add a door wherever a room is cut off.
  const kindOf = (id: string) => plan.rooms[id].kind
  const reach = () => {
    const seen = new Set(['living'])
    for (const from of seen) {
      for (const [a, b] of links) {
        const to = a === from ? b : b === from ? a : null
        if (to && leadsTo(kindOf(from), kindOf(to))) seen.add(to)
      }
    }
    return seen
  }
  let reached = reach()
  const cutOff = () => Object.keys(plan.rooms).filter(id => !reached.has(id))
  for (let repaired = true; repaired;) {
    repaired = false
    for (const id of cutOff()) {
      const from = [...reached].filter(other => leadsTo(kindOf(other), kindOf(id)) && sharedWall(rects[id], rects[other]))
      const best = from.find(other => isWay(kindOf(other))) ?? from[0]
      if (best && link(id, best)) { reached = reach(); repaired = true; break }
    }
  }
  const noDoor = cutOff()

  for (const [id, rect] of Object.entries(rects)) {
    const kind = plan.rooms[id].kind
    const sides: [Dir, number, number, number, 1 | -1][] = []
    if (near(rect.y0, 0)) sides.push(['y', 0, rect.x0, rect.x1, 1])
    if (near(rect.x0, 0)) sides.push(['x', 0, rect.y0, rect.y1, 1])
    if (near(rect.x1, plan.w)) sides.push(['x', plan.w, rect.y0, rect.y1, -1])
    if (near(rect.y1, plan.d)) sides.push(['y', plan.d, rect.x0, rect.x1, -1])
    for (const [dir, at, start, end, into] of sides) {
      let from = start
      if (id === 'living' && dir === 'y' && at === plan.d) {
        openings.push({ kind: 'entrance', dir, at, from: start + 0.4, to: start + 1.6, into, sill: 0, top: DOOR_HEIGHT })
        from = start + 1.7
      }
      const small = kind === 'bath' || kind === 'store' || kind === 'utility'
      const big = plan.rooms[id].wishes?.includes('light') === true
      const width = big ? Math.min(3.2, end - from - 0.6) : small ? 0.6 : kind === 'hall' ? 0.7 : Math.min(1.8, end - from - 0.9)
      if (width < 0.6 || end - from < width + 0.4) continue
      const middle = (from + end) / 2
      openings.push({ kind: 'window', dir, at, from: middle - width / 2, to: middle + width / 2, into, sill: big ? 0.3 : small ? 1.5 : 0.9, top: DOOR_HEIGHT })
    }
  }

  const walls: Wall[] = [
    ...splits.map(({ split, area }) => ({
      id: split.id, dir: split.dir, at: split.pos, thickness: INNER,
      from: split.dir === 'x' ? area.y0 : area.x0, to: split.dir === 'x' ? area.y1 : area.x1,
    })),
    { id: 'back', dir: 'y' as Dir, at: 0, from: 0, to: plan.w, thickness: OUTER },
    { id: 'left', dir: 'x' as Dir, at: 0, from: 0, to: plan.d, thickness: OUTER },
    { id: 'right', dir: 'x' as Dir, at: plan.w, from: 0, to: plan.d, thickness: OUTER },
    { id: 'front', dir: 'y' as Dir, at: plan.d, from: 0, to: plan.w, thickness: OUTER },
  ].map(wall => ({
    ...wall,
    openings: openings
      .filter(o => o.dir === wall.dir && near(o.at, wall.at) && o.from >= wall.from - EPS && o.to <= wall.to + EPS)
      .sort((a, b) => a.from - b.from),
  }))

  return { rects, walls, noDoor }
}

/* ---------- Numbers and checks ---------- */

export type Facts = {
  width: number; depth: number; floorArea: number; covered: number
  sideSpace: number; endSpace: number; outerBlocks: number; innerBlocks: number; checks: string[]
}

const nearestTen = (value: number) => Math.round(value / 10) * 10

export function facts(plan: Plan, plotId: PlotId): Facts {
  const drawing = draw(plan)
  const plot = plots[plotId]
  const width = plan.w + OUTER
  const depth = plan.d + OUTER
  const wallArea = (thickness: number) => drawing.walls.filter(w => w.thickness === thickness).reduce((sum, wall) =>
    sum + (wall.to - wall.from) * WALL_HEIGHT - wall.openings.reduce((o, x) => o + (x.to - x.from) * (x.top - x.sill), 0), 0)

  const sideSpace = (plot.w - width) / 2
  const endSpace = plot.d - depth
  const checks: string[] = []
  if (sideSpace < 0 || endSpace < 0) checks.push('The house is bigger than the plot.')
  else if (sideSpace < 1.2) checks.push('There is very little space at the sides. Ask about the setback rules in your area.')
  drawing.noDoor.forEach(id => checks.push(`There is no way into ${plan.rooms[id].name} yet. Make it longer or move a wall.`))
  for (const [id, rect] of Object.entries(drawing.rects)) {
    const { name, kind } = plan.rooms[id]
    const outside = touchesOutside(plan, rect)
    if (kind === 'bath' && !outside) checks.push(`${name} has no outside wall, so it needs an extractor fan or air duct.`)
    if ((kind === 'bedroom' || kind === 'kitchen') && !outside) checks.push(`${name} has no outside wall, so it can’t have a window.`)
    if (kind === 'bedroom' && insideSize(plan, rect).area < 9) checks.push(`${name} is under 9 m². A double bed and wardrobe will be tight.`)
  }

  return {
    width, depth, floorArea: width * depth, covered: (width * depth) / (plot.w * plot.d), sideSpace, endSpace,
    outerBlocks: nearestTen(wallArea(OUTER) * BLOCKS_PER_M2), innerBlocks: nearestTen(wallArea(INNER) * BLOCKS_PER_M2), checks,
  }
}

/* ---------- Units ---------- */

export type Unit = 'm' | 'ft'

export function showLength(metres: number, unit: Unit): string {
  if (unit === 'm') return `${metres.toFixed(1)} m`
  const inches = Math.round(metres / 0.0254)
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`
}
export const showArea = (m2: number, unit: Unit) => unit === 'm' ? `${m2.toFixed(m2 < 100 ? 1 : 0)} m²` : `${Math.round(m2 * 10.7639)} ft²`

// Rooms that go beyond the usual ones, such as a laundry.
export function extraRooms(plan: Plan): string[] {
  return Object.entries(plan.rooms).filter(([id]) => id.startsWith('new-')).filter(([, r]) => r.kind !== 'bedroom').map(([, r]) => r.name)
}

export function listWords(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

export function planSentence(plan: Plan, plotId: PlotId): string {
  const { floorArea, width, depth } = facts(plan, plotId)
  const extras = extraRooms(plan).map(name => name.toLowerCase())
  const extra = extras.length ? ` with ${listWords(extras)}` : ''
  return `${countBedrooms(plan)}-bedroom bungalow${extra}, about ${Math.round(floorArea)} m² (${width.toFixed(1)} × ${depth.toFixed(1)} m), on a ${plots[plotId].label} plot.`
}
