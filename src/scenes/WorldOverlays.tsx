import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { M_TO_SCENE } from '../physics/constants'

/** 世界坐标网格（XZ 平面），随场景尺度显示 */
export function WorldGrid() {
  const showGrid = useStore((s) => s.showGrid)
  if (!showGrid) return null
  return (
    <group>
      <gridHelper args={[600, 60, '#16324a', '#0d1a2b']} position={[0, 0, 0]} />
      <gridHelper args={[6000, 30, '#122238', '#0a1421']} position={[0, -0.01, 0]} />
    </group>
  )
}

/** 系统质心标记：质量加权平均位置 */
export function BarycenterMarker() {
  const show = useStore((s) => s.showBarycenter)
  const group = useRef<THREE.Group>(null)
  const sphere = useRef<THREE.Mesh>(null)

  useFrame(({ clock }) => {
    if (!group.current) return
    const bodies = useStore.getState().bodies
    let M = 0
    let x = 0
    let y = 0
    let z = 0
    for (const b of bodies) {
      M += b.mass
      x += b.position.x * b.mass
      y += b.position.y * b.mass
      z += b.position.z * b.mass
    }
    if (M <= 0) return
    group.current.position.set((x / M) * M_TO_SCENE, (y / M) * M_TO_SCENE, (z / M) * M_TO_SCENE)
    if (sphere.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 2) * 0.08
      sphere.current.scale.setScalar(s)
    }
  })

  if (!show) return null
  return (
    <group ref={group}>
      <mesh ref={sphere}>
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshBasicMaterial color="#ffe9a8" toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.5, 0.62, 32]} />
        <meshBasicMaterial color="#ffd479" transparent opacity={0.55} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * 截图桥：监听 store 的 captureRequest，把 WebGL 画布导出为 PNG。
 * 需要在 Canvas 上开启 preserveDrawingBuffer，否则 toDataURL 可能得到空白图。
 */
export function ScreenshotBridge() {
  const { gl } = useThree()
  const token = useStore((s) => s.captureRequest)
  const last = useRef(0)

  useEffect(() => {
    if (!token || token === last.current) return
    last.current = token
    try {
      const url = gl.domElement.toDataURL('image/png')
      const a = document.createElement('a')
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      a.href = url
      a.download = `cosmos-${stamp}.png`
      a.click()
      useStore.getState().pushToast('画面已导出', 'PNG 已保存到下载目录', 'success')
    } catch (e) {
      useStore.getState().pushToast('截图失败', e instanceof Error ? e.message : '未知错误', 'danger')
    }
  }, [token, gl])

  return null
}

/** 质量加权质心位置（供 UI 显示） */
export function useBarycenter() {
  const bodies = useStore((s) => s.bodies)
  return useMemo(() => {
    let M = 0
    let x = 0
    let y = 0
    let z = 0
    for (const b of bodies) {
      M += b.mass
      x += b.position.x * b.mass
      y += b.position.y * b.mass
      z += b.position.z * b.mass
    }
    if (M <= 0) return { x: 0, y: 0, z: 0 }
    return { x: x / M, y: y / M, z: z / M }
  }, [bodies])
}
