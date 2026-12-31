import { km, period, type Summary, type XY } from '../core/types'
import { delta } from '../core/engine'
import { buildStory, clamp, mix, smooth, timing, type Options } from './story'
import { layer, type Assets, type City } from './assets'
import { isRegional, orbit, terrain } from './terrain'
import { flight } from './flight'
import { Space } from './three'

const golden = '#ffcf69'
const tau = 2 * Math.PI
const months =
  'January February March April May June July August September October November December'.split(' ')
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
export function cinematic(
  canvas: HTMLCanvasElement,
  s: Summary,
  o: Options,
  assets: Assets,
  preview = false,
) {
  const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const w = canvas.width,
    h = canvas.height,
    mid = w / 2,
    u = Math.min(w, h) / 540
  const story = buildStory(s),
    years = period(s),
    region = isRegional(story)
  const shot =
    o.theme === 'Realistic 3D' && o.camera === 'Auto cinematic'
      ? { ...o, camera: '3D drone' as const }
      : o
  const draw = terrain(c, assets, region)
  // Use a smaller transient globe to keep playback responsive in the editor.
  // The export uses native dimensions, as do the map and all of the type.
  const factor = preview ? Math.min(1, 340 / Math.min(w, h)) : 1
  const opening = factor < 1 ? layer(Math.round(w * factor), Math.round(h * factor)) : c
  let earth: ReturnType<typeof orbit> | undefined
  let vehicle: Space | undefined
  if (o.models) {
    try {
      vehicle = new Space(document.createElement('canvas'), 192)
    } catch {
      /* leave the navigation marker active */
    }
  }
  const cities: City[] = o.labels
    ? assets.cities.filter(
        ([x, y]) =>
          Math.abs(delta(x - story.cx)) * story.cos < story.dx * 0.55 + 0.2 &&
          Math.abs(y - story.cy) < story.dy * 0.55 + 0.2,
      )
    : []
  if (region && o.labels) cities.push([80.743, 6.942, 'Nanu Oya', 15000])
  const names = new Map<string, string>()
  function named([lon, lat]: XY) {
    if (!o.labels) return ''
    const key = lon.toFixed(3) + ',' + lat.toFixed(3)
    if (names.has(key)) return names.get(key)!
    let name = '',
      best = 0.028 ** 2
    for (const [x, y, label] of cities) {
      const diff = (delta(x - lon) * story.cos) ** 2 + (y - lat) ** 2
      if (diff < best) {
        name = label
        best = diff
      }
    }
    names.set(key, name)
    return name
  }
  function text(
    str: string,
    x: number,
    y: number,
    pt: number,
    weight = 740,
    color = 'white',
    spacing = 0,
    max = 0.89 * w,
    align: CanvasTextAlign = 'center',
  ) {
    c.save()
    c.textBaseline = 'middle'
    c.textAlign = align
    c.font = weight + ' ' + pt * u + 'px Inter, sans-serif'
    c.letterSpacing = spacing * u + 'px'
    c.fillStyle = color
    c.fillText(str, x, y, max)
    c.restore()
  }
  function dot(x: number, y: number, r: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.arc(x, y, r * u, 0, tau)
    c.fill()
  }
  function shade(start: number, end: number, a: string, b: string) {
    const grad = c.createLinearGradient(0, start * h, 0, end * h)
    grad.addColorStop(0, a)
    grad.addColorStop(1, b)
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
  }
  function fog(t: number, opening: boolean) {
    const blend = smooth((t - 2.37) / 1.01) * (1 - smooth((t - 3.41) / 0.86))
    c.save()
    if (blend) {
      c.fillStyle = 'rgba(224,243,255,' + blend ** 2 * 0.93 + ')'
      c.fillRect(0, 0, w, h)
      c.globalAlpha = blend
      const k = 1.1 + 1.4 * smooth((t - 2.6) / 1.6)
      c.drawImage(assets.clouds, mid - k * w, h * 0.5 - k * h * 0.51, 2 * w * k, h * k)
    }
    if (!opening) {
      c.globalAlpha = 0.33
      c.drawImage(
        assets.clouds,
        w * (0.015 * t - 0.38),
        h * (-0.21 + 0.012 * Math.sin(t * 0.4)),
        w * 1.7,
        h * 0.47,
      )
      c.globalAlpha = 0.19
      c.drawImage(assets.clouds, -w * t * 0.017, h * 0.725, 1.8 * w, h * 0.57)
      const g = c.createRadialGradient(mid, h * 0.46, w * 0.1, mid, h * 0.47, Math.hypot(w, h) * 0.54)
      g.addColorStop(0, '#08152100')
      g.addColorStop(0.57, '#000d1911')
      g.addColorStop(1, '#00122598')
      c.globalAlpha = 1
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }
    c.restore()
  }
  function intro(t: number) {
    c.save()
    const rise = smooth(t / 1.2)
    shade(0.43, 1, '#00081500', '#010812f2')
    c.globalAlpha = (0.72 + 0.28 * rise) * (1 - smooth((t - 1.8) / 0.82))
    const y = h * 0.73 + (1 - rise) * 13 * u,
      k = Math.min(1, (h / w) * 0.56 + 0.18)
    c.shadowColor = '#031121a0'
    c.shadowBlur = 13 * u
    if (!o.title.trim()) {
      text('M Y', mid, y - 75 * u * k, 17 * k, 730, golden, 3.5)
      text(years, mid, y, 106 * k, 830, '#ffffff', -5.2, w * 0.81)
      text('JOURNEY', mid + 5 * u, y + 76 * u * k, 20 * k, 640, '#ffffff', 9.4)
    } else text(o.title.trim(), mid, y, 52, 780, '#fff', -1)
    if (o.name) text(o.name, mid, h * 0.917, 18, 650, '#fff', 0.65)
    c.restore()
  }
  function path(
    project: (lon: number, lat: number) => XY,
    state: ReturnType<typeof story.at>,
    active: boolean,
    t: number,
  ) {
    const width = u * o.thickness * (active ? 5.3 : 3.65) * (1 - 0.18 * smooth((t - 24.9) / 2.6))
    const lines = [new Path2D(), new Path2D()]
    for (
      let index = active ? state.track.position : 0;
      index < (active ? state.track.position + 1 : state.track.position);
      index++
    ) {
      const { route, coords } = story.tracks[index],
        line = lines[+route.endpoints]
      let X = -Infinity,
        Y = 0
      const n = active ? state.i : coords.length
      for (let j = 0; j < n; j += 4) {
        const [x, y] = project(coords[j], coords[j + 1])
        if (j === 0) line.moveTo(x, y)
        else if ((x - X) ** 2 + (y - Y) ** 2 < 0.65 * u * u && j + 4 < n) continue
        else line.lineTo(x, y)
        X = x
        Y = y
      }
      if (active) line.lineTo(...project(state.x, state.y))
    }
    c.save()
    c.lineJoin = c.lineCap = 'round'
    const alpha = o.opacity * (active ? 1 : 0.86 + 0.12 * smooth((t - 24.5) / 2))
    for (const i of [0, 1]) {
      const stroke = (color: string, k: number, opacity: number) => {
        c.strokeStyle = color
        c.lineWidth = width * k
        c.globalAlpha = alpha * opacity
        c.stroke(lines[i])
      }
      if (i) c.setLineDash([width * 2, width * 1.8])
      if (o.camera === 'Heatmap reveal') {
        stroke('#ff291d', 11, 0.17)
        stroke('#ff6a22', 6, 0.35)
      }
      stroke('#081018', 1.83, 0.65)
      if (o.glow) {
        stroke(o.color, 6.7, 0.055 * o.glow)
        stroke(o.color, 3.55, 0.115 * o.glow)
        stroke(o.color, 2.12, 0.19 * o.glow)
      }
      stroke(o.color, 1, 1)
      stroke('#fffadf', active ? 0.5 : 0.36, active ? 0.93 : 0.7)
    }
    c.restore()
  }
  function marker(x: number, y: number, t: number) {
    const pulse = (t * 1.34) % 1
    c.save()
    const g = c.createRadialGradient(x, y, 4 * u, x, y, 36 * u)
    g.addColorStop(0, o.color + 'df')
    g.addColorStop(1, o.color + '00')
    c.fillStyle = g
    c.fillRect(x - 36 * u, y - 36 * u, 72 * u, 72 * u)
    if (o.marker === 'Pulse') {
      c.globalAlpha = 1 - pulse
      c.strokeStyle = '#fffadc'
      c.lineWidth = 1.7 * u
      c.beginPath()
      c.arc(x, y, (12 + 22 * pulse) * u, 0, tau)
      c.stroke()
      c.globalAlpha = 1
    }
    if (o.marker === 'Pin') {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - 10 * u, y - 14 * u)
      c.arc(x, y - 21 * u, 12 * u, 2.56, 6.87)
      c.fillStyle = o.color
      c.fill()
      y -= 21 * u
    }
    dot(x, y, 10, '#412506')
    dot(x, y, 8.9, '#fff')
    dot(x, y, 6.6, o.color)
    dot(x, y, 3.6, '#fff')
    c.restore()
  }
  function top(t: number, progress: number, state: ReturnType<typeof story.at>) {
    const { track, part } = state
    const day = track.route.day
    const [year, m, d] = day.split('-')
    const place = track.position
    const label = (o.dates ? d + ' ' : '') + months[+m - 1] + ' ' + year
    const x = 0.071 * w,
      y = h * 0.078
    c.save()
    c.fillStyle = '#ffffff45'
    c.fillRect(x, y, w - 2 * x, 1.7 * u)
    c.fillStyle = golden
    c.fillRect(x, y, (w - 2 * x) * progress, 1.7 * u)
    dot(x + (w - 2 * x) * progress, y + 0.9 * u, 2.8, golden)
    if (o.dates || o.month) text(label, x, y + 26 * u, 20, 730, '#fff', -0.5, w * 0.58, 'left')
    text(
      String(place + 1).padStart(2, '0') + '  /  ' + String(story.tracks.length).padStart(2, '0'),
      w - x,
      y + 26 * u,
      14,
      660,
      '#fefbee',
      1,
      w * 0.23,
      'right',
    )
    const a = named(track.route.startLocation),
      b = named(track.route.endLocation)
    const mode = track.route.transportationMode
    const name = a && b && a !== b ? a + '  →  ' + b : b || a
    const base = h * 0.858
    if (o.counter) {
      const count = state.distance < 1000 ? km(state.distance) : number.format(state.distance / 1000)
      text(count + ' km', mid, base, 47, 805, '#fff', -1.9)
    }
    const f = smooth(part / 0.14)
    if (mode !== 'Other') text(mode.toUpperCase(), mid, base + 39 * u, 13, 720, golden, 3)
    if (name) text(name, mid, base - (o.counter ? 51 : 0) * u + (1 - f) * 4 * u, 21, 650, '#fff', -0.4)
    c.restore()
  }
  function recap(t: number, final: number) {
    c.save()
    c.globalAlpha = final
    const y = h * 0.766 + (1 - final) * 11 * u,
      ratio = Math.min(1, h / u / 880)
    text('TRAVELLED IN ' + years, mid, y - 0.057 * h, 14 * ratio, 730, golden, 2.8)
    text(km(s.meters) + ' km', mid, y + 0.004 * h, 58 * ratio, 830, 'white', -2.3)
    const days = Object.keys(s.days).length
    const stats: [[number, string], ...[number, string][]] = [
      [s.journeys, s.journeys === 1 ? 'Journey' : 'Journeys'],
      [days, days === 1 ? 'Active day' : 'Active days'],
    ]
    if (o.labels && s.cities.length)
      stats.push([s.cities.length, s.cities.length === 1 ? 'City' : 'Cities'])
    if (o.labels && s.countries.length)
      stats.push([s.countries.length, s.countries.length === 1 ? 'Country' : 'Countries'])
    const span = Math.min(0.84 * w, stats.length * 129 * u),
      left = (w - span) * 0.5
    stats.forEach(([n, item], i) => {
      const x = left + (span * (i + 0.5)) / stats.length
      const f = smooth((t - 28 - i * 0.125) / 0.96)
      c.globalAlpha = f
      text(n.toLocaleString('en-US'), x, y + h * 0.082 + (1 - f) * 8 * u, 25 * ratio, 760)
      text(item, x, y + h * 0.113 + (1 - f) * 8 * u, 13 * ratio, 540, '#e4edf2', 0.1)
    })
    c.globalAlpha = final
    if (s.estimated)
      text('Includes estimated distance', mid, h * 0.927, 11.5 * ratio, 530, '#d0dce4', 0.15)
    c.restore()
  }
  function render(p: number) {
    const { t, progress, final, zoomOut } = timing(p, o)
    const frame = flight(story, shot, w, h, p)
    const state = story.at(progress),
      { track } = state
    if (t < 3.43) {
      earth ??= orbit(opening, assets)
      earth(t, { ...frame, top: frame.top * factor, scale: frame.scale * factor })
      if (opening !== c) c.drawImage(opening.canvas, 0, 0, w, h)
      if (t < 2.7) intro(t)
      fog(t, true)
    } else {
      earth = undefined
      const project = draw(frame)
      if (!region) {
        c.save()
        c.strokeStyle = '#e3edf06b'
        c.lineWidth = 0.7 * u
        for (const line of assets.world) {
          if (line[4] !== 0 && line[4] !== 3) continue
          if (line[1] > frame.y + (h * 2) / frame.scale || line[3] < frame.y - (h * 2) / frame.scale)
            continue
          if (
            line[2] < frame.x - (w * 2) / frame.scale / frame.cos ||
            line[0] > frame.x + (w * 2) / frame.scale / frame.cos
          )
            continue
          c.beginPath()
          for (let j = 5; j < line.length; j += 2)
            c.lineTo(...project(line[j] * 0.0001, line[j + 1] * 0.0001))
          c.stroke()
        }
        c.restore()
      }
      if (o.buildings)
        for (const ring of o.buildings) {
          c.beginPath()
          for (const [a, b] of ring) c.lineTo(...project(a, b))
          c.closePath()
          c.fillStyle = '#d7e2deb5'
          c.strokeStyle = '#365860'
          c.lineWidth = u
          c.stroke()
          c.fill()
        }
      fog(t, false)
      const sky = c.createLinearGradient(0, 0, 0, h * 0.58)
      sky.addColorStop(0, '#d9ecff78')
      sky.addColorStop(1, '#90cafa00')
      c.fillStyle = sky
      c.fillRect(0, 0, w, h * 0.58)
      shade(0, 0.27, '#010c1bf0', '#04132100')

      path(project, state, false, t)
      path(project, state, true, t)
      shade(0.648 - 0.1 * zoomOut, 0.936, '#00101900', '#020c19fa')
      const [x, y] = project(state.x, state.y)
      const occupied: XY[] = []
      const dest = named(track.route.endLocation),
        origin = named(track.route.startLocation)
      const ranked = cities.slice(0, 120).sort((a, b) => {
        const rank = (q: City) =>
          zoomOut < 0.6 && (q[2] === dest || q[2] === origin)
            ? 0
            : region &&
                ['Colombo', 'Jaffna', 'Kandy', 'Galle', 'Ella', 'Anuradhapura', 'Arugam Bay'].includes(
                  q[2],
                )
              ? 1
              : 2
        return rank(a) - rank(b)
      })
      for (const [a, b, name] of ranked) {
        const [X, Y] = project(story.cx + delta(a - story.cx), b)
        const major = name === dest || name === origin
        const k = major ? 16 : 13
        const dx = (name.length * k * 0.29 + 6) * u
        const end = 0.732 - 0.074 * zoomOut
        let alpha = clamp(
          Math.min(
            (X - dx) / u,
            (w - X - dx) / u,
            (Y - (0.146 - 0.11 * zoomOut) * h) / u,
            (end * h - Y) / u,
          ) / 23,
        )
        if (
          alpha <= 0 ||
          occupied.some(([p, q]) => Math.abs(p - X) < dx + 47 * u && Math.abs(q - Y) < 31 * u)
        )
          continue
        if (!major && occupied.length >= 6) continue
        occupied.push([X, Y])
        if (!major) alpha *= 0.86
        if (o.marker !== 'None' && t < 26) {
          const over = Math.hypot(Math.max(0, Math.abs(x - X) - dx + 5 * u), Math.abs(y - Y + 15 * u))
          alpha *= smooth((over / u - 12) / 17)
        }
        c.save()
        c.globalAlpha = alpha
        c.shadowBlur = 6 * u
        c.shadowColor = '#000'
        dot(X, Y, 4.6, '#122024')
        dot(X, Y, 3.1, major ? golden : '#fff')
        c.font = '730 ' + k * u + 'px Inter, sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'bottom'
        c.lineJoin = 'round'
        c.lineWidth = 2.4 * u
        c.strokeStyle = '#0a1a21ad'
        c.strokeText(name, X, Y - 7 * u)
        c.fillStyle = '#fffcf1'
        c.fillText(name, X, Y - 7 * u)
        c.restore()
      }
      if (o.marker !== 'None' && t < 26) {
        marker(x, y, t)
        if (vehicle && track.route.transportationMode !== 'Other') {
          c.save()
          c.translate(x, y)
          c.rotate(state.angle + frame.yaw)
          if (Math.cos(state.angle) < 0) c.scale(1, -1)
          c.drawImage(vehicle.model(track.route.transportationMode), -21 * u, -21 * u, 42 * u, 42 * u)
          c.restore()
        }
      }
      const labelAlpha = smooth((t - 3.63) / 0.8) * (1 - smooth((t - 24.96) / 0.84))
      if (labelAlpha) {
        c.save()
        c.globalAlpha = labelAlpha
        top(t, progress, state)
        c.restore()
      }
      if (t > 25 && t < 28) {
        c.save()
        c.globalAlpha = smooth((t - 25.14) / 0.82) * (1 - smooth((t - 27.13) / 0.8))
        text(
          (years.length === 4 ? 'ONE YEAR.' : 'ONE MAP.') + ' COUNTLESS JOURNEYS.',
          mid,
          h * 0.789,
          19,
          720,
          '#fff',
          1.3,
        )
        c.restore()
      }
      if (final) recap(t, final)
    }
    c.save()
    c.shadowBlur = 3 * u
    c.shadowColor = '#010915'
    text(
      region
        ? '© ESA WorldCover 2021   /   © OpenStreetMap contributors   /   NASA   /   USGS'
        : 'NASA   /   Natural Earth   /   USGS   /   GMT',
      mid,
      h - 13 * u,
      8.7,
      520,
      '#cedce5',
      0,
      w * 0.93,
    )
    c.restore()
  }
  return {
    render,
    dispose: () => {
      earth = undefined
      vehicle?.dispose()
    },
  }
}
