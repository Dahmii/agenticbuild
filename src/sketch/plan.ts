// The house sketch: one or two floors, each cut into rooms by walls.
//
// A plan is a tree. Each split is one wall that divides a rectangle in two, and each leaf
// is a room. Rooms therefore always fill the house with no gaps or overlaps, however the
// walls move. Positions are in metres from the back-left corner, x across and y towards the
// road, and are measured to the middle of each wall.

import type { ColourId, FloorId, LookId, WishId } from './taste'

export type Kind = 'bedroom' | 'living' | 'dining' | 'kitchen' | 'bath' | 'store' | 'hall' | 'utility' | 'study' | 'stairs' | 'balcony'
export type Dir = 'x' | 'y'
export type Taste = { floor?: FloorId; walls?: ColourId; wishes?: WishId[]; note?: string }
export type Room = { name: string; kind: Kind; doors: string[] } & Taste
export type Split = { id: string; dir: Dir; pos: number; a: Node; b: Node }
export type Node = { room: string } | Split
export type Floor = { root: Node; rooms: Record<string, Room> }
// `root` and `rooms` are the floor on screen. In a house with an upstairs, `other` holds the
// floor that isn't. Both floors share the outside walls, and the stairs line up.
export type Plan = Floor & {
  w: number; d: number; level: 0 | 1; other?: Floor
  look?: LookId; outside?: ColourId; note?: string
}
export type Rect = { x0: number; y0: number; x1: number; y1: number }

export const OUTER = 0.225 // 9-inch block
export const INNER = 0.15 // 6-inch block
export const WALL_HEIGHT = 3
export const RAIL_HEIGHT = 1
export const SLAB = 0.15
export const STOREY = WALL_HEIGHT + SLAB
export const DOOR_HEIGHT = 2.1
const BLOCKS_PER_M2 = 10 // a 450 x 225 mm block face
const MAX_HOUSE = 26

// The smallest each kind of room can be dragged to, wall centre to wall centre.
export const SMALLEST: Record<Kind, number> = {
  bedroom: 2.7, living: 3.3, dining: 2.2, kitchen: 2.1, bath: 1.3, store: 1.2, hall: 1.1,
  utility: 1.5, study: 2.2, stairs: 2.2, balcony: 1.2,
}

export const plots = {
  '50x100': { label: '50 × 100 ft', w: 15.24, d: 30.48 },
  '60x120': { label: '60 × 120 ft', w: 18.29, d: 36.58 },
  '100x100': { label: '100 × 100 ft', w: 30.48, d: 30.48 },
} as const
export type PlotId = keyof typeof plots

export const flip = (plan: Plan): Plan => plan.other
  ? { ...plan, level: plan.level ? 0 : 1, root: plan.other.root, rooms: plan.other.rooms, other: { root: plan.root, rooms: plan.rooms } }
  : plan
// Ground floor first.
export const floorsOf = (plan: Plan): Plan[] => (plan.other ? (plan.level ? [flip(plan), plan] : [plan, flip(plan)]) : [plan])
export const everyRoom = (plan: Plan): [string, Room][] => floorsOf(plan).flatMap(floor => Object.entries(floor.rooms))

const EPS = 0.001
export const near = (a: number, b: number) => Math.abs(a - b) < EPS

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

// The ground floor of a two-floor house: living rooms, a visitors' bedroom and the stairs.
const duplexGround = {
  build: (w: number): Build => cut('y', [
    [3.8, cut('x', [[3.4, room('kitchen')], [w - 5.4, room('bed1')], [0, cut('y', [[2.3, room('bath1')], [0, room('store')]])]])],
    [2.4, cut('x', [[1.5, room('toilet')], [w - 5.1, room('corridor')], [0, room('stairs')]])],
    [0, cut('x', [[3.8, room('dining')], [0, room('living')]])],
  ]),
  rooms: {
    living: living(['corridor', 'dining']), dining: dining(['corridor']), kitchen: { ...kitchen, doors: ['corridor'] },
    corridor: { ...corridor([]), name: 'Hall' }, stairs: { name: 'Stairs', kind: 'stairs', doors: ['corridor'] },
    bed1: { name: 'Visitors’ bedroom', kind: 'bedroom', doors: ['corridor'] }, bath1: bath('Bath 1', ['bed1']),
    toilet: bath('Toilet', ['corridor']), store: { name: 'Wardrobe', kind: 'store', doors: ['bed1'] },
  } as Record<string, Room>,
}

