import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Body } from '../types'
import { controller } from '../store/controller'
import { useStore } from '../store/useStore'

const MAX_POINTS = 640

function TrailLine({ body }: { body: Body }) {
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const attr = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3)
    attr.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', attr)
    g.setDrawRange(0, 0)
    const m = new THREE.LineBasicMaterial({
      color: body.color,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const obj = new THREE.Line(g, m)
    obj.frustumCulled = false
    return obj
  }, [body.color])

  useEffect(
    () => () => {
      line.geometry.dispose()
      ;(line.material as THREE.Material).dispose()
    },
    [line],
  )

  useFrame(() => {
    const arr = controller.trails.get(body.id)
    const geom = line.geometry as THREE.BufferGeometry
    const attr = geom.getAttribute('position') as THREE.BufferAttribute
    const typed = attr.array as Float32Array
    if (!arr || arr.length < 6) {
      if (geom.drawRange.count !== 0) geom.setDrawRange(0, 0)
      return
    }
    const count = Math.min(arr.length, MAX_POINTS * 3)
    const start = arr.length - count
    for (let i = 0; i < count; i++) typed[i] = arr[start + i]
    attr.needsUpdate = true
    geom.setDrawRange(0, count / 3)
    geom.computeBoundingSphere()
  })

  return <primitive object={line} />
}

export default function Trails() {
  const bodies = useStore((s) => s.bodies)
  const show = useStore((s) => s.showTrails)
  const selectedId = useStore((s) => s.selectedId)
  if (!show) return null
  // 天体较多时只为「非小行星」绘制尾迹：64 条小行星尾迹会淹没主轨道
  const sparse = bodies.length > 40
  return (
    <>
      {bodies
        .filter((b) => !sparse || b.type !== 'asteroid' || b.id === selectedId)
        .map((b) => (
          <TrailLine key={b.id} body={b} />
        ))}
    </>
  )
}
