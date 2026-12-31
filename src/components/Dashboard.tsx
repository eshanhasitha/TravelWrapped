import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import {
  ChartNoAxesCombined,
  MapPin,
  Clock3,
  Route,
  CalendarDays,
  ShieldCheck,
  Trash2,
  Film,
  Plus,
  SlidersHorizontal,
  MapPinned,
} from 'lucide-react'
import { animate } from 'framer-motion'
import { initialFilter, dayName, km, period, type XY, type Summary } from '../core/types'
import { filter, change, go, useProject, clear } from '../store'
import { Choice, Heading, Toggle } from './Fields'
import { colors } from '../video/story'
const Atlas = lazy(() => import('./Atlas'))
const monthName = (s: string) =>
  new Date(s + '-01T00:00Z').toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
function NumberKm({ value }: { value: number }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const n = animate(0, value, {
      duration: 0.55,
      onUpdate: (v) => {
        if (el.current) el.current.innerText = km(v)
      },
    })
    return () => n.stop()
  }, [value])
  return <span ref={el}>{km(value)}</span>
}
function Filters() {
  const { inventory, filter: f } = useProject(),
    years = [...new Set(inventory!.dates.map((x) => x.slice(0, 4)))].sort(),
    months = [
      ...new Set(
        inventory!.dates
          .filter((d) => !f.years.length || f.years.includes(d.slice(0, 4)))
          .map((x) => x.slice(5, 7)),
      ),
    ].sort()
  const [show, setShow] = useState(false),
    [page, setPage] = useState(0)
  const items = inventory!.options.slice(page * 50, page * 50 + 50)
  return (
    <div className="filters">
      <div className="wrap">
        <button
          className={
            !f.years.length && !f.from && !f.to && !f.month && !f.trips.length ? 'chip active' : 'chip'
          }
          onClick={() => filter({ ...initialFilter(), zones: f.zones, countHidden: f.countHidden })}
        >
          All history
        </button>
        {years.map((y) => (
          <button
            className={'chip ' + (f.years.includes(y) ? 'active' : '')}
            key={y}
            onClick={() =>
              filter({
                years: f.years.includes(y) ? f.years.filter((a) => a !== y) : [...f.years, y],
                from: '',
                to: '',
                trips: [],
                month: '',
              })
            }
          >
            {y}
          </button>
        ))}
        <button className="chip" onClick={() => setShow(!show)}>
          <SlidersHorizontal size={16} /> Dates & trips
          {f.trips.length ? ' (' + f.trips.length + ')' : ''}
        </button>
      </div>
      {show && (
        <div className="panel mt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Choice
              label="Month"
              value={f.month}
              values={[
                ['', 'Every month'],
                ...months.map((m) => [m, monthName('2020-' + m).split(' ')[0]] as [string, string]),
              ]}
              onChange={(month) => filter({ month })}
            />
            <label className="field">
              From
              <input type="date" value={f.from} onChange={(e) => filter({ from: e.target.value })} />
            </label>
            <label className="field">
              Through
              <input type="date" value={f.to} onChange={(e) => filter({ to: e.target.value })} />
            </label>
          </div>
          <details>
            <summary>Individual trips · {f.trips.length || 'All'} selected</summary>
            <div className="scroll-list">
              {items.map(([id, day, mode]) => (
                <label key={id} className="row">
                  <input
                    type="checkbox"
                    checked={f.trips.includes(id)}
                    onChange={() =>
                      filter({
                        trips: f.trips.includes(id) ? f.trips.filter((x) => x !== id) : [...f.trips, id],
                      })
                    }
                  />
                  Trip {id} · {dayName(day)} · {mode}
                </label>
              ))}
            </div>
            <div className="wrap">
              <button className="chip" disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button
                className="chip"
                disabled={(page + 1) * 50 >= inventory!.options.length}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
              <button className="chip" onClick={() => filter({ trips: [] })}>
                All trips
              </button>
            </div>
          </details>
        </div>
      )}
    </div>
  )
}
function Stats({ s }: { s: Summary }) {
  const months = Object.entries(s.months).sort(),
    days = Object.entries(s.days).sort(),
    topMonth = months.reduce((a, b) => (a[1] > b[1] ? a : b)),
    topDay = days.reduce((a, b) => (a[1] > b[1] ? a : b))
  const { opts } = useProject(),
    [yr, setYr] = useState(''),
    years = [...new Set(days.map(([d]) => d.slice(0, 4)))],
    year = years.includes(yr) ? yr : years.at(-1)!
  const start = Date.UTC(+year, 0, 1),
    end = Date.UTC(+year + 1, 0, 1)
  const [tip, setTip] = useState('')
  const focus = (from: string, to: string) => filter({ from, to })
  return (
    <>
      <div className="metrics panel">
        <div>
          <Route />
          <span>Distance travelled</span>
          <strong>
            <NumberKm value={s.meters} /> <em>km</em>
          </strong>
        </div>
        <div>
          <MapPin />
          <span>Journeys</span>
          <strong>{s.journeys.toLocaleString()}</strong>
        </div>
        <div>
          <CalendarDays />
          <span>Active days</span>
          <strong>{days.length}</strong>
        </div>
        <div>
          <Clock3 />
          <span>Travel time</span>
          <strong>
            {Math.floor(s.seconds / 3600)}
            <em>h</em> {Math.floor((s.seconds % 3600) / 60)}
            <em>m</em>
          </strong>
        </div>
      </div>
      <div className="notes">
        {s.estimated > 0 && (
          <p>
            {km(s.estimated)} km estimated from recorded paths. Estimates can miss turns between samples.
          </p>
        )}
        {s.approximate && <p>Dashed video lines show trips with only two recorded endpoints.</p>}
        {s.hidden > 0 && <p>Includes {km(s.hidden)} km hidden from the map.</p>}
      </div>
      <div className="dashgrid">
        <div className="panel">
          <h3>
            <MapPinned />
            Travel map
          </h3>
          <Suspense fallback={<p>Preparing local map…</p>}>
            <Atlas s={s} />
          </Suspense>
        </div>
        <div className="panel">
          <h3>
            <ChartNoAxesCombined />
            By transport
          </h3>
          {Object.entries(s.modes)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <div className="mode" key={k}>
                <div className="between">
                  <span>{k === 'Other' ? 'Other / unspecified' : k}</span>
                  <b>{km(v)} km</b>
                </div>
                <div className="track">
                  <i
                    style={{
                      width: (v / s.meters) * 100 + '%',
                      background: colors[k as keyof typeof colors],
                    }}
                  />
                </div>
              </div>
            ))}
          <div className="facts">
            <p>
              Longest journey<b>{km(s.longest)} km</b>
            </p>
            <p>
              Average per active day<b>{km(s.meters / days.length)} km</b>
            </p>
            <p>
              Top month
              <b>
                {monthName(topMonth[0])} · {km(topMonth[1])} km
              </b>
            </p>
            <p>
              Top day
              <b>
                {dayName(topDay[0])} · {km(topDay[1])} km
              </b>
            </p>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="between">
          <h3>Monthly distance</h3>
          <span className="sub">{tip || 'Select a bar to filter'}</span>
        </div>
        <div className="bars">
          {months.map(([m, v]) => (
            <button
              key={m}
              title={monthName(m) + ' · ' + km(v) + ' km'}
              onFocus={() => setTip(monthName(m) + ' · ' + km(v) + ' km')}
              onMouseEnter={() => setTip(monthName(m) + ' · ' + km(v) + ' km')}
              onClick={() => {
                focus(
                  m + '-01',
                  new Date(Date.UTC(+m.slice(0, 4), Number(m.slice(5)), 0)).toISOString().slice(0, 10),
                )
                setTip('')
              }}
            >
              <i style={{ height: Math.max(3, (v / topMonth[1]) * 120) }} />
              <small>
                {monthName(m).slice(0, 3)} {years.length > 1 && m.slice(2, 4)}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="between">
          <h3>Daily travel</h3>
          <Choice label="" value={year} values={years} onChange={setYr} />
        </div>
        <div className="heat-scroll">
          <div className="heat" style={{ paddingTop: 0 }}>
            {Array.from({ length: (end - start) / 86400000 }, (_, i) => {
              const day = new Date(start + i * 86400000).toISOString().slice(0, 10),
                v = s.days[day] ?? 0,
                title = dayName(day) + ' · ' + km(v) + ' km'
              return (
                <button
                  key={day}
                  disabled={!v}
                  style={{
                    background: v
                      ? 'rgba(0,229,255,' + (0.23 + 0.77 * Math.sqrt(v / topDay[1])) + ')'
                      : '#222c40',
                    gridRow: i === 0 ? new Date(start).getUTCDay() + 1 : undefined,
                  }}
                  title={title}
                  aria-label={title}
                  onClick={() => focus(day, day)}
                />
              )
            })}
          </div>
        </div>
        <p className="sub">
          Select an active day to see its routes. Brighter squares mean more kilometres.
        </p>
      </div>
      {!!(s.frequent.length || s.cities.length || s.countries.length) && opts.labels && (
        <div className="panel">
          <h3>Places & repeated trips</h3>
          {s.countries.length > 0 && <p>Countries · {s.countries.join(', ')}</p>}
          {s.cities.length > 0 && <p>Cities · {s.cities.join(', ')}</p>}
          {s.frequent.length > 0 && (
            <>
              <p className="sub">Repeated start and end areas, rounded to 0.01°</p>
              {s.frequent.map(([pair, n]) => (
                <p key={pair}>
                  {pair} · {n} trips
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </>
  )
}
export function Dashboard() {
  const { summary: s, inventory: i, demo, pending } = useProject()
  if (!s || !i) return null
  return (
    <main className="page">
      <div className="between">
        <Heading
          eyebrow={demo ? 'Sri Lanka · Demo data' : 'Location history imported'}
          title={s.journeys ? 'Your travels in ' + period(s) : 'Your travels'}
        >
          <p>
            {i.formats.join(' + ')} · {i.gps.toLocaleString()} route points · {i.visits} visits ·{' '}
            {i.gaps} tracking gaps
          </p>
        </Heading>
        <button
          className="primary"
          disabled={!s.routes.length || pending}
          onClick={() => go('customize')}
        >
          <Film />
          Generate My Travel Video
        </button>
      </div>
      <div className="between mb-5 mt-3">
        <Filters />
        <button className="secondary" onClick={() => go('zones')}>
          <ShieldCheck />
          Privacy mode
        </button>
      </div>
      {pending ? (
        <p>Updating routes…</p>
      ) : s.routes.length ? (
        <Stats s={s} />
      ) : (
        <div className="panel">
          <h3>No visible routes</h3>
          <p>Change the filters or adjust your privacy zones.</p>
        </div>
      )}
      <div className="between">
        <button
          className="link"
          onClick={() => {
            clear()
            go('import')
          }}
        >
          <Trash2 />
          Clear session
        </button>
        <button
          className="primary"
          disabled={!s.routes.length || pending}
          onClick={() => go('customize')}
        >
          Customize video
        </button>
      </div>
    </main>
  )
}
export function PrivacyZones() {
  const { summary: s, inventory, filter: f, opts: o, pending } = useProject()
  const [label, setLabel] = useState('Home'),
    [lat, setLat] = useState(''),
    [lon, setLon] = useState(''),
    [radius, setRadius] = useState('500'),
    [custom, setCustom] = useState(750)
  const pick = ([x, y]: XY) => {
    setLon(x.toFixed(6))
    setLat(y.toFixed(6))
  }
  const meters = radius === 'Custom' ? custom : +radius
  return (
    <main className="page">
      <Heading eyebrow="Privacy mode" title="Choose what stays private.">
        <p>
          Tap the local map or enter a point. Any route segment that touches a zone will be hidden,
          including both ends of that segment.
        </p>
      </Heading>
      <div className="dashgrid">
        <section className="panel">
          <h3>Visible routes</h3>
          {!pending && s?.routes.length ? (
            <Suspense fallback={<p>Loading map…</p>}>
              <Atlas s={s} pick={pick} />
            </Suspense>
          ) : (
            <p>{pending ? 'Masking routes…' : 'No routes are visible.'}</p>
          )}
          {inventory?.hotspots.length ? (
            <details>
              <summary>Frequently visited points</summary>
              <p className="sub">
                These coordinates are shown here only. Choose a point to fill the form.
              </p>
              <div className="wrap">
                {inventory.hotspots.map(([x, y], i) => (
                  <button className="chip" key={i} onClick={() => pick([x, y])}>
                    {y.toFixed(4)}, {x.toFixed(4)}
                  </button>
                ))}
              </div>
            </details>
          ) : null}
        </section>
        <div className="panel">
          <h3>New privacy zone</h3>
          <Choice
            label="Zone"
            value={label}
            values={['Home', 'Work', 'Frequent stop', 'Custom']}
            onChange={setLabel}
          />
          <div className="twocol">
            <label className="field">
              Latitude
              <input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} />
            </label>
            <label className="field">
              Longitude
              <input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} />
            </label>
          </div>
          <Choice
            label="Radius in metres"
            value={radius}
            values={['200', '500', '1000', '2000', 'Custom']}
            onChange={setRadius}
          />
          {radius === 'Custom' && (
            <label className="field">
              Metres
              <input type="number" value={custom} min="1" onChange={(e) => setCustom(+e.target.value)} />
            </label>
          )}
          <button
            className="secondary w-full mt-3"
            disabled={
              pending || !lat || !lon || Math.abs(+lat) > 90 || Math.abs(+lon) > 180 || !(meters > 0)
            }
            onClick={() => {
              filter({ zones: [...f.zones, { label, lat: +lat, lon: +lon, radius: meters }] })
              setLon('')
              setLat('')
            }}
          >
            <Plus />
            Hide this area
          </button>
          {f.zones.map((z, i) => (
            <div className="between mt-3" key={i}>
              {z.label} · {z.radius} m
              <button
                aria-label={'Remove ' + z.label}
                className="icon"
                onClick={() => filter({ zones: f.zones.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <Toggle
          label="Include hidden distance in totals"
          on={f.countHidden}
          set={(countHidden) => filter({ countHidden })}
        />
        <Toggle label="Hide exact dates" on={!o.dates} set={(x) => change({ dates: !x })} />
        <Toggle
          label="Hide month and day"
          on={!o.month && !o.dates}
          set={(x) => change({ month: !x, dates: false })}
        />
        {!f.zones.length ? (
          <Toggle label="Hide city labels" on={!o.labels} set={(x) => change({ labels: !x })} />
        ) : (
          <p className="sub">City labels are off while privacy zones are active.</p>
        )}
      </div>
      <div className="wrap">
        <button className="primary" disabled={pending} onClick={() => go('dashboard')}>
          View dashboard
        </button>
        <button
          className="secondary"
          disabled={pending || !s?.routes.length}
          onClick={() => go('customize')}
        >
          Customize video
        </button>
      </div>
    </main>
  )
}
