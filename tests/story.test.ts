import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialFilter } from '../src/core/types'
import { normalize, select } from '../src/core/engine'
import { createInput, readTimeline } from '../src/core/parser'
import { buildStory, defaults, dimensions, timing, camera, cameras } from '../src/video/story'
test('all six camera modes stay finite and the reveal matches the dashboard', async () => {
  const input = createInput()
  await readTimeline(new Blob([readFileSync('public/data/sri-lanka.json')]), input)
  const s = select(normalize(input), initialFilter()),
    story = buildStory(s)
  assert.deepEqual(dimensions(defaults), [1080, 1920])
  for (const mode of cameras) {
    const opts = { ...defaults, camera: mode }
    let last = 0,
      prior = 0
    for (let i = 0; i < 900; i++) {
      const p = i / 900,
        t = timing(p, opts),
        c = camera(story, opts, 1080, 1920, p),
        a = story.at(t.progress)
      assert.ok(Object.values(c).every(Number.isFinite))
      assert.ok(a.distance >= last && a.track.position >= prior)
      last = a.distance
      prior = a.track.position
    }
    assert.equal(last, s.meters)
    assert.equal(prior, s.routes.length - 1)
  }
})
