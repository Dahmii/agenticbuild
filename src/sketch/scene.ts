// The 3D view. It draws only when something changes, which saves battery on phones.
import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, DirectionalLight, EdgesGeometry, Float32BufferAttribute, Group,
  HemisphereLight, LineBasicMaterial, LineLoop, LineSegments, Mesh, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, Raycaster, Scene as ThreeScene, Vector2, Vector3, WebGLRenderer,
} from 'three'
import type { Material, Object3D } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { OUTER, WALL_HEIGHT, draw, plots } from './plan'
import type { Kind, Plan, PlotId, Rect } from './plan'

export type Scene = {
  show: (plan: Plan, plot: PlotId, selected: string | null) => void
  setHeight: (height: number) => void
  raise: (height: number) => void
  dispose: () => void
}

const FLOORS: Record<Kind, number> = {
  bedroom: 0xb98f63, living: 0xc79d6e, dining: 0xc79d6e, kitchen: 0x9fb0ba, bath: 0x86a7bd, store: 0x98a3ab, hall: 0xb9c0c4,
}

export function createScene(host: HTMLElement, onSelect: (id: string | null) => void): Scene {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  host.append(renderer.domElement)

  const scene = new ThreeScene()
  const camera = new PerspectiveCamera(32, 1, 0.5, 200)
  camera.position.set(13, 21, 23)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.maxPolarAngle = Math.PI / 2.15
  controls.minDistance = 9
  controls.maxDistance = 60
  controls.enablePan = false
  controls.enableZoom = false // so scrolling the page never gets stuck here
  renderer.domElement.style.touchAction = 'pan-y'

  scene.add(new AmbientLight(0xffffff, 0.7), new HemisphereLight(0xdcecff, 0x24384a, 1.1))
  const sun = new DirectionalLight(0xfff0d2, 2.4)
  sun.position.set(-12, 20, 9)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 })
  scene.add(sun)

  const wallPaint = new MeshLambertMaterial({ color: 0xf1ede4 })
  const glass = new MeshLambertMaterial({ color: 0x9fd0ee, transparent: true, opacity: 0.45 })
  const ink = new LineBasicMaterial({ color: 0x2a3c4b })
  const soft = new MeshLambertMaterial({ color: 0xe9eef2 })
  const wood = new MeshLambertMaterial({ color: 0x7d5a3c })
  const ground = new MeshLambertMaterial({ color: 0x27404a })
  const boundary = new LineBasicMaterial({ color: 0x8aa0b0 })
  const keep = new Set<Material>([wallPaint, glass, ink, soft, wood, ground, boundary])

  let model = new Group()
  scene.add(model)
  let shown: { plan: Plan; plot: PlotId; selected: string | null } | null = null
  let height = 0.2
  let queued = 0
  let raising = 0

  const render = () => { queued = 0; renderer.render(scene, camera) }
  const ask = () => { if (!queued) queued = requestAnimationFrame(render) }

  const box = (group: Group, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: Material, lines = true) => {
    if (x1 - x0 < 0.005 || y1 - y0 < 0.005 || z1 - z0 < 0.005) return
    const shape = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
    const mesh = new Mesh(shape, material)
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    mesh.castShadow = material !== glass
    mesh.receiveShadow = true
    group.add(mesh)
    if (lines) {
      const edges = new LineSegments(new EdgesGeometry(shape), ink)
      edges.position.copy(mesh.position)
      group.add(edges)
    }
  }

  // A bed, sofa or table in the main rooms, so people can judge how big a room really is.
  const furnish = (group: Group, kind: Kind, r: Rect) => {
    const w = r.x1 - r.x0
    const d = r.y1 - r.y0
    if (kind === 'bedroom' && w > 2.2 && d > 2.2) {
      const right = r.x1 - 0.18
      const middle = (r.y0 + r.y1) / 2
      box(group, right - 1.95, right, 0.02, 0.42, middle - 0.75, middle + 0.75, wood)
      box(group, right - 1.9, right - 0.04, 0.42, 0.58, middle - 0.72, middle + 0.72, soft)
    }
    if (kind === 'living') {
      const left = r.x0 + 0.2
      const middle = (r.y0 + r.y1) / 2
      box(group, left, left + 0.85, 0.02, 0.42, middle - 1.05, middle + 1.05, soft)
      box(group, left, left + 0.2, 0.42, 0.8, middle - 1.05, middle + 1.05, soft)
      box(group, left + 1.35, left + 1.95, 0.02, 0.38, middle - 0.5, middle + 0.5, wood)
    }
    if (kind === 'dining' && w > 1.9 && d > 1.9) {
      const [cx, cy] = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]
      box(group, cx - 0.4, cx + 0.4, 0.68, 0.74, cy - 0.6, cy + 0.6, wood)
      box(group, cx - 0.1, cx + 0.1, 0.02, 0.68, cy - 0.1, cy + 0.1, wood, false)
    }
  }

  const clear = (group: Object3D) => group.traverse(item => {
    if (item instanceof Mesh || item instanceof LineSegments || item instanceof LineLoop) {
      item.geometry.dispose()
      if (!keep.has(item.material as Material)) (item.material as Material).dispose()
    }
  })

  const build = () => {
    if (!shown) return
    const { plan, plot, selected } = shown
    const { rects, walls } = draw(plan)
    const next = new Group()

    for (const [id, r] of Object.entries(rects)) {
      const kind = plan.rooms[id].kind
      const floor = new Mesh(new PlaneGeometry(r.x1 - r.x0, r.y1 - r.y0), new MeshLambertMaterial({ color: new Color(id === selected ? 0xffc91f : FLOORS[kind]) }))
      floor.rotation.x = -Math.PI / 2
      floor.position.set((r.x0 + r.x1) / 2, 0.02, (r.y0 + r.y1) / 2)
      floor.receiveShadow = true
      floor.userData.room = id
      next.add(floor)
      furnish(next, kind, r)
    }

    for (const wall of walls) {
      const half = wall.thickness / 2
      const extra = wall.thickness === OUTER ? half : 0
      const part = (from: number, to: number, low: number, high: number, material: Material = wallPaint, slim = false) => {
        const top = Math.min(high, height)
        const t = slim ? 0.02 : half
        if (wall.dir === 'x') box(next, wall.at - t, wall.at + t, low, top, from, to, material, !slim)
        else box(next, from, to, low, top, wall.at - t, wall.at + t, material, !slim)
      }
      // Outside walls meet at the corners without doubling up.
      let from = wall.from + (wall.dir === 'x' && extra ? half : -extra)
      const end = wall.to + (wall.dir === 'x' && extra ? -half : extra)
      for (const o of wall.openings) {
        part(from, o.from, 0, WALL_HEIGHT)
        part(o.from, o.to, 0, o.sill)
        part(o.from, o.to, o.top, WALL_HEIGHT)
        if (o.kind === 'window') part(o.from, o.to, o.sill, o.top, glass, true)
        from = o.to
      }
      part(from, end, 0, WALL_HEIGHT)
    }

    // The plot, with the house centred between the sides and set back from the road.
    const size = plots[plot]
    const free = Math.max(size.d - plan.d - OUTER, 0)
    const y1 = plan.d + free * 0.45
    const x0 = (plan.w - size.w) / 2
    const land = new Mesh(new PlaneGeometry(size.w, size.d), ground)
    land.rotation.x = -Math.PI / 2
    land.position.set(plan.w / 2, -0.02, y1 - size.d / 2)
    land.receiveShadow = true
    const line = new BufferGeometry()
    line.setAttribute('position', new Float32BufferAttribute([x0, 0, y1 - size.d, x0 + size.w, 0, y1 - size.d, x0 + size.w, 0, y1, x0, 0, y1], 3))
    next.add(land, new LineLoop(line, boundary))

    next.position.set(-plan.w / 2, 0, -plan.d / 2)
    scene.remove(model)
    clear(model)
    model = next
    scene.add(model)
    ask()
  }

  // Keep the house the same size on screen whatever the shape of the panel.
  let fitted = 0
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (shown) {
      const span = Math.hypot(shown.plan.w, shown.plan.d) * 1.75
      const distance = span / Math.min(1, camera.aspect * 0.92)
      if (Math.abs(distance - fitted) > 0.5) { fitted = distance; camera.position.setLength(distance) }
    }
    controls.update()
    ask()
  }
  const watch = new ResizeObserver(fit)
  watch.observe(host)
  controls.addEventListener('change', ask)

  // A click selects a room. A drag turns the house.
  let down: Vector2 | null = null
  const press = (event: PointerEvent) => { down = new Vector2(event.clientX, event.clientY) }
  const release = (event: PointerEvent) => {
    if (!down || down.distanceTo(new Vector2(event.clientX, event.clientY)) > 5) return
    const area = renderer.domElement.getBoundingClientRect()
    const point = new Vector2(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1)
    const ray = new Raycaster(new Vector3(), new Vector3())
    ray.setFromCamera(point, camera)
    const floors = model.children.filter(item => item.userData.room)
    const hit = ray.intersectObjects(floors)[0]?.object.userData.room as string | undefined
    onSelect(hit && hit !== shown?.selected ? hit : null)
  }
  renderer.domElement.addEventListener('pointerdown', press)
  renderer.domElement.addEventListener('pointerup', release)

  return {
    show(plan, plot, selected) {
      const resized = shown?.plan.bedrooms !== plan.bedrooms
      shown = { plan, plot, selected }
      build()
      if (resized) fit()
    },
    setHeight(value) { cancelAnimationFrame(raising); height = value; build() },
    raise(value) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { height = value; build(); return }
      const start = performance.now()
      const step = (time: number) => {
        const t = Math.min((time - start) / 900, 1)
        height = 0.2 + (value - 0.2) * (1 - (1 - t) ** 3)
        build()
        if (t < 1) raising = requestAnimationFrame(step)
      }
      raising = requestAnimationFrame(step)
    },
    dispose() {
      cancelAnimationFrame(queued)
      cancelAnimationFrame(raising)
      watch.disconnect()
      controls.dispose()
      clear(model)
      keep.forEach(material => material.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
