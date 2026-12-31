import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createInput, readTimeline } from '../src/core/parser'
import { normalize, select } from '../src/core/engine'
import { initialFilter } from '../src/core/types'
const startTime = '2025-12-31T23:50:00+05:30',
  endTime = '2026-01-01T00:10:00+05:30'
const activity = {
  start: { latLng: '6°, 80°' },
  end: { latLng: '6°, 80.1°' },
  distanceMeters: 12000,
  topCandidate: { type: 'DRIVING' },
}
const journey = { startTime, endTime, activity },
  path = {
    startTime,
    endTime,
    timelinePath: [
      { point: 'geo:6,80', durationMinutesOffsetFromStartTime: '0' },
      { point: 'geo:6,80.05', durationMinutesOffsetFromStartTime: '10' },
      { point: 'geo:6,80.1', durationMinutesOffsetFromStartTime: '20' },
    ],
  }
async function load(...args: any[]) {
  const d = createInput()
  for (const arg of args) await readTimeline(new Blob([JSON.stringify(arg)]), d)
  return normalize(d)
}
test('Android, duplicated files, iOS overlap, date and time zone', async () => {
  const d = await load({ semanticSegments: [journey, journey] }, [path], [journey])
  const s = select(d, initialFilter())
  assert.equal(Math.round(s.meters), 12000)
  assert.equal(s.journeys, 1)
  assert.equal(s.seconds, 1200)
  assert.equal(Math.round(s.modes.Driving), 12000)
  assert.ok(Math.abs(select(d, { ...initialFilter(), years: ['2026'] }).meters - 6000) < 0.01)
})
test('iPhone offset path and privacy clipping', async () => {
  const d = await load([path])
  const s = select(d, initialFilter())
  assert.ok(s.meters > 11000 && s.meters < 11100)
  assert.equal(s.estimated, s.meters)
  const f = { ...initialFilter(), zones: [{ lon: 80.02, lat: 6, radius: 500, label: 'Home' }] }
  assert.ok(select(d, f).meters < s.meters * 0.51)
  assert.equal(select(d, { ...f, countHidden: true }).meters, s.meters)
})
test('legacy distance, visits excluded, raw overlap', async () => {
  const startLocation = { latitudeE7: 60000000, longitudeE7: 800000000 },
    endLocation = { latitudeE7: 60000000, longitudeE7: 801000000 }
  const duration = { startTimestamp: startTime, endTimestamp: endTime }
  const d = await load(
    {
      timelineObjects: [
        { activitySegment: { startLocation, endLocation, duration, distance: 14000 } },
        { placeVisit: { location: startLocation, duration } },
      ],
    },
    {
      locations: [
        { ...startLocation, timestampMs: String(Date.parse(startTime)) },
        { ...endLocation, timestampMs: String(Date.parse(endTime)) },
      ],
    },
  )
  assert.equal(select(d, initialFilter()).meters, 14000)
})
test('gaps and invalid coordinates', async () => {
  const p = (lat: number, t: number) => ({
    latitudeE7: lat * 1e7,
    longitudeE7: 800000000,
    timestampMs: String(1700000000000 + t * 60000),
  })
  const d = await load({ locations: [p(6, 0), p(6.01, 5), p(123, 8), p(7, 150), p(7.01, 155)] })
  const s = select(d, initialFilter())
  assert.equal(s.journeys, 2)
  assert.ok(s.meters > 2200 && s.meters < 2300)
})
test('international flight over date line', async () => {
  const d = await load([
    {
      startTime,
      endTime: '2026-01-01T02:00:00+05:30',
      activity: { start: 'geo:10,179', end: 'geo:10,-179', topCandidate: { type: 'FLYING' } },
    },
  ])
  assert.ok(select(d, initialFilter()).modes.Flight < 225000)
})
test('reject invalid, empty and no-route files', async () => {
  for (const s of ['', '{xxx', '[{}', '[]', '{"locations":[{}]}'])
    await assert.rejects(async () => {
      const d = createInput()
      await readTimeline(new Blob([s]), d)
      normalize(d)
    })
})
test('bundled demonstration', async () => {
  const s = select(
    await load(JSON.parse(readFileSync('public/data/sri-lanka.json', 'utf8'))),
    initialFilter(),
  )
  assert.equal(s.journeys, 17)
  assert.equal(s.cities.length, 13)
  assert.ok(s.meters > 1000000)
})
test('large incremental record stream', async () => {
  const d = createInput(),
    n = process.env.STRESS ? 1000000 : 25000
  const parts = []
  for (let i = 0; i < n; i += 1000)
    parts.push(
      Array.from({ length: 1000 }, (_, j) =>
        JSON.stringify({
          latitudeE7: 65000000 + ((i + j) % 2000) * 150,
          longitudeE7: 800000000,
          timestampMs: String(1660000000000 + (i + j) * 1000),
        }),
      ).join(','),
    )
  await readTimeline(
    new Blob(['{"locations":[', ...parts.flatMap((p, i) => (i ? [',', p] : [p])), ']}']),
    d,
  )
  assert.equal(d.rawSize, n)
  assert.ok(normalize(d).routes.length > 0)
})
test('independent synthetic exports retain their totals and individual filters', async () => {
  const d = await load(
    ...['android', 'iphone', 'takeout'].map((file) =>
      JSON.parse(readFileSync('public/data/' + file + '.json', 'utf8')),
    ),
  )
  const all = select(d, initialFilter())
  assert.equal(all.journeys, 3)
  assert.equal(Math.round(all.meters), 11460)
  assert.equal(Math.round(select(d, { ...initialFilter(), years: ['2024', '2026'] }).meters), 10430)
  assert.equal(Math.round(select(d, { ...initialFilter(), trips: [all.routes[1].id] }).meters), 1030)
})
test('modern rawSignals positions and accuracy filtering', async () => {
  const rawSignals = [0, 0.01, 0.02, 0.03].map((x, i) => ({
    position: {
      latLng: '6°, ' + (80 + x) + '°',
      accuracyMeters: i === 2 ? 140 : 6,
      timestamp: new Date(1700000000000 + 60000 * i).toISOString(),
    },
  }))
  const d = await load({ rawSignals, userLocationProfile: {} })
  assert.equal(d.inventory.gps, 3)
  assert.equal(d.inventory.discarded, 1)
})
test('stationary raw jitter and a visit-only file do not become journeys', async () => {
  await assert.rejects(() =>
    load({
      locations: Array.from({ length: 16 }, (_, i) => ({
        latitudeE7: 68000000,
        longitudeE7: 800000000 + (i % 2) * 2000,
        timestampMs: 1700000000000 + i * 60000,
      })),
    }),
  )
  await assert.rejects(() =>
    load([
      {
        startTime,
        endTime,
        visit: { topCandidate: { placeLocation: 'geo:6,80' } },
        timelinePath: path.timelinePath,
      },
    ]),
  )
})
test('masked segment disappears from all exported geometry, with hidden distance optionally included', async () => {
  const d = await load(JSON.parse(readFileSync('public/data/android.json', 'utf8')))
  const s = select(d, {
    ...initialFilter(),
    countHidden: true,
    zones: [{ label: 'Home', lat: 6.90005, lon: 79.85656, radius: 500 }],
  })
  assert.equal(s.routes.length, 2)
  assert.equal(Math.round(s.meters), 6850)
  assert.ok(s.hidden > 2000)
  assert.ok(s.routes.every((r) => r.coordinates.length === 8))
})
test('partial overlap counts each time interval once', async () => {
  const d = await load([
    journey,
    { ...journey, startTime: '2026-01-01T00:00:00+05:30', endTime: '2026-01-01T00:20:00+05:30' },
  ])
  assert.equal(Math.round(select(d, initialFilter()).meters), 18000)
})
