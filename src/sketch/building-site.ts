// The building site shown while the assistant works: a crane, and walls going up block by block.
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Line, LineBasicMaterial, Mesh, MeshLambertMaterial, Object3D, Vector3,
} from 'three'

const BLOCK = { long: 0.58, high: 0.28, deep: 0.24 }
const COURSES = 7
const [WIDE, DEEP] = [10, 11] // metres, about the size of a starter house
const FALL = 0.45 // seconds
const JIB_AT = 9.5

export type BuildingSite = { group: Group; step: (seconds: number, leaving: number) => void; dispose: () => void }

export function createBuildingSite(): BuildingSite {
  const group = new Group()
  const yellow = new MeshLambertMaterial({ color: 0xf6b81a })
  const dark = new MeshLambertMaterial({ color: 0x3a434c })
  const clay = new MeshLambertMaterial({ color: 0xffffff })
  const rope = new LineBasicMaterial({ color: 0x3a434c })

  // Blocks run along the outside walls and two inside ones, with gaps for doors.
  const spots: { x: number; z: number; turn: boolean; course: number }[] = []
  const runs: [number, number, number, number, number][] = [ // from x, z to x, z, and where the door is
    [-WIDE / 2, DEEP / 2, WIDE / 2, DEEP / 2, 0.42], [WIDE / 2, DEEP / 2, WIDE / 2, -DEEP / 2, -1],
    [WIDE / 2, -DEEP / 2, -WIDE / 2, -DEEP / 2, -1], [-WIDE / 2, -DEEP / 2, -WIDE / 2, DEEP / 2, -1],
    [-WIDE / 2, 0.4, WIDE / 2, 0.4, 0.55], [0.6, -DEEP / 2, 0.6, 0.4, 0.8],
  ]
  for (let course = 0; course < COURSES; course++) {
    for (const [x0, z0, x1, z1, door] of runs) {
      const length = Math.hypot(x1 - x0, z1 - z0)
      const count = Math.floor(length / (BLOCK.long + 0.02))
      for (let i = 0; i < count; i++) {
        const t = (i + (course % 2 ? 0.75 : 0.25)) / count
        if (Math.abs(t * length - door * length) < 0.65) continue
        spots.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, turn: x0 === x1, course })
      }
    }
  }
  const blocks = new InstancedMesh(new BoxGeometry(BLOCK.long, BLOCK.high, BLOCK.deep), clay, spots.length)
  blocks.castShadow = blocks.receiveShadow = true
  blocks.frustumCulled = false
  const shades = [0xd9d3c7, 0xcfc8ba, 0xe2dcd1].map(hex => new Color(hex))
  spots.forEach((_, i) => blocks.setColorAt(i, shades[(i * 7) % 3]))
  group.add(blocks)

  const part = (parent: Object3D, size: [number, number, number], at: [number, number, number], material = yellow) => {
    const mesh = new Mesh(new BoxGeometry(...size), material)
    mesh.position.set(...at)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  const crane = new Group()
  crane.position.set(-WIDE / 2 - 1.9, 0, -DEEP / 2 + 1.5)
  part(crane, [1.7, 0.3, 1.7], [0, 0.15, 0], dark)
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) part(crane, [0.1, JIB_AT, 0.1], [x, JIB_AT / 2, z])
  for (let i = 0; i < 9; i++) {
    for (const side of [-0.35, 0.35]) {
      part(crane, [0.06, 1.25, 0.06], [0, 0.8 + i * 1.03, side]).rotation.z = i % 2 ? 0.72 : -0.72
      part(crane, [0.06, 1.25, 0.06], [side, 0.8 + i * 1.03, 0]).rotation.x = i % 2 ? 0.72 : -0.72
    }
  }
  const top = new Group()
  top.position.y = JIB_AT
  part(top, [0.9, 0.8, 0.9], [0, 0.4, 0.55], dark)
  part(top, [13.4, 0.12, 0.12], [4.4, 0.35, -0.2])
  part(top, [13.4, 0.12, 0.12], [4.4, 0.35, 0.2])
  part(top, [12, 0.1, 0.1], [5.1, 1.05, 0])
  for (let i = 0; i < 17; i++) part(top, [0.06, 1, 0.06], [-0.6 + i * 0.7, 0.7, 0]).rotation.z = i % 2 ? 0.75 : -0.75
  part(top, [1.2, 1, 0.9], [-2, 0, 0], dark)
  const trolley = new Group()
  const cable = new Line(new BufferGeometry().setFromPoints([new Vector3(0, 0.3, 0), new Vector3(0, -1, 0)]), rope)
  const hook = new Mesh(new CylinderGeometry(0.09, 0.09, 0.3), dark)
  const load = part(trolley, [1.5, 0.3, 0.8], [0, -5, 0], clay)
  trolley.add(cable, hook)
  top.add(trolley)
  crane.add(top)
  group.add(crane)

  const dummy = new Object3D()
  return {
    group,
    step(seconds, leaving) {
      // Laid quickly at first, then slower, so there is always something happening.
      const laid = spots.length * (1 - Math.exp(-seconds / 4.5)) * 1.02
      const pace = Math.max((spots.length / 4.5) * Math.exp(-seconds / 4.5), 6)
      spots.forEach((spot, i) => {
        const age = (laid - i) / pace / FALL
        const t = Math.min(Math.max(age, 0), 1)
        const fall = 1 - (1 - (1 - t) ** 2)
        dummy.position.set(spot.x, (BLOCK.high / 2 + spot.course * (BLOCK.high + 0.01)) + fall * 2.6, spot.z)
        dummy.rotation.y = (spot.turn ? Math.PI / 2 : 0) + fall * 0.5
        dummy.scale.setScalar(t === 0 ? 0 : Math.min(t * 3, 1) * (1 - Math.min(leaving * 3, 1)))
        dummy.updateMatrix()
        blocks.setMatrixAt(i, dummy.matrix)
      })
      blocks.instanceMatrix.needsUpdate = true
      top.rotation.y = -0.75 + Math.sin(seconds * 0.8) * 0.6
      trolley.position.x = 6.4 + Math.sin(seconds * 0.6 + 1) * 2.8
      const drop = -(3.6 + Math.sin(seconds * 1.6) * 1.4)
      cable.scale.y = -drop
      hook.position.y = drop
      load.position.y = drop - 0.35
      const gone = Math.min(Math.max((leaving - 0.6) / 0.16, 0), 1)
      crane.scale.setScalar(Math.max(1 - gone * gone, 0.001))
      crane.visible = gone < 1
    },
    dispose() {
      group.traverse(item => { if (item instanceof Mesh || item instanceof Line) item.geometry.dispose() })
      blocks.dispose()
      for (const material of [yellow, dark, clay, rope]) material.dispose()
    },
  }
}
