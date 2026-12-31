import { exampleScore } from './video/score'
import { create } from 'zustand'
import { initialFilter, type Summary, type Inventory, type Filter } from './core/types'
import { defaults, type Options } from './video/story'
import type { Movie } from './video/encode'
export function go(page: string) {
  location.hash = page
  window.scrollTo(0, 0)
}
export type Settings = { resolution: number; fps: number; compat: boolean; privateMode: boolean }
export const recommended = () =>
  (navigator as any).deviceMemory <= 4 || navigator.hardwareConcurrency <= 4
    ? '720p at 24 fps'
    : '1080p at 30 fps'
type State = {
  summary?: Summary
  inventory?: Inventory
  demo: boolean
  filter: Filter
  opts: Options
  busy: string
  ratio?: number
  error: string
  movie?: Movie
  prefs: Settings
  pending: boolean
}
export const useProject = create<State>(() => ({
  demo: false,
  filter: initialFilter(),
  opts: defaults,
  busy: '',
  error: '',
  pending: false,
  prefs: { resolution: 1080, fps: 30, compat: false, privateMode: false },
}))
export const update = useProject.setState
export const get = useProject.getState
let worker: Worker | undefined,
  seq = 0
export function change(p: Partial<Options>) {
  get().movie?.release()
  update({ movie: undefined, opts: { ...get().opts, ...p } })
}
export function filter(p: Partial<Filter>) {
  get().movie?.release()
  update({ movie: undefined })
  const next = { ...get().filter, ...p }
  if (next.zones.length) change({ labels: false, dates: false })
  update({ filter: next, pending: true, error: '' })
  worker?.postMessage({ filter: next, seq: ++seq })
}
export function clear() {
  worker?.terminate()
  worker = undefined
  seq++
  get().movie?.release()
  update({
    movie: undefined,
    summary: undefined,
    inventory: undefined,
    demo: false,
    filter: initialFilter(),
    opts: defaults,
    busy: '',
    error: '',
    ratio: undefined,
    pending: false,
  })
}
export async function load(files: File[] | null, next = 'dashboard', style?: Partial<Options>) {
  clear()
  const id = ++seq,
    p = get().prefs
  update({
    busy: 'Reading location history',
    demo: !files,
    opts: {
      ...defaults,
      resolution: p.resolution,
      fps: p.fps,
      ...(p.privateMode ? { dates: false, month: false, labels: false } : {}),
      ...style,
    },
  })
  try {
    const uploads = files ?? [
      new File([await (await fetch('./data/sri-lanka.json?v=2')).blob()], 'sri-lanka.json'),
    ]
    const audio = files ? undefined : await exampleScore().catch(() => undefined)
    if (id !== seq) return
    if (audio) update({ opts: { ...get().opts, audio } })
    worker = new Worker(new URL('./core/import.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = () =>
      update({
        busy: '',
        pending: false,
        error: 'Could not start the local reader. Reload the site and try again.',
      })
    worker.onmessage = ({ data }) => {
      if (seq !== data.seq) return
      if (data.error) {
        update({ busy: '', error: data.error, pending: false })
        go('import')
        return
      }
      if (data.stage) {
        update({ busy: data.stage, ratio: data.ratio })
        return
      }
      if (data.inventory) {
        update({ inventory: data.inventory, summary: data.summary, busy: '', ratio: undefined })
        go(next)
      } else update({ summary: data.summary, pending: false })
    }
    worker.postMessage({ files: uploads, seq: id })
  } catch {
    update({
      busy: '',
      error: 'Could not load the sample or start a worker. Open on HTTPS or localhost.',
    })
  }
}
async function settings(value?: Settings) {
  if (!window.indexedDB) return
  const req = indexedDB.open('travelwrapped-preferences', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('options')
  req.onsuccess = () => {
    const db = req.result,
      store = db.transaction('options', value ? 'readwrite' : 'readonly').objectStore('options')
    if (value) store.put(value, 'defaults')
    else {
      const read = store.get('defaults')
      read.onsuccess = () => {
        if (read.result) update({ prefs: read.result })
      }
    }
    db.close()
  }
}
export function setPrefs(v: Settings) {
  update({ prefs: v })
  void settings(v).catch(() => {})
}
void settings().catch(() => {})
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) get().movie?.release()
})
