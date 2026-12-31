import { lazy, Suspense, useEffect, useState, useRef } from 'react'
import { motion } from 'framer-motion'
import {
  Route,
  Settings,
  MapPinned,
  Download,
  Upload,
  Video,
  Smartphone,
  ShieldCheck,
  FolderOpen,
  LockKeyhole,
  Menu,
  X,
  MapPin,
  UserRound,
  LocateFixed,
  History,
  FileJson,
  Play,
  Trash2,
  SlidersHorizontal,
  Film,
  LoaderCircle,
  CircleHelp,
  ChevronDown,
} from 'lucide-react'
import { Hero } from './components/Hero'
import { Heading, Choice, Toggle } from './components/Fields'
import { useProject, go, load, clear, setPrefs, recommended, update } from './store'
import { themes, type Options } from './video/story'
const Dashboard = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.Dashboard })))
const Zones = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.PrivacyZones })))
const Studio = lazy(() => import('./components/Studio').then((m) => ({ default: m.Studio })))
const Render = lazy(() => import('./components/Studio').then((m) => ({ default: m.Render })))
const DownloadPage = lazy(() => import('./components/Studio').then((m) => ({ default: m.DownloadPage })))
const current = () => location.hash.slice(1) || 'home'
const Brand = () => (
  <a className="brand" href="#home">
    <img src="./mark.svg" alt="" />
    TravelWrapped
  </a>
)
const faq = [
  [
    'Where do I get my Timeline file?',
    'Export Timeline from your phone. Android usually saves Timeline.json and iPhone saves location-history.json. You can also use unzipped legacy Takeout JSON. Only periods recorded by Timeline are available.',
  ],
  [
    'Does my location history leave this device?',
    'TravelWrapped reads the file in a browser worker. The map, fonts and encoder load from the same site. There is no account, upload or remote route lookup. Use Clear session to remove the current project.',
  ],
  [
    'How are kilometres calculated?',
    'Recorded activity distances come first. If unavailable, distances are estimated between usable GPS points. Duplicates, stationary noise and long tracking gaps are filtered. Trips with only two endpoints use dashed lines in the video. Gaps and sparse GPS samples can change the total.',
  ],
  [
    'Can I use a large Google Takeout archive?',
    'Extract the JSON files first. You can select several files at once. Import reads them in chunks, but full route data still needs space in memory. If your tab struggles, try a smaller date selection from the original export.',
  ],
  [
    'What video file will I get?',
    'The app checks for H.264 in MP4, then VP9 or VP8 in WebM. Older browsers can use real-time recording. Start with 720p on a phone. A 30-second video contains 900 frames at 30 fps with the frame encoder.',
  ],
  [
    'Why are some cities or countries missing?',
    'The background map contains a limited set of place names. Statistics only include city or country fields explicitly provided with visits. We do not send coordinates to an address lookup service.',
  ],
]
function FAQ() {
  return (
    <section className="faq">
      <div className="eyebrow">FAQ</div>
      <h2>Common questions</h2>
      {faq.map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <ChevronDown />
          </summary>
          <p>{a}</p>
        </details>
      ))}
      <a className="link mt-6" href="#guide">
        View export instructions
      </a>
    </section>
  )
}
function Gallery() {
  const [choice, set] = useState<Options['theme'] | null>(null)
  const { summary, demo } = useProject()
  function tryDemo(theme: Options['theme']) {
    load(null, 'preview', {
      theme,
      color: themes[theme][3],
      camera:
        theme === 'Midnight purple'
          ? 'Follow me'
          : theme === 'Black & gold'
            ? 'Fixed country'
            : 'Auto cinematic',
    })
  }
  return (
    <section>
      <div className="eyebrow">Example gallery</div>
      <h2>One island, three looks.</h2>
      <p>Watch the same synthetic Sri Lankan journey in different map styles.</p>
      <div className="examples">
        {(['Cinematic Earth', 'Black & gold', 'Midnight purple'] as const).map((theme, i) => (
          <button
            className={'gallery-item example' + i}
            key={theme}
            onClick={() => (summary && !demo ? set(theme) : tryDemo(theme))}
          >
            <div className="picture">
              <img src={i === 0 ? './maps/cover.webp' : './maps/lanka.webp'} alt="" />
              {i !== 0 && (
                <svg viewBox="0 0 400 600">
                  <path
                    d="M86 407L118 381L131 373L145 374L164 370L176 395L194 416L204 413L207 401L236 412L255 410L281 416L260 415L225 423L231 453L211 488L173 503L122 497L104 478L94 448L86 407L132 373L137 352L126 319L140 269L148 235L140 160L102 134"
                    fill="none"
                    strokeWidth={2.8}
                    stroke="#34ebff"
                  />
                </svg>
              )}
            </div>
            <span className="play-round">
              <Play fill="currentColor" />
            </span>
            <b>{theme}</b>
          </button>
        ))}
      </div>
      {choice && (
        <div className="dialog-bg">
          <div role="dialog" className="panel">
            <h3>Switch to the demo?</h3>
            <p>This clears the current project. Keep your original JSON to import it again later.</p>
            <div className="wrap mt-5">
              <button className="secondary" onClick={() => set(null)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  tryDemo(choice)
                  set(null)
                }}
              >
                Load demo
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
function Landing() {
  return (
    <>
      <Hero />
      <main className="shell lower">
        <motion.section
          id="steps"
          initial={{ opacity: 0.25, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <div className="eyebrow">How it works</div>
          <h2>From Timeline to video.</h2>
          <div className="steps">
            {[
              [
                FileJson,
                'Bring your Timeline',
                'Export your location history from Google Maps and open the JSON file here.',
              ],
              [
                SlidersHorizontal,
                'Choose your story',
                'Select a year or a handful of trips. Choose a map, set your camera and hide private stops.',
              ],
              [
                Film,
                'Make the film',
                'Preview the journey, then render and save a video using your own device.',
              ],
            ].map(([Icon, title, copy]: any) => (
              <div key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
          <a href="#guide" className="link">
            <Smartphone />
            How to export your Timeline
          </a>
        </motion.section>
        <Gallery />
        <FAQ />
      </main>
    </>
  )
}
function Guide() {
  const [ios, set] = useState(false)
  const steps = ios
    ? [
        [MapPinned, 'Open Google Maps.'],
        [UserRound, 'Tap your profile picture.'],
        [Settings, 'Open Settings.'],
        [ShieldCheck, 'Select Location & Privacy.'],
        [Download, 'Tap Export Timeline data.'],
        [FolderOpen, 'Choose Save to Files and save location-history.json.'],
        [Upload, 'Open that JSON file in TravelWrapped.'],
      ]
    : [
        [Settings, 'Open your phone’s Settings.'],
        [MapPin, 'Choose Location.'],
        [LocateFixed, 'Select Location services.'],
        [History, 'Open Timeline and select your account if prompted.'],
        [Download, 'Tap Export Timeline data.'],
        [FolderOpen, 'Save the JSON file on your phone.'],
        [Upload, 'Open that JSON file in TravelWrapped.'],
      ]
  return (
    <main className="page narrow">
      <Heading eyebrow="Export instructions" title="Get your Timeline file.">
        <p>
          Only periods Google Timeline recorded are available. TravelWrapped never needs your Google
          password.
        </p>
      </Heading>
      <div className="panel">
        <div className="tabs">
          <button className={!ios ? 'active' : ''} onClick={() => set(false)}>
            Android
          </button>
          <button className={ios ? 'active' : ''} onClick={() => set(true)}>
            iPhone
          </button>
        </div>
        <ol className="guide">
          {steps.map(([Icon, label]: any) => (
            <li key={label}>
              <Icon />
              {label}
            </li>
          ))}
        </ol>
        <p className="sub">
          Menu names can vary by device. On a computer, transfer the JSON from your phone first.
        </p>
        <button className="primary mt-5" onClick={() => go('import')}>
          Import Timeline
        </button>
      </div>
    </main>
  )
}
function Import() {
  const ref = useRef<HTMLInputElement>(null),
    [over, setOver] = useState(false),
    [pending, set] = useState<File[] | null | undefined>(),
    { summary: s, error } = useProject()
  function choose(files: File[] | null) {
    if (files?.length === 0) return
    if (s) set(files)
    else void load(files)
  }
  return (
    <main className="page narrow">
      <Heading eyebrow="Import Timeline" title="Where did you go?">
        <p>
          Choose one or more JSON files from Google Maps Timeline or Google Takeout. Unzip archives
          first.
        </p>
      </Heading>
      <input
        hidden
        ref={ref}
        type="file"
        multiple
        accept=".json,application/json"
        onChange={(e) => {
          choose(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <button
        className={'drop ' + (over ? 'over' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          choose(Array.from(e.dataTransfer.files))
        }}
        onClick={() => ref.current?.click()}
      >
        <Upload />
        <h3>Drop your Timeline JSON here</h3>
        <span className="primary">Choose files</span>
        <small>Android · iPhone · Legacy Google Takeout</small>
      </button>
      {error && <p role="alert">{error}</p>}
      <div className="privacy-note my-5">
        <LockKeyhole />
        Your location history is processed on your device.
      </div>
      <div className="between">
        <a className="link" href="#guide">
          <CircleHelp />
          How do I get my file?
        </a>
        <button className="secondary" onClick={() => choose(null)}>
          <Play />
          Try Sri Lanka demo
        </button>
      </div>
      {pending !== undefined && (
        <div className="dialog-bg">
          <div className="panel" role="dialog">
            <h3>Replace the current project?</h3>
            <p>Any unsaved video and the session’s routes will be cleared.</p>
            <div className="wrap mt-5">
              <button className="secondary" onClick={() => set(undefined)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  load(pending)
                  set(undefined)
                }}
              >
                Replace project
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
function Privacy() {
  return (
    <main className="page narrow">
      <Heading eyebrow="Privacy policy" title="Your data stays here." />
      <article className="panel policy">
        <h3>Local processing</h3>
        <p>
          TravelWrapped reads Timeline files, computes distances and renders video on your device. There
          are no trackers, Google account requests, server uploads or address lookups in this app.
        </p>
        <h3>What gets saved</h3>
        <p>
          Imported history and the selected audio stay in memory for this tab. Only export preferences
          are saved in IndexedDB. The browser may cache static app files. The encoder may temporarily
          write your movie to private browser storage. It removes that copy when you clear the session or
          leave normally. If a tab crashes, clear site data to remove any leftovers.
        </p>
        <h3>Map requests</h3>
        <p>
          Map data is bundled with the app. The host receives ordinary asset requests, including your IP
          address and the requested filenames. The atlas loads as a whole, so map requests do not
          identify your region. No external map service receives your coordinates. A custom map provider
          can learn the approximate area viewed from tile requests.
        </p>
        <h3>Before sharing</h3>
        <p>
          Hide private stops and turn off dates or labels. Check the preview for routes that could
          identify you. Downloaded files remain on your device until you delete them.
        </p>
        <h3>Map credits</h3>
        <p>
          Natural Earth, NASA Blue Marble and Earth at Night, USGS SRTM via Mapzen and the GMT SRTM15+
          relief grid. Demo journeys and decorative town lights are illustrative. TravelWrapped is
          independent of Google.
        </p>
        <a className="link" href="./credits.txt">
          Full map credits
        </a>
      </article>
    </main>
  )
}
function SettingsPage() {
  const { prefs: p, summary } = useProject()
  return (
    <main className="page narrow">
      <Heading eyebrow="Settings" title="Device preferences">
        <p>These defaults apply to the next import. Suggested quality · {recommended()}.</p>
      </Heading>
      <div className="panel">
        <div className="twocol">
          <Choice
            label="Resolution"
            values={[480, 720, 1080, 1440, 2160]}
            value={p.resolution}
            onChange={(v) => setPrefs({ ...p, resolution: +v })}
          />
          <Choice
            label="Frame rate"
            value={p.fps}
            values={[24, 30, 60]}
            onChange={(v) => setPrefs({ ...p, fps: +v })}
          />
        </div>
        <Toggle
          label="Start with dates and labels hidden"
          on={p.privateMode}
          set={(privateMode) => setPrefs({ ...p, privateMode })}
        />
        <Toggle
          label="Use the real-time recorder"
          on={p.compat}
          set={(compat) => setPrefs({ ...p, compat })}
        />
        <p className="sub">
          The real-time recorder is a compatibility option. Slow devices can drop frames. Use the default
          encoder for precise timing.
        </p>
        <div className="facts">
          <p>
            WebCodecs<b>{'VideoEncoder' in window ? 'Available' : 'Unavailable'}</b>
          </p>
          <p>
            MediaRecorder<b>{'MediaRecorder' in window ? 'Available' : 'Unavailable'}</b>
          </p>
          <p>
            Map source<b>Bundled offline atlas</b>
          </p>
        </div>
        {summary && (
          <button
            className="secondary mt-5"
            onClick={() => {
              clear()
              go('import')
            }}
          >
            <Trash2 />
            Clear imported data
          </button>
        )}
      </div>
    </main>
  )
}
export default function App() {
  const [page, set] = useState(current),
    [open, toggle] = useState(false),
    { summary, busy, ratio, demo, movie, pending } = useProject()
  useEffect(() => {
    const fn = () => {
      const p = current()
      set(p)
      toggle(false)
      window.scrollTo(0, 0)
      if (p === 'steps')
        setTimeout(() => document.getElementById('steps')?.scrollIntoView({ behavior: 'smooth' }), 50)
    }
    window.addEventListener('hashchange', fn)
    if (page === 'steps') fn()
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  const home = page === 'home' || page === 'steps',
    workspace = ['dashboard', 'customize', 'preview', 'render', 'download', 'zones'].includes(page)
  let body: React.ReactNode = <Landing />
  if (page === 'import' || (workspace && !summary)) body = <Import />
  else if (page === 'guide') body = <Guide />
  else if (page === 'privacy') body = <Privacy />
  else if (page === 'settings') body = <SettingsPage />
  else if (page === 'gallery' || page === 'faq')
    body = <main className="page">{page === 'gallery' ? <Gallery /> : <FAQ />}</main>
  else if (page === 'zones') body = <Zones />
  else if (workspace && summary) {
    if (page === 'dashboard' || !summary.routes.length || pending) body = <Dashboard />
    else if (page === 'render') body = <Render />
    else if (page === 'download' && movie) body = <DownloadPage />
    else body = <Studio key={page} preview={page === 'preview'} />
  }
  return (
    <div className={home ? 'home' : 'app'}>
      <header>
        <div className="shell header">
          <Brand />
          <nav className={open ? 'open' : ''}>
            {workspace && summary ? (
              <>
                <a href="#dashboard">Dashboard</a>
                <a href="#customize">Customize</a>
                <a href="#preview">Preview</a>
                <a href="#zones">Privacy mode</a>
              </>
            ) : (
              <>
                <a href="#steps">How it works</a>
                <a href="#gallery">Examples</a>
                <a href="#privacy">Privacy</a>
                <a href="#faq">FAQ</a>
              </>
            )}
          </nav>
          <div className="right">
            <a className="icon settings-button" href="#settings" aria-label="Settings">
              <Settings />
            </a>
            {workspace && demo && <span className="demo-label">Demo data</span>}
            {page !== 'render' && (
              <a className="start" href={summary && !workspace ? '#dashboard' : '#import'}>
                {summary && !workspace ? 'My journey' : workspace ? 'New import' : 'Get started'}
              </a>
            )}
            <button className="icon hamburger" aria-label="Menu" onClick={() => toggle(!open)}>
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <Suspense fallback={<div className="waiting">Preparing workspace…</div>}>{body}</Suspense>
      {page !== 'render' && (
        <footer className="shell">
          <Brand />
          <div className="wrap">
            <a href="#guide">Export guide</a>
            <a href="#settings">Settings</a>
            <a href="#privacy">Privacy</a>
            <a href="#faq">FAQ</a>
          </div>
        </footer>
      )}
      {busy && (
        <div className="dialog-bg">
          <div className="panel" role="status">
            <h3>
              <LoaderCircle className="animate-spin" />
              {busy}
            </h3>
            {ratio != null && (
              <>
                <div className="track">
                  <i style={{ width: ratio * 100 + '%' }} />
                </div>
                <p>{Math.floor(ratio * 100)}% of file data read</p>
              </>
            )}
            <button
              className="link mt-5"
              onClick={() => {
                clear()
                go('import')
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
