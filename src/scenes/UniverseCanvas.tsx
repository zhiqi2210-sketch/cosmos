import { Suspense, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import * as THREE from 'three'
import SkyDome, { type LensingState } from './SkyDome'
import StarPoints from './StarPoints'
import BodyMesh from './BodyMesh'
import Trails from './Trails'
import Orbits from './Orbits'
import Vectors from './Vectors'
import CameraRig from './CameraRig'
import { StarLights } from './SimulationDriver'
import AccretionDisk from './AccretionDisk'
import { WorldGrid, BarycenterMarker, ScreenshotBridge } from './WorldOverlays'
import { useStore } from '../store/useStore'
import { M_TO_SCENE, schwarzschildRadius } from '../physics/constants'
import type { Body } from '../types'

function SkySystem() {
  const lensingRef = useRef<LensingState>({
    dir: new THREE.Vector3(0, 1, 0),
    strength: 0,
  })
  const { camera } = useThree()
  const tmp = useRef(new THREE.Vector3())

  useFrame(() => {
    const bodies = useStore.getState().bodies
    const bh = bodies.find((b) => b.type === 'blackhole')
    const ref = lensingRef.current
    if (!bh) {
      ref.strength = 0
      return
    }
    const rs = Math.max(0.4, schwarzschildRadius(bh.mass) * M_TO_SCENE)
    tmp.current.set(
      bh.position.x * M_TO_SCENE,
      bh.position.y * M_TO_SCENE,
      bh.position.z * M_TO_SCENE,
    )
    const D = Math.max(0.001, camera.position.distanceTo(tmp.current))
    ref.dir.copy(tmp.current).sub(camera.position).normalize()
    ref.strength = Math.min(0.9, (2 * rs) / D)
  })

  return <SkyDome lensingRef={lensingRef} />
}

function Bodies() {
  const bodies = useStore((s) => s.bodies)
  return (
    <>
      {bodies.map((b) => (
        <BodyMesh key={b.id} body={b} />
      ))}
    </>
  )
}

function BlackHoleExtras() {
  const bodies = useStore((s) => s.bodies)
  const bh = bodies.find((b) => b.type === 'blackhole')
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!group.current || !bh) return
    group.current.position.set(
      bh.position.x * M_TO_SCENE,
      bh.position.y * M_TO_SCENE,
      bh.position.z * M_TO_SCENE,
    )
  })
  if (!bh) return null
  const rs = Math.max(0.4, schwarzschildRadius(bh.mass) * M_TO_SCENE)
  return (
    <group ref={group}>
      <AccretionDisk bh={bh} />
      {/* 光子环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[rs * 1.5, Math.max(0.012, rs * 0.022), 12, 160]} />
        <meshBasicMaterial color="#fff0cf" toneMapped={false} transparent opacity={0.95} />
      </mesh>
    </group>
  )
}

function Effects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom luminanceThreshold={0.86} luminanceSmoothing={0.3} intensity={1.1} mipmapBlur />
      <Vignette eskil={false} offset={0.14} darkness={0.95} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.07} />
    </EffectComposer>
  )
}

export default function UniverseCanvas() {
  const mode = useStore((s) => s.mode)
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 92, 232], fov: 50, near: 0.05, far: 90000 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
        stencil: false,
        preserveDrawingBuffer: true,
      }}
      onCreated={({ gl }) => gl.setClearColor('#04060d', 1)}
      style={{ position: 'absolute', inset: 0 }}
    >
      <color attach="background" args={['#04060d']} />
      <SkySystem />
      <StarPoints />
      <ambientLight intensity={0.1} />
      <hemisphereLight args={['#2a3a66', '#05060c', 0.35]} />
      <StarLights />
      <Suspense fallback={null}>
        <Bodies />
        {mode === 'blackhole' && <BlackHoleExtras />}
        <Trails />
        <Orbits />
        <Vectors />
        <WorldGrid />
        <BarycenterMarker />
        <CameraRig />
        <ScreenshotBridge />
      </Suspense>
      <Effects />
    </Canvas>
  )
}
