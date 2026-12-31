// Always request the whole local pack. The host never receives x/y tile indices.
let tiles: Promise<Map<string, ArrayBuffer>> | undefined
async function unpack() {
  const data = await (await fetch('./maps/tiles.bin')).arrayBuffer(),
    view = new DataView(data)
  const index = new Map<string, ArrayBuffer>()
  let position = 0
  for (let z = 0; z <= 2; z++)
    for (let x = 0; x < 2 ** z; x++)
      for (let y = 0; y < 2 ** z; y++) {
        const n = view.getUint32(position, true)
        position += 4
        index.set(z + '/' + x + '/' + y, data.slice(position, position + n))
        position += n
      }
  return index
}
export async function readTile({ url }: { url: string }) {
  const data = (await (tiles ??= unpack())).get(url.replace('travelwrapped://atlas/', ''))
  if (!data) throw Error('Missing local tile')
  return { data: data.slice(0) }
}
