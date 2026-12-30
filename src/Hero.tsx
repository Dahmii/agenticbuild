import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { PlanView } from './sketch/PlanView'
import { STOREY, draw, flip, insideSize, measure, moveWall, wallRange } from './sketch/plan'
import type { Plan, Wall } from './sketch/plan'
import type { Scene } from './sketch/scene'
import { newLayout } from './sketch/store'
import { applyLook, colours } from './sketch/taste'
import type { ColourId } from './sketch/taste'

// An example the visitor can change: the upstairs of a duplex. It uses the same code as their own house.
type Example = { plan: Plan; room: string }
const example: Example = { plan: flip(applyLook(newLayout(4, 2), 'warm')), room: 'up-bed1' }
const WALLS_CUT = 1.6
const wallsOf = ({ plan, room }: Example) => {
  const { rects, walls } = draw(plan)
  const r = rects[room]
  return walls.flatMap(wall => {
    if (['left', 'right', 'back', 'front'].includes(wall.id)) return []
    const [low, high, start, end] = wall.dir === 'x' ? [r.x0, r.x1, r.y0, r.y1] : [r.y0, r.y1, r.x0, r.x1]
    const [from, to] = [Math.max(wall.from, start), Math.min(wall.to, end)]
    if (to - from < 0.5 || Math.min(Math.abs(wall.at - low), Math.abs(wall.at - high)) > 0.01) return []
    // The handle sits on the longest piece of solid wall, not in a doorway.
    const gaps = wall.openings.filter(o => o.kind !== 'window' && o.to > from && o.from < to).sort((a, b) => a.from - b.from)
    const solid = [from, ...gaps.map(o => o.to)].map((begin, i) => [begin, gaps[i]?.from ?? to]).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0]
    return [{ wall, middle: (solid[0] + solid[1]) / 2 }]
  })
}
const demoWall = wallsOf(example).find(({ wall }) => wall.dir === 'x')!.wall

// Where the plan and the 3D house rest as the page scrolls.
const PLAN_AT = 0.42
const HOUSE_AT = 0.97

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high)
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const LENS = 2 * Math.tan((32 / 2) * (Math.PI / 180)) // how much a 32° camera sees at 1 m

type Props = { label: string; onStart: () => void; onKeep: (plan: Plan) => void }

