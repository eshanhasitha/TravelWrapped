import { delta } from '../core/engine'
import type { Summary, Journey, Mode, XY } from '../core/types'
export const themes = {
  'Cinematic Earth': ['#062d4e', '#37745b', '#a1ce9e', '#ffbf32', '#ffffff'],
  'Dark neon': ['#070f1f', '#182f4a', '#345578', '#00e5ff', '#f7fbff'],
  'Black & gold': ['#090909', '#1c1b1a', '#584c38', '#ffc65c', '#fffbf0'],
  Satellite: ['#0a2340', '#486044', '#b7bd83', '#ff8c37', '#fff'],
  'Light minimal': ['#dce6eb', '#fafafa', '#b6c5d0', '#e83640', '#0a1728'],
  'Midnight purple': ['#100923', '#281946', '#57407b', '#fa65ef', '#fff'],
  'Realistic 3D': ['#0e3f57', '#507752', '#78905b', '#ffe185', '#fff'],
  'Transport colors': ['#070e20', '#172f4a', '#38557a', '#00e5ff', '#fff'],
}
export const colors: Record<Mode, string> = {
  Driving: '#459aff',
  Walking: '#4ce196',
  Cycling: '#ffdf44',
  Train: '#ff933f',
  Flight: '#bf80ff',
  Bus: '#6be2ec',
  Motorcycle: '#ff7894',
  Boat: '#8cd2ff',
  Other: '#fff',
}
export const cameras = [
  'Auto cinematic',
  'Fixed country',
  'Follow me',
  '3D drone',
  'Global view',
  'Heatmap reveal',
] as const
export type Options = {
  title: string
  name: string
  theme: keyof typeof themes
  camera: (typeof cameras)[number]
  color: string
  thickness: number
  opacity: number
  glow: number
  speed: number
  marker: 'Pulse' | 'Pin' | 'Dot' | 'None'
  models: boolean
  counter: boolean
  month: boolean
  dates: boolean
  labels: boolean
  stats: boolean
  duration: number
  resolution: number
  ratio: string
  fps: number
  audio?: File
  buildings?: number[][][]
}
export const defaults: Options = {
  title: '',
  name: '',
  theme: 'Cinematic Earth',
  camera: 'Auto cinematic',
  color: '#ffbf32',
  thickness: 1,
  opacity: 1,
  glow: 1,
  speed: 1,
  marker: 'Pulse',
  models: false,
  counter: true,
  month: true,
  dates: true,
  labels: true,
  stats: true,
  duration: 30,
  resolution: 1080,
  ratio: '9:16',
  fps: 30,
}
export function dimensions(o: Options) {
  const [a, b] = o.ratio.split(':').map(Number),
    scale = o.resolution / Math.min(a, b)
  return [Math.round((a * scale) / 2) * 2, Math.round((b * scale) / 2) * 2] as XY
}
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
type Track = {
  route: Journey
  start: number
  finish: number
  before: number
  coords: Float64Array
  position: number
}
export function buildStory(s: Summary) {
  let west = Infinity,
    east = -Infinity,
    north = -Infinity,
    south = Infinity,
    total = 0,
    meters = 0
  const origin = s.routes[0].startLocation[0],
    seen = new Map<string, number>()
  const tracks: Track[] = s.routes.map((r, position) => {
    const coords = r.coordinates.slice()
    let x = origin
    for (let i = 0; i < coords.length; i += 4) {
      x = coords[i] = x + delta(coords[i] - x)
      west = Math.min(west, x)
      east = Math.max(east, x)
      north = Math.max(north, coords[i + 1])
      south = Math.min(south, coords[i + 1])
    }
    const key = [...r.startLocation, ...r.endLocation].map((x) => x.toFixed(2)).join()
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    const weight =
      ((1 + Math.sqrt(r.distanceMeters / 1000)) * (1 + 0.1 * Math.log(coords.length))) /
      Math.min(3, Math.sqrt(n))
    const start = total,
      before = meters
    total += weight
    meters += r.distanceMeters
    return { route: r, start, finish: total, before, coords, position }
  })
  const cx = (west + east) / 2,
    cy = (north + south) / 2,
    cos = Math.max(0.09, Math.cos((cy * Math.PI) / 180)),
    dx = Math.max(0.005, (east - west) * cos),
    dy = Math.max(0.005, north - south)
  function at(f: number) {
    const tick = clamp(f) * total
    let lo = 0,
      hi = tracks.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (tracks[mid].finish < tick) lo = mid + 1
      else hi = mid
    }
    const track = tracks[lo],
      { coords, route } = track,
      part = clamp((tick - track.start) / (track.finish - track.start)),
      d = part * route.distanceMeters
    let left = 1,
      right = coords.length / 4 - 1
    while (left < right) {
      const mid = (left + right) >>> 1
      if (coords[mid * 4 + 3] < d) left = mid + 1
      else right = mid
    }
    const i = left * 4,
      k = clamp((d - coords[i - 1]) / (coords[i + 3] - coords[i - 1] || 1)),
      x = mix(coords[i - 4], coords[i], k),
      y = mix(coords[i - 3], coords[i + 1], k)
    const angle = Math.atan2(coords[i - 3] - coords[i + 1], (coords[i] - coords[i - 4]) * cos)
    return {
      track,
      x,
      y,
      angle,
      i,
      part,
      distance: f >= 1 ? s.meters : track.before + d + clamp(f) * s.hidden,
    }
  }
  return { tracks, at, cx, cy, cos, dx, dy, origin }
}
export type Story = ReturnType<typeof buildStory>
export function timing(p: number, o: Options) {
  const t = p * 33,
    start = 4.6,
    end = 25
  const u = clamp((t - start) / (end - start))
  // Pace changes the acceleration curve without skipping the last journey.
  const progress = u ** (1 / o.speed)
  return {
    t,
    progress,
    zoomOut: smooth((t - 24.7) / 3),
    intro: 1 - smooth((t - 2.25) / 1.25),
    final: o.stats ? smooth((t - 27.6) / 1.45) : 0,
  }
}
export function camera(story: Story, o: Options, w: number, h: number, p: number) {
  const { t, progress, zoomOut } = timing(p, o),
    { cx, cy, cos, dx, dy } = story
  const drone = o.camera === '3D drone' || o.theme === 'Realistic 3D'
  const fixed = ['Fixed country', 'Heatmap reveal'].includes(o.camera)
  const scale = Math.min((0.77 * w) / dx, (0.58 * h) / dy)
  const follow = o.camera === 'Follow me'
  const f = fixed ? 0 : 1 - zoomOut
  let x = 0,
    y = 0
  for (let i = -10; i <= 10; i++) {
    const state = story.at(progress + i * (follow ? 0.0012 : 0.003))
    x += state.x / 21
    y += state.y / 21
  }
  const zoom =
    1 +
    f * ((follow ? 2.15 : drone ? 1.6 : 0.64) + 0.16 * Math.cos(t * 0.65) + 0.8 * (1 - smooth(t / 6)))
  const k = f * (follow ? 0.96 : drone ? 0.8 : 0.53)
  const tilt = drone ? 0.73 : 1
  return {
    x: mix(cx, x, k),
    y: mix(cy, y, k),
    scale: scale * zoom,
    tilt,
    angle: fixed ? 0 : 0.042 * Math.sin(t * 0.26) + (drone ? 0.08 : 0),
    cos,
  }
}
export type Camera = ReturnType<typeof camera>
