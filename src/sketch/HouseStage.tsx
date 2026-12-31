import { useEffect, useRef, useState } from 'react'
import { PlanView } from './PlanView'
import type { Scene } from './scene'
import { useSketch } from './store'

const LEAST_WORK = 2.6 // seconds of building before the house appears, so it never just flashes past

// The visitor's house on an empty page. While the assistant works it is a building site.
// `standing` is the last house the visitor has watched go up.
export function HouseStage({ working, standing, rebuild, onBuilt }: { working: boolean; standing: number; rebuild: number; onBuilt: () => void }) {
  const { plan, plot, built } = useSketch()
  const host = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<Scene | null>(null)
  const [no3d, setNo3d] = useState(false)
  const done = useRef(onBuilt)
  done.current = onBuilt
  const seen = useRef(standing)
  const redone = useRef(rebuild)
  const onSite = useRef(false)

  useEffect(() => {
    let gone = false
    let made: Scene | null = null
    import('./scene').then(({ createScene }) => {
      if (gone || !host.current) return
      made = createScene(host.current, () => {}, true)
      made.setHeight(1.6)
      setScene(made)
    }).catch(() => setNo3d(true))
    return () => { gone = true; made?.dispose(); setScene(null) }
  }, [])

  useEffect(() => scene?.show(plan, plot, null), [scene, plan, plot])

  useEffect(() => {
    if (!scene || !working) return
    onSite.current = true
    scene.construct()
  }, [scene, working])

  // A new house, or the finished brief: build it in front of the visitor.
  useEffect(() => {
    if (no3d && built !== standing) { done.current(); return }
    if (!scene) return
    const isNew = built !== seen.current
    const again = rebuild !== redone.current
    seen.current = built
    redone.current = rebuild
    if (!isNew && !again) return
    if (!onSite.current) scene.construct()
    scene.reveal(LEAST_WORK, () => { onSite.current = false; done.current() })
  }, [scene, no3d, built, rebuild])

  return (
    <div className="stage-house">
      <div className="stage-canvas" ref={host} role="img" aria-label={working ? 'A crane building a house' : '3D view of your house'} />
      {no3d && <PlanView plan={plan} unit="m" label="Floor plan of your house" />}
    </div>
  )
}
