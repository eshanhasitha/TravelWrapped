import { useEffect, useRef, useState } from 'react'
import { buildStory } from '../video/story'
import type { Summary, XY } from '../core/types'
import { LocalMap } from './LocalMap'
import { readTile } from '../core/tiles'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
export default function Atlas({ s, pick }: { s: Summary; pick?: (point: XY) => void }) {
  const ref = useRef<HTMLDivElement>(null),
    [failed, setFailed] = useState(false),
    select = useRef(pick)
  const offline = import.meta.env.VITE_MAP_ENGINE === 'canvas'
  select.current = pick
  useEffect(() => {
    if (!ref.current || !s.routes.length || offline || failed) return
    let dead = false,
      dispose = () => {}
    const story = buildStory(s),
      { cx, cy, dx, dy, cos } = story
    const features: FeatureCollection = {
      type: 'FeatureCollection',
      features: story.tracks.map(({ coords }) => ({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: Array.from({ length: coords.length / 4 }, (_, i) => [
            coords[i * 4],
            coords[i * 4 + 1],
          ]),
        },
      })),
    }
    async function init() {
      if (!document.createElement('canvas').getContext('webgl2')) {
        setFailed(true)
        return
      }
      const { Map, NavigationControl, addProtocol } = await import('maplibre-gl')
      if (dead) return
      addProtocol('travelwrapped', readTile)
      const tiles = 'travelwrapped://atlas/{z}/{x}/{y}'
      const map = new Map({
        container: ref.current!,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            local: { type: 'vector', tiles: [tiles], minzoom: 0, maxzoom: 2 },
            tracks: { type: 'geojson', data: features },
          },
          layers: [
            { id: 'water', type: 'background', paint: { 'background-color': '#07101e' } },
            {
              id: 'land',
              type: 'fill',
              source: 'local',
              'source-layer': 'land',
              paint: { 'fill-color': '#172e48', 'fill-outline-color': '#365578' },
            },
            {
              id: 'glow',
              type: 'line',
              source: 'tracks',
              paint: { 'line-color': '#00e5ff', 'line-width': 10, 'line-blur': 7, 'line-opacity': 0.6 },
            },
            {
              id: 'line',
              type: 'line',
              source: 'tracks',
              paint: { 'line-color': '#52f5ff', 'line-width': 2.4 },
            },
          ],
        },
        maxZoom: 18,
        renderWorldCopies: true,
        center: [cx, cy],
      })
      dispose = () => map.remove()
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
      map.fitBounds(
        [
          [cx - dx / 2 / cos, Math.max(-85, cy - dy / 2)],
          [cx + dx / 2 / cos, Math.min(85, cy + dy / 2)],
        ],
        { duration: 0, padding: 40 },
      )
      map.on('click', (e) => select.current?.([e.lngLat.wrap().lng, e.lngLat.lat]))
      if (select.current) map.getCanvas().style.cursor = 'crosshair'
      map.on('error', () => {
        if (!dead) setFailed(true)
      })
    }
    init().catch(() => !dead && setFailed(true))
    return () => {
      dead = true
      dispose()
    }
  }, [s, offline, failed])
  if (failed || offline) return <LocalMap s={s} pick={pick} />
  return (
    <div className="atlas">
      <div ref={ref} className="size-full" />
      <small>Natural Earth · Local map</small>
    </div>
  )
}
