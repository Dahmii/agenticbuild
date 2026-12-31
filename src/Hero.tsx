import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { PlanView } from './sketch/PlanView'
import { STOREY, draw, flip, insideSize, measure, moveWall, wallRange } from './sketch/plan'
import type { Plan, Wall } from './sketch/plan'
import type { Scene } from './sketch/scene'
import { newLayout } from './sketch/store'
import { applyLook } from './sketch/taste'

// An example the visitor can play with: the upstairs of a duplex.
type Example = { plan: Plan; room: string }
const example: Example = { plan: flip(applyLook(newLayout(4, 2), 'warm')), room: 'up-bed1' }
const WALLS_CUT = 1.6

// The inside walls of the chosen room that can move, with the middle of their longest solid piece.
const wallsOf = ({ plan, room }: Example) => {
  const { rects, walls } = draw(plan)
  const r = rects[room]
  return walls.flatMap(wall => {
    if (['left', 'right', 'back', 'front'].includes(wall.id)) return []
    const [low, high, start, end] = wall.dir === 'x' ? [r.x0, r.x1, r.y0, r.y1] : [r.y0, r.y1, r.x0, r.x1]
    const [from, to] = [Math.max(wall.from, start), Math.min(wall.to, end)]
    if (to - from < 0.5 || Math.min(Math.abs(wall.at - low), Math.abs(wall.at - high)) > 0.01) return []
    const gaps = wall.openings.filter(o => o.kind !== 'window' && o.to > from && o.from < to).sort((a, b) => a.from - b.from)
    const solid = [from, ...gaps.map(o => o.to)].map((begin, i) => [begin, gaps[i]?.from ?? to]).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0]
    return [{ wall, middle: (solid[0] + solid[1]) / 2 }]
  })
}

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high)
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const LENS = 2 * Math.tan((32 / 2) * (Math.PI / 180)) // how much a 32° camera sees at 1 m

const how = [
  ['Describe it.', 'Say what you want in your own words.'],
  ['See it.', 'Watch it become a house in 3D.'],
  ['Share it.', 'Take the brief to your architect.'],
]

