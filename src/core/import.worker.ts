import { createInput, readTimeline } from './parser'
import { normalize, select, type RecordSet } from './engine'
import { initialFilter, type Filter } from './types'
let data: RecordSet
self.onmessage = async ({ data: msg }: { data: { files?: File[]; filter?: Filter; seq: number } }) => {
  const send = (o: object) => self.postMessage({ ...o, seq: msg.seq })
  try {
    if (msg.files) {
      const input = createInput(),
        total = msg.files.reduce((n, f) => n + f.size, 0)
      let offset = 0
      for (const f of msg.files) {
        await readTimeline(f, input, (n) =>
          send({ stage: 'Reading location history', ratio: (offset + n) / total }),
        )
        offset += f.size
      }
      send({ stage: 'Analyzing journeys' })
      data = normalize(input, (stage) => send({ stage }))
    }
    send({
      summary: select(data, msg.filter ?? initialFilter()),
      inventory: msg.files ? data.inventory : undefined,
    })
  } catch (e) {
    send({ error: e instanceof Error ? e.message : 'Import failed. Try another export.' })
  }
}
