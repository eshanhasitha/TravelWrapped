import distance from '@turf/distance'
import { localDay, rawPoint, type Candidate, type Input } from './parser'
import type { Journey, Point, Mode, XY, Inventory, Zone, Summary, Filter, Place } from './types'
export const delta = (x: number) => ((((x + 540) % 360) + 360) % 360) - 180
export function metres(a: number[], b: number[]) {
  return distance([a[0], a[1]], [b[0], b[1]], { units: 'meters' })
}
const interpolate = (a: Point, b: Point, f: number): Point => [
  delta(a[0] + delta(b[0] - a[0]) * f),
  a[1] + (b[1] - a[1]) * f,
  a[2] + (b[2] - a[2]) * f,
  f === 1 ? b[3] : a[3],
]
const maxSpeed = (mode: Mode) =>
  ({
    Flight: 1350,
    Walking: 32,
    Cycling: 105,
    Train: 500,
    Driving: 260,
    Motorcycle: 260,
    Bus: 180,
    Boat: 155,
    Other: 420,
  })[mode]
export type RecordSet = { inventory: Inventory; routes: Journey[]; places: Place[] }
const key = (p: number[]) => p[0].toFixed(2) + ',' + p[1].toFixed(2)
type CandidatePath = Candidate & { priority: number; id: number; edges: Edge[] }
type Edge = { a: Point; b: Point; meters: number }
// Great-circle samples only for explicit two-endpoint flights. They are
// interpolated before clipping so the visible arc also respects privacy zones.
function sampleArc(a: Point, b: Point, m: number): Edge[] {
  const rad = Math.PI / 180
  const vec = (p: Point) => [
    Math.cos(p[1] * rad) * Math.cos(p[0] * rad),
    Math.cos(p[1] * rad) * Math.sin(p[0] * rad),
    Math.sin(p[1] * rad),
  ]
  const u = vec(a),
    v = vec(b),
    angle = m / 6371008.8,
    den = Math.sin(angle)
  if (Math.abs(den) < 1e-8) return [{ a, b, meters: m }]
  const count = Math.min(500, Math.ceil(m / 25000)),
    out: Edge[] = []
  let last = a
  for (let i = 1; i <= count; i++) {
    const f = i / count,
      l = Math.sin((1 - f) * angle) / den,
      r = Math.sin(f * angle) / den
    const [x, y, z] = u.map((val, k) => val * l + v[k] * r)
    const p: Point =
      i === count
        ? b
        : [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad, a[2] + (b[2] - a[2]) * f, a[3]]
    out.push({ a: last, b: p, meters: m / count })
    last = p
  }
  return out
}
function lowerBound<T>(list: T[], predicate: (x: T) => boolean) {
  let l = 0,
    r = list.length
  while (l < r) {
    const i = (l + r) >>> 1
    if (predicate(list[i])) r = i
    else l = i + 1
  }
  return l
}
function createJourney(
  id: number,
  day: string,
  segment: Candidate,
  values: number[],
  endpoints: boolean,
): Journey {
  return {
    id,
    day,
    startTime: values[2],
    endTime: values.at(-2)!,
    startLocation: [values[0], values[1]],
    endLocation: [values.at(-4)!, values.at(-3)!],
    coordinates: new Float64Array(values),
    distanceMeters: values.at(-1)!,
    transportationMode: segment.mode,
    confidence: segment.confidence,
    distanceSource: segment.source,
    endpoints,
  }
}
// Separate authoritative activity intervals from tracking-only intervals. Materialize
// only the winning portions of each time span, including partially overlapping files.
export function normalize(input: Input, stage = (name: string) => {}): RecordSet {
  const inventory: Inventory = {
    gps: 0,
    formats: [...input.formats],
    dates: [],
    visits: input.visits.length,
    gaps: 0,
    discarded: input.discarded,
    options: [],
    hotspots: [],
  }
  const segments = input.segments,
    paths = segments.filter((s) => !s.activity).sort((a, b) => a.start - b.start)
  const rawOrder = new Uint32Array(input.rawSize)
  const stamp = (i: number) => input.raw[Math.floor(i / 16384)][(i % 16384) * 4 + 2]
  for (let i = 0; i < rawOrder.length; i++) rawOrder[i] = i
  rawOrder.sort((a, b) => stamp(a) - stamp(b))
  const visits = input.visits.sort((a, b) => a[0] - b[0])
  let trace: Point[] = [],
    vi = 0,
    until = -1
  function finish() {
    if (trace.length >= 2)
      paths.push({
        start: trace[0][2],
        end: trace.at(-1)![2],
        points: trace,
        mode: 'Other',
        activity: false,
        distance: 0,
        source: 'Estimated',
        confidence: null,
      })
    trace = []
  }
  for (let i = 0; i < rawOrder.length; i++) {
    const p = rawPoint(input, rawOrder[i]),
      t = p[2]
    while (vi < visits.length && visits[vi][0] <= t) until = Math.max(until, visits[vi++][1])
    if (t < until) {
      finish()
      continue
    }
    const prev = trace.at(-1)
    if (prev) {
      if (t === prev[2]) {
        inventory.discarded++
        continue
      }
      if (t - prev[2] > 1800000 || prev[2] < until || trace.length >= 25000) {
        if (t - prev[2] > 1800000) inventory.gaps++
        finish()
        if (t - prev[2] <= 1800000 && prev[2] >= until) trace.push(prev)
      }
    }
    trace.push(p)
  }
  finish()
  paths.sort((a, b) => a.start - b.start)
  const original = new Set(segments),
    maxEnd: number[] = []
  for (let i = 0; i < paths.length; i++) maxEnd[i] = Math.max(paths[i].end, maxEnd[i - 1] ?? 0)
  stage('Calculating distances')
  let id = 0
  const candidates: CandidatePath[] = []
  for (const s of [...segments.filter((s) => s.activity), ...paths]) {
    const points = s.points.slice()
    if (s.activity && points.length <= 2) {
      // Prefer detailed semantic geometry, then raw samples, without adding their distances.
      let semantic: Point[] = [],
        samples: Point[] = []
      for (
        let k = lowerBound(maxEnd, (t) => t > s.start);
        k < paths.length && paths[k].start < s.end;
        k++
      ) {
        const path = paths[k].points,
          first = lowerBound(path, (p) => p[2] >= s.start),
          last = lowerBound(path, (p) => p[2] > s.end)
        const target = original.has(paths[k]) ? semantic : samples
        for (let n = first; n < last; n++) target.push(path[n])
      }
      for (const p of semantic.length >= 2 ? semantic : samples) points.push(p)
    }
    const ps = points
      .filter((p) => p[2] >= s.start && p[2] <= s.end)
      .sort((a, b) => a[2] - b[2])
      .filter((p, i, arr) => !i || arr[i - 1][2] !== p[2])
    if (ps.length < 2) {
      inventory.discarded++
      continue
    }
    const limit = maxSpeed(s.mode),
      dt = s.end - s.start
    let measured = s.distance > 0 && (s.distance * 3600) / dt <= limit
    const endpoints = ps.length === 2 && s.activity
    const edges: Edge[] = []
    let anchor = ps[0],
      d = 0,
      broken = false
    for (let i = 1; i < ps.length; i++) {
      const b = ps[i],
        prev = ps[i - 1],
        gap = b[2] - prev[2],
        m = metres(anchor, b)
      if (gap > 1800000 && !(endpoints && measured) && s.mode !== 'Flight') {
        inventory.gaps++
        anchor = b
        broken = true
        continue
      }
      if ((m * 3600) / (b[2] - anchor[2]) > limit) {
        inventory.discarded++
        broken = true
        if (i + 1 < ps.length && (metres(anchor, ps[i + 1]) * 3600) / (ps[i + 1][2] - anchor[2]) > limit)
          anchor = b
        continue
      }
      if (m < (s.activity ? 2 : 18)) continue
      if (!s.activity && (m * 3600) / (b[2] - anchor[2]) < 0.7) {
        anchor = b
        continue
      }
      if (endpoints && s.mode === 'Flight' && m > 25000) edges.push(...sampleArc(anchor, b, m))
      else edges.push({ a: anchor, b, meters: m })
      anchor = b
      d += m
    }
    if (!edges.length || (!s.activity && (d < 35 || !ps.some((p) => metres(p, ps[0]) > 35)))) {
      inventory.discarded++
      continue
    }
    if (measured && (s.distance < metres(ps[0], ps.at(-1)!) * 0.75 || !Number.isFinite(s.distance)))
      measured = false
    // With a tracking gap keep an official total but never draw across it.
    if (measured) for (const edge of edges) edge.meters *= s.distance / d
    candidates.push({
      ...s,
      points: ps,
      edges,
      id: ++id,
      source: measured ? s.source : 'Estimated',
      priority:
        (measured ? (s.source === 'Activity' ? 400 : 300) : s.activity ? 200 : 100) +
        (original.has(s) ? 10 : 0) +
        Math.min(9, Math.log2(ps.length)) -
        (broken ? 1 : 0),
    })
  }
  const events = candidates
    .flatMap((c) => [
      { t: c.start, c, begin: true },
      { t: c.end, c, begin: false },
    ])
    .sort((a, b) => a.t - b.t)
  const active = new Set<CandidatePath>(),
    windows: { start: number; end: number; c: CandidatePath }[] = []
  let last = 0
  for (const e of events) {
    if (e.t > last && active.size) {
      let winner: CandidatePath | undefined
      for (const c of active) if (!winner || c.priority > winner.priority) winner = c
      const prev = windows.at(-1)
      if (prev && prev.end === last && prev.c === winner) prev.end = e.t
      else windows.push({ start: last, end: e.t, c: winner! })
    }
    if (e.begin) active.add(e.c)
    else active.delete(e.c)
    last = e.t
  }
  const routes: Journey[] = []
  let serial = 0
  for (const { start, end, c } of windows) {
    let values: number[] = [],
      day = '',
      current = ++serial
    function flush() {
      if (values.length >= 8)
        routes.push(createJourney(current, day, c, values, c.activity && c.points.length === 2))
      values = []
    }
    for (let index = lowerBound(c.edges, (e) => e.b[2] > start); index < c.edges.length; index++) {
      const { a, b, meters } = c.edges[index]
      if (a[2] >= end) break
      const dt = b[2] - a[2],
        stop = Math.min(end, b[2])
      let t = Math.max(start, a[2])
      if (values.length && values.at(-2) !== t) {
        flush()
        if (!c.activity) current = ++serial
      }
      while (t < stop) {
        const d = localDay(t, a[3]),
          next = Math.min(stop, Date.parse(d + 'T00:00:00Z') + 86400000 - a[3] * 60000)
        if (day !== d) {
          flush()
          day = d
        }
        const p = interpolate(a, b, (t - a[2]) / dt),
          q = interpolate(a, b, (next - a[2]) / dt)
        if (!values.length) values.push(p[0], p[1], t, 0)
        values.push(q[0], q[1], next, values.at(-1)! + (meters * (next - t)) / dt)
        t = next
      }
    }
    flush()
  }
  if (!routes.length)
    throw Error(
      'No usable journeys found. Try a Timeline file with timed paths or activities. Visits alone do not show travel.',
    )
  inventory.dates = [...new Set(routes.map((r) => r.day))]
  const seen = new Set<number>(),
    spots = new Map<string, { p: XY; n: number }>()
  for (const r of routes) {
    inventory.gps += r.endpoints ? 2 : r.coordinates.length / 4
    if (!seen.has(r.id)) {
      inventory.options.push([r.id, r.day, r.transportationMode])
      seen.add(r.id)
    }
    for (const p of [r.startLocation, r.endLocation]) {
      const k = p.map((x) => x.toFixed(3)).join(',')
      const spot = spots.get(k) ?? { p, n: 0 }
      spot.n++
      spots.set(k, spot)
    }
  }
  inventory.hotspots = [...spots.values()]
    .filter((s) => s.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, 12)
    .map((s) => s.p)
  return { routes, inventory, places: input.places }
}
export function intersects(a: number[], b: number[], zone: Zone) {
  const scale = 111195,
    xScale = scale * Math.cos((zone.lat * Math.PI) / 180)
  const x = delta(a[0] - zone.lon) * xScale,
    y = (a[1] - zone.lat) * scale
  const u = delta(b[0] - a[0]) * xScale,
    v = (b[1] - a[1]) * scale
  const t = Math.max(0, Math.min(1, -(x * u + y * v) / (u * u + v * v || 1)))
  return Math.hypot(x + t * u, y + t * v) <= zone.radius * 1.01
}
function parts(r: Journey, zones: Zone[]) {
  if (!zones.length) return [r]
  const out: Journey[] = [],
    a = r.coordinates
  let start = 0
  const emit = (stop: number) => {
    if (stop - start < 8) return
    const v = a.slice(start, stop)
    for (let i = 3; i < v.length; i += 4) v[i] -= a[start + 3]
    out.push({
      ...r,
      coordinates: v,
      distanceMeters: v.at(-1)!,
      startTime: v[2],
      endTime: v.at(-2)!,
      startLocation: [v[0], v[1]],
      endLocation: [v.at(-4)!, v.at(-3)!],
    })
  }
  for (let i = 4; i < a.length; i += 4)
    if (zones.some((z) => intersects([a[i - 4], a[i - 3]], [a[i], a[i + 1]], z))) {
      emit(i)
      start = i
    }
  emit(a.length)
  return out
}
function simplify(r: Journey, budget: number) {
  const a = r.coordinates,
    n = a.length / 4
  if (n <= budget) return r
  // Retain sharp bends within each block and the original cumulative distance at each survivor.
  const vals = [...a.subarray(0, 4)],
    step = Math.ceil((n - 2) / (budget - 2))
  for (let i = 1; i < n - 1; i += step) {
    const k = Math.min(i + step, n - 1) * 4,
      dx = a[k] - a[i * 4 - 4],
      dy = a[k + 1] - a[i * 4 - 3]
    let best = -1,
      index = i * 4
    for (let j = i * 4; j < k; j += 4) {
      const score = Math.abs(dx * (a[j + 1] - a[k + 1]) - dy * (a[j] - a[k]))
      if (score > best) {
        best = score
        index = j
      }
    }
    vals.push(...a.subarray(index, index + 4))
  }
  vals.push(...a.subarray(-4))
  return { ...r, coordinates: new Float64Array(vals) }
}
export function select(set: RecordSet, f: Filter): Summary {
  const trips = new Set(f.trips),
    ok = (day: string) =>
      (!f.years.length || f.years.includes(day.slice(0, 4))) &&
      (!f.month || day.slice(5, 7) === f.month) &&
      (!f.from || day >= f.from) &&
      (!f.to || day <= f.to)
  const days: Record<string, number> = {},
    months: Record<string, number> = {},
    modes: Record<string, number> = {},
    lengths = new Map<number, number>(),
    freq = new Map<string, Set<number>>()
  let meters = 0,
    seconds = 0,
    hidden = 0,
    estimated = 0,
    approximate = false
  const routes: Journey[] = []
  const add = (obj: Record<string, number>, k: string, n: number) => (obj[k] = (obj[k] ?? 0) + n)
  const scale = Math.min(1, 150000 / set.inventory.gps)
  for (const r of set.routes) {
    if (!ok(r.day) || (trips.size && !trips.has(r.id))) continue
    const visible = parts(r, f.zones),
      show = visible.reduce((n, x) => n + x.distanceMeters, 0),
      m = f.countHidden ? r.distanceMeters : show
    if (f.countHidden) hidden += Math.max(0, m - show)
    if (!m) continue
    if (r.distanceSource === 'Estimated') estimated += m
    if (r.endpoints) approximate = true
    meters += m
    seconds +=
      (f.countHidden
        ? r.endTime - r.startTime
        : visible.reduce((n, p) => n + p.endTime - p.startTime, 0)) / 1000
    add(days, r.day, m)
    add(months, r.day.slice(0, 7), m)
    add(modes, r.transportationMode, m)
    lengths.set(r.id, (lengths.get(r.id) ?? 0) + m)
    for (const p of visible) {
      const k = key(p.startLocation) + ' → ' + key(p.endLocation)
      if (!freq.has(k)) freq.set(k, new Set())
      freq.get(k)!.add(r.id)
      routes.push(
        f.zones.length ? p : simplify(p, Math.max(16, Math.ceil((p.coordinates.length / 4) * scale))),
      )
    }
  }
  const places = set.places.filter(
    (p) =>
      ok(p.day) &&
      !trips.size &&
      !f.zones.some((z) => metres([p.lon, p.lat], [z.lon, z.lat]) <= z.radius),
  )
  const names = (field: 'city' | 'country') => [
    ...new Set(places.map((p) => p[field]).filter(Boolean) as string[]),
  ]
  const frequent = [...freq]
    .filter(([, s]) => s.size > 1)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5)
    .map(([k, v]) => [k, v.size] as [string, number])
  return {
    routes,
    meters,
    hidden,
    seconds,
    estimated,
    approximate,
    days,
    months,
    modes,
    longest: [...lengths.values()].reduce((a, b) => Math.max(a, b), 0),
    journeys: lengths.size,
    cities: names('city'),
    countries: names('country'),
    places,
    frequent,
  }
}
