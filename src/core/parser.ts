import { JSONParser } from '@streamparser/json'
import type { Point, Mode, Place, Source } from './types'
export type Candidate = {
  start: number
  end: number
  points: Point[]
  mode: Mode
  source: Source
  distance: number
  confidence: number | null
  activity: boolean
}
export type Input = {
  segments: Candidate[]
  raw: Float64Array[]
  rawSize: number
  visits: [number, number][]
  places: Place[]
  formats: Set<string>
  discarded: number
}
export const createInput = (): Input => ({
  segments: [],
  raw: [],
  rawSize: 0,
  visits: [],
  places: [],
  formats: new Set(),
  discarded: 0,
})
export const localDay = (t: number, z: number) => new Date(t + z * 60000).toISOString().slice(0, 10)
export function time(s: any): number {
  if (typeof s === 'number' || (typeof s === 'string' && /^\d{10,13}$/.test(s)))
    return Number(s) * (Number(s) < 1e11 ? 1000 : 1)
  if (typeof s !== 'string' || !s) return NaN
  return Date.parse(s + (/T/.test(s) && !/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? 'Z' : ''))
}
const valid = (t: number) => Number.isFinite(t) && t >= 0 && t < 4102444800000
export function offset(s: unknown, fallback = 0) {
  const match = String(s).match(/([+-])(\d\d):?(\d\d)$/)
  return match
    ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
    : /Z$/.test(String(s))
      ? 0
      : fallback
}
export function coord(obj: any): [number, number] | null {
  if (!obj) return null
  const o = obj.point ?? obj.latLng ?? obj.placeLocation ?? obj
  let x, y
  if (typeof o === 'string') {
    const m = o.match(/^\s*(?:geo:)?\s*(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)°?(?:[;?].*)?\s*$/i)
    if (!m) return null
    x = +m[2]
    y = +m[1]
  } else {
    const lat = o.latitudeE7 ?? o.latE7,
      lon = o.longitudeE7 ?? o.lngE7
    x = lon != null ? +lon / 1e7 : (o.longitude ?? o.lng)
    y = lat != null ? +lat / 1e7 : (o.latitude ?? o.lat)
  }
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90
    ? [x, y]
    : null
}
function modeOf(value: any): Mode {
  const s = String(value ?? '').toUpperCase()
  if (/FLY|FLIGHT|AIRPLANE|IN_PLANE/.test(s)) return 'Flight'
  if (/WALK|RUNNING|ON_FOOT|HIK/.test(s)) return 'Walking'
  if (/MOTORCYCLE|MOTORBIKE|MOTORCYCL/.test(s)) return 'Motorcycle'
  if (/BICYCLE|CYCL|BIKING/.test(s)) return 'Cycling'
  if (/TRAIN|RAIL|SUBWAY|TRAM|METRO/.test(s)) return 'Train'
  if (/FERRY|BOAT|SAILING/.test(s)) return 'Boat'
  if (/BUS/.test(s)) return 'Bus'
  if (/DRIV|CAR|VEHICLE|TAXI/.test(s)) return 'Driving'
  return 'Other'
}
const blockSize = 16384
export function rawPoint(input: Input, i: number): Point {
  const a = input.raw[Math.floor(i / blockSize)],
    k = (i % blockSize) * 4
  return [a[k], a[k + 1], a[k + 2], a[k + 3]]
}
export function ingest(input: Input, o: any, kind: string) {
  if (!o || typeof o !== 'object') return
  if (kind === 'locations' || kind === 'rawSignals' || o.latitudeE7 != null || o.position) {
    const raw = o.position ?? o,
      c = coord(raw),
      stamp = raw.timestamp ?? raw.timestampMs ?? raw.time ?? o.timestamp ?? o.time,
      t = time(stamp)
    if (c && valid(t) && Number(raw.accuracyMeters ?? raw.accuracy ?? 0) <= 120) {
      const i = input.rawSize++
      if (i % blockSize === 0) input.raw.push(new Float64Array(blockSize * 4))
      input.raw.at(-1)!.set([...c, t, offset(stamp)], (i % blockSize) * 4)
    } else if (raw.latLng || raw.latitudeE7 != null) input.discarded++
    return
  }
  const legacy = o.activitySegment,
    visit = o.placeVisit ?? o.visit,
    a = legacy ?? o.activity ?? (o.startLocation && o.endLocation ? o : undefined),
    duration = legacy?.duration ?? visit?.duration ?? o.duration
  const startStr = o.startTime ?? duration?.startTimestamp ?? duration?.startTimestampMs,
    endStr = o.endTime ?? duration?.endTimestamp ?? duration?.endTimestampMs
  let start = time(startStr),
    end = time(endStr)
  const z = Number.isFinite(o.startTimeTimezoneUtcOffsetMinutes)
      ? o.startTimeTimezoneUtcOffsetMinutes
      : offset(startStr),
    ze = o.endTimeTimezoneUtcOffsetMinutes ?? offset(endStr, z)
  if (!Number.isFinite(z) || !Number.isFinite(ze) || Math.abs(z) > 840 || Math.abs(ze) > 840) {
    input.discarded++
    return
  }
  if (visit) {
    if (valid(start) && valid(end) && end > start) input.visits.push([start, end])
    const p = visit.topCandidate ?? visit.location ?? visit,
      c = coord(p.placeLocation ?? p.location ?? p)
    // Never retain free-form addresses, semantic home/work names, place IDs or account profile data.
    if (c && valid(start)) {
      const clean = (v: any) => (typeof v === 'string' && v.length < 65 ? v : undefined)
      input.places.push({
        lon: c[0],
        lat: c[1],
        day: localDay(start, z),
        city: clean(p.city ?? p.locality),
        country: clean(p.country),
      })
    }
    if (!a) return
  }
  let path =
    o.timelinePath ?? a?.timelinePath ?? a?.simplifiedRawPath?.points ?? a?.waypointPath?.waypoints ?? []
  if (!Array.isArray(path)) path = []
  const points: Point[] = []
  function add(pos: any, t: number, zone: number) {
    const c = coord(pos)
    if (c && valid(t)) points.push([...c, t, zone])
    else if (pos) input.discarded++
  }
  const from = a?.start ?? a?.startLocation ?? o.startLocation,
    to = a?.end ?? a?.endLocation ?? o.endLocation
  if (from) add(from, start, z)
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    if (!p) continue
    const stamp = p.time ?? p.timestamp ?? p.timestampMs
    const t =
      stamp != null
        ? time(stamp)
        : p.durationMinutesOffsetFromStartTime != null
          ? start + Number(p.durationMinutesOffsetFromStartTime) * 60000
          : start +
            ((end - start) * (i + Number(!!from))) /
              Math.max(1, path.length - 1 + Number(!!from) + Number(!!to))
    add(
      p,
      t,
      o.startTimeTimezoneUtcOffsetMinutes != null && /Z$/.test(String(stamp)) ? z : offset(stamp, z),
    )
  }
  if (to) add(to, end, ze)
  if (!points.length && !a) return
  points.sort((x, y) => x[2] - y[2])
  if (!valid(start)) start = points[0]?.[2]
  if (!valid(end)) end = points.at(-1)?.[2] ?? NaN
  if (!valid(start) || !valid(end) || end <= start) {
    input.discarded++
    return
  }
  const distance = Number(a?.distanceMeters ?? legacy?.distance ?? o.distanceMeters ?? 0)
  const confidence = Number(a?.topCandidate?.probability ?? a?.probability)
  const rawMode = a?.topCandidate?.type ?? a?.activityType ?? a?.type ?? o.activityType
  if (/^(STILL|STATIONARY|NOT_MOVING)$/i.test(String(rawMode))) {
    input.visits.push([start, end])
    return
  }
  const mode = modeOf(rawMode)
  input.segments.push({
    start,
    end,
    points,
    mode,
    distance,
    activity: !!a,
    confidence: confidence >= 0 && confidence <= 1 ? confidence : null,
    source: distance > 0 ? (legacy ? 'Legacy' : 'Activity') : 'Estimated',
  })
}
export async function readTimeline(file: Blob, input: Input, progress = (bytes: number) => {}) {
  let parser: JSONParser | undefined,
    array = false,
    read = 0
  const reader = file.stream().getReader(),
    decoder = new TextDecoder()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      read += value.byteLength
      let s = decoder.decode(value, { stream: true })
      if (!parser) {
        s = s.trimStart()
        if (!s) continue
        array = s[0] === '['
        if (!array && s[0] !== '{') throw Error()
        parser = new JSONParser({
          paths: array
            ? ['$.*']
            : ['$.semanticSegments.*', '$.rawSignals.*', '$.timelineObjects.*', '$.locations.*'],
          keepStack: false,
        })
        parser.onValue = ({ value, stack }) => {
          const kind = array ? 'array' : String(stack[1]?.key)
          input.formats.add(
            array
              ? 'iPhone / array'
              : kind === 'semanticSegments' || kind === 'rawSignals'
                ? 'Android'
                : 'Takeout',
          )
          ingest(input, value, kind)
        }
      }
      parser.write(s)
      progress(read)
    }
    if (!parser) throw Error()
    const tail = decoder.decode()
    if (tail) parser.write(tail)
    if (!parser.isEnded) parser.end()
    if (!parser.isEnded) throw Error()
  } catch {
    throw Error('Could not read this JSON. Choose an unzipped, complete Timeline export.')
  } finally {
    reader.releaseLock()
  }
}
