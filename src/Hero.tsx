import { useEffect, useRef, useState } from 'react'
import { PlanView } from './sketch/PlanView'
import { flip, insideSize, measure, moveWall } from './sketch/plan'
import type { Plan } from './sketch/plan'
import type { Scene, View } from './sketch/scene'
import { newLayout } from './sketch/store'
import { applyLook } from './sketch/taste'

// The example: the upstairs of a duplex. One wall moves with the same code the visitor's own walls use.
const start = flip(applyLook(newLayout(4, 2), 'warm'))
const ROOM = 'up-bed1'
const sizeOf = (plan: Plan, id: string) => insideSize(plan, measure(plan).rects[id])
const STEPS = 28
const edge = measure(start).rects[ROOM]
const wall = measure(start).splits.find(({ split, area }) => split.dir === 'x' && split.pos === edge.x0 && area.y1 > edge.y0)!.split.id
const plans = Array.from({ length: STEPS + 1 }, (_, i) => moveWall(start, wall, edge.x0 + 0.5 - i / STEPS))
const labelled = Object.keys(start.rooms).filter(id => plans.every(plan => { const size = sizeOf(plan, id); return start.rooms[id].kind !== 'stairs' && size.area > 5 && size.width > 1.8 }))

const lines = ['Your idea becomes a plan', 'Move a wall, see the new size', 'Then see it in 3D']

const clamp = (value: number) => Math.min(Math.max(value, 0), 1)
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const LENS = 2 * Math.tan((32 / 2) * (Math.PI / 180)) // how much a 32° camera sees at 1 m

