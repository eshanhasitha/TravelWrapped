import { cinematic } from './cinematic'
import { delta } from '../core/engine'
import { km, period, type Summary, type XY } from '../core/types'
import { layer, type Assets } from './assets'
import { Space } from './three'
import { buildStory, camera, clamp, colors, mix, smooth, themes, timing, type Options } from './story'

type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
function disk(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = fill
  c.fill()
}
function aura(c: Ctx, x: number, y: number, r: number, color: string, strength: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color + '00')
  c.save()
  c.globalAlpha *= strength
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
export function marker(c: Ctx, x: number, y: number, r: number, color: string, p: number, pin = false) {
  c.save()
  aura(c, x, y, r * 5, color, 0.5)
  if (p >= 0) {
    const f = p % 1
    c.globalAlpha *= 1 - f
    c.lineWidth = r * 0.28
    c.strokeStyle = color
    c.beginPath()
    c.arc(x, y, r * (1 + f * 3.1), 0, tau)
    c.stroke()
  }
  c.restore()
  if (pin) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - r * 1.7, y - r * 2.45)
    c.arc(x, y - r * 3.5, 2 * r, 2.59, 6.83)
    c.fill()
    y -= 3.5 * r
  }
  disk(c, x, y, r * 1.25, color)
  disk(c, x, y, r * 0.78, '#fff')
}
export function glowStroke(c: Ctx, color: string, width: number, glow: number, opacity: number) {
  c.save()
  c.lineJoin = c.lineCap = 'round'
  for (const [multiple, a] of [
    [8, 0.042],
    [4, 0.1],
    [2, 0.23],
    [1, 0.95],
    [0.34, 0.74],
  ]) {
    if (multiple > 1 && !glow) continue
    c.globalAlpha = clamp(opacity * a * (multiple > 1 ? glow : 1))
    c.lineWidth = width * multiple
    c.strokeStyle = multiple < 1 ? '#fff' : color
    c.stroke()
  }
  c.restore()
}
export function createFilm(
  canvas: HTMLCanvasElement,
  s: Summary,
  o: Options,
  assets: Assets,
  preview = false,
) {
  if (['Cinematic Earth', 'Realistic 3D', 'Satellite'].includes(o.theme) && o.camera !== 'Global view')
    return cinematic(canvas, s, o, assets, preview)
  const c = canvas.getContext('2d', { alpha: false })!,
    w = canvas.width,
    h = canvas.height,
    u = Math.min(w, h) / 540,
    story = buildStory(s),
    { cx, cy, cos, dx, dy } = story
  const [sea, land, border, primary, ink] = themes[o.theme],
    light = o.theme === 'Light minimal',
    sat = ['Cinematic Earth', 'Satellite', 'Realistic 3D'].includes(o.theme)
  const isGlobe = o.camera === 'Global view',
    drone = o.camera === '3D drone' || o.theme === 'Realistic 3D',
    heat = o.camera === 'Heatmap reveal'
  const max = Math.min(3072, Math.max(w, h) * 1.6),
    scale = Math.min((0.77 * w) / dx, (0.58 * h) / dy)
  const sw = Math.ceil(Math.min(max, Math.max(600, w * 1.6))),
    sh = Math.ceil(Math.min(max, Math.max(600, h * 1.6)))
  const sx = (scale * Math.min(sw / w, sh / h)) / 1.55
  const projected = (x: number, y: number): XY => [sw / 2 + (x - cx) * cos * sx, sh / 2 + (cy - y) * sx]
  const l = cx - sw / (2 * sx * cos),
    r = 2 * cx - l,
    top = cy + sh / (2 * sx),
    bottom = cy * 2 - top
  const base = layer(sw, sh),
    history = layer(sw, sh),
    frame = layer(sw, sh),
    globe = layer(2048, 1024)
  const globeBase = layer(2048, 1024)
  globeBase.drawImage(sat ? assets.marble : assets.lights, 0, 0, 2048, 1024)
  if (!sat) {
    globeBase.globalCompositeOperation = 'screen'
    globeBase.globalAlpha = 0.49
    globeBase.drawImage(assets.marble, 0, 0, 2048, 1024)
    globeBase.globalAlpha = 1
    globeBase.globalCompositeOperation = 'source-over'
    globeBase.fillStyle = '#08295755'
    globeBase.fillRect(0, 0, 2048, 1024)
  }
  globe.drawImage(globeBase.canvas, 0, 0)
  let space: Space | undefined
  try {
    space = new Space(globe.canvas, Math.max(480, Math.min(1536, Math.max(w, h))))
  } catch {
    /* Orthographic canvas globe and flat terrain fallback. */
  }
  base.fillStyle = sea
  base.fillRect(0, 0, sw, sh)
  function drawImageGeo(img: HTMLImageElement, x: number, y: number, dx: number, dy: number) {
    const [a, b] = projected(x, y)
    base.drawImage(img, a, b, dx * sx * cos, dy * sx)
  }
  for (const offset of [-360, 0, 360]) {
    if (sat) {
      drawImageGeo(assets.marble, -180 + offset, 90, 360, 180)
      base.fillStyle = '#05091829'
      base.fillRect(0, 0, sw, sh)
    }
    for (let type = 0; type < 4; type++) {
      if (sat && type > 0) continue
      base.lineJoin = 'round'
      base.lineWidth = type === 3 ? 0.78 : 1.2
      base.strokeStyle = type === 3 ? border + '88' : type === 2 ? border : border + 'bf'
      base.fillStyle = type === 0 ? land : sea
      for (const poly of assets.world) {
        if (
          poly[4] !== type ||
          poly[2] + offset < l ||
          poly[0] + offset > r ||
          poly[3] < bottom ||
          poly[1] > top
        )
          continue
        base.beginPath()
        for (let j = 5; j < poly.length; j += 2)
          base.lineTo(...projected(poly[j] * 0.0001 + offset, poly[j + 1] * 0.0001))
        if (type < 2 && !sat) base.fill()
        base.stroke()
      }
    }
    if (!sat && !light && o.theme !== 'Black & gold') {
      base.save()
      base.globalCompositeOperation = 'screen'
      base.globalAlpha = 0.24
      drawImageGeo(assets.lights, -180 + offset, 90, 360, 180)
      base.restore()
    }
  }
  if (r > 79 && l < 83 && bottom < 11 && top > 5 && ['Dark neon', 'Transport colors'].includes(o.theme))
    drawImageGeo(assets.relief, 79, 11, 4, 6)
  base.strokeStyle = light ? '#38414b12' : '#9bcafa0b'
  base.lineWidth = 1
  const grid = 10 ** Math.floor(Math.log10(120 / sx)) * 2
  base.beginPath()
  for (let x = Math.ceil(l / grid) * grid; x <= r; x += grid) {
    base.moveTo(...projected(x, top))
    base.lineTo(...projected(x, bottom))
  }
  for (let y = Math.ceil(bottom / grid) * grid; y <= top; y += grid) {
    base.moveTo(...projected(l, y))
    base.lineTo(...projected(r, y))
  }
  base.stroke()
  if (o.buildings) {
    for (const ring of o.buildings) {
      const verts = ring.map(([x, y]) => projected(x, y))
      base.fillStyle = border
      for (let j = 1; j < verts.length; j++) {
        const [x, y] = verts[j - 1],
          [a, b] = verts[j]
        base.beginPath()
        base.moveTo(x, y)
        base.lineTo(a, b)
        base.lineTo(a, b - 8)
        base.lineTo(x, y - 8)
        base.closePath()
        base.fill()
      }
      base.fillStyle = light ? '#fff' : '#8495a3'
      base.beginPath()
      for (const [x, y] of verts) base.lineTo(x, y - 8)
      base.fill()
    }
  }
  const cities = assets.cities.filter(([x, y]) => {
    const a = cx + delta(x - cx)
    return a >= l && a <= r && y >= bottom && y <= top
  })
  const worldHistory = isGlobe ? layer(2048, 1024) : null
  let done = 0
  const width = Math.max(1.3, (3.1 * o.thickness * u * sx) / scale)
  function line(g: Ctx, index: number, active?: ReturnType<typeof story.at>, global = false) {
    const tr = story.tracks[index],
      v = tr.coords,
      color = o.theme === 'Transport colors' ? colors[tr.route.transportationMode] : o.color
    const stop = active ? active.i : v.length
    const point = (x: number, y: number): XY =>
      global ? [((x + 180) * 2048) / 360, ((90 - y) * 1024) / 180] : projected(x, y)
    g.save()
    if (tr.route.endpoints) g.setLineDash([width * 1.7, width * 1.2])
    for (const offset of global ? [-360, 0, 360] : [0]) {
      g.beginPath()
      for (let j = 0; j < stop; j += 4) g.lineTo(...point(v[j] + offset, v[j + 1]))
      if (active) g.lineTo(...point(active.x + offset, active.y))
      const thickness = global ? 3 : width * (active ? 1.18 : 1)
      if (heat && !global) {
        g.globalCompositeOperation = 'lighter'
        for (const [mult, clr] of [
          [12, '#c33fff0d'],
          [7, '#ff611024'],
          [4, '#ff640e45'],
        ] as const) {
          g.lineWidth = thickness * mult
          g.strokeStyle = clr
          g.lineJoin = 'round'
          g.stroke()
        }
        g.globalCompositeOperation = 'source-over'
      }
      glowStroke(g, color, thickness, o.glow, o.opacity * (active ? 1 : 0.72))
    }
    g.restore()
  }
  let fallback: ImageData | undefined, bitmap: CanvasRenderingContext2D | undefined
  function globeView(lon: number, lat: number, size: number, x: number, y: number) {
    c.save()
    const glow = c.createRadialGradient(x, y, size * 0.87, x, y, size * 1.27)
    glow.addColorStop(0, '#4ccaff')
    glow.addColorStop(0.29, '#339effb0')
    glow.addColorStop(0.4, '#2077eb55')
    glow.addColorStop(1, '#1a46ac00')
    c.fillStyle = glow
    c.fillRect(x - size * 1.3, y - size * 1.3, size * 2.6, size * 2.6)
    if (space) {
      const img = space.earth(lon, lat, isGlobe)
      c.drawImage(img, x - size * 1.06, y - size * 1.06, size * 2.12, size * 2.12)
    } else {
      // Software orthographic projection for devices without WebGL 2.
      // The fallback only animates during the short opening shot. Keep its
      // software raster small; the final canvas scales it cleanly enough.
      const n = 220
      bitmap ??= layer(n, n)
      if (!fallback) fallback = globe.getImageData(0, 0, 2048, 1024)
      const out = bitmap.createImageData(n, n),
        a = (lat * Math.PI) / 180
      for (let i = 0; i < n * n; i++) {
        const px = ((i % n) * 2) / n - 1,
          py = 1 - (Math.floor(i / n) * 2) / n,
          z = Math.sqrt(1 - px * px - py * py)
        if (!Number.isFinite(z)) continue
        const v = Math.asin(py * Math.cos(a) + z * Math.sin(a)),
          u = Math.atan2(px, z * Math.cos(a) - py * Math.sin(a))
        const j =
          4 *
          (Math.floor((0.5 - v / Math.PI) * 1024) * 2048 +
            Math.floor(((u / tau + lon / 360 + 2.5) % 1) * 2048))
        for (let k = 0; k < 3; k++) out.data[4 * i + k] = fallback.data[j + k]
        out.data[4 * i + 3] = 255
      }
      bitmap.putImageData(out, 0, 0)
      c.drawImage(bitmap.canvas, x - size, y - size, size * 2, size * 2)
    }
    const shade = c.createRadialGradient(x - size * 0.22, y - size * 0.3, 0, x, y, size)
    shade.addColorStop(0, '#04102100')
    shade.addColorStop(0.72, '#04102128')
    shade.addColorStop(0.955, '#092048ad')
    shade.addColorStop(1, '#6dcaff9c')
    c.fillStyle = shade
    c.beginPath()
    c.arc(x, y, size, 0, tau)
    c.fill()
    c.restore()
  }
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 760,
    maxWidth = w * 0.9,
  ) {
    c.save()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.font = weight + ' ' + size + 'px Manrope, sans-serif'
    c.shadowColor = light && color === ink ? '#fff' : '#020611b3'
    c.shadowBlur = 5 * u
    c.fillText(str, x, y, maxWidth)
    c.restore()
  }
  const years = period(s),
    title = o.title.trim() || 'MY ' + years + ' JOURNEY'
  const stars = Array.from({ length: 450 }, (_, i) => [
    Math.abs((Math.sin(34 + i * 828.27) * 952) % 1) * w,
    Math.abs((Math.cos(i * 21.31) * 993) % 1) * h,
    ((i % 4) + 1) * 0.25 * u,
  ])
  function render(p: number) {
    const { t, progress, intro, final, zoomOut } = timing(p, o),
      state = story.at(progress),
      { track } = state,
      cam = camera(story, o, w, h, p)
    c.globalAlpha = 1
    c.fillStyle = sea
    c.fillRect(0, 0, w, h)
    if (done > track.position) {
      history.clearRect(0, 0, sw, sh)
      worldHistory?.clearRect(0, 0, 2048, 1024)
      done = 0
    }
    while (done < track.position) {
      if (worldHistory) line(worldHistory, done, undefined, true)
      else line(history, done)
      done++
    }
    frame.drawImage(base.canvas, 0, 0)
    frame.drawImage(history.canvas, 0, 0)
    line(frame, track.position, state)
    const [mx, my] = projected(cam.x, cam.y),
      factor = cam.scale / sx
    const transform = (x: number, y: number): XY => {
      const [a, b] = projected(x, y),
        X = (a - mx) * factor,
        Y = (b - my) * factor * cam.tilt
      return [
        w / 2 + X * Math.cos(cam.angle) - Y * Math.sin(cam.angle),
        h / 2 + X * Math.sin(cam.angle) + Y * Math.cos(cam.angle),
      ]
    }
    const activeColor = o.theme === 'Transport colors' ? colors[track.route.transportationMode] : o.color
    if (!isGlobe && intro < 1) {
      c.save()
      c.translate(w / 2, h / 2)
      c.rotate(cam.angle)
      c.scale(factor, factor * cam.tilt)
      c.translate(-mx, -my)
      if (drone && space)
        c.drawImage(
          space.ground(frame.canvas, assets, [l, top, r, bottom]),
          0,
          (sh * (1 - 1 / 0.832)) / 2,
          sw,
          sh / 0.832,
        )
      else c.drawImage(frame.canvas, 0, 0)
      c.restore()
      if (o.labels) {
        const occupied: XY[] = []
        for (const [lon, lat, name] of cities) {
          const [x, y] = transform(cx + delta(lon - cx), lat)
          if (
            x < 50 * u ||
            x > w - 50 * u ||
            y < h * 0.18 ||
            y > h * 0.8 ||
            occupied.some(([a, b]) => Math.abs(a - x) < 120 * u && Math.abs(b - y) < 38 * u)
          )
            continue
          occupied.push([x, y])
          disk(c, x, y, 2.3 * u, ink)
          text(name, x, y - 14 * u, 13 * u, ink, 700, 110 * u)
          if (occupied.length > 10) break
        }
      }
      for (let i = Math.max(0, done - 45); i < done; i++) {
        const v = story.tracks[i].coords
        const [x, y] = transform(v.at(-4)!, v.at(-3)!)
        marker(c, x, y, 2.7 * u, o.color, -1)
      }
      const [x, y] = transform(state.x, state.y)
      if (o.marker !== 'None' && t < 26) {
        marker(c, x, y, 6 * u, activeColor, o.marker === 'Pulse' ? t : -1, o.marker === 'Pin')
        if (o.models && space && track.route.transportationMode !== 'Other') {
          const sprite = space.model(track.route.transportationMode)
          c.save()
          c.translate(x, y)
          c.rotate(state.angle + cam.angle)
          if (Math.cos(state.angle) < 0) c.scale(1, -1)
          c.drawImage(sprite, -20 * u, -20 * u, 40 * u, 40 * u)
          c.restore()
        }
      }
      const gradient = c.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, sea + 'f0')
      gradient.addColorStop(0.27, sea + '00')
      gradient.addColorStop(0.69, sea + '00')
      gradient.addColorStop(1, sea + 'f7')
      c.fillStyle = gradient
      c.fillRect(0, 0, w, h)
    }
    if (intro > 0 || isGlobe) {
      c.save()
      c.globalAlpha = isGlobe ? 1 : intro
      c.fillStyle = '#030813'
      c.fillRect(0, 0, w, h)
      for (const [x, y, z] of stars) disk(c, x, y, z, '#a7d9ff85')
      if (isGlobe) {
        globe.drawImage(globeBase.canvas, 0, 0)
        globe.drawImage(worldHistory!.canvas, 0, 0)
        line(globe, track.position, state, true)
        if (o.marker !== 'None')
          marker(
            globe,
            ((delta(state.x) + 180) * 2048) / 360,
            ((90 - state.y) * 1024) / 180,
            5,
            activeColor,
            t,
          )
      }
      const first = story.at(0),
        target = isGlobe ? cam.x : first.x
      globeView(
        target - 44 * (1 - smooth(t / 3.1)),
        isGlobe ? cam.y : first.y,
        Math.min(w, h) * (0.385 + (isGlobe ? 0.055 : 1.3) * smooth((t - 1.65) / 2.06)),
        w / 2,
        h * 0.47,
      )
      c.restore()
    }
    if (t < 3.4) {
      c.save()
      c.globalAlpha = smooth(t / 0.55) * (1 - smooth((t - 2.08) / 1.1))
      text(title, w / 2, h * 0.48 + (1 - smooth(t / 0.85)) * 33 * u, 48 * u, 'white', 840, w * 0.86)
      if (o.name) text(o.name, w / 2, h * 0.48 + 48 * u, 19 * u, '#b2edff', 680)
      c.restore()
    }
    if (t > 2.6 && t < 28) {
      c.save()
      c.globalAlpha = smooth((t - 2.6) / 1.3) * (1 - smooth((t - 24.8) / 1.05))
      const d = new Date(track.route.day + 'T00:00Z')
      const label = d
        .toLocaleDateString('en-US', {
          ...(o.dates ? { day: 'numeric' as const } : {}),
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })
        .toUpperCase()
      const fg = isGlobe ? 'white' : ink
      if (o.month || o.dates) text(label, w / 2, h * 0.108, 20 * u, fg, 780)
      if (o.counter) text(km(state.distance) + ' KM', w / 2, h * 0.866, 40 * u, fg, 840)
      const mode = track.route.transportationMode
      if (mode !== 'Other')
        text(
          mode.toUpperCase(),
          w / 2,
          h * 0.866 + 35 * u,
          12 * u,
          light && !isGlobe ? '#172a3d' : activeColor,
          800,
        )
      c.restore()
      const reveal = smooth((t - 24.75) / 0.8) * (1 - smooth((t - 27.05) / 0.92))
      if (reveal) {
        c.save()
        c.globalAlpha = reveal
        text(
          (years.length === 4 ? 'ONE YEAR.' : 'ONE MAP.') + ' COUNTLESS JOURNEYS.',
          w / 2,
          h * 0.82,
          20 * u,
          isGlobe ? 'white' : ink,
          810,
        )
        c.restore()
      }
    }
    if (final) {
      c.save()
      c.fillStyle = 'rgba(2,6,17,' + final * 0.65 + ')'
      c.fillRect(0, 0, w, h)
      c.globalAlpha = final
      text(km(s.meters) + ' KM', w / 2, h * 0.46 + 18 * u * (1 - final), 67 * u, 'white', 850)
      text('TRAVELLED IN ' + years, w / 2, h * 0.46 + 54 * u, 17 * u, light ? '#ffaae0' : primary, 800)
      const values = [
        s.journeys + (s.journeys === 1 ? ' journey' : ' journeys'),
        Object.keys(s.days).length + (Object.keys(s.days).length === 1 ? ' active day' : ' active days'),
      ]
      if (s.cities.length && o.labels)
        values.push(s.cities.length + (s.cities.length === 1 ? ' city' : ' cities'))
      if (s.countries.length && o.labels)
        values.push(s.countries.length + ' ' + (s.countries.length === 1 ? 'country' : 'countries'))
      text(values.join('   ·   '), w / 2, h * 0.46 + 104 * u, 16 * u, '#f2f6ff', 690)
      if (s.estimated)
        text('Includes estimated distance', w / 2, h * 0.46 + 134 * u, 12 * u, '#c4cad8', 550)
      c.restore()
    }
    text(
      'Natural Earth   /   NASA   /   USGS   /   GMT   /   © OpenStreetMap contributors',
      w / 2,
      h - 15 * u,
      8.5 * u,
      light && !final && !intro && !isGlobe ? '#536578' : '#acbfd8',
      600,
    )
  }
  return {
    render,
    dispose: () => {
      space?.dispose()
      for (const x of [base, history, frame, globe, globeBase]) x.canvas.width = 1
    },
  }
}
