import type { RoomTypeId } from './sketch/rooms'

// Without an AI, pick the closest starter house from the plain words in the visitor's sentence.
const numbers = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
const extras: [RegExp, RoomTypeId][] = [
  [/laundry/, 'laundry'], [/study|office/, 'study'], [/prayer/, 'prayer'], [/pantry/, 'pantry'], [/balcon/, 'balcony'], [/lounge/, 'lounge'],
]

export function guessHouse(words: string): { bedrooms: number; floors: number; rooms: RoomTypeId[]; location?: string } {
  const text = words.toLowerCase()
  const found = text.match(/(\d|one|two|three|four|five|six|seven|eight)[\s-]*(?:bed|room)/)?.[1]
  const bedrooms = found ? Number(found) || numbers.indexOf(found) + 1 : 3
  const floors = /duplex|stor(e?y|ies)|upstairs|two floors|2 floors|balcon/.test(text) ? 2 : 1
  const place = words.match(/\bin ([A-Z][\w’'-]*(?:,? [A-Z][\w’'-]*){0,3})/)?.[1]
  return { bedrooms: Math.min(Math.max(bedrooms, 1), 8), floors, rooms: extras.filter(([word]) => word.test(text)).map(([, id]) => id), ...(place ? { location: place } : {}) }
}
