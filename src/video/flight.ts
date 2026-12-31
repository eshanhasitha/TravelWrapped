import { clamp, mix, smooth, timing, type Story, type Options } from './story'

// Sample the journey in movie time. This keeps camera movement independent
// of GPS frequency, scrubbing direction and the encoder's frame rate.
function pose(story: Story, o: Options, w: number, h: number, p: number) {
  const { t, progress, zoomOut } = timing(p, o)
  const { cx, cy, dx, dy, cos } = story
  const fixed = o.camera === 'Fixed country' || o.camera === 'Heatmap reveal'
  const drone = o.camera === '3D drone'
  const follow = o.camera === 'Follow me'
  const endScale = Math.min((0.79 * w) / dx, (0.545 * h) / dy)
  const first = story.at(0)
  const phase = smooth((t - 2.75) / 2.3)
  const activity = fixed ? 0 : 1 - zoomOut
  const yaw = (0.2 * Math.cos(0.4 * t + 0.4) - 0.14 * Math.sin(0.23 * t) + 0.04) * activity * phase
  const pitch =
    (drone ? 0.86 : follow ? 0.67 : 0.61 + 0.14 * Math.sin(t * 0.66 - 2.2)) * activity * phase
  const focus = story.at(progress)
  let x = 0,
    y = 0,
    sum = 0
  const samples = []
  for (let j = -24; j <= 24; j++) {
    const weight = Math.exp(-0.5 * (j / 8) ** 2)
    const pos = story.at(timing((t + (j + 1) * (follow ? 0.036 : 0.065)) / 33, o).progress)
    x += pos.x * weight
    y += pos.y * weight
    sum += weight
    samples.push([pos.x, pos.y, weight])
  }
  x /= sum
  y /= sum
  let spread = 0
  for (const [a, b, k] of samples) {
    const u = (a - x) * cos,
      v = y - b
    const right = u * Math.cos(yaw) - v * Math.sin(yaw),
      down = (u * Math.sin(yaw) + v * Math.cos(yaw)) * Math.cos(pitch)
    spread += k * ((right / w) ** 2 + (down / h) ** 2)
  }
  // Smoothly back up at high travel speed, and anticipate gaps between trips.
  const maxZoom = endScale * (follow ? 6.6 : drone ? 6.1 : 5.65)
  const fit = 1 / Math.sqrt(1 / maxZoom ** 2 + spread / sum / (follow ? 0.145 : 0.198) ** 2)
  const access =
    1 /
    Math.sqrt(((((focus.x - x) * cos) / w) ** 2 + ((focus.y - y) / h) ** 2) / 0.235 ** 2 + 1 / fit ** 2)
  const zoom = 1 / Math.sqrt(1 / fit ** 2 + 1 / (Math.max(access, 1e-8) * 2.4) ** 2)
  const safe = Math.max(endScale * 0.78, zoom)
  const initial = Math.min(0.85 * endScale, 0.19 * Math.min(w, h))
  const stageScale = Math.exp(mix(Math.log(initial), Math.log(mix(endScale, safe, activity)), phase))
  const ox = mix(cx, x, activity)
  const oy = mix(cy, y, activity)
  const cameraX = mix(fixed ? cx : first.x, ox, phase)
  const cameraY = mix(fixed ? cy : first.y, oy, phase)
  const center = mix(0.485, o.stats ? 0.365 : 0.49, zoomOut)
  return {
    x: cameraX,
    y: cameraY,
    scale: stageScale,
    cos,
    yaw,
    pitch,
    top: mix(0.5, center, phase) * h,
    eye: Math.max(w, h) * 1.48,
  }
}
// Low-pass the lens and the target separately. Fractional resampling avoids
// sub-frame quantization during high-acceleration turns or changes in zoom.
export function flight(story: Story, o: Options, w: number, h: number, p: number) {
  const result = pose(story, o, w, h, p)
  let sum = 0,
    x = 0,
    y = 0,
    log = 0
  for (let j = -10; j <= 10; j++) {
    const weight = Math.exp(-0.5 * (j / 3.8) ** 2)
    const cam = j === 0 ? result : pose(story, o, w, h, clamp(p + (j * 0.073) / 33))
    sum += weight
    x += weight * cam.x
    y += weight * cam.y
    log += weight * Math.log(cam.scale)
  }
  return { ...result, x: x / sum, y: y / sum, scale: Math.exp(log / sum) }
}
export type Flight = ReturnType<typeof flight>
export function projection(cam: Flight, w: number, height: (x: number, y: number) => number) {
  const { cos, scale, eye, yaw, pitch, top } = cam
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  // Limit vertical exaggeration for neighbourhood-scale paths.
  const relief = (Math.min(4.2, (w / scale) * 3.7) * scale) / 111195
  function project(lon: number, lat: number): [number, number] {
    const x = (lon - cam.x) * scale * cos,
      y = (cam.y - lat) * scale
    const u = x * ca - y * sa,
      v = x * sa + y * ca
    const z = height(lon, lat) * relief
    const d = eye / Math.max(0.28 * eye, eye - sp * v - cp * z)
    return [w / 2 + u * d, top + (v * cp - sp * z) * d]
  }
  function inverse(sx: number, sy: number, point: Float64Array, index: number) {
    const X = sx - w / 2,
      Y = sy - top
    let z = 0,
      lon = 0,
      lat = 0
    const div = 1 / (eye * cp + Y * sp)
    // Screen ray against a height field. Use the same camera in both directions.
    for (let j = 0; j < 4; j++) {
      const v = (Y * eye + z * (eye * sp - Y * cp)) * div
      const u = X * (1 - (v * sp + z * cp) / eye)
      lon = cam.x + (u * ca + v * sa) / (scale * cos)
      lat = cam.y - (v * ca - u * sa) / scale
      if (j === 3) break
      const next = height(lon, lat) * relief
      if (Math.abs(next - z) < 0.19) break
      z = j === 0 ? next : mix(z, next, 0.74)
    }
    point[index] = lon
    point[index + 1] = lat
  }
  return { project, inverse }
}
