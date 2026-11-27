import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { MutableRefObject } from 'react'

export interface LensingState {
  dir: THREE.Vector3
  /** α ≈ 2 r_s / (D·sinθ)，单位：弧度 */
  strength: number
}

interface Props {
  lensingRef?: MutableRefObject<LensingState | null>
  nebula?: number
}

/**
 * 程序化深空背景：
 *  - 多层 fbm 星云 + 银道面亮带与尘埃带
 *  - 高频星点噪声（远景星尘）
 *  - 可选引力透镜：按弱场近似 α ≈ 2r_s/(D·sinθ) 偏折视线方向
 *
 * 说明：引力透镜为"弱场近似"的视觉呈现，不是广义相对论光线追踪。
 */
export default function SkyDome({ lensingRef, nebula = 1 }: Props) {
  const { camera } = useThree()
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uBHDir: { value: new THREE.Vector3(0, 1, 0) },
          uBHStrength: { value: 0 },
          uNebula: { value: nebula },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform float uTime;
          uniform vec3 uBHDir;
          uniform float uBHStrength;
          uniform float uNebula;
          varying vec3 vDir;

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
            for (int i = 0; i < 5; i++) {
              v += a * noise(p);
              p = p * 2.03 + vec3(11.3, 7.7, 5.1);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec3 d = normalize(vDir);

            // ---- 引力透镜（弱场近似）----
            if (uBHStrength > 0.0001) {
              float cosT = clamp(dot(d, normalize(uBHDir)), -1.0, 1.0);
              float theta = acos(cosT);
              float bend = uBHStrength / max(sin(theta), 0.075);
              bend = min(bend, 0.85);
              vec3 axis = cross(d, normalize(uBHDir));
              float s = length(axis);
              if (s > 1e-5) {
                axis /= s;
                float c = cos(bend);
                float sn = sin(bend);
                vec3 kxv = cross(axis, d);
                d = d * c + kxv * sn + axis * dot(axis, d) * (1.0 - c);
              }
            }

            // ---- 银道面 ----
            vec3 bandNormal = normalize(vec3(0.32, 0.88, -0.34));
            float band = 1.0 - abs(dot(d, bandNormal));
            float bandMask = smoothstep(0.72, 1.0, band);

            // ---- 星云 ----
            float n1 = fbm(d * 2.1 + vec3(0.0, uTime * 0.004, 0.0));
            float n2 = fbm(d * 4.7 + vec3(5.0, 2.0, 1.0));
            float n3 = fbm(d * 9.0 + vec3(2.0, 8.0, 4.0));
            float neb = smoothstep(0.35, 0.95, n1 * 0.65 + n2 * 0.35);

            vec3 deep = vec3(0.012, 0.018, 0.045);
            vec3 blue = vec3(0.055, 0.11, 0.26);
            vec3 violet = vec3(0.20, 0.10, 0.34);
            vec3 teal = vec3(0.03, 0.22, 0.26);

            vec3 col = deep * 0.55;
            col += blue * neb * 0.42;
            col = mix(col, violet, smoothstep(0.48, 0.92, n2) * 0.30 * neb);
            col = mix(col, teal, smoothstep(0.58, 0.95, n3) * 0.18 * neb);

            // 银河带：暖白核 + 尘埃暗带
            float mw = bandMask * (0.30 + 0.70 * fbm(d * 6.5 + 3.0));
            vec3 mwCol = vec3(0.58, 0.62, 0.80);
            col += mwCol * mw * 0.10;
            float dust = smoothstep(0.48, 0.82, fbm(d * 11.0 + 9.0)) * bandMask;
            col *= 1.0 - dust * 0.62;

            // ---- 远景星尘 ----
            float starField = smoothstep(0.9975, 1.0, noise(d * 420.0));
            float starField2 = smoothstep(0.9992, 1.0, noise(d * 780.0 + 5.0));
            col += vec3(0.9, 0.95, 1.0) * starField * 0.55;
            col += vec3(1.0, 0.92, 0.8) * starField2 * 0.9;

            col *= uNebula;
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    [nebula],
  )

  useFrame((_, delta) => {
    const m = matRef.current
    if (!m) return
    m.uniforms.uTime.value += delta
    const lens = lensingRef?.current
    if (lens) {
      m.uniforms.uBHDir.value.copy(lens.dir)
      m.uniforms.uBHStrength.value = lens.strength
    } else {
      m.uniforms.uBHStrength.value = 0
    }
  })

  return (
    <mesh frustumCulled={false} renderOrder={-1000}>
      <sphereGeometry args={[40000, 48, 32]} />
      <primitive object={material} ref={matRef} attach="material" />
    </mesh>
  )
}