export const bedroomChoices = { 1: [1, 2, 3, 4], 2: [3, 4, 5] } as const
export type Floors = keyof typeof bedroomChoices

export function starterPlan(bedrooms: number, floors: Floors = 1): Plan {
  nextId = 0
  if (floors === 2) {
    const w = bedrooms > 4 ? 10.6 : 9.8
    const ground: Plan = { w, d: 11, level: 0, root: duplexGround.build(w)(0, 0), rooms: duplexGround.rooms }
    const other = upstairsFor(ground, bedrooms - 1)
    if (!other) throw new Error('The starter upstairs does not fit.')
    return { ...ground, other }
  }
  const { w, d, build, rooms } = starters[bedrooms]
  return { w, d, level: 0, root: build(0, 0), rooms }
}

// Lays out an upstairs over any ground floor whose stairs are against a side wall. A landing
// runs across from the stairs, with rooms behind it and in front of it.
export function upstairsFor(ground: Plan, bedrooms: number): Floor | null {
  const stairs = measure(ground).rects.stairs
  if (!stairs) return null
  const { w, d } = ground
  const onLeft = near(stairs.x0, 0)
  if (!onLeft && !near(stairs.x1, w)) return null
  const back = stairs.y0
  const front = d - stairs.y1
  if ((back > EPS && back < 3) || (front > EPS && front < 3)) return null

  // Each space is a place for a bedroom, lounge or study. When one side of the landing is
  // deep, a corridor runs down its middle so the far rooms can be reached.
  type Space = { side: 'front' | 'back'; wide: number; deep: number; bathOn: 'left' | 'right'; atRoad: boolean; inner: boolean; put: (build: Build) => void }
  const HALL = 1.2
  const spaces: Space[] = []
  const layOut = (side: 'front' | 'back', deep: number): (() => Build) | null => {
    if (deep < EPS) return null
    const columns = w >= 13.6 ? 3 : w >= 8.6 ? 2 : 1
    const cells: Build[] = []
    const add = (wide: number, tall: number, bathOn: 'left' | 'right', atRoad: boolean, inner = false) => {
      const i = cells.push(room('stairs')) - 1
      spaces.push({ side, wide, deep: tall, bathOn, atRoad, inner, put: build => { cells[i] = build } })
    }
    if (deep > 6.2 && w >= 9.9) {
      const rows = deep > 10.5 ? 3 : 2
      const wide = (w - HALL) / 2
      // Rooms at the end have windows on two sides. Inner rooms get more depth, for a bath.
      const inside = rows === 2 && deep >= 7.6 ? Math.max(4.4, deep / 2) : deep / rows
      const ending = deep - inside * (rows - 1)
      const heights = Array.from({ length: rows }, (_, row) => (side === 'front' ? row === rows - 1 : row === 0) ? ending : inside)
      const id = `up-hall-${side}`
      rooms[id] = { name: 'Corridor', kind: 'hall', doors: ['up-landing'] }
      for (const bathOn of ['left', 'right'] as const) {
        for (let row = 0; row < rows; row++) {
          const end = side === 'front' ? row === rows - 1 : row === 0
          add(wide, heights[row], bathOn, side === 'front' && end, !end)
        }
      }
      const column = (from: number) => cut('y', Array.from({ length: rows }, (_, row): [number, Build] => [heights[row], cells[from + row]]))
      return () => cut('x', [[wide, column(0)], [HALL, room(id)], [0, column(rows)]])
    }
    for (let i = 0; i < columns; i++) add(w / columns, deep, i === 0 && columns > 1 ? 'left' : 'right', side === 'front')
    return () => cut('x', cells.map((build): [number, Build] => [w / columns, build]))
  }

  const rooms: Record<string, Room> = {
    stairs: { name: 'Stairs', kind: 'stairs', doors: [] },
    'up-landing': { name: 'Landing', kind: 'hall', doors: ['stairs'] },
  }
  const bigLanding = (w - (stairs.x1 - stairs.x0)) * (stairs.y1 - stairs.y0) > 20
  if (bigLanding) rooms['up-landing'].name = 'Upstairs lounge'
  const names = new Set(Object.values(ground.rooms).map(item => item.name))
  const numbered = (label: string) => {
    let n = 2
    while (names.has(`${label} ${n}`)) n++
    names.add(`${label} ${n}`)
    return `${label} ${n}`
  }

  const backBuild = layOut('back', back)
  const frontBuild = layOut('front', front)
  // The main bedroom faces the road on the right. The lounge gets the other road side.
  const order = [...spaces].sort((a, b) => rank(a) - rank(b))
  function rank({ side, atRoad, bathOn, inner }: Space) {
    if (atRoad) return bathOn === 'right' ? 0 : bigLanding ? 3 : 9
    if (inner) return 5
    return side === 'back' ? 1 : 2
  }
  // The rooms left over: the best one, with the road view, comes first.
  const beds = Math.min(bedrooms, order.length)
  order.splice(beds, order.length, ...order.slice(beds).sort((a, b) => Number(b.atRoad) - Number(a.atRoad)))
  const extras = [...(bigLanding ? [] : ['lounge']), 'study']
  order.forEach(({ wide, deep, bathOn, atRoad, inner, side, put }, i) => {
    const n = i + 1
    if (i < beds) {
      const name = names.has('Main bedroom') ? numbered('Bedroom') : 'Main bedroom'
      names.add(name)
      rooms[`up-bed${n}`] = { name, kind: 'bedroom', doors: ['up-landing', 'up-hall-front', 'up-hall-back'] }
      // An inner room's only window is in the side wall, so the bath can't take all of it.
      if (inner && deep < 4.3) { put(room(`up-bed${n}`)); return }
      rooms[`up-bath${n}`] = { name: numbered('Bath'), kind: 'bath', doors: [`up-bed${n}`] }
      if (inner) {
        rooms[`up-robe${n}`] = { name: 'Wardrobe', kind: 'store', doors: [`up-bed${n}`] }
        const [washing, robe] = [room(`up-bath${n}`), room(`up-robe${n}`)]
        const row = bathOn === 'left' ? cut('x', [[2.4, washing], [0, robe]]) : cut('x', [[wide - 2.4, robe], [0, washing]])
        put(cut('y', [[1.6, row], [0, room(`up-bed${n}`)]]))
        return
      }
      let strip = room(`up-bath${n}`)
      if (deep - 2.3 >= SMALLEST.store) {
        rooms[`up-robe${n}`] = { name: 'Wardrobe', kind: 'store', doors: [`up-bed${n}`] }
        const robe = room(`up-robe${n}`)
        strip = side === 'back' ? cut('y', [[2.3, strip], [0, robe]]) : cut('y', [[deep - 2.3, robe], [0, strip]])
      }
      put(bathOn === 'left' ? cut('x', [[1.6, strip], [0, room(`up-bed${n}`)]]) : cut('x', [[wide - 1.6, room(`up-bed${n}`)], [0, strip]]))
      return
    }
    const use = extras.shift() ?? 'spare'
    const id = use === 'spare' ? `up-spare${n}` : `up-${use}`
    const doors = ['up-landing', 'up-hall-front', 'up-hall-back']
    rooms[id] = use === 'lounge' ? { name: 'Family lounge', kind: 'living', doors } : use === 'study' ? { name: 'Study', kind: 'study', doors } : { name: 'Spare room', kind: 'study', doors }
    if (atRoad && deep >= 4.8) {
      rooms['up-balcony'] = { name: 'Balcony', kind: 'balcony', doors: [id] }
      put(cut('y', [[deep - 1.4, room(id)], [0, room('up-balcony')]]))
    } else put(room(id))
  })

  const width = stairs.x1 - stairs.x0
  const middle = onLeft
    ? cut('x', [[width, room('stairs')], [0, room('up-landing')]]) : cut('x', [[w - width, room('up-landing')], [0, room('stairs')]])
  nextId = 0
  const root = cut('y', [
    ...(back > EPS ? [[back, backBuild!()] as [number, Build]] : []),
    [stairs.y1 - stairs.y0, middle],
    ...(front > EPS ? [[0, frontBuild!()] as [number, Build]] : []),
  ])(0, 0)
  const upstairs: Plan = { ...ground, level: 1, root, rooms, other: undefined }
  const cramped = Object.entries(measure(upstairs).rects).some(([id, r]) => Math.min(r.x1 - r.x0, r.y1 - r.y0) < SMALLEST[rooms[id].kind] - EPS)
  return cramped || draw(upstairs).noDoor.length ? null : { root, rooms }
}

