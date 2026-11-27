import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { Body } from '../types'
import { M_TO_SCENE, visualRadius, schwarzschildRadius } from '../physics/constants'
import { getBodyTexture, getGlowTexture, getRingMaterial, styleFor } from './textures'
import { useStore } from '../store/useStore'

interface Props {
  body: Body
}

function Atmosphere({ color, radius }: { color: string; radius: number }) {
  const mat = useMemo(() => {
    const c = new THREE.Color(color)
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: { uColor: { value: new THREE.Vector3(c.r, c.g, c.b) } },
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float fres = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 2.6);
          gl_FragColor = vec4(uColor * 1.6, fres * 0.65);
        }
      `,
    })
  }, [color])

  useEffect(() => () => mat.dispose(), [mat])

  return (
    <mesh scale={radius * 1.06}>
      <sphereGeometry args={[1, 40, 24]} />
      <primitive object={mat} attach="material" />
    </mesh>
  )
}

function Rings({ color, scale }: { color: string; scale: number }) {
  const mat = useMemo(() => getRingMaterial(color), [color])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0.18]} scale={scale}>
      <ringGeometry args={[1.35, 2.35, 160, 1]} />
      <primitive object={mat} attach="material" />
    </mesh>
  )
}

function BlackHoleVisual({ radius }: { radius: number }) {
  const billboard = useRef<THREE.Group>(null)
  const { camera } = useThree()
  useFrame(() => {
    // 光子环始终面向相机（引力透镜形成的像在像平面上近似为圆）
    if (billboard.current) billboard.current.quaternion.copy(camera.quaternion)
  })
  return (
    <group>
      {/* 事件视界：纯黑球体，不接收光照 */}
      <mesh renderOrder={3}>
        <sphereGeometry args={[radius, 48, 32]} />
        <meshBasicMaterial color="#000000" toneMapped={false} />
      </mesh>

      {/* 光子环（像平面内，始终朝向相机） */}
      <group ref={billboard}>
        <mesh renderOrder={4}>
          <ringGeometry args={[radius * 1.02, radius * 1.1, 128]} />
          <meshBasicMaterial
            color="#fff0d2"
            toneMapped={false}
            transparent
            opacity={0.95}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh renderOrder={4}>
          <ringGeometry args={[radius * 1.1, radius * 1.28, 128]} />
          <meshBasicMaterial
            color="#ffb066"
            toneMapped={false}
            transparent
            opacity={0.28}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      <sprite scale={[radius * 5.5, radius * 5.5, 1]} renderOrder={2}>
        <spriteMaterial
          map={getGlowTexture()}
          color="#ff9a3c"
          transparent
          opacity={0.18}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </group>
  )
}

function SelectionRing({ radius }: { radius: number }) {
  const ref = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const { camera } = useThree()
  useFrame(({ clock }) => {
    if (ref.current) ref.current.quaternion.copy(camera.quaternion)
    if (ring.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 2.2) * 0.04
      ring.current.scale.setScalar(pulse)
    }
  })
  return (
    <group ref={ref}>
      <mesh ref={ring} renderOrder={5}>
        <ringGeometry args={[radius * 1.42, radius * 1.46, 96]} />
        <meshBasicMaterial
          color="#5ef0e0"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={5}>
        <ringGeometry args={[radius * 1.5, radius * 1.9, 96]} />
        <meshBasicMaterial
          color="#5ef0e0"
          transparent
          opacity={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

export default function BodyMesh({ body }: Props) {
  const group = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const selectedId = useStore((s) => s.selectedId)
  const showLabels = useStore((s) => s.showLabels)
  const vr =
    body.type === 'blackhole'
      ? Math.max(0.4, schwarzschildRadius(body.mass) * M_TO_SCENE)
      : visualRadius(body.radius) * (body.type === 'star' ? 2.4 : 1)
  const style = styleFor(body)
  const isSelected = selectedId === body.id
  const isStar = body.type === 'star'
  const isBH = body.type === 'blackhole'

  const texture = useMemo(() => getBodyTexture(body), [body])
  const spin = 0.02 + 0.35 / (1 + body.radius / 1e7)

  useFrame((_, delta) => {
    if (!group.current) return
    const p = body.position
    group.current.position.set(p.x * M_TO_SCENE, p.y * M_TO_SCENE, p.z * M_TO_SCENE)
    if (mesh.current) mesh.current.rotation.y += delta * spin
  })

  useEffect(() => () => {
    // 纹理由全局缓存管理，卸载时不销毁
  }, [])

  return (
    <group ref={group}>
      {isBH ? (
        <BlackHoleVisual radius={vr} />
      ) : (
        <>
          <mesh
            ref={mesh}
            castShadow={false}
            receiveShadow={false}
            onClick={(e) => {
              e.stopPropagation()
              useStore.getState().selectBody(body.id)
            }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              useStore.getState().focusBody(body.id)
            }}
          >
            <sphereGeometry args={[vr, 56, 36]} />
            {isStar ? (
              <meshBasicMaterial map={texture} toneMapped={false} />
            ) : (
              <meshStandardMaterial
                map={texture}
                roughness={0.94}
                metalness={0.02}
                color="#ffffff"
              />
            )}
          </mesh>

          {style === 'earth' && <Atmosphere color={body.color} radius={vr} />}

          {body.radius > 5e7 && !isStar && <Rings color={body.color} scale={vr} />}

          {isStar && (
            <>
              <sprite scale={[vr * 6.5, vr * 6.5, 1]}>
                <spriteMaterial
                  map={getGlowTexture()}
                  color={body.color}
                  transparent
                  opacity={0.85}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </sprite>
              <sprite scale={[vr * 26, vr * 26, 1]}>
                <spriteMaterial
                  map={getGlowTexture()}
                  color={body.color}
                  transparent
                  opacity={0.16}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </sprite>
            </>
          )}

          {!isStar && (
            <sprite scale={[0.011, 0.011, 1]} renderOrder={3}>
              <spriteMaterial
                map={getGlowTexture()}
                color={body.color}
                transparent
                opacity={0.95}
                depthWrite={false}
                sizeAttenuation={false}
                blending={THREE.AdditiveBlending}
              />
            </sprite>
          )}

          {!isStar && (
            <sprite scale={[vr * 3.2, vr * 3.2, 1]}>
              <spriteMaterial
                map={getGlowTexture()}
                color={body.color}
                transparent
                opacity={0.13}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </sprite>
          )}
        </>
      )}

      {isSelected && <SelectionRing radius={vr} />}

      {showLabels && body.type !== 'asteroid' && (
        <Html
          position={[0, vr * 1.5 + 0.5, 0]}
          center
          distanceFactor={12}
          zIndexRange={[20, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className={`body-label ${isSelected ? 'is-selected' : ''}`}>
            <span className="body-label-dot" style={{ background: body.color }} />
            <span className="body-label-name">{body.name}</span>
            <span className="body-label-type">
              {isStar ? 'STAR' : isBH ? 'BH' : body.type.toUpperCase()}
            </span>
          </div>
        </Html>
      )}
    </group>
  )
}
