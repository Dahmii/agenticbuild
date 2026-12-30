import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { INNER, OUTER, draw, insideSize, near, showArea, showLength, wallRange } from './plan'
import type { Opening, Plan, Rect, Unit, Wall } from './plan'
import { sketch } from './store'

type Props = {
  plan: Plan
  unit: Unit
  selected?: string | null
  interactive?: boolean
  label: string
}

// A measurement in tape-measure yellow, with a tick at each end.
function Tape({ x0, y0, x1, y1, text, size }: { x0: number; y0: number; x1: number; y1: number; text: string; size: number }) {
  const upright = x0 === x1
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  const tick = size * 0.4
  const width = text.length * size * 0.56 + size * 0.7
  return (
    <g className="tape">
      <line x1={x0} y1={y0} x2={x1} y2={y1} />
      {[[x0, y0], [x1, y1]].map(([x, y]) => (
        <line key={`${x}-${y}`} x1={upright ? x - tick : x} x2={upright ? x + tick : x} y1={upright ? y : y - tick} y2={upright ? y : y + tick} />
      ))}
      <rect x={mx - width / 2} y={my - size * 0.75} width={width} height={size * 1.5} rx={size * 0.25} />
      <text x={mx} y={my} fontSize={size}>{text}</text>
    </g>
  )
}

// Two flights side by side, with an arrow that points the way up.
function Stairs({ r, up }: { r: Rect; up: boolean }) {
  const long = r.x1 - r.x0 >= r.y1 - r.y0
  const length = long ? r.x1 - r.x0 : r.y1 - r.y0
  const width = long ? r.y1 - r.y0 : r.x1 - r.x0
  const treads = Math.floor((length - 1.1) / 0.28)
  const place = long ? `translate(${r.x0} ${r.y0})` : `translate(${r.x0} ${r.y0}) matrix(0 1 1 0 0 0)`
  const [a, b] = [width * 0.27, width * 0.73]
  return (
    <g className="stairs" transform={place} aria-hidden>
      {Array.from({ length: Math.max(treads, 0) }, (_, i) => <line key={i} x1={0.35 + i * 0.28} x2={0.35 + i * 0.28} y1={0.1} y2={width - 0.1} />)}
      <line x1={0.2} x2={length - 0.8} y1={width / 2} y2={width / 2} />
      <path className="stairs-way" d={`M0.4 ${up ? a : b}H${length - 0.45}V${up ? b : a}H0.5M0.75 ${(up ? b : a) - 0.16}L0.5 ${up ? b : a}L0.75 ${(up ? b : a) + 0.16}`} />
    </g>
  )
}

// The open sides of a balcony.
function railings(plan: Plan, r: Rect) {
  const inset = INNER / 2
  return [
    ...(near(r.y0, 0) ? [{ x1: r.x0 + inset, x2: r.x1 - inset, y1: 0, y2: 0 }] : []),
    ...(near(r.y1, plan.d) ? [{ x1: r.x0 + inset, x2: r.x1 - inset, y1: plan.d, y2: plan.d }] : []),
    ...(near(r.x0, 0) ? [{ x1: 0, x2: 0, y1: r.y0 + inset, y2: r.y1 - inset }] : []),
    ...(near(r.x1, plan.w) ? [{ x1: plan.w, x2: plan.w, y1: r.y0 + inset, y2: r.y1 - inset }] : []),
  ]
}

function OpeningMark({ o, wall }: { o: Opening; wall: Wall }) {
  // Drawn as if the wall runs left to right, then turned if it runs front to back.
  const t = wall.thickness + 0.03
  const length = o.to - o.from
  const place = o.dir === 'y' ? `translate(${o.from} ${o.at})` : `translate(${o.at} ${o.from}) matrix(0 1 1 0 0 0)`
  const swing = o.into * length
  return (
    <g transform={place}>
      <rect className="opening" x={0} y={-t / 2} width={length} height={t} />
      {o.kind === 'window' && <><rect className="glass" x={0} y={-t / 2} width={length} height={t} /><line className="fine" x1={0} x2={length} y1={0} y2={0} /></>}
      {o.kind === 'door' && <path className="fine" d={`M0 0V${swing}A${length} ${length} 0 0 ${o.into > 0 ? 0 : 1} ${length} 0`} />}
      {o.kind === 'entrance' && <path className="fine" d={`M0 0V${swing / 2}A${length / 2} ${length / 2} 0 0 ${o.into > 0 ? 0 : 1} ${length / 2} 0M${length} 0V${swing / 2}A${length / 2} ${length / 2} 0 0 ${o.into > 0 ? 1 : 0} ${length / 2} 0`} />}
    </g>
  )
}

