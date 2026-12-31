// Orthographic globe for the transition between demo loops. Projection tables
// are reusable, so each tick only rotates a longitude offset in the night map.
export function orbit(source: HTMLImageElement) {
  const image = document.createElement('canvas'),
    n = 512
  image.width = 2048
  image.height = 1024
  const c = image.getContext('2d')!
  c.drawImage(source, 0, 0, 2048, 1024)
  const pixels = new Uint32Array(c.getImageData(0, 0, 2048, 1024).data.buffer)
  image.width = n
  image.height = n
  const frame = c.createImageData(n, n),
    data = new Uint32Array(frame.data.buffer),
    rows = new Uint32Array(n * n),
    cols = new Int16Array(n * n)
  const angle = (7.82 * Math.PI) / 180
  for (let i = 0; i < data.length; i++) {
    const x = ((i % n) * 2) / n - 1,
      y = 1 - (Math.floor(i / n) * 2) / n,
      z = Math.sqrt(1 - x * x - y * y)
    if (!Number.isFinite(z)) continue
    rows[i] =
      Math.floor((0.5 - Math.asin(y * Math.cos(angle) + z * Math.sin(angle)) / Math.PI) * 1024) * 2048
    cols[i] = Math.floor(
      (0.5 + Math.atan2(x, z * Math.cos(angle) - y * Math.sin(angle)) / (2 * Math.PI)) * 2048,
    )
  }
  return (target: CanvasRenderingContext2D, x: number, y: number, r: number, f: number) => {
    const shift = Math.floor(((80.75 - 38 * (1 - f) ** 2) / 360) * 2048)
    for (let i = 0; i < data.length; i++)
      if (rows[i]) data[i] = pixels[rows[i] + ((cols[i] + shift) % 2048)]
    c.putImageData(frame, 0, 0)
    target.save()
    target.globalAlpha = Math.min(1, (1 - f) * 4, 8 * f)
    target.fillStyle = '#050810'
    target.fillRect(-50, -50, target.canvas.width + 100, target.canvas.height + 100)
    target.shadowColor = '#168aff'
    target.shadowBlur = 38
    target.drawImage(image, x - r, y - r, r * 2, r * 2)
    const g = target.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, '#12399932')
    g.addColorStop(0.88, '#0750bc48')
    g.addColorStop(1, '#41dfffaf')
    target.fillStyle = g
    target.beginPath()
    target.arc(x, y, r, 0, 2 * Math.PI)
    target.fill()
    target.restore()
  }
}