export function Hero({ label, onStart }: { label: string; onStart: () => void }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [no3d, setNo3d] = useState(false)
  const [solid, setSolid] = useState(still) // 3D, not the plan
  const [touched, setTouched] = useState(false)
  const [house, setHouse] = useState(example)
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const marks = useRef<HTMLDivElement>(null)

  const { plan, room } = house
  const { rects } = useMemo(() => measure(plan), [plan])
  const handles = useMemo(() => wallsOf(house), [house])
  const size = insideSize(plan, rects[room])

  // The animation reads these between redraws.
  const live = useRef({ house, handles, solid })
  live.current = { house, handles, solid }
  const turn = useRef({ theta: 0, phi: 0 })
  const engine = useRef<{ scene: Scene; paint: () => void; wake: () => void } | null>(null)

  useEffect(() => {
    const host = canvas.current!
    let scene: Scene | null = null
    let frame = 0
    let last = 0
    let drawn = still ? 1 : 0
    let up = still ? 1 : 0
    let opening = still ? 0 : 2 // seconds until the drawing stands up by itself
    let shown: Example | null = null

    const paint = () => {
      if (!scene) return
      const { house: now, handles: grips } = live.current
      const { plan } = now
      const aspect = host.clientWidth / host.clientHeight
      const t = ease(up)
      if (shown !== now) { shown = now; scene.show(plan, '50x100', t > 0 || drawn === 1 ? now.room : null) }
      const flat = Math.max(plan.d * 1.12, (plan.w * 1.1) / aspect) / LENS
      const tall = Math.max(11.4, 15.6 / aspect) / LENS
      const theta = (0.7 + turn.current.theta) * t
      scene.pose({
        drawn: ease(drawn), up: t, x: 0, y: 1.5 * t, z: 0, distance: mix(flat, tall, t),
        phi: clamp(0.98 + turn.current.phi, 0.3, 1.4) * t, theta,
      })

      // The handles and the size sit on the house, and hide while it is moving between views.
      const box = marks.current!
      const on = drawn === 1 && (up === 0 || up === 1)
      box.style.visibility = on ? 'visible' : 'hidden'
      const high = STOREY + WALLS_CUT
      const r = measure(plan).rects[now.room]
      const [lx, ly] = scene.project((r.x0 + r.x1 - plan.w) / 2, r.y0 - plan.d / 2 + (r.y1 - r.y0) * (t ? 0.5 : 0.17), t ? STOREY + 3.6 : high)
      ;(box.children[0] as HTMLElement).style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`
      grips.forEach(({ wall, middle }, i) => {
        const spot = (along: number): [number, number, number] => wall.dir === 'x' ? [wall.at - plan.w / 2, along - plan.d / 2, high] : [along - plan.w / 2, wall.at - plan.d / 2, high]
        const [px, py] = scene!.project(...spot(middle))
        const [qx, qy] = scene!.project(...spot(middle + 0.3))
        const element = box.children[i + 1] as HTMLElement
        element.style.transform = `translate(${px}px, ${py}px)`
        element.style.setProperty('--along', `${Math.atan2(qy - py, qx - px)}rad`)
      })
    }

    const tick = (time: number) => {
      const passed = last ? Math.min((time - last) / 1000, 0.06) : 0
      last = time
      if (drawn < 1) { drawn = Math.min(drawn + passed / 1.5, 1); if (drawn === 1) shown = null }
      if (opening > 0) { opening -= passed; if (opening <= 0) setSolid(true) }
      const goal = live.current.solid ? 1 : 0
      up = still ? goal : up < goal ? Math.min(up + passed / 1.7, 1) : Math.max(up - passed / 1.2, 0)
      if (up === 0) turn.current = { theta: 0, phi: 0 }
      paint()
      if (drawn < 1 || opening > 0 || up !== goal) frame = requestAnimationFrame(tick)
      else { frame = 0; last = 0 }
    }
    const wake = () => { if (scene && !frame) frame = requestAnimationFrame(tick) }

    let gone = false
    import('./sketch/scene').then(({ createScene }) => {
      if (gone) return
      scene = createScene(host, () => {}, true)
      scene.setHeight(WALLS_CUT)
      engine.current = { scene, paint, wake }
      wake()
    }).catch(() => setNo3d(true))
    const watch = new ResizeObserver(() => { if (scene) requestAnimationFrame(paint) })
    watch.observe(host)
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      watch.disconnect()
      engine.current = null
      scene?.dispose()
    }
  }, [still])

  useEffect(() => engine.current?.wake(), [solid])
  useLayoutEffect(() => engine.current?.paint(), [house]) // the handles were just redrawn

  const inView = (event: PointerEvent): [number, number] => {
    const box = view.current!.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }

  /* Drag to turn the house. A tap picks another room. */
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const press = (event: PointerEvent) => {
    if (event.button || (event.target as Element).closest('.hero-grip')) return
    drag.current = { x: event.clientX, y: event.clientY, moved: false }
    view.current!.setPointerCapture(event.pointerId)
  }
  const pull = (event: PointerEvent) => {
    const from = drag.current
    if (!from) return
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y]
    if (!from.moved && Math.hypot(dx, dy) < 6) return
    drag.current = { x: event.clientX, y: event.clientY, moved: true }
    if (!solid) return
    turn.current.theta -= dx * 0.008
    turn.current.phi = clamp(turn.current.phi - dy * 0.005, -0.7, 0.42)
    requestAnimationFrame(() => engine.current?.paint())
  }
  const release = (event: PointerEvent) => {
    const from = drag.current
    drag.current = null
    if (!from || from.moved || event.type !== 'pointerup') return
    const spot = engine.current?.scene.locate(...inView(event), STOREY)
    if (!spot) return
    const [x, y] = [spot[0] + plan.w / 2, spot[1] + plan.d / 2]
    const hit = Object.keys(rects).find(id => { const r = rects[id]; return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1 })
    if (hit && plan.rooms[hit].kind !== 'stairs') setHouse({ plan, room: hit })
  }

  /* A wall follows the pointer across the house, on the plan and in 3D. */
  const pulling = useRef<{ wall: Wall; before: Plan; offset: number } | null>(null)
  const across = (event: PointerEvent, wall: Wall) => {
    const spot = engine.current?.scene.locate(...inView(event), STOREY + WALLS_CUT)
    return spot && (wall.dir === 'x' ? spot[0] + plan.w / 2 : spot[1] + plan.d / 2)
  }
  const takeWall = (wall: Wall) => (event: PointerEvent) => {
    const from = across(event, wall)
    if (event.button || typeof from !== 'number') return
    event.currentTarget.setPointerCapture(event.pointerId)
    pulling.current = { wall, before: plan, offset: wall.at - from }
    setTouched(true)
  }
  const pullWall = (event: PointerEvent) => {
    if (!pulling.current) return
    const { wall, before, offset } = pulling.current
    const to = across(event, wall)
    if (typeof to === 'number') setHouse(now => ({ ...now, plan: moveWall(before, wall.id, Math.round((to + offset) / 0.05) * 0.05) }))
  }
  const dropWall = () => { pulling.current = null }
  const nudge = (wall: Wall) => (event: KeyboardEvent) => {
    const step = { ArrowLeft: -0.1, ArrowUp: -0.1, ArrowRight: 0.1, ArrowDown: 0.1 }[event.key]
    if (!step) return
    event.preventDefault()
    setTouched(true)
    setHouse(now => ({ ...now, plan: moveWall(now.plan, wall.id, wall.at + step) }))
  }

  return (
    <section className="home" aria-labelledby="home-heading">
      <h1 id="home-heading">See your house before you build it.</h1>
      <p className="lead">Tell us what you want. We’ll draw it in 3D and write your brief.</p>
      <button type="button" className="button" aria-controls="assistant" onClick={onStart}>{label}</button>

      <div className="hero-view" ref={view} onPointerDown={press} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}>
        <div className="hero-canvas" ref={canvas}>{no3d && <PlanView plan={plan} unit="m" label="Floor plan of an example house" />}</div>
        {!no3d && <>
          <div className="hero-marks" ref={marks} style={{ visibility: 'hidden' }}>
            <p className="hero-size">{plan.rooms[room].name}<span>{size.width.toFixed(1)} × {size.depth.toFixed(1)} m</span></p>
            {handles.map(({ wall }, i) => {
              const [low, high] = wallRange(plan, wall.id)
              return (
                <div
                  key={wall.id} className="hero-grip" role="slider" tabIndex={0}
                  aria-label={`Move a wall of ${plan.rooms[room].name}`} aria-orientation={wall.dir === 'x' ? 'horizontal' : 'vertical'}
                  aria-valuemin={Number(low.toFixed(1))} aria-valuemax={Number(high.toFixed(1))} aria-valuenow={Number(wall.at.toFixed(1))}
                  aria-valuetext={`${size.width.toFixed(1)} by ${size.depth.toFixed(1)} metres`}
                  onPointerDown={takeWall(wall)} onPointerMove={pullWall} onPointerUp={dropWall} onPointerCancel={dropWall} onKeyDown={nudge(wall)}
                >{!touched && i === 0 && <span>Drag a wall</span>}</div>
              )
            })}
          </div>
          <div className="segments hero-switch" role="group" aria-label="How to see the house">
            {([[false, 'Plan'], [true, '3D']] as const).map(([value, name]) => (
              <label key={name}><input type="radio" name="hero-view" checked={solid === value} onChange={() => setSolid(value)} /><span>{name}</span></label>
            ))}
          </div>
        </>}
      </div>

      <ol className="how">
        {how.map(([name, text]) => <li key={name}><strong>{name}</strong> {text}</li>)}
      </ol>
    </section>
  )
}