export function PlanView({ plan, unit, selected = null, interactive = false, label }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ wall: Wall; before: Plan; offset: number } | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [frame, setFrame] = useState({ w: plan.w, d: plan.d })
  const [box, setBox] = useState({ width: 480, height: 520 })

  // The view holds still while a wall is dragged, so the plan doesn't slide under the finger.
  useEffect(() => { if (!drag.current) setFrame({ w: plan.w, d: plan.d }) }, [plan, active])

  useEffect(() => {
    const element = svg.current
    if (!element) return
    const watch = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }))
    watch.observe(element)
    return () => watch.disconnect()
  }, [])

  const { rects, walls } = useMemo(() => draw(plan), [plan])
  const edge = interactive ? 1.15 : 0.3
  const view = { x: -edge, y: -edge, w: frame.w + edge * 2, h: frame.d + edge * 2 }
  const scale = Math.max(Math.min(box.width / view.w, box.height / view.h), 1)
  const px = (pixels: number) => pixels / scale

  const toMetres = (event: PointerEvent) => {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return { x: point.x, y: point.y }
  }
  const step = unit === 'm' ? 0.05 : 0.0762 // 5 cm or 3 inches

  const movable = (wall: Wall) => wall.id !== 'back' && wall.id !== 'left'
  const ends = (wall: Wall) => wall.dir === 'x'
    ? { x1: wall.at, x2: wall.at, y1: wall.from, y2: wall.to } : { x1: wall.from, x2: wall.to, y1: wall.at, y2: wall.at }
  const startDrag = (wall: Wall) => (event: PointerEvent<SVGElement>) => {
    if (event.button) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { wall, before: plan, offset: wall.at - toMetres(event)[wall.dir] }
    setActive(wall.id)
  }
  const onDrag = (event: PointerEvent) => {
    if (!drag.current) return
    const { wall, offset } = drag.current
    sketch.drag(wall.id, Math.round((toMetres(event)[wall.dir] + offset) / step) * step)
  }
  const stopDrag = () => {
    if (!drag.current) return
    const { before } = drag.current
    drag.current = null
    setActive(null)
    sketch.endDrag(before)
  }
  const onKey = (wall: Wall) => (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (!direction) return
    event.preventDefault()
    sketch.nudge(wall.id, direction * (event.shiftKey ? 0.5 : 0.1))
  }

  const nextTo = (wall: Wall): [string, Rect][] => {
    const middle = (wall.from + wall.to) / 2
    const across = wall.dir === 'x' ? 'y' : 'x'
    return Object.entries(rects).filter(([, r]) =>
      r[`${across}0`] <= middle && r[`${across}1`] > middle &&
      (Math.abs(r[`${wall.dir}0`] - wall.at) < 0.01 || Math.abs(r[`${wall.dir}1`] - wall.at) < 0.01))
  }

  const activeWall = walls.find(wall => wall.id === active)
  const tapes = activeWall
    ? nextTo(activeWall).map(([id, r]) => {
        const size = insideSize(plan, r)
        const middle = (activeWall.from + activeWall.to) / 2
        return activeWall.dir === 'x'
          ? { id, x0: r.x0, x1: r.x1, y0: middle, y1: middle, text: showLength(size.width, unit) }
          : { id, x0: middle, x1: middle, y0: r.y0, y1: r.y1, text: showLength(size.depth, unit) }
      })
    : []

  return (
    <svg
      ref={svg} className={`plan${interactive ? ' plan-live' : ''}${active ? ' plan-dragging' : ''}`}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label={label}
      onPointerMove={interactive ? onDrag : undefined}
    >
      <g>
        {Object.entries(rects).map(([id, r]) => {
          const { name, kind } = plan.rooms[id]
          const w = r.x1 - r.x0
          const h = r.y1 - r.y0
          const turn = h > w && (interactive ? w * scale < 58 : w < name.length * 0.3)
          const along = (turn ? h : w) * scale
          // On the live plan, text keeps a readable size on screen. Copies, such as the printed
          // one, scale the text with the drawing instead.
          const size = interactive
            ? Math.min(14, Math.max(11, (along - 8) / (name.length * 0.56)))
            : Math.min(0.55, (along / scale - 0.35) / (name.length * 0.56)) * scale
          const area = showArea(insideSize(plan, r).area, unit)
          const showsArea = kind !== 'stairs' && (turn ? w : h) * scale > size * (turn ? 5 : 3.2) && kind !== 'hall' && interactive && along > area.length * 7
          return (
            <g key={id} className={`room room-${kind}${selected === id ? ' room-selected' : ''}`} onClick={interactive ? () => sketch.select(selected === id ? null : id) : undefined}>
              <rect x={r.x0} y={r.y0} width={w} height={h} />
              <g transform={`translate(${(r.x0 + r.x1) / 2} ${(r.y0 + r.y1) / 2})${turn ? ' rotate(-90)' : ''}`}>
                <text className="room-name" fontSize={px(size)} y={showsArea ? px(-size * 0.62) : 0}>{name}</text>
                {showsArea && <text className="room-area" fontSize={px(13)} y={px(size * 0.75)}>{area}</text>}
              </g>
            </g>
          )
        })}
      </g>

      {rects.stairs && <Stairs r={rects.stairs} up={plan.level === 0} />}

      <g className="walls">
        {walls.map(wall => {
          const extra = wall.thickness === OUTER ? OUTER / 2 : 0
          const [a, b] = [wall.from - extra, wall.to + extra]
          return wall.dir === 'x'
            ? <line key={wall.id} className={active === wall.id ? 'wall-active' : ''} x1={wall.at} x2={wall.at} y1={a} y2={b} strokeWidth={wall.thickness} />
            : <line key={wall.id} className={active === wall.id ? 'wall-active' : ''} y1={wall.at} y2={wall.at} x1={a} x2={b} strokeWidth={wall.thickness} />
        })}
        {Object.entries(rects).filter(([id]) => plan.rooms[id].kind === 'balcony').flatMap(([id, r]) => railings(plan, r).map((rail, i) => (
          <g key={`${id}-${i}`}><line className="rail-gap" {...rail} strokeWidth={OUTER + 0.04} /><line className="rail" {...rail} strokeWidth={0.07} /></g>
        )))}
        {walls.flatMap(wall => wall.openings.map((o, i) => <OpeningMark key={`${wall.id}-${i}`} o={o} wall={wall} />))}
      </g>

      {interactive && <>
        <g className="outside-size">
          <text fontSize={px(13)} x={plan.w / 2} y={px(-22)}>{showLength(plan.w + OUTER, unit)}</text>
          <text fontSize={px(13)} transform={`translate(${px(-22)} ${plan.d / 2}) rotate(-90)`}>{showLength(plan.d + OUTER, unit)}</text>
          <text fontSize={px(13)} x={plan.w / 2} y={plan.d + px(34)}>{plan.level ? 'Upstairs, road side' : 'Road side'}</text>
        </g>
        {/* Grab areas along each wall come first, so a handle is never covered by another wall. */}
        {walls.filter(movable).map(wall => (
          <line
            key={wall.id} className={`grab handle-${wall.dir}`} {...ends(wall)} strokeWidth={Math.max(px(20), INNER)}
            onPointerDown={startDrag(wall)} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
          />
        ))}
        {/* A finger-sized area round each handle. The handles themselves are drawn last, on top. */}
        {walls.filter(movable).map(wall => {
          const middle = (wall.from + wall.to) / 2
          return (
            <circle
              key={wall.id} className={`grab handle-${wall.dir}`} r={px(17)}
              cx={wall.dir === 'x' ? wall.at : middle} cy={wall.dir === 'x' ? middle : wall.at}
              onPointerDown={startDrag(wall)} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
            />
          )
        })}
        {walls.filter(movable).map(wall => {
          const middle = (wall.from + wall.to) / 2
          const [low, high] = wallRange(plan, wall.id)
          const names = nextTo(wall).map(([id]) => plan.rooms[id].name)
          const name = wall.id === 'right' ? 'Right outside wall' : wall.id === 'front' ? 'Front outside wall' : `Wall between ${names.join(' and ')}`
          const [gw, gh] = wall.dir === 'x' ? [px(8), px(26)] : [px(26), px(8)]
          const [cx, cy] = wall.dir === 'x' ? [wall.at, middle] : [middle, wall.at]
          return (
            <g
              key={wall.id} className={`handle handle-${wall.dir}`} tabIndex={0} role="slider" aria-label={name}
              aria-orientation={wall.dir === 'x' ? 'horizontal' : 'vertical'}
              aria-valuemin={Number(low.toFixed(1))} aria-valuemax={Number(high.toFixed(1))} aria-valuenow={Number(wall.at.toFixed(1))}
              aria-valuetext={nextTo(wall).map(([id, r]) => { const s = insideSize(plan, r); return `${plan.rooms[id].name} ${showLength(wall.dir === 'x' ? s.width : s.depth, unit)}` }).join(', ')}
              onPointerDown={startDrag(wall)} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={onKey(wall)}
            >
              <rect x={cx - gw / 2} y={cy - gh / 2} width={gw} height={gh} rx={px(4)} />
            </g>
          )
        })}
        {tapes.map(({ id, ...tape }) => <Tape key={id} {...tape} size={px(14)} />)}
      </>}
    </svg>
  )
}
