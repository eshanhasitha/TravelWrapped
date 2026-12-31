import { useEffect, useRef, useState } from 'react'
import { Play, Pause, ShieldCheck, MapPin, Route, CalendarDays, LocateFixed } from 'lucide-react'
import { orbit } from './orbit'
import { gsap } from 'gsap'
import { useProject, go, load } from '../store'
import { buildStory, clamp } from '../video/story'
import type { Summary } from '../core/types'
import { km } from '../core/types'
let sample: Promise<Summary> | undefined
export const demoData = () =>
  (sample ??= new Promise<Summary>((resolve, reject) => {
    const worker = new Worker(new URL('../core/import.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => {
      if (e.data.summary) {
        resolve(e.data.summary)
        worker.terminate()
      } else if (e.data.error) reject(Error(e.data.error))
    }
    worker.onerror = () => reject(Error())
    fetch('./data/sri-lanka.json?v=2')
      .then((r) => r.blob())
      .then((blob) => worker.postMessage({ files: [blob], seq: 0 }))
      .catch(reject)
  }))
const stops: [string, number, number, number, number][] = [
  ['Jaffna', 80.013, 9.661, 16, -12],
  ['Colombo', 79.861, 6.927, -20, 2],
  ['Kandy', 80.634, 7.291, 18, -10],
  ['Ella', 81.046, 6.866, 16, 17],
  ['Galle', 80.217, 6.033, -12, 28],
  ['Arugam Bay', 81.834, 6.84, 17, 2],
  ['Anuradhapura', 80.403, 8.312, 17, -6],
  ['Sigiriya', 80.76, 7.957, 18, 8],
]
const tau = Math.PI * 2
function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = color
  c.fill()
}
export function Hero() {
  const ref = useRef<HTMLCanvasElement>(null),
    progress = useRef(0.67),
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches,
    playing = useRef(!reduced),
    [on, setOn] = useState(!reduced)
  const [meta, setMeta] = useState({ day: '', distance: 0, percent: 67 }),
    [failed, fail] = useState(false)
  const demo = useProject((s) => s.demo),
    has = useProject((s) => !!s.summary)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      map = new Image()
    let id = 0,
      dead = false,
      then = 0,
      last = 0,
      mx = 0,
      my = 0,
      px = 0,
      py = 0
    const move = (e: PointerEvent) => {
      mx = (e.clientX / innerWidth - 0.5) * 15
      my = (e.clientY / innerHeight - 0.5) * 12
    }
    if (!reduced) window.addEventListener('pointermove', move)
    map.src = './maps/lanka.webp'
    let globe: ReturnType<typeof orbit> | undefined
    const night = new Image()
    night.src = './maps/lights.webp'
    let spinning = 0
    Promise.all([demoData(), map.decode()])
      .then(([s]) => {
        if (dead) return
        const story = buildStory(s)
        function render(now: number) {
          if (dead) return
          id = requestAnimationFrame(render)
          if (now - then < 1000 / 32 || document.hidden || window.scrollY > canvas.offsetHeight) return
          const dt = Math.min(75, now - (then || now))
          then = now
          if (playing.current && !spinning) progress.current += dt / 62000
          if (spinning && playing.current) {
            spinning += dt / 4500
            if (spinning >= 1) spinning = 0
          }
          if (progress.current > 1.032) {
            progress.current = 0
            if (!reduced && night.naturalWidth) {
              globe ??= orbit(night)
              spinning = 0.0001
            }
          }
          if (progress.current > 0) spinning = 0
          const f = clamp(progress.current),
            state = story.at(f),
            time = reduced ? 0 : now / 1000
          if (now - last > 90 || !last) {
            setMeta({ day: state.track.route.day, distance: state.distance, percent: f * 100 })
            last = now
          }
          const w = canvas.clientWidth,
            h = canvas.clientHeight,
            dpr = Math.min(window.devicePixelRatio, 2),
            mobile = w < 760,
            small = w < 480
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr)
            canvas.height = Math.round(h * dpr)
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, w, h)
          px += (mx - px) * 0.06
          py += (my - py) * 0.06
          const scale =
            (mobile ? Math.min(h * 0.184, w * 0.253) : Math.min(h * 0.218, w * 0.144)) *
            (1 + Math.sin(time * 0.21) * 0.014)
          const cx = (mobile ? w * 0.53 : w * 0.723) + px,
            cy = (mobile ? h * 0.49 : h * 0.477) + py,
            angle = -0.116 + 0.019 * Math.sin(time * 0.14)
          const sx = scale * 1.09,
            sy = scale * 0.95
          const project = (x: number, y: number): [number, number] => [
            cx + (x - 80.75) * sx * Math.cos(angle) + (y - 7.82) * sy * Math.sin(angle),
            cy + (x - 80.75) * sx * Math.sin(angle) - (y - 7.82) * sy * Math.cos(angle),
          ]
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(angle)
          function globeGlow(x: number, y: number, r: number, clr: string) {
            const g = ctx.createRadialGradient(x, y, 0, x, y, r)
            g.addColorStop(0, clr)
            g.addColorStop(1, 'transparent')
            ctx.fillStyle = g
            ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
          }
          globeGlow(-0.1 * scale, 0, 3.15 * scale, '#1250a044')
          ctx.beginPath()
          ctx.moveTo(-1.74 * sx, -1.25 * sy)
          ctx.lineTo(-1.13 * sx, -2.05 * sy)
          ctx.lineTo(0, -2.9 * sy)
          ctx.lineTo(2.3 * sx, -3 * sy)
          ctx.lineTo(2.3 * sx, 2.85 * sy)
          ctx.lineTo(-1.74 * sx, 2.85 * sy)
          ctx.clip()
          const mapDraw = () => ctx.drawImage(map, -1.75 * sx, -3.18 * sy, 4 * sx, 6 * sy)
          ctx.shadowColor = '#117bfc70'
          ctx.shadowBlur = 34 * dpr
          mapDraw()
          ctx.shadowBlur = 0
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = 0.22
          mapDraw()
          ctx.restore()
          ctx.save()
          ctx.lineCap = ctx.lineJoin = 'round'
          const gradient = ctx.createLinearGradient(cx, cy - scale * 1.9, cx, cy + scale * 1.9)
          gradient.addColorStop(0, '#a778ff')
          gradient.addColorStop(0.33, '#669dff')
          gradient.addColorStop(0.6, '#06e8ff')
          gradient.addColorStop(1, '#26ebff')
          const sw = mobile ? 2.15 : 2.9
          function trace(idx: number, full: boolean) {
            const v = story.tracks[idx].coords,
              n = full ? v.length : state.i
            ctx.moveTo(...project(v[0], v[1]))
            for (let j = 4; j < n; j += 4) ctx.lineTo(...project(v[j], v[j + 1]))
            if (!full) ctx.lineTo(...project(state.x, state.y))
          }
          ctx.beginPath()
          for (let j = 0; j < story.tracks.length; j++) trace(j, true)
          ctx.strokeStyle = gradient
          ctx.lineWidth = 1.35
          ctx.globalAlpha = 0.54
          ctx.setLineDash([3.5, 5])
          ctx.stroke()
          ctx.setLineDash([])
          ctx.beginPath()
          for (let j = 0; j < state.track.position; j++) trace(j, true)
          trace(state.track.position, false)
          for (const [width, opacity] of [
            [9, 0.045],
            [5, 0.11],
            [2.5, 0.26],
            [1, 1],
            [0.36, 0.85],
          ]) {
            ctx.strokeStyle = width < 1 ? '#d6ffff' : gradient
            ctx.lineWidth = sw * width
            ctx.globalAlpha = opacity
            ctx.stroke()
          }
          ctx.restore()
          const size = small ? 12 : mobile ? 13 : Math.max(13, Math.min(17, w / 86))
          for (let j = 0; j < stops.length; j++) {
            const [name, x, y, a, b] = stops[j]
            if ((small || scale < 125) && [3, 7].includes(j)) continue
            const [u, v] = project(x, y)
            ctx.save()
            const clr = j === 0 || j >= 6 ? '#9d89ff' : '#1deaff'
            ctx.shadowBlur = 14 * dpr
            ctx.shadowColor = clr
            circle(ctx, u, v, (6.1 * sw) / 3, clr)
            ctx.shadowBlur = 0
            circle(ctx, u, v, (4.1 * sw) / 3, 'white')
            if (j === 1 || j === 2 || j === 4) {
              const p = (time * 0.65 + j * 0.47) % 1
              ctx.lineWidth = 1.1
              ctx.strokeStyle = clr
              ctx.globalAlpha = 0.93 - p * 0.8
              ctx.beginPath()
              ctx.arc(u, v, ((8 + p * 13) * sw) / 3, 0, tau)
              ctx.stroke()
              ctx.globalAlpha = 1
            }
            ctx.font = '670 ' + size + 'px Inter, sans-serif'
            ctx.textBaseline = 'middle'
            ctx.textAlign = a < 0 ? 'right' : 'left'
            ctx.shadowBlur = 5 * dpr
            ctx.shadowColor = '#000'
            ctx.fillStyle = '#f3f7ff'
            const tight = j === 5 && u + ctx.measureText(name).width + 21 > w
            const labelX = tight ? w - ctx.measureText(name).width - 9 : u + (a * size) / 16,
              labelY = tight ? v - 24 : v + (b * size) / 16
            ctx.strokeStyle = '#0c1724b0'
            ctx.lineWidth = 3
            ctx.strokeText(name, labelX, labelY)
            ctx.fillText(name, labelX, labelY)
            ctx.restore()
          }
          const [x, y] = project(state.x, state.y)
          ctx.save()
          ctx.shadowBlur = 18 * dpr
          ctx.shadowColor = '#00edff'
          circle(ctx, x, y, 10, '#27e8ff')
          circle(ctx, x, y, 7, 'white')
          const pulse = time % 1
          ctx.strokeStyle = '#5af8ff'
          ctx.lineWidth = 1.4
          ctx.globalAlpha = 1 - pulse
          ctx.beginPath()
          ctx.arc(x, y, 11 + 18 * pulse, 0, tau)
          ctx.stroke()
          ctx.restore()
          if (globe && spinning)
            globe(ctx, cx, cy, scale * (1.38 + 3.2 * Math.pow(spinning, 5)), spinning)
        }
        id = requestAnimationFrame(render)
      })
      .catch(() => fail(true))
    const animation = gsap.fromTo(
      '.hero-copy > *',
      { y: 16, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        stagger: reduced ? 0 : 0.065,
        duration: reduced ? 0 : 0.58,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      },
    )
    return () => {
      animation.kill()
      dead = true
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(id)
    }
  }, [])
  return (
    <section className="hero">
      <div className="sea">
        <div className="map-grid" />
        <canvas
          ref={ref}
          aria-label="Animated synthetic Sri Lankan journey from Colombo to Kandy, Ella, Galle and Jaffna"
        />
        <div className="compass">
          <span>N</span>
          <svg viewBox="0 0 32 44">
            <path d="M16 0L28 40 16 31 4 40Z" fill="#ebf7ff" />
            <path d="M16 0L16 31 4 40Z" fill="#76a4ce" />
          </svg>
        </div>
      </div>
      <div className="shell hero-inner">
        <div className="hero-copy">
          <h1>
            Every Journey.
            <br />
            One Map.
            <br />
            <span>Your Year.</span>
          </h1>
          <p>Turn your Google Maps Timeline into a cinematic travel video in seconds.</p>
          <div className="actions">
            <button className="primary" onClick={() => go(has && !demo ? 'dashboard' : 'import')}>
              <Route />
              {has && !demo ? 'My Journey' : 'Create My Journey'}
            </button>
            <button
              className="secondary"
              onClick={() => (has && !demo ? go('gallery') : load(null, 'preview'))}
            >
              <Play fill="currentColor" />
              Watch Example
            </button>
          </div>
          <div className="privacy-note">
            <ShieldCheck />
            Your location history is processed on your device.
          </div>
        </div>
      </div>
      <div className="shell player-bar">
        <div className="demo-strip">
          <button
            className="play-round"
            aria-label={on ? 'Pause map' : 'Play map'}
            onClick={() => {
              playing.current = !on
              setOn(!on)
            }}
          >
            {on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <div className="demo-name">
            <b>Sri Lanka</b>
            <small>Demo journey</small>
          </div>
          <div className="scrub">
            <input
              type="range"
              aria-label="Journey progress"
              max={100}
              min={0}
              step={0.05}
              value={meta.percent}
              style={{ '--filled': meta.percent + '%' } as React.CSSProperties}
              onChange={(e) => {
                progress.current = +e.target.value / 100
                setMeta({ ...meta, percent: +e.target.value })
              }}
            />
          </div>
          <div className="date">
            <CalendarDays />
            {meta.day
              ? new Date(meta.day + 'T00:00Z').toLocaleDateString('en-GB', {
                  month: 'short',
                  day: '2-digit',
                  year: 'numeric',
                  timeZone: 'UTC',
                })
              : failed
                ? 'Demo unavailable'
                : 'Loading map'}
          </div>
          <div className="kilometres">
            <LocateFixed />
            <b>{meta.day ? km(meta.distance) : '—'}</b> km
          </div>
        </div>
      </div>
    </section>
  )
}
