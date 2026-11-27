import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { M_TO_SCENE, schwarzschildRadius } from '../physics/constants'
import type { Body } from '../types'

function noiseGLSL() {
  return `
    float hash(vec3 p){
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }
    float noise(vec3 x){
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0.0,0.0,0.0)), hash(i + vec3(1.0,0.0,0.0)), f.x),
            mix(hash(i + vec3(0.0,1.0,0.0)), hash(i + vec3(1.0,1.0,0.0)), f.x), f.y),
        mix(mix(hash(i + vec3(0.0,0.0,1.0)), hash(i + vec3(1.0,0.0,1.0)), f.x),
            mix(hash(i + vec3(0.0,1.0,1.0)), hash(i + vec3(1.0,1.0,1.0)), f.x), f.y),
        f.z);
    }
    float fbm(vec3 p){
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.1 + vec3(3.1, 7.7, 1.3);
        a *= 0.5;
      }
      return v;
    }
  `
}

/** 吸积盘：径向温度梯度 + 差异旋转噪声（视觉模型，非辐射转移计算） */
export default function AccretionDisk({ bh }: { bh: Body }) {
  const rs = Math.max(0.4, schwarzschildRadius(bh.mass) * M_TO_SCENE)
  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: rs * 2.6 },
        uOuter: { value: rs * 15 },
      },
      vertexShader: `
        varying vec2 vXY;
        void main() {
          vXY = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        uniform float uInner;
        uniform float uOuter;
        varying vec2 vXY;
        ${noiseGLSL()}
        void main() {
          float r = length(vXY);
          float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
          float ang = atan(vXY.y, vXY.x);
          float speed = 0.9 / (0.15 + t * 1.4);
          float a2 = ang + uTime * speed;

          float n = fbm(vec3(cos(a2) * 2.4, sin(a2) * 2.4, t * 5.0));
          float n2 = fbm(vec3(cos(a2) * 6.0 + 11.0, sin(a2) * 6.0, t * 12.0));
          float fine = noise(vec3(cos(a2 * 3.0) * 11.0, sin(a2 * 3.0) * 11.0, t * 26.0));

          vec3 hot = vec3(1.0, 0.93, 0.80);
          vec3 warm = vec3(1.0, 0.58, 0.20);
          vec3 cool = vec3(0.55, 0.14, 0.07);
          vec3 col = mix(hot, warm, smoothstep(0.0, 0.35, t));
          col = mix(col, cool, smoothstep(0.35, 1.0, t));

          float innerBoost = smoothstep(0.34, 0.03, t) * 0.68;
          float brightness = (0.26 + 0.36 * n + 0.26 * fine + innerBoost) * (0.75 + 0.25 * n2);
          brightness = min(brightness, 1.35);

          float alpha = brightness * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.45, 1.0, t));
          alpha *= 1.05;
          gl_FragColor = vec4(col * brightness * 1.35, clamp(alpha, 0.0, 0.92));
        }
      `,
    })
  }, [rs])

  useFrame((_, delta) => {
    mat.uniforms.uTime.value += Math.min(delta, 0.05)
  })

  return (
    <mesh rotation={[-Math.PI / 2 + 0.26, 0, 0.32]} renderOrder={2}>
      <ringGeometry args={[rs * 2.6, rs * 15, 220, 12]} />
      <primitive object={mat} attach="material" />
    </mesh>
  )
}

/** 引力透镜参数：α ≈ 2r_s/(D·sinθ) 的弱场近似 */
export function useLensing(lensingRef: React.MutableRefObject<{ dir: THREE.Vector3; strength: number } | null>) {
  const { camera } = useThree()
  const tmp = useRef(new THREE.Vector3())
  useFrame(() => {
    const bodies = useStore.getState().bodies
    const bh = bodies.find((b) => b.type === 'blackhole')
    const ref = lensingRef.current
    if (!bh || !ref) {
      if (lensingRef.current) lensingRef.current.strength = 0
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
    ref.strength = (2 * rs) / D
  })
}
