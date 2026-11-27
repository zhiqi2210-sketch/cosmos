import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'

/**
 * 选中天体的速度 / 加速度 / 引力矢量
 * 长度采用对数缩放，仅用于定性观察方向与相对大小。
 */
export default function Vectors() {
  const bodies = useStore((s) => s.bodies)
  const selectedId = useStore((s) => s.selectedId)
  const show = useStore((s) => s.showVectors)

  const arrows = useMemo(() => {
    const make = (color: number) =>
      new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, color, 0.35, 0.18)
    return {
      vel: make(0x35e0d0),
      acc: make(0xffb454),
      grav: make(0xb58cff),
    }
  }, [])

  useEffect(
    () => () => {
      for (const a of Object.values(arrows)) {
        a.line?.geometry.dispose()
        ;(a.line?.material as THREE.Material | undefined)?.dispose()
        a.cone?.geometry.dispose()
        ;(a.cone?.material as THREE.Material | undefined)?.dispose()
      }
    },
    [arrows],
  )

  useFrame(() => {
    const body = bodies.find((b) => b.id === selectedId)
    if (!show || !body) {
      arrows.vel.visible = false
      arrows.acc.visible = false
      arrows.grav.visible = false
      return
    }
    const M = 34 / 1.495978707e11
    const px = body.position.x * M
    const py = body.position.y * M
    const pz = body.position.z * M

    const v = body.velocity
    const vmag = Math.hypot(v.x, v.y, v.z)
    const vlen = Math.min(16, Math.max(0.6, 1.0 + Math.log10(Math.max(vmag, 1)) * 0.95))
    arrows.vel.position.set(px, py, pz)
    if (vmag > 1e-9) arrows.vel.setDirection(new THREE.Vector3(v.x, v.y, v.z).normalize())
    arrows.vel.setLength(vlen, Math.min(0.5, vlen * 0.18), Math.min(0.28, vlen * 0.1))
    arrows.vel.visible = true

    const a = body.acceleration
    const amag = Math.hypot(a.x, a.y, a.z)
    const alen = Math.min(12, Math.max(0.5, 0.8 + Math.log10(Math.max(amag, 1e-9)) * 0.55))
    arrows.acc.position.set(px, py, pz)
    if (amag > 1e-15) arrows.acc.setDirection(new THREE.Vector3(a.x, a.y, a.z).normalize())
    arrows.acc.setLength(alen, Math.min(0.4, alen * 0.2), Math.min(0.22, alen * 0.1))
    arrows.acc.visible = true

    // 引力合力 = m·a
    const gmag = amag * body.mass
    const glen = Math.min(12, Math.max(0.5, 0.8 + Math.log10(Math.max(gmag, 1e-9)) * 0.28))
    arrows.grav.position.set(px, py, pz)
    if (amag > 1e-15) arrows.grav.setDirection(new THREE.Vector3(a.x, a.y, a.z).normalize())
    arrows.grav.setLength(glen, Math.min(0.4, glen * 0.2), Math.min(0.22, glen * 0.1))
    arrows.grav.visible = true
  })

  if (!show) return null
  return (
    <>
      <primitive object={arrows.vel} />
      <primitive object={arrows.acc} />
      <primitive object={arrows.grav} />
    </>
  )
}
