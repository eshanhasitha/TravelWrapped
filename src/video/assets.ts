export type City = [number, number, string, number]
function image(path: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(Error('Map layer unavailable. Check the connection and retry.'))
    img.src = './maps/' + path
  })
}
let assets: Promise<Awaited<ReturnType<typeof read>>> | undefined
async function read() {
  const [world, marble, lights, relief, height, elevation, cities, ceylon, dem, sky, clouds] =
    await Promise.all([
      fetch('./maps/atlas.json').then((r) => r.json() as Promise<number[][]>),
      image('marble.webp'),
      image('lights.webp'),
      image('lanka.webp'),
      image('height.png'),
      image('elevation.jpg'),
      fetch('./maps/cities.json').then((r) => r.json() as Promise<City[]>),
      image('ceylon.webp'),
      image('relief.png'),
      image('sky.jpg'),
      image('cirrus.webp'),
      document.fonts.load('800 28px Inter'),
      document.fonts.load('800 30px Manrope'),
    ])
  return { world, marble, lights, relief, height, elevation, cities, ceylon, dem, sky, clouds }
}
export type Assets = Awaited<ReturnType<typeof read>>
export function getAssets() {
  return (assets ??= read().catch((e) => {
    assets = undefined
    throw e
  }))
}
export function layer(w: number, h: number) {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h })
  return canvas.getContext('2d')! as unknown as CanvasRenderingContext2D
}
