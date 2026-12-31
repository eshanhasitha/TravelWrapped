import { useEffect, useRef, useState } from 'react'
import type { Summary, XY } from '../core/types'
import { delta } from '../core/engine'
import { buildStory } from '../video/story'
import { getAssets } from '../video/assets'
import { Plus, Minus, LocateFixed } from 'lucide-react'
type Props = { s: Summary; pick?: (p: XY) => void }
export function LocalMap({ s, pick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    handlers = useRef({ zoom: (_: number) => {} }),
    handler = useRef(pick),
    [error, set] = useState(false)
  handler.current = pick
  useEffect(() => {
    const el = canvas.current!,
      c = el.getContext('2d')!,
      story = buildStory(s)
    let dead = false,
      task = 0
    let x = story.cx,
      y = story.cy,
      zoom = 1,
      scale = 1,
      w = 0,
      h = 0
    const { cos } = story
    let start: XY | undefined,
      moved = false,
      cx = x,
      cy = y
    const map = (a: number, b: number): XY => [w / 2 + (a - x) * scale * cos, h / 2 + (y - b) * scale]
    function draw() {
      if (task || dead) return
      task = requestAnimationFrame(async () => {
        task = 0
        w = el.clientWidth
        h = el.clientHeight
        if (!w || !h) return
        el.width = 2 * w
        el.height = 2 * h
        c.setTransform(2, 0, 0, 2, 0, 0)
        scale = zoom * Math.min((w * 0.78) / story.dx, (h * 0.82) / story.dy)
        c.fillStyle = '#071221'
        c.fillRect(0, 0, w, h)
        try {
          const a = await getAssets()
          if (dead) return
          for (const offset of [-360, 0, 360]) {
            for (const poly of a.world) {
              const type = poly[4]
              if (
                poly[2] + offset < x - w / 2 / scale / cos ||
                poly[0] + offset > x + w / 2 / scale / cos ||
                poly[1] > y + h / 2 / scale ||
                poly[3] < y - h / 2 / scale
              )
                continue
              c.beginPath()
              for (let i = 5; i < poly.length; i += 2)
                c.lineTo(...map(poly[i] / 10000 + offset, poly[i + 1] / 10000))
              c.fillStyle = type === 0 ? '#172d49' : '#071221'
              c.strokeStyle = type === 3 ? '#36557788' : '#386188'
              c.lineWidth = 0.75
              if (type < 2) c.fill()
              c.stroke()
            }
            const [u, v] = map(79 + offset, 11)
            if (u < w && v < h && u + 4 * cos * scale > 0 && v + 6 * scale > 0)
              c.drawImage(a.relief, u, v, 4 * cos * scale, 6 * scale)
          }
        } catch {
          set(true)
        }
        c.lineJoin = 'round'
        c.lineCap = 'round'
        c.strokeStyle = '#32edff'
        c.shadowBlur = 8
        c.shadowColor = '#00bfff'
        c.lineWidth = 2.15
        for (const { coords, route } of story.tracks) {
          c.beginPath()
          c.setLineDash(route.endpoints ? [4, 3] : [])
          for (let i = 0; i < coords.length; i += 4) c.lineTo(...map(coords[i], coords[i + 1]))
          c.stroke()
        }
        c.shadowBlur = 0
      })
    }
    function press(e: PointerEvent) {
      el.setPointerCapture(e.pointerId)
      start = [e.clientX, e.clientY]
      moved = false
      cx = x
      cy = y
    }
    function move(e: PointerEvent) {
      if (!start) return
      const dx = e.clientX - start[0],
        dy = e.clientY - start[1]
      if (Math.hypot(dx, dy) > 3) moved = true
      if (moved) {
        x = cx - dx / (scale * cos)
        y = cy + dy / scale
        draw()
      }
    }
    function release(e: PointerEvent) {
      if (start && !moved) {
        const box = el.getBoundingClientRect()
        handler.current?.([
          delta(x + (e.clientX - box.left - w / 2) / (scale * cos)),
          y - (e.clientY - box.top - h / 2) / scale,
        ])
      }
      start = undefined
    }
    handlers.current.zoom = (f) => {
      if (!f) {
        x = story.cx
        y = story.cy
        zoom = 1
      } else zoom = Math.min(20000, Math.max(0.7, zoom * f))
      draw()
    }
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    el.onpointerdown = press
    el.onpointermove = move
    el.onpointerup = release
    el.onpointercancel = () => {
      start = undefined
    }
    draw()
    return () => {
      dead = true
      cancelAnimationFrame(task)
      ro.disconnect()
      el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null
    }
  }, [s])
  return (
    <div className="atlas">
      <canvas
        className="size-full touch-none"
        style={{ cursor: pick ? 'crosshair' : 'grab' }}
        ref={canvas}
        aria-label="Local travel map"
      />
      <div className="map-tools">
        {(
          [
            ['Zoom in', Plus, 2],
            ['Zoom out', Minus, 0.5],
            ['Fit routes', LocateFixed, 0],
          ] as const
        ).map(([label, Icon, f]) => (
          <button
            className="icon"
            aria-label={label}
            key={label}
            onClick={() => handlers.current.zoom(f)}
          >
            <Icon />
          </button>
        ))}
      </div>
      <small>{error ? 'Route outline' : 'Natural Earth · Local map'}</small>
    </div>
  )
}
