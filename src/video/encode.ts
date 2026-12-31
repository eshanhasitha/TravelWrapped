import type { Summary } from '../core/types'
import { dimensions, type Options } from './story'
import { getAssets } from './assets'
import { isScore } from './score'
import { createFilm } from './film'
export type Job = { cancel: boolean; paused: boolean }
export type Progress = { stage: string; frames: number; elapsed: number; codec: string }
export type Movie = {
  blob: Blob
  ext: string
  release: () => void
  frames: number
  codec: string
  duration: number
  size: string
}
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const memoryLimit = 220 * 1024 * 1024
async function review(blob: Blob, w: number, h: number, expected: number, exact: boolean) {
  const vid = document.createElement('video'),
    url = URL.createObjectURL(blob)
  vid.muted = true
  vid.playsInline = true
  vid.preload = 'auto'
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error('The local playback check timed out. Try a lower resolution.')),
        16000,
      )
      vid.onloadeddata = () => {
        clearTimeout(timer)
        resolve()
      }
      vid.onerror = () => {
        clearTimeout(timer)
        reject(Error('The browser could not play this video. Try another format.'))
      }
      vid.src = url
    })
    if (vid.videoWidth !== w || vid.videoHeight !== h)
      throw Error('Resolution check failed. Try a smaller size.')
    if (exact && Math.abs(vid.duration - expected) > 0.15)
      throw Error('Duration check failed. Try another codec.')
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    for (const part of [0.035, 0.38, 0.73, 0.95]) {
      if (!Number.isFinite(vid.duration)) break
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(Error('Could not seek through the movie. Please retry.')),
          10000,
        )
        vid.onseeked = () => {
          clearTimeout(timer)
          resolve()
        }
        vid.currentTime = vid.duration * part
      })
      ctx.drawImage(vid, 0, 0, 80, 60)
      const pixels = ctx.getImageData(0, 0, 80, 60).data
      if (!pixels.some((v, i) => i % 4 !== 3 && v > 45))
        throw Error('A sampled frame was blank. Try reducing the video size.')
    }
    return Number.isFinite(vid.duration) ? vid.duration : expected
  } finally {
    vid.removeAttribute('src')
    vid.load()
    URL.revokeObjectURL(url)
  }
}
async function audioBuffer(file: File, duration: number) {
  if (file.size > 70e6) throw Error('Choose a shorter audio file under 70 MB.')
  const ctx = new OfflineAudioContext(2, Math.round(duration * 48000), 48000)
  const source = ctx.createBufferSource()
  try {
    source.buffer = await ctx.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw Error('Could not decode this audio file. Try WAV or MP3.')
  }
  source.connect(ctx.destination)
  source.start()
  return ctx.startRendering()
}
export async function encode(
  canvas: HTMLCanvasElement,
  s: Summary,
  o: Options,
  job: Job,
  notify: (p: Progress) => void,
  forceRecorder = false,
): Promise<Movie> {
  if (!s.routes.length) throw Error('Choose at least one visible route.')
  const [width, height] = dimensions(o),
    frames = Math.round(o.duration * o.fps),
    frameRate = o.fps
  const bitrate = Math.round(
    Math.max(1800000, Math.min(75000000, width * height * frameRate * (frameRate > 30 ? 0.206 : 0.28))),
  )
  let start = performance.now(),
    paused = 0,
    codec = '',
    index = 0,
    cleanup = () => {},
    success = false
  function report(stage: string) {
    notify({ stage, frames: index, elapsed: (performance.now() - start - paused) / 1000, codec })
  }
  function guard() {
    if (job.cancel) throw new DOMException('Cancelled', 'AbortError')
  }
  async function check() {
    guard()
    if (job.paused) {
      const then = performance.now()
      while (job.paused && !job.cancel) await sleep(80)
      paused += performance.now() - then
      guard()
    }
  }
  report('Preparing map')
  canvas.width = width
  canvas.height = height
  await document.fonts.ready
  const [a, mb] = await Promise.all([getAssets(), import('mediabunny')])
  guard()
  report('Loading assets')
  // Reuse the bundled track's AAC packets on browsers that can play AVC/AAC
  // but have no AAC encoder. User audio still goes through the normal edit path.
  const passthrough =
    !forceRecorder &&
    o.audio &&
    isScore(o.audio) &&
    o.duration === 30 &&
    typeof VideoEncoder !== 'undefined' &&
    (await mb.canEncodeVideo('avc', { width, height, bitrate, frameRate }).catch(() => false))
  const audio = o.audio && !passthrough ? await audioBuffer(o.audio, o.duration) : undefined
  const film = createFilm(canvas, s, o, a)
  try {
    let selected: 'avc' | 'vp9' | 'vp8' | undefined
    if (!forceRecorder && typeof VideoEncoder !== 'undefined') {
      for (const format of ['avc', 'vp9', 'vp8'] as const) {
        if (
          (await mb
            .canEncodeVideo(format, { width, height, bitrate, frameRate, hardwareAcceleration: 'prefer-hardware' })
            .catch(() => false)) &&
          (!audio ||
            (await mb
              .canEncodeAudio(format === 'avc' ? 'aac' : 'opus', {
                sampleRate: 48000,
                numberOfChannels: 2,
                bitrate: 160000,
              })
              .catch(() => false)))
        ) {
          selected = format
          break
        }
      }
    }
    let blob: Blob, ext: string
    if (selected) {
      const mp4 = selected === 'avc'
      ext = mp4 ? 'mp4' : 'webm'
      codec = mp4 ? 'MP4 · H.264' : 'WebM · ' + selected.toUpperCase()
      const mime = 'video/' + ext
      let temp: FileSystemFileHandle | undefined,
        stream: FileSystemWritableFileStream | undefined,
        target: import('mediabunny').Target | undefined
      try {
        const root = await navigator.storage.getDirectory(),
          name = 'tw-' + crypto.randomUUID() + '.part'
        temp = await root.getFileHandle(name, { create: true })
        cleanup = () => {
          void root.removeEntry(name).catch(() => {})
        }
        stream = await temp.createWritable()
        target = new mb.StreamTarget(
          stream as unknown as WritableStream<import('mediabunny').StreamTargetChunk>,
          { chunked: true, chunkSize: 2 ** 20 },
        )
      } catch {
        temp = undefined
        cleanup()
      }
      const chunks: Uint8Array<ArrayBuffer>[] = []
      if (!target) {
        let length = 0
        target = new mb.StreamTarget(
          new WritableStream({
            write({ data, position }) {
              if (position + data.length > memoryLimit)
                throw Error('Local memory limit reached. Choose a shorter or smaller video.')
              const block = 1048576
              for (let i = 0; i < data.length;) {
                const pos = position + i,
                  k = Math.floor(pos / block),
                  offset = pos % block,
                  count = Math.min(block - offset, data.length - i)
                chunks[k] ??= new Uint8Array(block)
                chunks[k].set(data.subarray(i, i + count), offset)
                i += count
              }
              length = Math.max(length, position + data.length)
            },
            close() {
              if (length % 1048576) chunks[chunks.length - 1] = chunks.at(-1)!.slice(0, length % 1048576)
            },
          }),
        )
      }
      const output = new mb.Output({
        target,
        format: mp4 ? new mb.Mp4OutputFormat({ fastStart: false }) : new mb.WebMOutputFormat(),
      })
      const source = new mb.CanvasSource(canvas, {
        codec: selected,
        bitrate,
        latencyMode: 'realtime',
        hardwareAcceleration: 'prefer-hardware',
        keyFrameInterval: 2,
      })
      output.addVideoTrack(source, { frameRate })
      const sound = audio
        ? new mb.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 160000 })
        : undefined
      if (sound) output.addAudioTrack(sound)
      const packets = passthrough ? new mb.EncodedAudioPacketSource('aac') : undefined
      if (packets) output.addAudioTrack(packets)
      let packetInput: import('mediabunny').Input | undefined
      let audioIterator: AsyncGenerator<import('mediabunny').EncodedPacket, void, unknown> | undefined
      let decoderConfig: AudioDecoderConfig | undefined
      let pending: import('mediabunny').EncodedPacket | void = undefined
      try {
        if (packets) {
          packetInput = new mb.Input({ source: new mb.BlobSource(o.audio!), formats: [mb.MP4] })
          const track = await packetInput.getPrimaryAudioTrack()
          if (!track) throw new Error('The soundtrack could not be read.')
          decoderConfig = (await track.getDecoderConfig()) ?? undefined
          audioIterator = new mb.EncodedPacketSink(track).packets()
          pending = (await audioIterator.next()).value
        }
        await output.start()
        start = performance.now()
        let yieldTime = start
        while (index < frames) {
          await check()
          film.render(index / frames)
          // CanvasSource closes each sample. Awaiting add enforces encoder backpressure.
          await source.add(index / frameRate, 1 / frameRate)
          index++
          if (packets && audioIterator) {
            while (pending && pending.timestamp < index / frameRate) {
              if (pending.timestamp >= 0) await packets.add(pending, { decoderConfig })
              pending = (await audioIterator.next()).value
            }
          }
          if (audio && sound && (index % frameRate === 0 || index === frames)) {
            const from = Math.floor((index - 1) / frameRate) * 48000,
              count = Math.round((index * 48000) / frameRate) - from
            const section = new AudioBuffer({ numberOfChannels: 2, sampleRate: 48000, length: count })
            for (let k = 0; k < 2; k++)
              section.copyToChannel(audio.getChannelData(k).subarray(from, from + count), k)
            await sound.add(section)
          }
          if (performance.now() - yieldTime > 75 || index === 1) {
            report('Rendering frames')
            await sleep(2)
            yieldTime = performance.now()
          }
        }
        report('Encoding video')
        source.close()
        sound?.close()
        packets?.close()
        await sleep(1)
        guard()
        report('Finalizing video')
        await output.finalize()
        if (stream && !stream.locked) await stream.close().catch(() => {})
        blob = temp ? (await temp.getFile()).slice(0, undefined, mime) : new Blob(chunks, { type: mime })
      } catch (e) {
        if (output.state === 'started') await output.cancel().catch(() => {})
        if (stream && !stream.locked) await stream.abort().catch(() => {})
        throw e
      } finally {
        packetInput?.dispose()
      }
    } else {
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream)
        throw Error('No supported video encoder. Try a recent version of Chrome or Edge on HTTPS.')
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
        (x) => MediaRecorder.isTypeSupported(x),
      )
      if (!mime) throw Error('No compatible recorder found. Try Chrome or Edge.')
      ext = mime.includes('mp4') ? 'mp4' : 'webm'
      codec = ext.toUpperCase() + ' · real time'
      let ctx: AudioContext | undefined, node: AudioBufferSourceNode | undefined
      film.render(0)
      const stream = canvas.captureStream(frameRate)
      if (audio) {
        ctx = new AudioContext()
        const dest = ctx.createMediaStreamDestination()
        node = ctx.createBufferSource()
        node.buffer = audio
        node.connect(dest)
        stream.addTrack(dest.stream.getAudioTracks()[0])
        await ctx.resume()
      }
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate })
      const chunks: Blob[] = []
      let bytes = 0,
        failure = false
      rec.ondataavailable = (e) => {
        bytes += e.data.size
        if (bytes < memoryLimit) chunks.push(e.data)
      }
      rec.onerror = () => {
        failure = true
      }
      const stop = new Promise<void>((resolve) => (rec.onstop = () => resolve()))
      try {
        rec.start(500)
        node?.start()
        start = performance.now()
        while (index < frames) {
          guard()
          if (bytes >= memoryLimit || failure)
            throw Error('Recording failed or exceeded memory. Try 480p.')
          if (job.paused) {
            rec.pause()
            await ctx?.suspend()
            await check()
            rec.resume()
            await ctx?.resume()
          }
          const t = (performance.now() - start - paused) / 1000
          index = Math.min(frames, Math.floor(t * frameRate))
          film.render(clamp01(t / o.duration))
          report('Recording in real time')
          await sleep(Math.max(1, ((index + 1) * 1000) / frameRate - t * 1000))
        }
        rec.stop()
        await stop
        blob = new Blob(chunks, { type: mime.split(';')[0] })
      } finally {
        if (rec.state !== 'inactive') rec.stop()
        stream.getTracks().forEach((t) => t.stop())
        await ctx?.close()
      }
    }
    guard()
    if (!blob.size) throw Error('The encoder produced an empty file. Try the compatibility recorder.')
    report('Checking playback')
    const duration = await review(blob, width, height, o.duration, !!selected)
    guard()
    success = true
    return { blob, ext, release: cleanup, codec, frames: index, duration, size: width + ' × ' + height }
  } finally {
    film.dispose()
    if (!success) cleanup()
  }
}
function clamp01(n: number) {
  return Math.min(1, Math.max(0, n))
}
export async function saveMovie(movie: Movie) {
  const name = 'TravelWrapped.' + movie.ext
  if ('showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'Video', accept: { ['video/' + movie.ext]: ['.' + movie.ext] } }],
      })
      await movie.blob.stream().pipeTo(await handle.createWritable())
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(movie.blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