export const countBedrooms = (plan: Plan) => everyRoom(plan).filter(([, item]) => item.kind === 'bedroom').length

/* ---------- Geometry ---------- */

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
  if (wall === 'right' || wall === 'front') {
    const dir = wall === 'right' ? 'x' : 'y'
    return [Math.max(...floorsOf(plan).map(floor => lowestEnd(floor, floor.root, dir, 0))), MAX_HOUSE]
  }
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

// Moves the stairs on the other floor to match this one. Returns null if they can't line up.
export function matchStairs(plan: Plan): Plan | null {
  if (!plan.other) return plan
  const target = measure(plan).rects.stairs
  let other: Plan = { ...flip(plan), other: undefined }
  const edges = [['x', 'x0', 'before'], ['x', 'x1', 'after'], ['y', 'y0', 'before'], ['y', 'y1', 'after']] as const
  if (!target || !other.rooms.stairs) return null
  // Twice, because moving one side can make room for the opposite side.
  for (let pass = 0; pass < 2; pass++) {
    for (const [dir, edge, side] of edges) {
      const wall = wallsAround(other, 'stairs', dir)[side]
      if (wall && !near(measure(other).rects.stairs[edge], target[edge])) other = shiftWall(other, wall, target[edge])
    }
  }
  const now = measure(other).rects.stairs
  return edges.every(([, edge]) => near(now[edge], target[edge])) ? { ...plan, other: { root: other.root, rooms: other.rooms } } : null
}

