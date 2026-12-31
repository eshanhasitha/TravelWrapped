import { layer, type Assets } from './assets'
import { clamp, smooth, mix, type Story } from './story'
import { projection, type Flight } from './flight'

type Ctx = CanvasRenderingContext2D
type Texture = { data: Uint32Array; w: number; h: number }
function texture(img: HTMLImageElement, w = img.naturalWidth, h = img.naturalHeight): Texture {
  const scratch = layer(w, h)
  scratch.imageSmoothingQuality = 'high'
  scratch.drawImage(img, 0, 0, w, h)
  const data = new Uint32Array(scratch.getImageData(0, 0, w, h).data.buffer)
  scratch.canvas.width = 1
  return { w, h, data }
}
// Packed red and blue lanes can be interpolated together without a carry.
// Keep the fractional sample location when the camera moves by subpixels.
function pixel(a: Uint32Array, w: number, u: number, v: number) {
  const x = u | 0,
    y = v | 0,
    i = x + y * w,
    fx = ((u - x) * 256) | 0,
    fy = ((v - y) * 256) | 0
  const m = 0xff00ff,
    n = 0xff00,
    p = a[i],
    q = a[i + 1],
    r = a[i + w],
    s = a[i + w + 1]
  const a0 = (((p & m) * (256 - fx) + (q & m) * fx) >>> 8) & m,
    a1 = (((r & m) * (256 - fx) + (s & m) * fx) >>> 8) & m
  const b0 = (p & n) * (256 - fx) + (q & n) * fx,
    b1 = (r & n) * (256 - fx) + (s & n) * fx
  return (
    (((a0 * (256 - fy) + a1 * fy) >>> 8) & m) | (((b0 * (256 - fy) + b1 * fy) >>> 16) & n) | 0xff000000
  )
}
function heightField(img: HTMLImageElement, regional: boolean) {
  const { w, h, data } = texture(img)
  return (x: number, y: number) => {
    const u = regional ? ((x - 77.5) * w) / 5 : ((x / 360 + 2.5) % 1) * w
    const v = regional ? ((12 - y) * h) / 7 : (0.5 - y / 180) * h
    if (u < 0 || u > w - 2 || v < 0 || v > h - 2) return 0
    const k = (u | 0) + w * (v | 0)
    const a = mix(data[k] & 255, data[k + 1] & 255, u % 1),
      b = mix(data[k + w] & 255, data[k + w + 1] & 255, u % 1)
    return mix(a, b, v % 1) * (regional ? 10 : 30)
  }
}
export function isRegional(story: Story) {
  return (
    Math.abs(story.cx - 80.75) + story.dx / (2 * story.cos) < 1.45 &&
    Math.abs(story.cy - 7.85) + story.dy / 2 < 2.14
  )
}
export function terrain(c: Ctx, assets: Assets, regional: boolean) {
  const { width: w, height: h } = c.canvas,
    frame = c.createImageData(w, h)
  const rgba = new Uint32Array(frame.data.buffer)
  const low = Math.min(w, h) < 700 || ((navigator as any).deviceMemory || 8) < 4
  const photo = regional ? assets.ceylon : assets.marble
  const full = regional && low ? texture(photo, 2400, 3360) : texture(photo)
  const half = regional ? texture(photo, full.w / 2, full.h / 2) : full
  const getHeight = heightField(regional ? assets.dem : assets.elevation, regional)
  // Terrain is a photographic background. Rasterize it at half linear
  // resolution and expand each sample to 2x2 output pixels; this cuts the
  // hottest per-frame CPU sampling work by roughly 4x with little visible loss.
  const sampleScale = 2
  const step = Math.min(w, h) > 820 ? 8 : 6
  const cols = Math.ceil(w / step)
  const line1 = new Float64Array(2 * (cols + 1)),
    line2 = new Float64Array(line1.length)
  function draw(cam: Flight) {
    const { project, inverse } = projection(cam, w, getHeight)
    const src = regional && cam.scale < full.w / 10 ? half : full
    const { w: tw, h: th, data } = src
    let row = line1,
      next = line2
    function fill(a: Float64Array, y: number) {
      for (let j = 0; j <= cols; j++) {
        const k = j * 2
        inverse(j * step + 0.5, y + 0.5, a, k)
        a[k] = regional ? (a[k] - 77.5) * (tw / 5) - 0.5 : (0.5 + a[k] / 360) * tw
        a[k + 1] = regional ? (12 - a[k + 1]) * (th / 7) - 0.5 : (0.5 - a[k + 1] / 180) * th
      }
    }
    fill(row, 0)
    for (let top = 0; top < h; top += step) {
      fill(next, top + step)
      for (let y = top; y < Math.min(top + step, h); y += sampleScale) {
        const fraction = (y - top) / step
        let u = mix(row[0], next[0], fraction),
          v = mix(row[1], next[1], fraction)
        for (let j = 0, x = 0; j < cols; j++) {
          const k = j * 2 + 2,
            U = mix(row[k], next[k], fraction),
            V = mix(row[k + 1], next[k + 1], fraction)
          const du = (U - u) / step,
            dv = (V - v) / step
          for (let stop = Math.min(w, x + step); x < stop; x += sampleScale, u += du * sampleScale, v += dv * sampleScale) {
            const color = regional
              ? u >= 0 && v >= 0 && u < tw - 1 && v < th - 1
                ? pixel(data, tw, u, v)
                : 0xff4d2d05
              : pixel(data, tw, clamp((u + tw * 3) % tw, 0, tw - 1.01), clamp(v, 0, th - 1.01))
            for (let yy = y; yy < Math.min(y + sampleScale, h); yy++)
              for (let xx = x; xx < Math.min(x + sampleScale, stop); xx++) rgba[xx + yy * w] = color
          }
          u = U
          v = V
        }
      }
      const old = row
      row = next
      next = old
    }
    c.putImageData(frame, 0, 0)
    return project
  }
  return draw
}

