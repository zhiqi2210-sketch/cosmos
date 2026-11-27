import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'
import { M_TO_SCENE } from '../physics/constants'

const LIGHT_COUNT = 4

/** 固定 4 盏点光源，每帧移动到最亮的几颗恒星位置，避免频繁增删光源导致着色器重编译 */
export function StarLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([])
  const tmp = useRef(new THREE.Vector3())

  useFrame(() => {
    const bodies = useStore.getState().bodies
    let idx = 0
    for (const b of bodies) {
      if (b.type !== 'star' || idx >= LIGHT_COUNT) continue
      const light = refs.current[idx]
      if (light) {
        tmp.current.set(b.position.x * M_TO_SCENE, b.position.y * M_TO_SCENE, b.position.z * M_TO_SCENE)
        light.position.copy(tmp.current)
        light.intensity = 2.6 * Math.max(0.35, Math.min(2, b.luminosity || 1))
        light.color.set(b.color)
      }
      idx++
    }
    for (let i = idx; i < LIGHT_COUNT; i++) {
      const light = refs.current[i]
      if (light) {
        light.intensity = 0
        light.position.set(0, -1e6, 0)
      }
    }
  })

  return (
    <>
      {Array.from({ length: LIGHT_COUNT }).map((_, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          intensity={0}
          decay={0}
          distance={0}
        />
      ))}
    </>
  )
}