export function Hero({ label, onStart }: { label: string; onStart: () => void }) {
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [no3d, setNo3d] = useState(false)
  const [line, setLine] = useState(0)
  const [away, setAway] = useState(false) // the headline has left the screen
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = canvas.current!
    let scene: Scene | null = null
    let frame = 0
    let last = 0
    let intro = still ? 1 : 0
    let at = 0
    let shown = ''

    const target = () => {
      if (still) return 1
      const box = section.current!.getBoundingClientRect()
      return clamp(-box.top / (box.height - window.innerHeight))
    }

    const paint = () => {
      if (!scene) return
      const { clientWidth: w, clientHeight: h } = host
      const aspect = w / h
      const wide = aspect > 1
      const fill = ease(at / 0.24)
      const move = ease((at - 0.28) / 0.22)
      const up = ease((at - 0.56) / 0.32)
      const turn = clamp((at - 0.56) / 0.44)

      const step = up > 0 ? STEPS + 1 : Math.round(move * STEPS)
      const lit = fill > 0.9 && step <= STEPS
      if (shown !== `${step} ${lit}`) {
        shown = `${step} ${lit}`
        scene.show(plans[Math.min(step, STEPS)], '50x100', lit ? ROOM : null)
      }
      const plan = plans[Math.min(step, STEPS)]
      const { rects } = measure(plan)
      const middle = (id: string): [number, number] => [(rects[id].x0 + rects[id].x1 - plan.w) / 2, (rects[id].y0 + rects[id].y1 - plan.d) / 2]

      // Furniture stands in the middle of these rooms, so their names go above it.
      const nameAt = (id: string): [number, number] => ['bedroom', 'living'].includes(plan.rooms[id].kind)
        ? [middle(id)[0], rects[id].y0 - plan.d / 2 + (rects[id].y1 - rects[id].y0) * 0.17] : middle(id)

      // First under the headline, then across the whole screen, then around the house.
      const distanceFor = (seen: number) => seen / LENS / aspect
      const under = still ? 0 : copy.current!.offsetTop + copy.current!.offsetHeight + h * 0.045
      const arriving = mix(h * 1.05, under, 1 - (1 - intro) ** 3)
      const d0 = distanceFor(wide ? plan.w / 0.62 : plan.w / 0.88)
      const z0 = -plan.d / 2 - (arriving / h - 0.5) * d0 * LENS
      const rz = middle(ROOM)[1]
      const d1 = distanceFor(wide ? plan.w * 0.94 : 6.2)
      const d2 = (Math.hypot(plan.w, plan.d) * 1.48 + 4) / Math.min(1, aspect * (wide ? 1 : 0.92))
      const view: View = {
        drawn: intro, up,
        x: wide ? 0 : mix(0, 1.05, fill) * (1 - up),
        y: 1.6 * up,
        z: mix(mix(z0, wide ? rz * 0.62 : 0.9, fill), 0, up),
        distance: mix(mix(d0, d1, fill), d2, up),
        phi: 0.95 * up, theta: 0.85 * ease(turn),
      }
      scene.pose(view)

      // Names and sizes sit on the drawing.
      const drawn = ease((fill - 0.45) / 0.4) * (1 - clamp(up * 12))
      const box = labels.current!
      box.style.opacity = String(drawn)
      labelled.forEach((id, i) => {
        const [px, py] = scene!.project(...nameAt(id))
        const element = box.children[i] as HTMLElement
        element.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`
        element.lastElementChild!.textContent = `${sizeOf(plan, id).area.toFixed(1)} m²`
      })
      const room = rects[ROOM]
      const low = room.y0 - plan.d / 2 + (room.y1 - room.y0) * 0.3
      const [left, top] = scene.project(room.x0 - plan.w / 2 + 0.12, low)
      const [right] = scene.project(room.x1 - plan.w / 2 - 0.08, low)
      const [size, grip] = [box.children[labelled.length], box.children[labelled.length + 1]] as HTMLElement[]
      size.style.width = `${right - left}px`
      size.style.transform = `translate(${left}px, ${top}px)`
      size.firstElementChild!.textContent = `${sizeOf(plan, ROOM).width.toFixed(1)} m`
      const [gx, gy] = scene.project(room.x0 - plan.w / 2, middle(ROOM)[1])
      grip.style.transform = `translate(${gx}px, ${gy}px)`

      if (still) return
      const leaving = ease(at / 0.13)
      copy.current!.style.transform = `translateY(${-leaving * h * 0.3}px)`
      copy.current!.style.opacity = String(1 - leaving)
      foot.current!.style.opacity = String(ease((at - 0.12) / 0.08))
      setAway(at > 0.12)
      setLine(at < 0.28 ? 0 : at < 0.56 ? 1 : 2)
    }

    // Follows the scroll with a little ease, and stops when there is nothing left to move.
    const tick = (time: number) => {
      const passed = last ? Math.min(time - last, 60) : 16
      last = time
      const goal = target()
      at += (goal - at) * (1 - Math.exp(-passed / 110))
      if (Math.abs(goal - at) < 0.0004) at = goal
      intro = Math.min(intro + passed / 1700, 1)
      paint()
      if (at !== goal || intro < 1) frame = requestAnimationFrame(tick)
      else { frame = 0; last = 0 }
    }
    const wake = () => { if (scene && !frame) frame = requestAnimationFrame(tick) }

    let gone = false
    import('./sketch/scene').then(({ createScene }) => {
      if (gone) return
      scene = createScene(host, () => {}, true)
      scene.setHeight(1.6)
      wake()
    }).catch(() => { setNo3d(true); setStill(true) })

    const watch = new ResizeObserver(() => { if (scene) requestAnimationFrame(paint) })
    watch.observe(host)
    window.addEventListener('scroll', wake, { passive: true })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      watch.disconnect()
      window.removeEventListener('scroll', wake)
      scene?.dispose()
    }
  }, [still])

  return (
    <section className={still ? 'hero hero-still' : 'hero'} ref={section}>
      <div className="hero-stage">
        <div className="hero-copy wrap" ref={copy} inert={away && !still}>
          <h1>See your house before you build it</h1>
          <p>Say what you want. AI draws it, then writes the brief for your architect.</p>
          <button type="button" className="button button-big" onClick={onStart}>{label}</button>
        </div>
        <div className="hero-canvas" ref={canvas}>
          {no3d && <PlanView plan={start} unit="m" selected={null} label="Floor plan of an example house" />}
        </div>
        <div className="hero-labels" ref={labels} aria-hidden>
          {labelled.map(id => <div key={id} className={id === ROOM ? 'hero-room lit' : 'hero-room'}>{start.rooms[id].name}<span /></div>)}
          <div className="hero-size"><span /></div>
          <div className="hero-grip" />
        </div>
        <div className="hero-foot wrap" ref={foot} inert={!away} style={{ opacity: 0 }}>
          <p key={line}>{lines[line]}</p>
          <button type="button" className="button button-big" onClick={onStart}>{label}</button>
        </div>
      </div>
    </section>
  )
}
