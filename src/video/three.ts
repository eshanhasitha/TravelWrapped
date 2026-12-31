import * as T from 'three'
import type { Mode } from '../core/types'
import type { Assets } from './assets'
import { layer } from './assets'
// Original low-poly miniatures. Local +X points forward.
function vehicle(mode: Mode) {
  const group = new T.Group()
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, r = 0) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c }))
    m.position.set(x, y, z)
    m.rotation.z = r
    group.add(m)
    return m
  }
  function wheel(x: number, y: number, z: number, r: number) {
    const m = new T.Mesh(
      new T.TorusGeometry(r, 0.075, 8, 20),
      new T.MeshStandardMaterial({ color: 0x162332 }),
    )
    m.position.set(x, y, z)
    group.add(m)
  }
  const white = 0xf1fcff,
    blue = 0x07bfea,
    glass = 0x133753,
    gold = 0xffae39
  if (mode === 'Flight') {
    box(0, 0, 0, 2.8, 0.31, 0.35, white)
    box(0.1, 0, 0, 0.49, 0.1, 2.9, white)
    box(-1.08, 0.16, 0, 0.32, 0.52, 0.12, blue, 0.3)
    box(-1, 0, 0, 0.3, 0.08, 1.05, blue)
  } else if (mode === 'Boat') {
    box(0, -0.2, 0, 2.4, 0.38, 0.8, blue)
    box(0, 0.1, 0, 1.5, 0.42, 0.75, white)
    box(-0.2, 0.45, 0, 0.68, 0.32, 0.6, glass)
    box(-0.5, 0.77, 0, 0.17, 0.45, 0.22, gold)
  } else if (mode === 'Cycling' || mode === 'Motorcycle') {
    for (const x of [-0.8, 0.8]) wheel(x, -0.42, 0, 0.43)
    box(-0.13, -0.08, 0, 1.3, 0.17, 0.14, blue, 0.32)
    box(0.6, -0.06, 0, 0.1, 0.99, 0.1, white, 0.45)
    if (mode === 'Motorcycle') box(0, -0.18, 0, 1.35, 0.5, 0.46, gold)
    box(-0.15, 0.53, 0, 0.38, 0.79, 0.45, blue, -0.42)
    box(0.1, 1, 0, 0.44, 0.39, 0.44, white)
  } else if (mode === 'Walking') {
    box(0, 0.82, 0, 0.5, 0.5, 0.5, gold)
    box(0, 0.1, 0, 0.53, 0.87, 0.54, blue)
    for (const i of [-1, 1]) {
      box(i * 0.22, -0.68, i * 0.14, 0.22, 0.94, 0.21, white, i * 0.51)
      box(i * 0.28, 0.08, -i * 0.28, 0.16, 0.68, 0.17, white, i * 0.77)
    }
  } else {
    const car = mode === 'Driving'
    box(0, -0.19, 0, 2.36, 0.48, 0.94, blue)
    box(-0.1, 0.23, 0, car ? 1.35 : 2.18, car ? 0.47 : 0.79, 0.85, glass)
    box(-0.1, car ? 0.49 : 0.65, 0, car ? 1.35 : 2.23, 0.14, 0.96, white)
    for (const z of [-0.49, 0.49]) {
      for (const x of [-0.76, 0.76]) wheel(x, -0.45, z, 0.215)
      box(1.1, -0.1, z, 0.22, 0.19, 0.08, gold)
    }
  }
  return group
}
function disposeGroup(group: T.Object3D) {
  group.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      obj.geometry.dispose()
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) m.dispose()
    }
  })
}
export class Space {
  renderer: T.WebGLRenderer
  globe = new T.Scene()
  sphere: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
  cam = new T.OrthographicCamera(-1.06, 1.06, 1.06, -1.06, 0.01, 100)
  texture: T.CanvasTexture
  sprites = new Map<Mode, HTMLCanvasElement>()
  terrain?: { scene: T.Scene; mesh: T.Mesh; map: T.CanvasTexture; camera: T.OrthographicCamera }
  constructor(image: HTMLCanvasElement, size: number) {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    if (!context) throw Error('WebGL 2 unavailable')
    this.renderer = new T.WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    this.renderer.setSize(size, size, false)
    this.renderer.setClearColor(0, 0)
    this.cam.position.z = 4
    this.texture = new T.CanvasTexture(image)
    this.texture.colorSpace = T.SRGBColorSpace
    this.texture.generateMipmaps = false
    this.texture.minFilter = T.LinearFilter
    this.sphere = new T.Mesh(
      new T.SphereGeometry(1, 96, 64),
      new T.MeshBasicMaterial({ map: this.texture }),
    )
    this.globe.add(this.sphere)
  }
  earth(lon: number, lat: number, dirty: boolean) {
    this.sphere.rotation.set((lat * Math.PI) / 180, ((-90 - lon) * Math.PI) / 180, 0, 'XYZ')
    if (dirty) this.texture.needsUpdate = true
    this.renderer.render(this.globe, this.cam)
    return this.renderer.domElement
  }
  model(mode: Mode) {
    if (!this.sprites.has(mode)) {
      const model = vehicle(mode),
        scene = new T.Scene(),
        light = new T.DirectionalLight(0xffffff, 2.5)
      light.position.set(4, 6, 4)
      scene.add(model, new T.AmbientLight(0xffffff, 1.6), light)
      const cam = new T.OrthographicCamera(-1.68, 1.68, 1.68, -1.68, 0.1, 30)
      cam.position.set(1, mode === 'Walking' ? 2 : 5, 5)
      cam.lookAt(0, 0, 0)
      this.renderer.render(scene, cam)
      const sprite = document.createElement('canvas')
      sprite.width = sprite.height = 180
      sprite.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0, 180, 180)
      this.sprites.set(mode, sprite)
      disposeGroup(model)
    }
    return this.sprites.get(mode)!
  }
  // Sample the local DEM onto a geographic mesh. Orthographic projection keeps
  // the texture, including the accumulated track, attached to the ground.
  ground(image: HTMLCanvasElement, a: Assets, bounds: number[]) {
    if (!this.terrain) {
      const scene = new T.Scene(),
        meshGeo = new T.PlaneGeometry(2, 2, 192, 192),
        map = new T.CanvasTexture(image)
      const [left, top, right, bottom] = bounds,
        lk = left > 78 && right < 84 && top < 12 && bottom > 4
      const height = lk ? a.height : a.elevation,
        ctx = layer(height.width, height.height)
      ctx.drawImage(height, 0, 0)
      const pixels = ctx.getImageData(0, 0, height.width, height.height).data,
        points = meshGeo.attributes.position
      for (let i = 0; i < points.count; i++) {
        const x = left + ((right - left) * (points.getX(i) + 1)) / 2,
          y = top + ((bottom - top) * (1 - points.getY(i))) / 2
        const u = lk ? (x - 79) / 4 : ((x + 540) % 360) / 360,
          v = lk ? (11 - y) / 6 : (90 - y) / 180
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue
        const z =
          pixels[(Math.floor(v * height.height) * height.width + Math.floor(u * height.width)) * 4] / 255
        points.setZ(i, z * 0.083)
      }
      meshGeo.computeVertexNormals()
      map.colorSpace = T.SRGBColorSpace
      map.minFilter = T.LinearFilter
      map.generateMipmaps = false
      const mesh = new T.Mesh(meshGeo, new T.MeshLambertMaterial({ map, side: T.DoubleSide }))
      const light = new T.DirectionalLight(0xffffff, 1.7)
      light.position.set(-2, 4, 3)
      scene.add(mesh, new T.AmbientLight(0xffffff, 2.0), light)
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
      camera.position.set(0, -2, 3)
      camera.lookAt(0, 0, 0)
      this.terrain = { scene, map, mesh, camera }
    }
    this.terrain.map.needsUpdate = true
    this.renderer.render(this.terrain.scene, this.terrain.camera)
    return this.renderer.domElement
  }
  dispose() {
    if (this.terrain) {
      disposeGroup(this.terrain.scene)
      this.terrain.map.dispose()
    }
    disposeGroup(this.globe)
    this.texture.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.sprites.clear()
  }
}
