import { useEffect, useMemo, useRef } from 'react';
import type { JSX, RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Billboard, OrbitControls } from '@react-three/drei';
import type { OrbitControls as ControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { CelestialBody } from '../physics/types';
import type { Vec3 } from '../physics/vector';
import { gravitationalForceOn } from '../physics/gravity';
import { displayRadius, makeBodyTexture, scalePosition } from './sceneUtils';
import { makeTextSprite } from './label';

interface Props {
  bodies: CelestialBody[]; trails: Record<string, Vec3[]>; selectedId: string | null;
  onSelect(id: string): void; showOrbits: boolean; showLabels: boolean;
  vectorMode: 'none' | 'velocity' | 'acceleration' | 'gravity';
  focusRequest: { id: string; serial: number } | null; viewMode: 'perspective' | 'top'; softening: number; showBarycenter?: boolean;
}
const EMPTY: Vec3[] = [];

function stars(count: number): Float32Array {
  let seed = 0x72e4a91b;
  const rand = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
  const a = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const y = rand() * 2 - 1, t = rand() * Math.PI * 2, r = 650 + rand() * 550, s = Math.sqrt(1 - y * y);
    a.set([Math.cos(t) * s * r, y * r, Math.sin(t) * s * r], i * 3);
  }
  return a;
}

