import { useRef, useEffect, useState } from 'react'
import {
  Play,
  Pause,
  Film,
  Download,
  Check,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  MonitorPlay,
  RotateCcw,
  AudioLines,
  Volume2,
  VolumeX,
  Trash2,
  LoaderCircle,
} from 'lucide-react'
import { useProject, change, go, update, recommended, clear, get } from '../store'
import { cameras, dimensions, defaults, themes, type Options } from '../video/story'
import { km, period } from '../core/types'
import { Choice, Heading, Toggle, times } from './Fields'
import { getAssets } from '../video/assets'
import { createFilm } from '../video/film'
import { encode, saveMovie, type Job, type Progress } from '../video/encode'
function Player({ auto = false }: { auto?: boolean }) {
  const { summary: s, opts: o } = useProject(),
    ref = useRef<HTMLCanvasElement>(null),
    audio = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(false)
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [playing, play] = useState(auto),
    [at, seek] = useState(auto ? 0 : 0.48)
  const film = useRef<ReturnType<typeof createFilm> | undefined>(undefined),
    pos = useRef(at)
  useEffect(() => {
    let dead = false
    setReady(false)
    setError('')
    const timer = setTimeout(async () => {
      try {
        await document.fonts.ready
        const assets = await getAssets()
        if (dead || !ref.current || !s) return
        const [w, h] = dimensions({ ...o, resolution: 540 })
        ref.current.width = w
        ref.current.height = h
        film.current = createFilm(ref.current, s, o, assets, true)
        film.current.render(pos.current)
        setReady(true)
      } catch {
        if (!dead) setError('Preview unavailable. Reload the page or try a different browser.')
      }
    }, 80)
    return () => {
      dead = true
      clearTimeout(timer)
      film.current?.dispose()
      film.current = undefined
    }
  }, [s, o])
  useEffect(() => {
    if (!o.audio || !audio.current) return
    const url = URL.createObjectURL(o.audio)
    audio.current.src = url
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [o.audio])
  useEffect(() => {
    const player = audio.current
    if (!playing || !ready) {
      player?.pause()
      return
    }
    if (pos.current >= 1) pos.current = 0
    const start = performance.now() - pos.current * o.duration * 1000
    if (player && o.audio) {
      player.currentTime = pos.current * o.duration
      void player.play().catch(() => {})
    }
    let frame = 0,
      last = -1
    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / (o.duration * 1000)))
      if (t >= 1 || Math.floor(t * o.duration * o.fps) !== last) {
        pos.current = t
        seek(t)
        film.current?.render(t)
        last = Math.floor(t * o.duration * o.fps)
      }
      if (t >= 1) {
        play(false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      player?.pause()
    }
  }, [playing, ready, o])
  return (
    <div className="player">
      <div className="screen">
        <canvas ref={ref} aria-label="Video preview" />
        {!ready && <span className="loading">{error || 'Preparing map…'}</span>}
      </div>
      <audio ref={audio} muted={muted} hidden />
      <div className="controls">
        <button
          className="icon"
          disabled={!ready}
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => play(!playing)}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <input
          type="range"
          aria-label="Seek preview"
          min="0"
          max="1"
          step=".001"
          value={at}
          onChange={(e) => {
            play(false)
            pos.current = +e.target.value
            seek(pos.current)
            film.current?.render(pos.current)
          }}
        />
        {o.audio && (
          <button
            className="icon"
            aria-label={muted ? 'Unmute preview' : 'Mute preview'}
            title="Preview sound only"
            onClick={() => {
              if (muted && playing && audio.current) {
                audio.current.currentTime = pos.current * o.duration
                void audio.current.play().catch(() => {})
              }
              setMuted(!muted)
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
        <small>
          {times(at * o.duration)} / {times(o.duration)}
        </small>
      </div>
    </div>
  )
}
function Slider({
  k,
  label,
  min,
  max,
}: {
  k: 'thickness' | 'glow' | 'opacity' | 'speed'
  label: string
  min: number
  max: number
}) {
  const v = useProject((s) => s.opts[k])
  return (
    <label className="field">
      <span className="between">
        {label}
        <small>{Math.round(v * 100)}%</small>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step=".05"
        value={v}
        onChange={(e) => change({ [k]: +e.target.value })}
      />
    </label>
  )
}
export const quality = [480, 720, 1080, 1440, 2160]
function SettingsPanel() {
  const { opts: o, summary: s, filter: f } = useProject(),
    [tab, set] = useState('Style'),
    [err, setErr] = useState('')
  const [hasGL] = useState(() => !!document.createElement('canvas').getContext('webgl2'))
  const [custom, setCustom] = useState(![15, 20, 30, 45, 60, 90].includes(o.duration))
  const theme = (key: keyof typeof themes) => change({ theme: key, color: themes[key][3] })
  async function buildings(file: File) {
    try {
      if (file.size > 1e7) throw Error()
      const a = JSON.parse(await file.text())
      const rings: number[][][] = a.features
        .filter((f: any) => f.geometry?.type === 'Polygon')
        .map((f: any) => f.geometry.coordinates[0])
      if (
        !rings.length ||
        !rings.every(
          (r) => r.length > 2 && r.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])),
        )
      )
        throw Error()
      change({ buildings: rings })
      setErr('')
    } catch {
      setErr('Use a GeoJSON FeatureCollection of polygon footprints under 10 MB.')
    }
  }
  return (
    <div className="panel editor">
      <div className="tabs">
        {['Style', 'Story', 'Output'].map((t) => (
          <button className={tab === t ? 'active' : ''} onClick={() => set(t)} key={t}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Style' && (
        <>
          <p className="field">Map theme</p>
          <div className="themes">
            {(Object.keys(themes) as (keyof typeof themes)[]).map((k) => (
              <button key={k} className={o.theme === k ? 'chosen' : ''} onClick={() => theme(k)}>
                <i style={{ background: themes[k][1], color: themes[k][3] }}>
                  <svg viewBox="0 0 80 42">
                    <path
                      d="M-5 32L14 19L25 24L40 13L49 22L65 6L85 1"
                      stroke="currentColor"
                      strokeWidth={3}
                      fill="none"
                    />
                    <circle cx="40" cy="13" r="4" fill="currentColor" />
                  </svg>
                </i>
                {k}
              </button>
            ))}
          </div>
          <Choice
            label="Camera"
            values={cameras}
            value={o.camera}
            onChange={(camera) => change({ camera: camera as Options['camera'] })}
          />
          <div className="twocol">
            <Choice
              label="Location marker"
              values={['Pulse', 'Pin', 'Dot', 'None']}
              value={o.marker}
              onChange={(marker) => change({ marker: marker as Options['marker'] })}
            />
            {o.theme !== 'Transport colors' && (
              <label className="field">
                Route color
                <input
                  type="color"
                  value={o.color}
                  onChange={(e) => change({ color: e.target.value })}
                />
              </label>
            )}
          </div>
          <div className="twocol">
            <Slider label="Thickness" k="thickness" min={0.4} max={2.5} />
            <Slider label="Glow" k="glow" min={0} max={2} />
            <Slider label="Opacity" k="opacity" min={0.15} max={1} />
            <Slider label="Early pace" k="speed" min={0.5} max={2} />
          </div>
          {hasGL ? (
            <Toggle label="3D transport models" on={o.models} set={(models) => change({ models })} />
          ) : (
            <p className="sub">
              This browser uses the 2D renderer. Enable WebGL 2 for terrain depth and transport models.
            </p>
          )}
          <details>
            <summary>Local building footprints</summary>
            {o.buildings ? (
              <button className="link" onClick={() => change({ buildings: undefined })}>
                Remove {o.buildings.length} footprints
              </button>
            ) : (
              <label className="field">
                Add licensed GeoJSON polygons for an extruded map overlay
                <input
                  type="file"
                  accept=".geojson,.json"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void buildings(e.target.files[0])
                  }}
                />
              </label>
            )}
            {err && <p>{err}</p>}
          </details>
        </>
      )}
      {tab === 'Story' && (
        <>
          <label className="field">
            Video title
            <input
              maxLength={48}
              value={o.title}
              placeholder={'MY ' + period(s!) + ' JOURNEY'}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label className="field">
            Your name (optional)
            <input
              value={o.name}
              maxLength={34}
              placeholder="Name in opening scene"
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <button className="link my-4" onClick={() => go('dashboard')}>
            Edit years, dates and trips
          </button>
          {(
            [
              ['counter', 'Live kilometre counter'],
              ['month', 'Month indicator'],
              ['dates', 'Exact date'],
              ['labels', 'City labels'],
              ['stats', 'Final statistics'],
            ] as const
          ).map(([k, label]) =>
            k === 'labels' && f.zones.length ? (
              <p key={k} className="sub">
                City labels hidden by privacy zones
              </p>
            ) : (
              <Toggle
                key={k}
                on={o[k]}
                label={label}
                set={(value) =>
                  change({
                    [k]: value,
                    ...(k === 'month' && !value
                      ? { dates: false }
                      : k === 'dates' && value
                        ? { month: true }
                        : {}),
                  })
                }
              />
            ),
          )}
          <div className="mt-5">
            <h3>
              <AudioLines />
              Soundtrack
            </h3>
            {o.audio ? (
              <div className="between">
                <span>{o.audio.name}</span>
                <button
                  className="icon"
                  aria-label="Remove audio"
                  onClick={() => change({ audio: undefined })}
                >
                  <Trash2 />
                </button>
              </div>
            ) : (
              <label className="field">
                Use an audio file you have permission to share.
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => change({ audio: e.target.files?.[0] })}
                />
              </label>
            )}
          </div>
        </>
      )}
      {tab === 'Output' && (
        <>
          <Choice
            label="Aspect ratio"
            values={['9:16', '16:9', '1:1', '4:5']}
            value={o.ratio}
            onChange={(ratio) => change({ ratio })}
          />
          <div className="twocol">
            <Choice
              label="Resolution"
              values={quality.map((v) => [String(v), v + 'p'] as [string, string])}
              value={o.resolution}
              onChange={(v) => change({ resolution: +v })}
            />
            <Choice
              label="Frames per second"
              values={[24, 30, 60]}
              value={o.fps}
              onChange={(v) => change({ fps: +v })}
            />
          </div>
          <Choice
            label="Duration (seconds)"
            values={[15, 20, 30, 45, 60, 90, 'Custom']}
            value={custom ? 'Custom' : o.duration}
            onChange={(v) => {
              setCustom(v === 'Custom')
              if (v !== 'Custom') change({ duration: +v })
            }}
          />
          {custom && (
            <label className="field">
              Custom length · 5 to 180 seconds
              <input
                type="number"
                min={5}
                max={180}
                defaultValue={o.duration}
                onBlur={(e) => {
                  const duration = Math.max(5, Math.min(180, Math.round(+e.target.value)))
                  change({ duration })
                  e.target.value = String(duration)
                }}
              />
            </label>
          )}
          <p className="sub">
            Suggested for this device · {recommended()}. High resolutions need more memory. Encoder
            support is checked when rendering starts.
          </p>
        </>
      )}
      <button
        className="link mt-5"
        onClick={() => {
          change({ ...defaults, audio: undefined, buildings: undefined, labels: !f.zones.length })
          setCustom(false)
        }}
      >
        <RotateCcw />
        Reset video settings
      </button>
    </div>
  )
}
export function Studio({ preview = false }: { preview?: boolean }) {
  const { opts: o, demo, summary: s, filter: f } = useProject()
  return (
    <main className="page">
      <div className="between">
        <Heading
          eyebrow={(demo ? 'Sri Lanka demo' : 'Your film') + ' · ' + period(s!)}
          title={preview ? 'Preview your journey' : 'Make it yours.'}
        >
          <p>
            {dimensions(o).join(' × ')} · {o.fps} fps · {o.duration} seconds · {km(s!.meters)} km
          </p>
        </Heading>
        <button className="secondary" onClick={() => go(preview ? 'customize' : 'dashboard')}>
          {preview ? (
            <>
              <SlidersHorizontal />
              Edit video
            </>
          ) : (
            'Adjust trips'
          )}
        </button>
      </div>
      <div className="studio">
        <div className="sticky-player">
          <Player auto={preview} />
        </div>
        {preview ? (
          <div className="panel">
            <h3>
              <ShieldCheck />
              Privacy review
            </h3>
            <div className="facts">
              <p>
                Private areas<b>{f.zones.length} masked</b>
              </p>
              <p>
                Hidden distance<b>{f.countHidden ? 'Included' : 'Excluded'}</b>
              </p>
              <p>
                Dates<b>{o.dates ? 'Full dates' : o.month ? 'Month only' : 'Year only'}</b>
              </p>
              <p>
                City labels<b>{o.labels ? 'Visible' : 'Hidden'}</b>
              </p>
              <p>
                Map style<b>{o.theme}</b>
              </p>
              <p>
                Soundtrack<b>{o.audio?.name.slice(0, 26) || 'Off'}</b>
              </p>
              <p>
                Map source<b>On device</b>
              </p>
            </div>
            <p className="sub">
              Check your routes, title and dates before sharing. Repeated stops may reveal where you live
              or work.
            </p>
            <button className="secondary w-full my-4" onClick={() => go('zones')}>
              Edit privacy zones
            </button>
            <button className="primary w-full" onClick={() => go('render')}>
              <Film />
              Render video
            </button>
            <p className="sub">
              Keep this tab open. The browser chooses MP4 or WebM based on device support.
            </p>
          </div>
        ) : (
          <div>
            <SettingsPanel />
            <button className="primary w-full mt-4" onClick={() => go('preview')}>
              <MonitorPlay />
              Preview & review
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
export function Render() {
  const { summary: s, opts: o, prefs } = useProject(),
    canvas = useRef<HTMLCanvasElement>(null),
    job = useRef<Job>({ paused: false, cancel: false })
  const [attempt, retry] = useState(0),
    [recorder, force] = useState(prefs.compat),
    [err, fail] = useState(''),
    [pause, setPause] = useState(false),
    [p, progress] = useState<Progress>({ stage: 'Preparing map', frames: 0, elapsed: 0, codec: '' })
  useEffect(() => {
    const token = (job.current = { paused: false, cancel: false } as Job)
    fail('')
    setPause(false)
    encode(canvas.current!, s!, o, token, progress, recorder)
      .then((movie) => {
        if (token.cancel) {
          movie.release()
          return
        }
        get().movie?.release()
        update({ movie })
        location.replace('#download')
      })
      .catch((e) => {
        if (!token.cancel) fail(e.message || 'Encoding failed. Try 720p.')
      })
    return () => {
      token.cancel = true
    }
  }, [attempt, recorder])
  const count = o.duration * o.fps,
    rate = p.frames / p.elapsed || 0,
    percent = Math.floor((100 * p.frames) / count)
  return (
    <main className="page">
      <Heading
        eyebrow="On-device rendering"
        title={err ? 'Export interrupted' : 'Creating Your Travel Story'}
      >
        <p>Rendering locally on your device. Please keep this tab open.</p>
      </Heading>
      <div className="studio">
        <div className="screen">
          <canvas ref={canvas} />
        </div>
        <section className="panel">
          {err ? (
            <>
              <p role="alert">{err}</p>
              <div className="wrap my-5">
                <button className="primary" onClick={() => retry(attempt + 1)}>
                  Retry
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    force(true)
                    retry(attempt + 1)
                  }}
                >
                  Try real-time recorder
                </button>
              </div>
              <button className="link" onClick={() => go('customize')}>
                Change export settings
              </button>
            </>
          ) : (
            <>
              <div className="between">
                <h3>
                  {!pause && <LoaderCircle className="animate-spin" />}
                  {pause ? 'Paused' : p.stage}
                </h3>
                <b>{percent}%</b>
              </div>
              <div className="track">
                <i style={{ width: percent + '%' }} />
              </div>
              <div className="facts">
                <p>
                  {p.codec.includes('real time') ? 'Timeline position' : 'Frames'}
                  <b>
                    {p.frames} / {count}
                  </b>
                </p>
                <p>
                  Speed<b>{rate.toFixed(1)} fps</b>
                </p>
                <p>
                  Elapsed<b>{times(p.elapsed)}</b>
                </p>
                <p>
                  Remaining<b>{rate ? times((count - p.frames) / rate) : 'Calculating'}</b>
                </p>
                <p>
                  Resolution<b>{dimensions(o).join(' × ')}</b>
                </p>
                <p>
                  Format<b>{p.codec || 'Checking…'}</b>
                </p>
              </div>
              <div className="wrap mt-6">
                <button
                  className="secondary"
                  disabled={p.frames === count}
                  onClick={() => {
                    job.current.paused = !pause
                    setPause(!pause)
                  }}
                >
                  {pause ? (
                    <>
                      <Play />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause />
                      Pause
                    </>
                  )}
                </button>
                <button
                  className="link"
                  onClick={() => {
                    job.current.cancel = true
                    go('preview')
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
export function DownloadPage() {
  const { movie: m, summary: s, demo } = useProject(),
    ref = useRef<HTMLVideoElement>(null),
    [msg, set] = useState('')
  useEffect(() => {
    if (!m) return
    const url = URL.createObjectURL(m.blob)
    ref.current!.src = url
    return () => URL.revokeObjectURL(url)
  }, [m])
  if (!m) return null
  const file = new File([m.blob], 'TravelWrapped.' + m.ext, { type: m.blob.type })
  return (
    <main className="page">
      <Heading
        eyebrow={demo ? 'Sri Lanka · Demo film' : 'Download ready'}
        title="Your journey is ready."
      >
        <p>
          {m.size} · {m.duration.toFixed(1)} seconds · {m.codec} · {(m.blob.size / 1e6).toFixed(1)} MB
        </p>
      </Heading>
      <div className="studio">
        <video className="result" ref={ref} controls playsInline />
        <div className="panel">
          <h3>
            <Check />
            Playback checked
          </h3>
          <p>
            Your film covers {km(s!.meters)} km across {s!.journeys}{' '}
            {s!.journeys === 1 ? 'journey' : 'journeys'}. Save it before you close this tab.
          </p>
          <div className="wrap my-6">
            <button
              className="primary"
              onClick={() =>
                void saveMovie(m).catch(() => set('Could not save. Try the direct link below.'))
              }
            >
              <Download />
              Download {m.ext.toUpperCase()}
            </button>
            {navigator.canShare?.({ files: [file] }) && (
              <button
                className="secondary"
                onClick={() =>
                  void navigator.share({ files: [file] }).catch(() => set('Sharing cancelled.'))
                }
              >
                <Share2 />
                Share
              </button>
            )}
          </div>
          {msg && <p>{msg}</p>}
          <button
            className="link"
            onClick={() => {
              const a = document.createElement('a')
              a.href = ref.current!.src
              a.download = file.name
              a.click()
            }}
          >
            Direct download
          </button>
          <div className="between mt-8">
            <button className="secondary" onClick={() => go('customize')}>
              Edit video
            </button>
            <button
              className="link"
              onClick={() => {
                clear()
                go('import')
              }}
            >
              Clear session
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