// Sunlit orthographic Earth. The view is evaluated at output resolution.
// Its tangent-plane scale matches the local perspective camera at handoff.
export function orbit(c: Ctx, assets: Assets) {
  const { width: w, height: h } = c.canvas,
    small = Math.min(w, h)
  const photo = texture(assets.marble),
    clouds = texture(assets.sky),
    night = texture(assets.lights, 2048, 1024)
  const frame = c.createImageData(w, h)
  let seed = 1904
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const stars = Array.from({ length: 1600 }, () => [random() * w, random() * h, random() ** 5])
  return (t: number, cam: Flight) => {
    const f = smooth((t - 1.8) / 1.65)
    const angle = cam.x - 32 * (1 - smooth((t + 0.62) / 3.65))
    const a = ((cam.y + 6 * (1 - f)) * Math.PI) / 180
    const radius = Math.exp(
      mix(Math.log((0.475 + t * 0.049) * small), Math.log((cam.scale * 180) / Math.PI), f),
    )
    const cx = w / 2,
      cy = mix(h * 0.42, cam.top, f)
    const sa = Math.sin(a),
      ca = Math.cos(a)
    const dest = frame.data,
      solarZ = 0.18 + smooth(t / 2.37) * 0.43
    for (let y = 0; y < h; y++) {
      const Y = (cy - y) / radius,
        H = 1 - Y * Y
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
        const X = (x - cx) / radius,
          z2 = H - X * X
        if (z2 <= 0) {
          const rim = Math.max(0, 1 + z2 * 2.2) ** 5 * (0.62 + 0.35 * Y - 0.24 * X)
          dest[i] = 2 + 23 * rim
          dest[i + 1] = 6 + 108 * rim
          dest[i + 2] = 15 + 198 * rim
          dest[i + 3] = 255
          continue
        }
        const Z = Math.sqrt(z2)
        const v = clamp(0.5 - Math.asin(clamp(Y * ca + Z * sa, -1, 1)) / Math.PI, 0, 0.998)
        const u = (Math.atan2(X, Z * ca - Y * sa) / (2 * Math.PI) + angle / 360 + 3.5) % 1
        const p = pixel(photo.data, photo.w, u * (photo.w - 1.01), v * photo.h)
        const cloud =
          (pixel(clouds.data, clouds.w, ((u + t * 0.0007) % 1) * (clouds.w - 1.01), v * clouds.h) &
            255) /
          255
        const sun = clamp(0.73 * Y - 0.56 * X + solarZ * Z)
        const city = night.data[((u * night.w) | 0) + ((v * night.h) | 0) * night.w]
        const lights = clamp(((city & 255) - 13) / 115) * (1 - smooth(sun * 3))
        const lit = mix(0.09 + 1.04 * Math.sqrt(sun), 1, f)
        const edge = (1 - Z) ** 3,
          rim = edge * (0.33 + sun * 1.35),
          air = (1 - Z) * 0.21
        const k = clamp(cloud * 1.09)
        const sh = (1 - k) * lit
        const white = k * lit * 242
        const water = clamp((((p >> 16) & 255) - (p & 255)) / 52)
        const glint = water * 78 * Math.max(0, -0.325 * X + 0.368 * Y + 0.871 * Z) ** 44 * lit
        dest[i] = (p & 255) * sh + white + rim * 92 + air * 30 + glint + 2 + lights * 225
        dest[i + 1] =
          (((p >> 8) & 255) + 24 * water) * sh + white + rim * 163 + air * 98 + glint + 5 + lights * 153
        dest[i + 2] =
          (((p >> 16) & 255) + 36 * water) * sh +
          white +
          rim * 219 +
          air * 196 +
          glint +
          10 +
          lights * 72
        dest[i + 3] = 255
      }
    }
    c.putImageData(frame, 0, 0)
    c.save()
    for (const [x, y, z] of stars) {
      if ((x - cx) ** 2 + (y - cy) ** 2 < radius * radius) continue
      c.globalAlpha = z * 0.77
      c.fillStyle = '#d7ebff'
      const r = ((0.45 + z * 1.65) * small) / 900
      c.fillRect(x, y, r, r)
    }
    c.globalAlpha = 1 - f
    const x = cx - radius * 0.52,
      y = cy - radius * 0.854
    const g = c.createRadialGradient(x, y, 0, x, y, small * 0.52)
    g.addColorStop(0, '#fffcefef')
    g.addColorStop(0.057, '#ffdda3ae')
    g.addColorStop(0.22, '#ffa25a48')
    g.addColorStop(1, '#eb985100')
    c.globalCompositeOperation = 'screen'
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.restore()
  }
}
