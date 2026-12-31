// The 3D view. It draws only when something changes, which saves battery on phones.
import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, DirectionalLight, EdgesGeometry, Float32BufferAttribute, Group,
  HemisphereLight, LineBasicMaterial, LineLoop, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, Raycaster, RepeatWrapping, SRGBColorSpace, Scene as ThreeScene, Vector2, Vector3, WebGLRenderer, Color, Plane, ShadowMaterial,
} from 'three'
import type { Material, Object3D } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { OUTER, RAIL_HEIGHT, SLAB, STOREY, WALL_HEIGHT, draw, floorsOf, near, plots } from './plan'
import type { Kind, Plan, PlotId, Rect, Wall } from './plan'
import { createBuildingSite } from './building-site'
import type { BuildingSite } from './building-site'
import { colours, floorOf, floors } from './taste'
import type { ColourId, FloorId } from './taste'


// One moment between the flat drawing and the 3D house. Both animations are made of these.
export type View = {
  drawn: number // 0 to 1: how much of the plan is drawn, from left to right
  up: number // 0 is a flat drawing, 1 is the finished house
  x: number; y: number; z: number // where the camera looks, from the middle of the house
  distance: number; phi: number; theta: number
}

export type Scene = {
  show: (plan: Plan, plot: PlotId, selected: string | null) => void
  setHeight: (height: number) => void
  raise: (height: number) => void
  construct: () => void // the building site, until reveal
  reveal: (wait: number, done: () => void) => void // the real house goes up in courses
  pose: (view: View) => void
  // Between places in the house, measured from its middle at a height, and pixels on the canvas.
  project: (x: number, z: number, y: number) => [number, number]
  locate: (left: number, top: number, y: number) => [number, number] | null
  dispose: () => void
}

// Small drawn patterns, so wood looks like boards and tiles look like tiles.
function floorPattern(id: FloorId): CanvasTexture {
  const size = 256 // covers 1.2 m
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d')!
  pen.fillStyle = floors[id].hex
  pen.fillRect(0, 0, size, size)
  if (id === 'wood') {
    for (let row = 0; row < 8; row++) {
      pen.fillStyle = `rgb(60 30 10 / ${0.04 + ((row * 5) % 7) * 0.025})`
      pen.fillRect(0, row * 32, size, 32)
      pen.fillStyle = 'rgb(50 25 10 / 0.4)'
      pen.fillRect(0, row * 32, size, 1.5)
      pen.fillRect((row * 101) % size, row * 32, 1.5, 32)
    }
  } else if (id === 'terrazzo') {
    const chips = ['#8d7d6c', '#f4efe6', '#a8674f', '#6d7a80']
    for (let i = 0; i < 260; i++) {
      pen.fillStyle = chips[i % chips.length]
      pen.beginPath()
      pen.ellipse((i * 97.3) % size, (i * 57.7 + (i % 13) * 9) % size, 2 + (i % 4), 1.5 + (i % 3), i, 0, Math.PI * 2)
      pen.fill()
    }
  } else {
    pen.strokeStyle = id === 'stone' ? 'rgb(40 50 56 / 0.55)' : 'rgb(120 108 90 / 0.55)'
    pen.lineWidth = 3
    for (const at of [0, size / 2]) { pen.strokeRect(at, -4, size / 2, size + 8); pen.strokeRect(-4, at, size + 8, size / 2) }
  }
  const pattern = new CanvasTexture(canvas)
  pattern.wrapS = pattern.wrapT = RepeatWrapping
  pattern.colorSpace = SRGBColorSpace
  pattern.anisotropy = 4
  return pattern
}

