import { useEffect, useRef, useState } from 'react'
import type { Plan, PlotId } from './plan'
import { sketch } from './store'
import type { Scene } from './scene'

type Props = {
  plan: Plan; plot: PlotId; selected: string | null
  play?: number // draws the plan, then raises it, on load and whenever this number changes
  show?: boolean // only for looking at: no plot, no room picking, no wall slider
}

export function HouseView({ plan, plot, selected, play, show = false }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene | null>(null)
  const latest = useRef({ plan, plot, selected })
  latest.current = { plan, plot, selected }
  const [height, setHeight] = useState(1.6)
  const [problem, setProblem] = useState(false)

  // The 3D code is large, so it loads after the plan is on screen.
  useEffect(() => {
    let gone = false
    import('./scene').then(({ createScene }) => {
      if (gone || !host.current) return
      const now = latest.current
      scene.current = createScene(host.current, id => { if (!show) sketch.select(id) }, show)
      scene.current.show(now.plan, now.plot, now.selected)
      if (play === undefined) return scene.current.raise(1.6)
      scene.current.setHeight(1.6)
      scene.current.play()
    }).catch(() => setProblem(true))
    return () => { gone = true; scene.current?.dispose(); scene.current = null }
  }, [])

  useEffect(() => scene.current?.show(plan, plot, selected), [plan, plot, selected])

  const played = useRef(play)
  useEffect(() => {
    if (played.current !== play) scene.current?.play()
    played.current = play
  }, [play])

  return (
    <div className="house">
      <div className="house-canvas" ref={host} role="img" aria-label="3D view of the sketch. The floor plan shows the same rooms and sizes." />
      {problem && <p className="house-problem">3D isn’t available in this browser. The floor plan still works.</p>}
      {play === undefined && <label className="raise">
        <span>Wall height</span>
        <input type="range" min={0.2} max={3} step={0.1} value={height} aria-valuetext={`${height.toFixed(1)} metres`} onChange={event => { const value = Number(event.target.value); setHeight(value); scene.current?.setHeight(value) }} />
        <output>{height.toFixed(1)} m</output>
      </label>}
    </div>
  )
}
