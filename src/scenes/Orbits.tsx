import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { useStore } from '../store/useStore'
import { findPrimary, solveOsculatingOrbit } from '../physics/orbit'
import type { OrbitSolution } from '../physics/orbit'

interface OrbitEntry {
  id: string
  color: string
  orbit: OrbitSolution
  selected: boolean
}

/**
 * 密切轨道（osculating orbit）：由当前位置/速度实时解出的瞬时开普勒轨道。
 * 以系统中最重的天体为参考中心，虚线绘制。
 */
export default function Orbits() {
  const bodies = useStore((s) => s.bodies)
  const show = useStore((s) => s.showOrbits)
  const selectedId = useStore((s) => s.selectedId)
  const [, setTick] = useState(0)
  const timer = useRef(0)

  useFrame((_, delta) => {
    timer.current += delta
    if (timer.current > 0.6) {
      timer.current = 0
      setTick((t) => t + 1)
    }
  })

  if (!show) return null

  const entries: OrbitEntry[] = []
  for (const b of bodies) {
    if (b.type === 'asteroid') continue
    const primary = findPrimary(b, bodies)
    if (!primary) continue
    const orbit = solveOsculatingOrbit(b, primary)
    if (!orbit || orbit.points.length < 8) continue
    entries.push({
      id: b.id,
      color: b.color,
      orbit,
      selected: b.id === selectedId,
    })
  }

  return (
    <>
      {entries.map((e) => (
        <Line
          key={e.id}
          points={e.orbit.points}
          color={e.color}
          dashed
          dashScale={28}
          dashSize={1.6}
          gapSize={2.4}
          lineWidth={e.selected ? 1.6 : 1}
          transparent
          opacity={e.selected ? 0.55 : 0.22}
          depthWrite={false}
        />
      ))}
    </>
  )
}