export function createScene(host: HTMLElement, onSelect: (id: string | null) => void, bare = false): Scene {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.localClippingEnabled = true
  renderer.shadowMap.type = PCFShadowMap
  host.append(renderer.domElement)

  const scene = new ThreeScene()
  const camera = new PerspectiveCamera(32, 1, 0.5, 200)
  camera.position.set(13, 21, 23)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.maxPolarAngle = Math.PI / 2.15
  controls.minDistance = 5
  controls.maxDistance = 120
  controls.enablePan = false
  controls.enableZoom = false // so scrolling the page never gets stuck here
  renderer.domElement.style.touchAction = 'pan-y'

  scene.add(new AmbientLight(0xffffff, 0.55), new HemisphereLight(0xffffff, 0xc9d2da, 1.15))
  const sun = new DirectionalLight(0xfff4e2, 2.1)
  sun.position.set(-12, 20, 9)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 })
  scene.add(sun)

  const cutWall = new MeshLambertMaterial({ color: 0xfaf7f0 })
  const paint = Object.fromEntries(Object.entries(colours).map(([id, { hex }]) => [id, new MeshLambertMaterial({ color: hex })])) as Record<ColourId, MeshLambertMaterial>
  const patterns = Object.fromEntries(Object.keys(floors).map(id => [id, floorPattern(id as FloorId)])) as Record<FloorId, CanvasTexture>
  const flooring = Object.fromEntries(Object.entries(patterns).map(([id, map]) => [id, new MeshLambertMaterial({ map })])) as Record<FloorId, MeshLambertMaterial>
  const slab = new MeshLambertMaterial({ color: 0xfaf7f0 })
  const chosenFloor = new MeshLambertMaterial({ color: 0xffc91f })
  const glass = new MeshLambertMaterial({ color: 0x9fd0ee, transparent: true, opacity: 0.45 })
  const ink = new LineBasicMaterial({ color: 0x2a3c4b })
  const soft = new MeshLambertMaterial({ color: 0xe9eef2 })
  const wood = new MeshLambertMaterial({ color: 0x7d5a3c })
  const ground = new MeshLambertMaterial({ color: 0xcfdcc8 })
  const boundary = new LineBasicMaterial({ color: 0x8aa0b0, transparent: true })
  const highlight = new MeshBasicMaterial({ color: 0xcfe0ff })
  const shade = new ShadowMaterial({ opacity: 0.16 })
  const keep = new Set<Material>([shade, highlight, slab, cutWall, glass, ink, soft, wood, ground, boundary, chosenFloor, ...Object.values(paint), ...Object.values(flooring)])

  // In the flat drawing every surface is the colour of the paper, except wall tops and windows.
  const paper = new Color(0xf5f6f8)
  const drawing = new Map([[cutWall, new Color(0x22272d)], [glass, new Color(0x9fc4ff)]])
  const surfaces = [...keep].filter(material => material instanceof MeshLambertMaterial).map(material => {
    material.polygonOffset = true // keeps the lines in front of the surfaces they edge
    material.polygonOffsetFactor = material.polygonOffsetUnits = 1
    return { material, colour: material.color.clone(), flat: drawing.get(material) ?? paper }
  })
  const [chalk, pen] = [new Color(0x7b8690), new Color(0x2a3c4b)]
  const sweep = new Plane(new Vector3(-1, 0, 0), 0)

  let model = new Group()
  scene.add(model)
  let shown: { plan: Plan; plot: PlotId; selected: string | null } | null = null
  let height = 0.2
  let queued = 0
  let raising = 0
  let rise = 1
  let site: BuildingSite | null = null
  let worked = 0 // seconds the building site has been running
  let zoom = 1
  let hiding = false // the house waits until its walls go up
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let posed = false // the opening page sets the camera itself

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

  // Two flights with a half landing, up to the floor above.
  const steps = (group: Group, r: Rect) => {
    const long = r.x1 - r.x0 >= r.y1 - r.y0
    const length = (long ? r.x1 - r.x0 : r.y1 - r.y0) - 0.2
    const width = (long ? r.y1 - r.y0 : r.x1 - r.x0) - 0.2
    const count = 9
    const tread = (length - 1) / count
    const rise = STOREY / (count * 2)
    const step = (u0: number, u1: number, v0: number, v1: number, top: number) => {
      const [a, b] = [0.1, 0.1]
      if (long) box(group, r.x0 + a + u0, r.x0 + a + u1, 0.02, top, r.y0 + b + v0, r.y0 + b + v1, soft)
      else box(group, r.x0 + b + v0, r.x0 + b + v1, 0.02, top, r.y0 + a + u0, r.y0 + a + u1, soft)
    }
    for (let i = 0; i < count; i++) {
      step(i * tread, (i + 1) * tread, 0, width * 0.47, rise * (i + 1))
      step(i * tread, (i + 1) * tread, width * 0.53, width, STOREY - rise * i)
    }
    step(count * tread, length, 0, width, rise * count)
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
    if (kind === 'utility' && w > 1.4 && d > 1.4) {
      box(group, r.x0 + 0.15, r.x0 + 0.75, 0.02, 0.85, r.y0 + 0.2, r.y0 + 0.8, soft)
    }
    if (kind === 'study' && w > 2 && d > 2) {
      const middle = (r.x0 + r.x1) / 2
      box(group, middle - 0.6, middle + 0.6, 0.68, 0.74, r.y0 + 0.2, r.y0 + 0.8, wood)
      box(group, middle - 0.55, middle + 0.55, 0.02, 0.68, r.y0 + 0.22, r.y0 + 0.27, wood, false)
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
    }
  })

  const build = () => {
    if (!shown) return
    const { plan, plot, selected } = shown
    const house = new Group()
    // The ground floor view lifts the upstairs off. The upstairs view sits on the floor below.
    floorsOf(plan).filter(floor => floor.level <= plan.level).forEach(floor => {
      const top = floor.level === plan.level
      const layer = buildFloor(floor, top ? selected : null, top ? height : WALL_HEIGHT, top)
      layer.position.y = floor.level * STOREY
      house.add(layer)
    })
    addPlot(house, plan, plot)
    house.position.set(-plan.w / 2, 0, -plan.d / 2)
    house.scale.y = rise
    house.visible = !hiding
    scene.remove(model)
    clear(model)
    model = house
    scene.add(model)
    ask()
  }

  const buildFloor = (plan: Plan, selected: string | null, cut: number, pick: boolean): Group => {
    const { rects, walls } = draw(plan)
    const next = new Group()

    for (const [id, r] of Object.entries(rects)) {
      const kind = plan.rooms[id].kind
      if (kind === 'stairs') {
        if (plan.level === 0) steps(next, r)
        if (plan.level === 1) continue // open to the stairs below
      }
      if (plan.level === 1) box(next, r.x0, r.x1, -SLAB, 0, r.y0, r.y1, slab, false)
      const shape = new PlaneGeometry(r.x1 - r.x0, r.y1 - r.y0)
      const uv = shape.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (r.x1 - r.x0) / 1.2, uv.getY(i) * (r.y1 - r.y0) / 1.2)
      const floor = new Mesh(shape, flooring[floorOf(kind, plan.rooms[id].floor)])
      floor.rotation.x = -Math.PI / 2
      floor.position.set((r.x0 + r.x1) / 2, 0.02, (r.y0 + r.y1) / 2)
      floor.receiveShadow = true
      if (pick) floor.userData.room = id
      next.add(floor)
      if (bare && id === selected) {
        const lit = new Mesh(new PlaneGeometry(r.x1 - r.x0, r.y1 - r.y0), highlight)
        lit.rotation.x = -Math.PI / 2
        lit.position.set((r.x0 + r.x1) / 2, 0.3, (r.y0 + r.y1) / 2)
        next.add(lit)
      }
      if (id === selected) {
        // A yellow edge marks the chosen room and leaves its floor visible.
        const inset = 0.2
        const band = 0.09
        const [x0, x1, y0, y1] = [r.x0 + inset, r.x1 - inset, r.y0 + inset, r.y1 - inset]
        box(next, x0, x1, 0.02, 0.05, y0, y0 + band, chosenFloor, false)
        box(next, x0, x1, 0.02, 0.05, y1 - band, y1, chosenFloor, false)
        box(next, x0, x0 + band, 0.02, 0.05, y0, y1, chosenFloor, false)
        box(next, x1 - band, x1, 0.02, 0.05, y0, y1, chosenFloor, false)
      }
      furnish(next, kind, r)
    }

    // Each side of a wall is painted in the colour of the room it faces.
    const lines: number[] = []
    const facing = (wall: Wall, middle: number, side: 1 | -1): Material => {
      const [along, across] = wall.dir === 'x' ? ['y', 'x'] as const : ['x', 'y'] as const
      const id = Object.keys(rects).find(key => {
        const r = rects[key]
        return r[`${along}0`] <= middle && r[`${along}1`] >= middle && Math.abs((side > 0 ? r[`${across}0`] : r[`${across}1`]) - wall.at) < 0.002
      })
      return paint[(id ? plan.rooms[id].walls : plan.outside) ?? 'white']
    }
    const onBalcony = (wall: Wall, middle: number) => (wall.thickness === OUTER) && Object.entries(rects).some(([id, r]) =>
      plan.rooms[id].kind === 'balcony' && (wall.dir === 'x'
        ? r.y0 <= middle && r.y1 >= middle && (near(r.x0, wall.at) || near(r.x1, wall.at))
        : r.x0 <= middle && r.x1 >= middle && (near(r.y0, wall.at) || near(r.y1, wall.at))))
    for (const wall of walls) {
      const half = wall.thickness / 2
      const corner = wall.thickness === OUTER ? (wall.dir === 'x' ? -half : half) : 0
      const start = wall.from - corner
      const end = wall.to + corner
      const place = (u: number, v: number, z: number): [number, number, number] => wall.dir === 'x' ? [wall.at + v, z, u] : [u, z, wall.at + v]
      const line = (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number) => lines.push(...place(u0, v0, z0), ...place(u1, v1, z1))

      // Rooms meet at these points, so the paint can change there.
      const joins = Object.values(rects).flatMap(r => wall.dir === 'x' ? [r.y0, r.y1] : [r.x0, r.x1]).filter(at => at > start + 0.01 && at < end - 0.01)
      const part = (from: number, to: number, low: number, high: number) => {
        const top = Math.min(high, cut)
        if (to - from < 0.005 || top - low < 0.005) return
        const stops = [from, ...[...new Set(joins)].filter(at => at > from + 0.01 && at < to - 0.01).sort((a, b) => a - b), to]
        for (let i = 1; i < stops.length; i++) {
          const [u0, u1] = [stops[i - 1], stops[i]]
          const rail = onBalcony(wall, (u0 + u1) / 2)
          const top = Math.min(high, cut, rail ? RAIL_HEIGHT : WALL_HEIGHT)
          if (top - low < 0.005) continue
          const plus = facing(wall, (u0 + u1) / 2, 1)
          const minus = facing(wall, (u0 + u1) / 2, -1)
          const shape = wall.dir === 'x' ? new BoxGeometry(wall.thickness, top - low, u1 - u0) : new BoxGeometry(u1 - u0, top - low, wall.thickness)
          const mesh = new Mesh(shape, wall.dir === 'x' ? [plus, minus, cutWall, cutWall, cutWall, cutWall] : [cutWall, cutWall, cutWall, cutWall, plus, minus])
          mesh.position.set(...place((u0 + u1) / 2, 0, (low + top) / 2))
          mesh.castShadow = mesh.receiveShadow = true
          next.add(mesh)
          for (const v of [-half, half]) {
            line(u0, v, top, u1, v, top)
            if (i === 1) line(u0, v, low, u0, v, top)
            if (i === stops.length - 1) line(u1, v, low, u1, v, top)
          }
        }
      }
      let from = start
      for (const o of wall.openings) {
        part(from, o.from, 0, WALL_HEIGHT)
        part(o.from, o.to, 0, o.sill)
        part(o.from, o.to, o.top, WALL_HEIGHT)
        const top = Math.min(o.top, cut)
        if (o.kind === 'window' && top > o.sill) {
          if (wall.dir === 'x') box(next, wall.at - 0.02, wall.at + 0.02, o.sill, top, o.from, o.to, glass, false)
          else box(next, o.from, o.to, o.sill, top, wall.at - 0.02, wall.at + 0.02, glass, false)
        }
        from = o.to
      }
      part(from, end, 0, WALL_HEIGHT)
    }
    const outline = new BufferGeometry()
    outline.setAttribute('position', new Float32BufferAttribute(lines, 3))
    next.add(new LineSegments(outline, ink))
    return next
  }

  // The plot, with the house centred between the sides and set back from the road.
  const addPlot = (group: Group, plan: Plan, plot: PlotId) => {
    if (bare) {
      const floor = new Mesh(new PlaneGeometry(60, 60), shade)
      floor.rotation.x = -Math.PI / 2
      floor.position.set(plan.w / 2, -0.02, plan.d / 2)
      floor.receiveShadow = true
      group.add(floor)
      return
    }
    const size = plots[plot]
    const free = Math.max(size.d - plan.d - OUTER, 0)
    const y1 = plan.d + free * 0.45
    const x0 = (plan.w - size.w) / 2
    const land = new Mesh(new PlaneGeometry(size.w, size.d), ground)
    land.rotation.x = -Math.PI / 2
    land.position.set(plan.w / 2, -0.02, y1 - size.d / 2)
    land.receiveShadow = true
    const edge = new BufferGeometry()
    edge.setAttribute('position', new Float32BufferAttribute([x0, 0, y1 - size.d, x0 + size.w, 0, y1 - size.d, x0 + size.w, 0, y1, x0, 0, y1], 3))
    group.add(land, new LineLoop(edge, boundary))
  }

  // Steps the camera back while the crane is there.
  const place = () => {
    const away = camera.position.clone().sub(controls.target).setLength((fitted || 40) * zoom)
    controls.target.y = (shown?.plan.level ?? 0) * 2.2 + (zoom - 1) * 6.5
    camera.position.copy(controls.target).add(away)
    camera.lookAt(controls.target)
  }

  // Keep the house the same size on screen whatever the shape of the panel.
  let fitted = 0
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (shown && !posed) {
      const span = Math.hypot(shown.plan.w, shown.plan.d) * 1.75 + shown.plan.level * 5
      controls.target.y = shown.plan.level * 2.2
      const distance = span / Math.min(1, camera.aspect * 0.92)
      if (Math.abs(distance - fitted) > 0.5) { fitted = distance; place() }
    }
    if (!posed) controls.update()
    ask()
  }
  const watch = new ResizeObserver(fit)
  watch.observe(host)
  controls.addEventListener('change', ask)

  const pose = ({ drawn, up, x, y, z, distance, phi, theta }: View) => {
    for (const { material, colour, flat } of surfaces) {
      material.color.copy(colour).multiplyScalar(up)
      material.emissive.copy(flat).multiplyScalar(1 - up)
    }
    ink.color.lerpColors(chalk, pen, up)
    // On the opening page a chosen room is filled in on the plan and edged in 3D.
    if (bare) { highlight.visible = up < 0.02; chosenFloor.visible = !highlight.visible }
    boundary.opacity = up
    shade.opacity = 0.16 * up
    const edge = Math.hypot(shown?.plan.w ?? 12, shown?.plan.d ?? 12) / 2 + 1
    sweep.constant = -edge + drawn * edge * 2
    renderer.clippingPlanes = drawn < 1 ? [sweep] : []
    rise = 0.02 + 0.98 * up
    model.scale.y = rise
    const target = new Vector3(x, y, z)
    camera.position.setFromSphericalCoords(distance, Math.max(phi, 0.001), theta).add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    render()
  }

  // A click selects a room. A drag turns the house.
  let down: Vector2 | null = null
  const press = (event: PointerEvent) => { down = new Vector2(event.clientX, event.clientY) }
  const release = (event: PointerEvent) => {
    if (!down || down.distanceTo(new Vector2(event.clientX, event.clientY)) > 5) return
    const area = renderer.domElement.getBoundingClientRect()
    const point = new Vector2(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1)
    const ray = new Raycaster(new Vector3(), new Vector3())
    ray.setFromCamera(point, camera)
    const pickable: Object3D[] = []
    model.traverse(item => { if (item.userData.room) pickable.push(item) })
    const hit = ray.intersectObjects(pickable)[0]?.object.userData.room as string | undefined
    onSelect(hit && hit !== shown?.selected ? hit : null)
  }
  renderer.domElement.addEventListener('pointerdown', press)
  renderer.domElement.addEventListener('pointerup', release)

  return {
    show(plan, plot, selected) {
      const lifted = shown?.plan.level !== plan.level
      const resized = !shown || lifted || Math.abs(Math.hypot(shown.plan.w, shown.plan.d) - Math.hypot(plan.w, plan.d)) > 1.5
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
    construct() {
      cancelAnimationFrame(raising)
      hiding = true
      model.visible = false
      site ??= createBuildingSite()
      scene.add(site.group)
      zoom = 1.55
      place()
      let last = 0
      worked = 0
      const step = (time: number) => {
        worked += last ? Math.min((time - last) / 1000, 0.06) : 0
        last = time
        site?.step(worked, 0)
        render()
        if (!still) raising = requestAnimationFrame(step)
      }
      raising = requestAnimationFrame(step)
    },
    reveal(wait, done) {
      cancelAnimationFrame(raising)
      const lift = new Plane(new Vector3(0, -1, 0), 0)
      const clipped = [...keep].filter(material => material !== shade)
      const top = (shown?.plan.level ? STOREY : 0) + height + 0.1
      const finish = () => {
        clipped.forEach(material => { material.clippingPlanes = null })
        if (site) { scene.remove(site.group); site.dispose(); site = null }
        hiding = false
        model.visible = true
        zoom = 1
        place()
        ask()
        done()
      }
      if (still) { finish(); return }
      let last = 0
      let gone = 0
      const step = (time: number) => {
        const passed = last ? Math.min((time - last) / 1000, 0.06) : 0
        last = time
        worked += passed
        if (worked >= wait) gone += passed / 4.4
        const t = Math.min(gone, 1)
        if (t > 0) {
          // One course of blocks at a time, as a builder would.
          hiding = false
          model.visible = true
          lift.constant = Math.ceil((Math.min(Math.max((t - 0.08) / 0.52, 0), 1) * top) / 0.225) * 0.225 + 0.03
          clipped.forEach(material => { material.clippingPlanes = [lift] })
          const near = Math.min(Math.max((t - 0.68) / 0.32, 0), 1) // step in once the crane has gone
          zoom = 1.55 - 0.55 * (near * near * (3 - 2 * near))
          place()
        }
        site?.step(worked, t)
        render()
        if (t < 1) raising = requestAnimationFrame(step)
        else finish()
      }
      raising = requestAnimationFrame(step)
    },
    pose(view) {
      posed = true
      controls.enabled = false
      pose(view)
    },
    locate(left, top, y) {
      const { clientWidth: w, clientHeight: h } = host
      const ray = new Raycaster()
      ray.setFromCamera(new Vector2((left / w) * 2 - 1, 1 - (top / h) * 2), camera)
      const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -y * rise), new Vector3())
      return hit && [hit.x, hit.z]
    },
    project(x, z, y) {
      const point = new Vector3(x, y * rise, z).project(camera)
      return [(point.x + 1) / 2 * host.clientWidth, (1 - point.y) / 2 * host.clientHeight]
    },
    dispose() {
      site?.dispose()
      cancelAnimationFrame(queued)
      cancelAnimationFrame(raising)
      watch.disconnect()
      controls.dispose()
      clear(model)
      keep.forEach(material => material.dispose())
      Object.values(patterns).forEach(pattern => pattern.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
