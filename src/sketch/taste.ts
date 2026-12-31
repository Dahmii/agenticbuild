// The choices visitors use to show what they like. Every name is written for someone who has
// never worked with an architect.
import { everyRoom } from './plan'
import type { Kind, Plan, Room } from './plan'

export const colours = {
  white: { name: 'White', hex: '#f5f2ea' },
  cream: { name: 'Cream', hex: '#ecdcb6' },
  sand: { name: 'Sand', hex: '#d6b584' },
  clay: { name: 'Clay', hex: '#c2795a' },
  sage: { name: 'Sage', hex: '#9fb491' },
  sky: { name: 'Sky', hex: '#a5c5da' },
  navy: { name: 'Navy', hex: '#3f5f83' },
  charcoal: { name: 'Charcoal', hex: '#62686d' },
} as const
export type ColourId = keyof typeof colours

export const floors = {
  tiles: { name: 'Tiles', hex: '#e2dccf' },
  wood: { name: 'Wood', hex: '#b98a5a' },
  terrazzo: { name: 'Terrazzo', hex: '#cbc4b8' },
  stone: { name: 'Grey stone', hex: '#8c959b' },
} as const
export type FloorId = keyof typeof floors

export const wishes = {
  light: { name: 'Bigger windows' },
  open: { name: 'Open to the next room' },
  quiet: { name: 'Quiet and private' },
  storage: { name: 'Lots of storage' },
  access: { name: 'Easy for older people' },
} as const
export type WishId = keyof typeof wishes

// Bedrooms and bathrooms stay closed off.
export const wishesFor = (kind: Kind) => (Object.keys(wishes) as WishId[])
  .filter(id => !(id === 'open' && (kind === 'bedroom' || kind === 'bath' || kind === 'balcony')) && !(id === 'light' && kind === 'balcony'))

type Scheme = { floor: FloorId; wet: FloorId; walls: ColourId; feature: ColourId; bedrooms: ColourId; outside: ColourId }
export const looks: Record<string, { name: string } & Scheme> = {
  bright: { name: 'Bright and simple', floor: 'tiles', wet: 'tiles', walls: 'white', feature: 'white', bedrooms: 'white', outside: 'white' },
  warm: { name: 'Warm and earthy', floor: 'wood', wet: 'terrazzo', walls: 'cream', feature: 'clay', bedrooms: 'cream', outside: 'sand' },
  calm: { name: 'Calm and natural', floor: 'wood', wet: 'stone', walls: 'white', feature: 'sage', bedrooms: 'sky', outside: 'sage' },
  bold: { name: 'Bold and modern', floor: 'stone', wet: 'terrazzo', walls: 'white', feature: 'navy', bedrooms: 'white', outside: 'charcoal' },
}
export type LookId = 'bright' | 'warm' | 'calm' | 'bold'
export const lookIds = Object.keys(looks) as LookId[]

const isWet = (kind: Kind) => kind === 'bath' || kind === 'kitchen' || kind === 'utility' || kind === 'store' || kind === 'balcony'

export function lookOfRoom(look: LookId, kind: Kind): { floor: FloorId; walls: ColourId } {
  const scheme = looks[look]
  return {
    floor: isWet(kind) ? scheme.wet : scheme.floor,
    walls: kind === 'living' ? scheme.feature : kind === 'bedroom' ? scheme.bedrooms : scheme.walls,
  }
}

export function applyLook(plan: Plan, look: LookId): Plan {
  const paint = (rooms: Record<string, Room>) =>
    Object.fromEntries(Object.entries(rooms).map(([id, room]) => [id, { ...room, ...lookOfRoom(look, room.kind) }]))
  return {
    ...plan, look, outside: looks[look].outside, rooms: paint(plan.rooms),
    ...(plan.other ? { other: { ...plan.other, rooms: paint(plan.other.rooms) } } : {}),
  }
}

export const floorOf = (kind: Kind, floor?: FloorId): FloorId => floor ?? (isWet(kind) ? 'tiles' : 'wood')

// What the visitor said they want, in words, for the brief and the architect.
export function tasteLines(plan: Plan): string[] {
  const lines: string[] = []
  if (plan.look) lines.push(`Look: ${looks[plan.look].name.toLowerCase()}`)
  if (plan.outside) lines.push(`Outside walls: ${colours[plan.outside].name.toLowerCase()}`)
  const base = (kind: Kind) => (plan.look ? lookOfRoom(plan.look, kind) : {}) as { floor?: FloorId; walls?: ColourId }
  for (const [, room] of everyRoom(plan)) {
    const usual = base(room.kind)
    const parts = [
      ...(room.wishes ?? []).map(id => wishes[id].name.toLowerCase()),
      ...(room.floor && room.floor !== usual.floor ? [`${floors[room.floor].name.toLowerCase()} floor`] : []),
      ...(room.walls && room.walls !== usual.walls ? [`${colours[room.walls].name.toLowerCase()} walls`] : []),
    ]
    const said = [parts.join(', '), room.note].filter(Boolean).join('. ')
    if (said) lines.push(`${room.name}: ${said}`)
  }
  if (plan.note) lines.push(plan.note)
  return lines
}
