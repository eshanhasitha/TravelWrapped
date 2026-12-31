export type XY = [number, number]
export type Point = [number, number, number, number] // longitude, latitude, UTC milliseconds, offset in minutes
export type Mode =
  'Driving' | 'Walking' | 'Cycling' | 'Train' | 'Flight' | 'Bus' | 'Motorcycle' | 'Boat' | 'Other'
export type Source = 'Activity' | 'Legacy' | 'Estimated'
export interface Journey {
  id: number
  startTime: number
  endTime: number
  startLocation: XY
  endLocation: XY
  coordinates: Float64Array // interleaved longitude, latitude, time, cumulative metres
  day: string
  distanceMeters: number
  transportationMode: Mode
  confidence: number | null
  distanceSource: Source
  endpoints: boolean
}
export type Zone = { label: string; lat: number; lon: number; radius: number }
export interface Filter {
  years: string[]
  month: string
  from: string
  to: string
  trips: number[]
  zones: Zone[]
  countHidden: boolean
}
export const initialFilter = (): Filter => ({
  years: [],
  month: '',
  from: '',
  to: '',
  trips: [],
  zones: [],
  countHidden: false,
})
export type Place = { day: string; lon: number; lat: number; city?: string; country?: string }
export type Summary = {
  routes: Journey[]
  meters: number
  hidden: number
  seconds: number
  days: Record<string, number>
  months: Record<string, number>
  modes: Record<string, number>
  longest: number
  journeys: number
  estimated: number
  cities: string[]
  countries: string[]
  places: Place[]
  frequent: [string, number][]
  approximate: boolean
}
export type Inventory = {
  dates: string[]
  gps: number
  formats: string[]
  visits: number
  gaps: number
  discarded: number
  options: [number, string, Mode][]
  hotspots: XY[]
}
export const km = (m: number) =>
  (m / 1000).toLocaleString('en-US', { maximumFractionDigits: m < 1000 ? 3 : 1 })
export const dayName = (s: string) =>
  new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const period = (s: Summary) => {
  let dates = Object.keys(s.days)
  let a = dates[0]?.slice(0, 4),
    b = dates.at(-1)?.slice(0, 4)
  return !a ? '' : a === b ? a : a + '–' + b
}