function DeepSpace(): JSX.Element {
  const positions = useMemo(() => stars(1300), []);
  const mist = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color('#40548e') } }, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv;uniform vec3 tint;void main(){vec2 p=(vUv-.5)*vec2(2.,1.5);
      float d=length(p);float c=.55+.25*sin(p.x*12.+sin(p.y*9.))+.2*sin(p.y*19.-p.x*5.);
      gl_FragColor=vec4(tint,smoothstep(1.,.05,d)*c*.16);}`,
  }), []);
  useEffect(() => () => mist.dispose(), [mist]);
  return <><points frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial color="#c8d8ef" size={1.15} transparent opacity={0.72} depthWrite={false} />
  </points><Billboard position={[-110, 55, -180]}><mesh material={mist}><planeGeometry args={[240, 150]} /></mesh></Billboard></>;
}

function Trail({ points, color }: { points: Vec3[]; color: string }): JSX.Element {
  const line = useMemo(() => {
    const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false }));
    l.frustumCulled = false; return l;
  }, [color]);
  const previous = useRef<Vec3[] | null>(null);
  useFrame(() => {
    if (previous.current === points) return;
    previous.current = points;
    const a = new Float32Array(points.length * 3);
    points.forEach((p, i) => a.set(scalePosition(p), i * 3));
    line.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); line.geometry.computeBoundingSphere();
  });
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose(); }, [line]);
  return <primitive object={line} />;
}

function Body({ body, radius, selected, label, light, mode, force, onSelect }: {
  body: CelestialBody; radius: number; selected: boolean; label: boolean; light: boolean;
  mode: Props['vectorMode']; force?: Vec3; onSelect(id: string): void;
}): JSX.Element {
  const group = useRef<THREE.Group>(null), surface = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => makeBodyTexture(body.color, body.type), [body.color, body.type]);
  const nameSprite = useMemo(() => makeTextSprite(body.name, selected ? '#d5f1ff' : '#c1cada'), [body.name, selected]);
  useEffect(() => () => { texture.dispose(); nameSprite.material.map?.dispose(); nameSprite.material.dispose(); }, [texture, nameSprite]);
  const arrow = useMemo(() => new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1,
    mode === 'velocity' ? '#72d8ff' : mode === 'acceleration' ? '#ffd278' : '#dc8cff', 0.5, 0.25), [mode]);
  useEffect(() => () => { for (const o of [arrow.line, arrow.cone]) { o.geometry.dispose(); const m = o.material as THREE.Material | THREE.Material[]; (Array.isArray(m) ? m : [m]).forEach(x => x.dispose()); } }, [arrow]);
  const direction = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    group.current?.position.set(...scalePosition(body.position));
    if (surface.current && body.type !== 'blackHole') surface.current.rotation.y += dt * 0.045;
    if (mode === 'none') return;
    const v = mode === 'gravity' ? force : mode === 'velocity' ? body.velocity : body.acceleration;
    arrow.visible = !!v && Math.hypot(v.x, v.y, v.z) > 1e-20;
    if (!arrow.visible || !v) return;
    arrow.setDirection(direction.set(v.x, v.z, -v.y).normalize());
    arrow.setLength(Math.max(radius * 3, radius * 2 + 0.25), radius * 0.55, radius * 0.28);
  });
  const select = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(body.id); };
  return <group ref={group} position={scalePosition(body.position)}>
    <mesh ref={surface} onClick={select} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
      <sphereGeometry args={[radius, 40, 28]} />
      {body.type === 'blackHole' ? <meshBasicMaterial color="#000105" /> : body.type === 'star' ?
        <meshStandardMaterial map={texture} color={body.color} emissive={body.color} emissiveIntensity={1.45} roughness={0.8} /> :
        <meshStandardMaterial map={texture} color={body.color} emissive={body.color} emissiveIntensity={0.22} roughness={0.82} metalness={body.type === 'asteroid' ? 0.16 : 0.02} />}
    </mesh>
    {body.type === 'star' && <mesh scale={1.32}><sphereGeometry args={[radius, 24, 16]} /><meshBasicMaterial color={body.color} transparent opacity={0.1} side={THREE.BackSide} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>}
    {body.type === 'blackHole' && <group rotation={[0.28, 0, -0.12]}>{[
      [1.35, 3.8, '#e89352', 0.72], [1.5, 2.35, '#ffe1a1', 0.7],
    ].map(([a, b, c, o]) => <mesh key={a} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[radius * Number(a), radius * Number(b), 80]} /><meshBasicMaterial color={String(c)} transparent opacity={Number(o)} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>)}</group>}
    {selected && <mesh><sphereGeometry args={[radius * 1.18, 24, 16]} /><meshBasicMaterial color="#a9e7ff" wireframe transparent opacity={0.58} depthWrite={false} /></mesh>}
    {light && <pointLight color={body.color} intensity={1500} distance={0} decay={2} />}
    {mode !== 'none' && <primitive object={arrow} />}
    {label && <primitive object={nameSprite} position={[0, radius * 1.65, 0]} scale={[radius * 3.6, radius * 0.7, 1]} />}
  </group>;
}

function CameraRig({ bodies, request, mode, extent, controls }: {
  bodies: CelestialBody[]; request: Props['focusRequest']; mode: Props['viewMode']; extent: number;
  controls: RefObject<ControlsImpl | null>;
}): null {
  const camera = useThree(s => s.camera), current = useRef(bodies); current.current = bodies;
  const target = useMemo(() => new THREE.Vector3(), []), desired = useMemo(() => new THREE.Vector3(), []), delta = useMemo(() => new THREE.Vector3(), []);
  const serial = useRef<number | null>(null), oldMode = useRef(mode), id = useRef<string | null>(null), moving = useRef(false);
  const framed = useRef(false);
  const initialExtent = useRef(extent);
  useFrame((_, dt) => {
    const c = controls.current; if (!c) return;
    if (!framed.current || Math.abs(extent - initialExtent.current) > Math.max(0.1, initialExtent.current * 0.5)) {
      framed.current = true; initialExtent.current = extent;
      const aspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1.5;
      const compactDistance = Math.min(extent * 1.6, 65);
      const d = Math.max(35, compactDistance * Math.max(1, 1.7 / aspect));
      camera.position.set(d * 0.62, d * 0.56, d * 0.82);
      c.target.set(0, 0, 0); c.update();
    }
    if (request && request.serial !== serial.current) { serial.current = request.serial; id.current = request.id; moving.current = true; }
    if (oldMode.current !== mode) {
      oldMode.current = mode; id.current = null; moving.current = true;
      camera.up.set(0, mode === 'top' ? 0 : 1, mode === 'top' ? -1 : 0);
      const d = Math.max(0.01, camera.position.distanceTo(c.target));
      desired.copy(c.target).add(delta.set(0.8, mode === 'top' ? 1 : 0.65, mode === 'top' ? 0.01 : 1).normalize().multiplyScalar(d));
    }
    if (id.current) {
      const b = current.current.find(x => x.id === id.current);
      if (!b) { id.current = null; moving.current = false; return; }
      target.set(...scalePosition(b.position));
      const d = Math.max(0.01, displayRadius(b, extent) * 7);
      desired.copy(target).add(delta.set(0.8, mode === 'top' ? 1 : 0.55, mode === 'top' ? 0.01 : 1).normalize().multiplyScalar(d));
      desired.copy(target).add(delta.set(0.8, mode === 'top' ? 1 : 0.55, mode === 'top' ? 0.01 : 1).normalize().multiplyScalar(d));
    }
    if (!moving.current) return;
    const a = 1 - Math.exp(-dt * 4.5); camera.position.lerp(desired, a); if (id.current) c.target.lerp(target, a);
    if (camera.position.distanceTo(desired) < Math.max(0.0001, displayRadius(bodies[0] ?? ({ mass: 1, radius: 1 } as CelestialBody), extent) * 0.02)) { moving.current = false; id.current = null; }
    c.update();
  });
  return null;
}

function Barycenter({ bodies }: { bodies: CelestialBody[] }): JSX.Element {
  const total = bodies.reduce((sum, b) => sum + b.mass, 0);
  const center = bodies.reduce((p, b) => ({ x: p.x + b.mass * b.position.x / total, y: p.y + b.mass * b.position.y / total, z: p.z + b.mass * b.position.z / total }), { x: 0, y: 0, z: 0 });
  const label = useMemo(() => makeTextSprite('质心', '#c9bb8f'), []);
  useEffect(() => () => { label.material.map?.dispose(); label.material.dispose(); }, [label]);
  return <group position={scalePosition(center)}><mesh><sphereGeometry args={[0.3, 12, 8]}/><meshBasicMaterial color="#dbce97" wireframe/></mesh><primitive object={label} position={[0, 0.8, 0]}/></group>;
}

export default function UniverseScene({ bodies, trails, selectedId, onSelect, showOrbits, showLabels, vectorMode, focusRequest, viewMode, softening, showBarycenter = false }: Props): JSX.Element {
  const controls = useRef<ControlsImpl>(null);
  const extent = useMemo(() => Math.max(0.001, ...bodies.map(b => Math.hypot(...scalePosition(b.position)))), [bodies]);
  const lights = useMemo(() => new Set(bodies.filter(b => b.type === 'star').sort((a, b) => b.mass - a.mass).slice(0, 3).map(b => b.id)), [bodies]);
  const forces = useMemo(() => vectorMode === 'gravity' ? new Map(bodies.map(b => [b.id, gravitationalForceOn(b, bodies, softening)])) : new Map<string, Vec3>(), [bodies, softening, vectorMode]);
  return <div style={{ position: 'relative', width: '100%', height: '100%' }}>
    <Canvas camera={{ position: [70, 55, 85], fov: 42, far: 200000, near: 0.0001 }} dpr={[1, 1.5]} gl={{ antialias: true, logarithmicDepthBuffer: true }} onPointerMissed={() => undefined}>
      <color attach="background" args={['#060a12']} /><DeepSpace /><ambientLight intensity={1.15} />
      {showOrbits && bodies.map(b => <Trail key={`t-${b.id}`} points={trails[b.id] ?? EMPTY} color={b.color} />)}
      {bodies.map(b => <Body key={b.id} body={b} radius={displayRadius(b, extent)} selected={selectedId === b.id} label={showLabels} light={lights.has(b.id)} mode={vectorMode} force={forces.get(b.id)} onSelect={onSelect} />)}
      {showBarycenter && <Barycenter bodies={bodies}/>}
      <CameraRig bodies={bodies} request={focusRequest} mode={viewMode} extent={extent} controls={controls} />
      <OrbitControls ref={controls} makeDefault enablePan enableZoom enableRotate enableDamping dampingFactor={0.075} minDistance={0.0001} maxDistance={5000} />
    </Canvas>
  </div>;
}