export function Hero({ label, onStart, onKeep }: Props) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [no3d, setNo3d] = useState(false)
  const [ready, setReady] = useState(still) // the plan fills the screen and can be used
  const [solid, setSolid] = useState(still) // showing the 3D house, not the plan
  const [touched, setTouched] = useState(false)
  const [house, setHouse] = useState(example)
  const section = useRef<HTMLElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)

  const { plan, room } = house
  const { rects } = useMemo(() => measure(plan), [plan])
  const handles = useMemo(() => wallsOf(house), [house])
  const names = useMemo(() => Object.keys(rects).filter(id => {
    const size = insideSize(plan, rects[id])
    return id === room || (plan.rooms[id].kind !== 'stairs' && size.area > 5 && size.width > 1.8)
  }), [plan, rects, room])
  const size = insideSize(plan, rects[room])

  // The animation reads these between redraws.
  const live = useRef({ house, handles, names, touched, solid })
  live.current = { house, handles, names, touched, solid }
  const camera = useRef({ x: 0, z: 0, goalX: 0, goalZ: 0, theta: 0, phi: 0, metres: 0.01, still3d: still })
  const engine = useRef<{ scene: Scene; paint: () => void; wake: () => void } | null>(null)

  useEffect(() => {
    const host = canvas.current!
    let scene: Scene | null = null
    let frame = 0
    let last = 0
    let intro = still ? 1 : 0
    let at = still ? 1 : 0
    let demo = 0
    let shown: Example | null = null

    const target = () => {
      if (still) return camera.current.still3d ? 1 : PLAN_AT
      const box = section.current!.getBoundingClientRect()
      return clamp(-box.top / (box.height - window.innerHeight))
    }

    const paint = () => {
      if (!scene) return
      const { house: now, handles: grips, names: rooms } = live.current
      const { plan } = now
      const { clientWidth: w, clientHeight: h } = host
      const aspect = w / h
      const wide = aspect > 1
      const fill = ease(at / 0.25)
      const up = ease((at - 0.55) / 0.3)
      if (shown !== now) { shown = now; scene.show(plan, '50x100', now.room) }
      const { rects } = measure(plan)

      // First under the headline, then across the whole screen, then around the house.
      const look = camera.current
      const distanceFor = (seen: number) => seen / LENS / aspect
      const under = still ? 0 : copy.current!.offsetTop + copy.current!.offsetHeight + h * 0.045
      const arriving = mix(h * 1.05, under, 1 - (1 - intro) ** 3)
      const d0 = distanceFor(wide ? plan.w / 0.62 : plan.w / 0.88)
      const z0 = -plan.d / 2 - (arriving / h - 0.5) * d0 * LENS
      const d1 = distanceFor(wide ? Math.max(plan.w * 0.94, 7.4 * aspect) : 6.2)
      const d2 = (Math.hypot(plan.w, plan.d) * 1.48 + 4) / Math.min(1, aspect * (wide ? 1 : 0.92))
      const distance = mix(mix(d0, d1, fill), d2, up)
      look.metres = (distance * LENS) / h
      if (up === 0) look.theta = look.phi = 0
      const steep = clamp(0.95 + look.phi, 0.25, 1.4)
      const theta = 0.85 * ease((at - 0.55) / 0.42) + look.theta * up
      const aside = wide ? -1.7 * up : 0 // leaves room for the card beside the house
      const lower = wide ? 0 : 2.2 * up // and above it on a phone
      scene.pose({
        drawn: intro, up, distance,
        x: mix(0, look.x + (wide ? -2 : 1.05), fill) * (1 - up) + aside * Math.cos(theta) + lower * Math.sin(theta),
        y: 1.6 * up,
        z: mix(mix(z0, look.z + (wide ? 1.9 : 3.4), fill), 0, up) - aside * Math.sin(theta) + lower * Math.cos(theta),
        phi: steep * up, theta,
      })

      const box = labels.current!
      const words = ease((fill - 0.45) / 0.4) * (1 - clamp(up * 12))
      const on = fill > 0.95
      rooms.forEach((id, i) => {
        const r = rects[id]
        // Furniture stands in the middle of these rooms, so their names go above it.
        const high = ['bedroom', 'living'].includes(plan.rooms[id].kind) ? 0.2 : 0.5
        const [px, py] = scene!.project((r.x0 + r.x1 - plan.w) / 2, r.y0 - plan.d / 2 + (r.y1 - r.y0) * high, STOREY)
        const element = box.children[i] as HTMLElement
        element.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`
        element.style.opacity = String(words)
        element.style.visibility = words > 0.3 ? 'visible' : 'hidden'
        element.style.pointerEvents = on ? 'auto' : 'none'
      })
      grips.forEach(({ wall, middle }, i) => {
        const spot = (along: number): [number, number, number] => wall.dir === 'x'
          ? [wall.at - plan.w / 2, along - plan.d / 2, STOREY + WALLS_CUT] : [along - plan.w / 2, wall.at - plan.d / 2, STOREY + WALLS_CUT]
        const [px, py] = scene!.project(...spot(middle))
        const [qx, qy] = scene!.project(...spot(middle + 0.3))
        const element = box.children[rooms.length + i] as HTMLElement
        element.style.transform = `translate(${px}px, ${py}px)`
        element.style.setProperty('--along', `${Math.atan2(qy - py, qx - px)}rad`)
        const moving = up > 0 && up < 1
        element.style.visibility = on && !moving ? 'visible' : 'hidden'
      })

      setReady(on)
      setSolid(up > 0.5)
      if (still) return
      const leaving = ease(at / 0.13)
      copy.current!.style.transform = `translateY(${-leaving * h * 0.3}px)`
      copy.current!.style.opacity = String(1 - leaving)
      foot.current!.style.opacity = String(ease((at - 0.12) / 0.08))
    }

    // Follows the scroll with a little ease, and stops when there is nothing left to move.
    const tick = (time: number) => {
      const passed = last ? Math.min(time - last, 60) : 16
      last = time
      const follow = 1 - Math.exp(-passed / 110)
      const goal = target()
      at = still || Math.abs(goal - at) < 0.0004 ? goal : at + (goal - at) * follow
      const look = camera.current
      look.x += (look.goalX - look.x) * follow
      look.z += (look.goalZ - look.z) * follow
      const settling = Math.hypot(look.goalX - look.x, look.goalZ - look.z) > 0.004
      intro = Math.min(intro + passed / 1700, 1)

      // Once, the wall moves by itself to show that it can. It stops as soon as the visitor takes over.
      const showing = !still && demo < 1 && !live.current.touched && at > 0.24 && at < 0.55
      if (showing) {
        demo = Math.min(demo + passed / 2600, 1)
        const to = demoWall.at - Math.round(Math.sin(Math.PI * ease(demo)) * 0.6 / 0.05) * 0.05
        const now = live.current.house
        if (Math.abs(measure(now.plan).rects[example.room].x0 - to) > 0.01) setHouse({ ...now, plan: demo === 1 ? example.plan : moveWall(now.plan, demoWall.id, to) })
      }
      paint()
      if (at !== goal || intro < 1 || settling || showing) frame = requestAnimationFrame(tick)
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
    window.addEventListener('scroll', wake, { passive: true })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      watch.disconnect()
      window.removeEventListener('scroll', wake)
      engine.current = null
      scene?.dispose()
    }
  }, [still])

  // Names and handles were just redrawn, so put them back in place before they show.
  useLayoutEffect(() => engine.current?.paint(), [house])

  const inView = (event: PointerEvent): [number, number] => {
    const box = view.current!.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }

  const choose = (id: string) => {
    setTouched(true)
    setHouse(now => ({ ...now, room: id }))
    // Bring the room to where the card doesn't cover it.
    const r = rects[id]
    const wide = view.current!.clientWidth > view.current!.clientHeight
    const look = camera.current
    if (!wide) look.goalX = clamp((r.x0 + r.x1 - plan.w) / 2 - 1.05, -4.5, 3.5)
    look.goalZ = clamp((r.y0 + r.y1 - plan.d) / 2 - (wide ? 3 : 2.8), -7, 2)
    engine.current?.wake()
  }

  /* Drag the plan to look around it, or the 3D house to turn it. A tap picks a room. */
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const press = (event: PointerEvent) => {
    if (!ready || event.button || (event.target as Element).closest('.hero-grip, .hero-card')) return
    drag.current = { x: event.clientX, y: event.clientY, moved: false }
    view.current!.setPointerCapture(event.pointerId)
  }
  const pull = (event: PointerEvent) => {
    const from = drag.current
    if (!from) return
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y]
    if (!from.moved && Math.hypot(dx, dy) < 6) return
    drag.current = { x: event.clientX, y: event.clientY, moved: true }
    const look = camera.current
    if (solid) {
      look.theta -= dx * 0.007
      look.phi = clamp(look.phi - dy * 0.005, -0.7, 0.45)
    } else {
      look.x = look.goalX = clamp(look.goalX - dx * look.metres, -4.5, 3.5)
      look.z = look.goalZ = clamp(look.goalZ - dy * look.metres, -7, 2)
    }
    setTouched(true)
    engine.current?.wake()
  }
  const release = (event: PointerEvent) => {
    const from = drag.current
    drag.current = null
    if (!from || from.moved || event.type !== 'pointerup') return
    const spot = engine.current?.scene.locate(...inView(event), STOREY)
    if (!spot) return
    const [x, y] = [spot[0] + plan.w / 2, spot[1] + plan.d / 2]
    const hit = Object.keys(rects).find(id => { const r = rects[id]; return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1 })
    if (hit && plan.rooms[hit].kind !== 'stairs') choose(hit)
  }

  /* Walls move the same way on the plan and in 3D: the handle follows the pointer across the house. */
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

  const paintWalls = (walls: ColourId) => {
    setTouched(true)
    setHouse(({ plan, room }) => ({ room, plan: { ...plan, rooms: { ...plan.rooms, [room]: { ...plan.rooms[room], walls } } } }))
  }

  // The page's scroll decides which view shows, so the buttons and scrolling always agree.
  const showView = (house3d: boolean) => {
    if (still) { camera.current.still3d = house3d; engine.current?.wake(); return }
    const top = section.current!.offsetTop + (section.current!.offsetHeight - window.innerHeight) * (house3d ? HOUSE_AT : PLAN_AT)
    window.scrollTo({ top, behavior: 'smooth' })
  }

  const changed = touched && plan !== example.plan
  const plain = still || no3d

  return (
    <section className={plain ? 'hero hero-still' : 'hero'} ref={section} aria-label="Try an example house">
      <div className="hero-stage">
        <div className="hero-copy wrap" ref={copy} inert={ready && !plain}>
          <h1>See your house before you build it</h1>
          <p>Say what you want. AI draws it, then writes the brief for your architect.</p>
          <button type="button" className="button button-big" onClick={onStart}>{label}</button>
        </div>

        <div
          className="hero-view" ref={view} data-ready={ready || undefined} data-solid={solid || undefined}
          onPointerDown={press} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}
        >
          <div className="hero-canvas" ref={canvas}>
            {no3d && <PlanView plan={plan} unit="m" selected={null} label="Floor plan of an example house" />}
          </div>
          {!no3d && <div className="hero-labels" ref={labels}>
            {names.map(id => (
              <button type="button" key={id} className={id === room ? 'hero-room lit' : 'hero-room'} style={{ visibility: 'hidden' }} aria-pressed={id === room} onClick={() => choose(id)}>
                {plan.rooms[id].name}<span>{insideSize(plan, rects[id]).area.toFixed(1)} m²</span>
              </button>
            ))}
            {handles.map(({ wall }, i) => {
              const [low, high] = wallRange(plan, wall.id)
              return (
                <div
                  key={wall.id} className="hero-grip" style={{ visibility: 'hidden' }} role="slider" tabIndex={0}
                  aria-label={`Move a wall of ${plan.rooms[room].name}`} aria-orientation={wall.dir === 'x' ? 'horizontal' : 'vertical'}
                  aria-valuemin={Number(low.toFixed(1))} aria-valuemax={Number(high.toFixed(1))} aria-valuenow={Number(wall.at.toFixed(1))}
                  aria-valuetext={`${size.width.toFixed(1)} by ${size.depth.toFixed(1)} metres`}
                  onPointerDown={takeWall(wall)} onPointerMove={pullWall} onPointerUp={dropWall} onPointerCancel={dropWall} onKeyDown={nudge(wall)}
                >
                  {!touched && (wall.id === demoWall.id || (i === 0 && room !== example.room)) && <span>Drag the wall</span>}
                </div>
              )
            })}
          </div>}
          {!no3d && ready && (
            <div className="hero-card">
              <h2>{plan.rooms[room].name}</h2>
              <p>{size.width.toFixed(1)} × {size.depth.toFixed(1)} m, {size.area.toFixed(1)} m²</p>
              <fieldset>
                <legend>Wall colour</legend>
                <div className="swatches">
                  {(Object.keys(colours) as ColourId[]).map(id => (
                    <label key={id} title={colours[id].name}>
                      <input type="radio" name="hero-walls" checked={plan.rooms[room].walls === id} onChange={() => { paintWalls(id); if (!solid) showView(true) }} />
                      <span style={{ background: colours[id].hex }}><span className="sr-only">{colours[id].name}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {changed && <button type="button" className="button button-quiet" onClick={() => onKeep(plan)}>Start with this house</button>}
            </div>
          )}
        </div>

        {!no3d && ready && (
          <div className="hero-top wrap">
            <div className="segments" role="group" aria-label="How to see the house">
              {([[false, 'Plan'], [true, '3D']] as const).map(([value, name]) => (
                <label key={name}><input type="radio" name="hero-view" checked={solid === value} onChange={() => showView(value)} /><span>{name}</span></label>
              ))}
            </div>
          </div>
        )}
        <div className="hero-foot wrap" ref={foot} inert={!ready} style={{ opacity: 0 }}>
          <p>{solid ? 'Drag to turn it, or move a wall' : 'Drag a wall, or pick a room'}</p>
          <button type="button" className="button button-big" onClick={onStart}>{label}</button>
        </div>
      </div>
    </section>
  )
}
