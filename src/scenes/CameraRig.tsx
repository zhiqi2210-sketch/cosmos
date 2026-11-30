import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { M_TO_SCENE, visualRadius } from '../physics/constants'
import type { Body } from '../types'
import { devFlags } from '../utils/devFlags'

const toScene = (b: Body, out: THREE.Vector3) =>
  out.set(b.position.x * M_TO_SCENE, b.position.y * M_TO_SCENE, b.position.z * M_TO_SCENE)

export default function CameraRig() {
  const controls = useRef<any>(null)
  const { camera } = useThree()
  const bodies = useStore((s) => s.bodies)
  const bodiesVersion = useStore((s) => s.bodiesVersion)
  const focusedId = useStore((s) => s.focusedId)
  const fitRequest = useStore((s) => s.fitRequest)
  const viewMode = useStore((s) => s.viewMode)
  const savedPerspective = useRef<THREE.Vector3 | null>(null)

  const prevFocus = useRef(new THREE.Vector3())
  const hasPrev = useRef(false)
  const transition = useRef<{
    t: number
    targetFrom: THREE.Vector3
    camFrom: THREE.Vector3
    dist: number
    dir: THREE.Vector3
  } | null>(null)
  const tmp = useRef(new THREE.Vector3())
  const tmp2 = useRef(new THREE.Vector3())

  // 聚焦切换
  useEffect(() => {
    const body = bodies.find((b) => b.id === focusedId)
    if (!body) {
      hasPrev.current = false
      transition.current = null
      return
    }
    const p = toScene(body, new THREE.Vector3())
    const vr = visualRadius(body.radius)
    const dist = Math.max(vr * 9, 2.2)
    const dir = camera.position.clone().sub(controls.current?.target ?? new THREE.Vector3())
    if (dir.lengthSq() < 1e-6) dir.set(0.6, 0.45, 1)
    dir.normalize()
    if (devFlags.instantFocus && controls.current) {
      controls.current.target.copy(p)
      camera.position.copy(p.clone().add(dir.multiplyScalar(dist)))
      controls.current.update()
      devFlags.instantFocus = false
      return
    }
    transition.current = {
      t: 0,
      targetFrom: controls.current ? controls.current.target.clone() : new THREE.Vector3(),
      camFrom: camera.position.clone(),
      dist,
      dir,
    }
    hasPrev.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedId, bodiesVersion])

  // 适配视图
  useEffect(() => {
    if (!fitRequest || !controls.current) return
    let maxR = 0
    for (const b of bodies) {
      const r = Math.hypot(b.position.x, b.position.y, b.position.z) * M_TO_SCENE
      if (r > maxR) maxR = r
    }
    const dist =
      fitRequest.distance ??
      Math.min(3600, Math.max(24, maxR * 2.1))
    const dir = camera.position.clone().sub(controls.current.target)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.5, 1)
    dir.normalize()
    controls.current.target.set(0, 0, 0)
    camera.position.copy(dir.multiplyScalar(dist))
    controls.current.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitRequest])

  // 透视 / 俯视切换
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const dist = Math.max(8, camera.position.distanceTo(c.target))
    if (viewMode === 'top') {
      savedPerspective.current = camera.position.clone()
      camera.position.copy(c.target).add(new THREE.Vector3(0.0001, dist, 0.0001))
      c.update()
    } else if (savedPerspective.current) {
      camera.position.copy(savedPerspective.current)
      savedPerspective.current = null
      c.update()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode])

  useFrame((_, delta) => {
    const c = controls.current
    if (!c) return
    const dt = Math.min(delta, 0.1)
    const tr = transition.current
    const body = bodies.find((b) => b.id === focusedId)

    if (tr && body) {
      tr.t = Math.min(1, tr.t + dt / 0.85)
      const k = 1 - Math.pow(1 - tr.t, 3)
      const now = toScene(body, tmp.current)
      const camTo = tmp2.current.copy(tr.dir).multiplyScalar(tr.dist).add(now)
      camera.position.lerpVectors(tr.camFrom, camTo, k)
      c.target.lerpVectors(tr.targetFrom, now, k)
      if (tr.t >= 1) {
        transition.current = null
        prevFocus.current.copy(now)
        hasPrev.current = true
      }
    } else if (body) {
      const now = toScene(body, tmp.current)
      if (!hasPrev.current) {
        prevFocus.current.copy(now)
        hasPrev.current = true
      }
      const d = tmp2.current.copy(now).sub(prevFocus.current)
      c.target.add(d)
      camera.position.add(d)
      prevFocus.current.copy(now)
    }
    c.update()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.9}
      panSpeed={0.7}
      minDistance={0.6}
      maxDistance={60000}
      enablePan
    />
  )
}
