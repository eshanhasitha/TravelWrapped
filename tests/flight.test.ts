import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialFilter, km } from '../src/core/types'
import { normalize, select } from '../src/core/engine'
import { createInput, readTimeline } from '../src/core/parser'
import { buildStory, defaults, dimensions, timing } from '../src/video/story'
import { flight, projection } from '../src/video/flight'

async function demo() {
  const input = createInput()
  await readTimeline(new Blob([readFileSync('public/data/sri-lanka.json')]), input)
  const summary = select(normalize(input), initialFilter())
  return { summary, story: buildStory(summary) }
}
test('Cinematic Earth keeps the moving marker in the safe area and finishes with the complete network', async () => {
  const { summary, story } = await demo()
  assert.equal(km(summary.meters), '2,013.7')
  assert.equal(summary.journeys, 17)
  assert.equal(summary.cities.length, 13)
  for (const ratio of ['9:16', '16:9', '4:5', '1:1']) {
    const opts = { ...defaults, ratio }
    const [w, h] = dimensions(opts)
    for (let i = 0; i < 900; i++) {
      const p = i / 900,
        cam = flight(story, opts, w, h, p)
      const state = story.at(timing(p, opts).progress)
      const [x, y] = projection(cam, w, () => 0).project(state.x, state.y)
      assert.ok(Number.isFinite(x) && Number.isFinite(y))
      if (i >= 125 && i < 685)
        assert.ok(
          x > 0.09 * w && x < 0.91 * w && y > 0.18 * h && y < 0.75 * h,
          ratio + ' frame ' + i + ' ' + [x / w, y / h],
        )
    }
    const cam = flight(story, opts, w, h, 1)
    const { project } = projection(cam, w, () => 0)
    for (const { coords } of story.tracks) {
      for (let i = 0; i < coords.length; i += 4) {
        const [x, y] = project(coords[i], coords[i + 1])
        assert.ok(x > 0.06 * w && x < 0.94 * w && y > 0.08 * h && y < 0.65 * h)
      }
    }
  }
})
test('Projected terrain and GPS use the same camera even while tilted', async () => {
  const { story } = await demo()
  const fields = [() => 0, () => 1880, (lon: number, lat: number) => 600 + 100 * Math.sin(lon * 2 + lat)]
  for (const field of fields)
    for (const p of [0.18, 0.234, 0.44, 0.53, 0.75, 0.84, 0.96]) {
      const cam = flight(story, { ...defaults, camera: '3D drone' }, 1080, 1920, p)
      const { inverse, project } = projection(cam, 1080, field)
      for (const [x, y] of [
        [120, 320],
        [260, 700],
        [540, 960],
        [900, 1300],
      ]) {
        const out = new Float64Array(2)
        inverse(x, y, out, 0)
        const [u, v] = project(out[0], out[1])
        assert.ok(Math.hypot(x - u, y - v) < 0.6)
      }
    }
})