export function moveWall(plan: Plan, wall: WallId, to: number): Plan {
  const all = matchStairs(shiftWall(plan, wall, to))
  if (all) return all
  // The other floor can't follow all the way, so go as far as it can.
  let best = plan
  let [good, bad] = [wallPosition(plan, wall), to]
  for (let i = 0; i < 8; i++) {
    const middle = (good + bad) / 2
    const next = matchStairs(shiftWall(plan, wall, middle))
    if (next) { best = next; good = middle } else bad = middle
  }
  return best
}

function shiftWall(plan: Plan, wall: WallId, to: number): Plan {
  const [low, high] = wallRange(plan, wall)
  if (low > high) return plan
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
// Both floors move together, so the stairs stay lined up.
export function stretch(plan: Plan, dir: Dir, start: number, by: number): Plan {
  const house = dir === 'x' ? plan.w : plan.d
  const extra = tidy(Math.min(by, MAX_HOUSE - house))
  if (extra <= 0) return plan
  const push = (node: Node): Node => isSplit(node)
    ? { ...node, pos: node.dir === dir && node.pos >= start - EPS ? tidy(node.pos + extra) : node.pos, a: push(node.a), b: push(node.b) }
    : node
  return {
    ...plan, w: dir === 'x' ? plan.w + extra : plan.w, d: dir === 'y' ? plan.d + extra : plan.d, root: push(plan.root),
    ...(plan.other ? { other: { ...plan.other, root: push(plan.other.root) } } : {}),
  }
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
  || ((from === 'bedroom' || from === 'study') && (to === 'bath' || to === 'store' || to === 'balcony'))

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

// A room also gets light and air through a balcony.
export const touchesOutside = (plan: Plan, rects: Record<string, Rect>, id: string) => {
  const r = rects[id]
  return near(r.x0, 0) || near(r.y0, 0) || near(r.x1, plan.w) || near(r.y1, plan.d)
    || Object.keys(rects).some(key => key !== id && plan.rooms[key].kind === 'balcony' && sharedWall(r, rects[key]))
}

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
    const free = (kind: Kind) => isWay(kind) || kind === 'stairs' || kind === 'balcony'
    const balcony = plan.rooms[id].kind === 'balcony' || plan.rooms[target].kind === 'balcony'
    const gap = open || balcony || (free(plan.rooms[id].kind) && free(plan.rooms[target].kind))
    const width = gap ? Math.min(open ? 2.8 : 1.8, length - 0.4) : plan.rooms[id].kind === 'bath' ? 0.75 : 0.9
    const from = gap ? wall.from + (length - width) / 2 : wall.from + Math.min(0.2, (length - width) / 2)
    openings.push({ ...wall, kind: gap ? 'gap' : 'door', from, to: from + width, sill: 0, top: DOOR_HEIGHT })
    links.push([id, target])
    return true
  }

  for (const [id, item] of Object.entries(plan.rooms)) {
    // Upstairs rooms list every hall they could open onto, and use the first one they touch.
    const halls = item.doors.filter(target => target.startsWith('up-hall') || target === 'up-landing')
    if (halls.length > 1) halls.some(target => link(id, target))
    else item.doors.forEach(target => link(id, target))
  }

  // Walk through the floor from the front door or the top of the stairs, and add a door wherever a room is cut off.
  const kindOf = (id: string) => plan.rooms[id].kind
  const start = plan.rooms.living ? 'living' : 'stairs'
  const leads = (from: string, to: string) => leadsTo(kindOf(from), kindOf(to)) || (from === 'stairs' && start === 'stairs' && isWay(kindOf(to)))
  const reach = () => {
    const seen = new Set([start])
    for (const from of seen) {
      for (const [a, b] of links) {
        const to = a === from ? b : b === from ? a : null
        if (to && leads(from, to)) seen.add(to)
      }
    }
    return seen
  }
  let reached = reach()
  const cutOff = () => Object.keys(plan.rooms).filter(id => !reached.has(id))
  for (let repaired = true; repaired;) {
    repaired = false
    for (const id of cutOff()) {
      const from = [...reached].filter(other => leads(other, id) && sharedWall(rects[id], rects[other]))
      const best = from.find(other => isWay(kindOf(other))) ?? from[0]
      if (best && link(id, best)) { reached = reach(); repaired = true; break }
    }
  }
  const noDoor = cutOff()

  for (const [id, rect] of Object.entries(rects)) {
    const kind = plan.rooms[id].kind
    if (kind === 'balcony') continue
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
      const width = big ? Math.min(3.2, end - from - 0.6) : small ? 0.6 : kind === 'hall' || kind === 'stairs' ? 0.7 : Math.min(1.8, end - from - 0.9)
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
  const storeys = floorsOf(plan).map(floor => ({ floor, drawing: draw(floor) }))
  const plot = plots[plotId]
  const width = plan.w + OUTER
  const depth = plan.d + OUTER
  const wallArea = (thickness: number) => storeys.flatMap(({ drawing }) => drawing.walls).filter(w => w.thickness === thickness).reduce((sum, wall) =>
    sum + (wall.to - wall.from) * WALL_HEIGHT - wall.openings.reduce((o, x) => o + (x.to - x.from) * (x.top - x.sill), 0), 0)

  const sideSpace = (plot.w - width) / 2
  const endSpace = plot.d - depth
  const checks: string[] = []
  if (sideSpace < 0 || endSpace < 0) checks.push('The house is bigger than the plot.')
  else if (sideSpace < 1.2) checks.push('There is very little space at the sides. Ask about the setback rules in your area.')
  for (const { floor, drawing } of storeys) {
    drawing.noDoor.forEach(id => checks.push(`There is no way into ${floor.rooms[id].name} yet. Make it longer or move a wall.`))
    for (const [id, rect] of Object.entries(drawing.rects)) {
      const { name, kind } = floor.rooms[id]
      const outside = touchesOutside(floor, drawing.rects, id)
      if (kind === 'bath' && !outside) checks.push(`${name} has no outside wall, so it needs an extractor fan or air duct.`)
      if ((kind === 'bedroom' || kind === 'kitchen') && !outside) checks.push(`${name} has no outside wall, so it can’t have a window.`)
      if (kind === 'bedroom' && insideSize(floor, rect).area < 9) checks.push(`${name} is under 9 m². A double bed and wardrobe will be tight.`)
    }
  }
  if (storeys.length > 1) checks.push('Two floors need a structural engineer to design the slab, beams and stairs.')

  return {
    width, depth, floorArea: width * depth * storeys.length, covered: (width * depth) / (plot.w * plot.d), sideSpace, endSpace,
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
  return everyRoom(plan).filter(([id]) => id.startsWith('new-')).filter(([id, r]) => r.kind !== 'bedroom' && !id.startsWith('new-store')).map(([, r]) => r.name)
}

export function listWords(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

export function planSentence(plan: Plan, plotId: PlotId): string {
  const { floorArea, width, depth } = facts(plan, plotId)
  const extras = extraRooms(plan).map(name => name.toLowerCase())
  const extra = extras.length ? ` with ${listWords(extras)}` : ''
  return `${countBedrooms(plan)}-bedroom ${plan.other ? 'duplex' : 'bungalow'}${extra}, about ${Math.round(floorArea)} m²${plan.other ? ' on two floors' : ''} (${width.toFixed(1)} × ${depth.toFixed(1)} m), on a ${plots[plotId].label} plot.`
}
