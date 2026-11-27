import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mulberry32 } from '../utils/math'

const COUNT = 7000

/** 远景恒星点云：按色温着色 + 微弱闪烁 */
export default function StarPoints() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const { positions, colors, sizes, phases } = useMemo(() => {
    const rand = mulberry32(424242)
    const pos = new Float32Array(COUNT * 3)
    const col = new Float32Array(COUNT * 3)
    const size = new Float32Array(COUNT)
    const phase = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      const u = rand() * 2 - 1
      const phi = rand() * Math.PI * 2
      const r = Math.sqrt(Math.max(0, 1 - u * u))
      const R = 30000
      pos[i * 3] = Math.cos(phi) * r * R
      pos[i * 3 + 1] = u * R
      pos[i * 3 + 2] = Math.sin(phi) * r * R
      // 色温：蓝白 → 白 → 黄 → 橙红
      const t = rand()
      let c: [number, number, number]
      if (t < 0.18) c = [0.72, 0.82, 1.0]
      else if (t < 0.55) c = [1.0, 0.98, 0.94]
      else if (t < 0.82) c = [1.0, 0.9, 0.72]
      else c = [1.0, 0.74, 0.55]
      const bright = 0.55 + rand() * 0.45
      col[i * 3] = c[0] * bright
      col[i * 3 + 1] = c[1] * bright
      col[i * 3 + 2] = c[2] * bright
      size[i] = 0.8 + Math.pow(rand(), 3) * 3.4
      phase[i] = rand() * Math.PI * 2
    }
    return { positions: pos, colors: col, sizes: size, phases: phase }
  }, [])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          varying vec3 vColor;
          uniform float uTime;
          void main() {
            vColor = color;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float twinkle = 0.82 + 0.18 * sin(uTime * 1.6 + aPhase);
            gl_PointSize = aSize * twinkle;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          void main() {
            vec2 p = gl_PointCoord - 0.5;
            float d = length(p);
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(vColor, a * 0.95);
          }
        `,
        vertexColors: true,
      }),
    [],
  )

  useFrame((state) => {
    if (matRef.current) matRef.current.uniforms.uTime.value = state.clock.elapsedTime
  })

  return (
    <points frustumCulled={false} renderOrder={-900}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        <bufferAttribute attach="attributes-aSize" args={[sizes, 1]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
      </bufferGeometry>
      <primitive object={material} ref={matRef} attach="material" />
    </points>
  )
}
