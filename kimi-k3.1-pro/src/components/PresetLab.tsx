import { useState } from 'react';
import { Atom, Binary, ChevronRight, CircleDot, Globe2, Orbit, Sigma, Triangle } from 'lucide-react';
import { binarySystem, blackHoleSystem, collisionSystem, figureEightSystem, lagrangeSystem, solarSystem } from '../celestial/presets';
import { AU, EARTH_MASS, G, SOLAR_MASS } from '../physics/constants';
import type { CelestialBody, EngineConfig } from '../physics/types';
import { Field, Modal } from './UI';

export type PresetKey = 'solar' | 'binary' | 'elliptical' | 'escape' | 'three' | 'figureEight' | 'collision' | 'blackHole';
const cards: { key: PresetKey; title: string; subtitle: string; detail: string; icon: typeof Orbit; color: string }[] = [
  { key: 'solar', title: '太阳系', subtitle: 'SOLAR SYSTEM', detail: '太阳与四颗行星 · 全相互作用', icon: Globe2, color: '#6dbacf' },
  { key: 'binary', title: '双体问题', subtitle: 'TWO-BODY PROBLEM', detail: '圆轨道 · 质心参考系', icon: Binary, color: '#88b8e5' },
  { key: 'three', title: '拉格朗日三体', subtitle: 'LAGRANGE L4 / L5', detail: '等边三角形 · 周期解', icon: Triangle, color: '#af99d9' },
  { key: 'figureEight', title: '八字形三体', subtitle: 'FIGURE-EIGHT ORBIT', detail: 'Chenciner–Montgomery 初始条件', icon: Atom, color: '#bf9bce' },
  { key: 'collision', title: '天体碰撞', subtitle: 'COLLISION LAB', detail: '动量守恒 · 接触模型', icon: CircleDot, color: '#d6a57e' },
  { key: 'blackHole', title: '黑洞实验室', subtitle: 'BLACK HOLE LAB', detail: '史瓦西半径 · 牛顿近似', icon: Orbit, color: '#a495e3' },
];
export default function PresetLab({ onClose, onLoad }: { onClose: () => void; onLoad: (bodies: CelestialBody[], config: EngineConfig, name: string) => void }) {
  const [selected, setSelected] = useState<PresetKey>('solar');
  const [massA, setMassA] = useState(SOLAR_MASS), [massB, setMassB] = useState(EARTH_MASS);
  const [separation, setSeparation] = useState(AU);
  const [speedFactor, setSpeedFactor] = useState(1);
  const [direction, setDirection] = useState(0);
  const [masses, setMasses] = useState([1, 1, 1]);
  const [binaryCase, setBinaryCase] = useState<'circular' | 'elliptical' | 'escape'>('circular');
  const current = cards.find(c => c.key === selected)!;
  const load = () => {
    let bodies: CelestialBody[], config: EngineConfig, name = current.title;
    const dt = selected === 'three' || selected === 'figureEight' ? 300 : selected === 'collision' ? 10 : selected === 'blackHole' ? 0.05 : 3600;
    config = { integrator: 'verlet', dt, softening: 0, collisionsEnabled: true, collisionModel: selected === 'collision' ? 'merge' : 'merge' };
    if (selected === 'solar') bodies = solarSystem();
    else if (selected === 'three') {
      bodies = lagrangeSystem(); bodies.forEach((b, i) => { b.mass = masses[i] * SOLAR_MASS * 0.1; });
      const total = bodies.reduce((s, b) => s + b.mass, 0);
      if (masses.every(m => m === masses[0])) {
        const omega = Math.sqrt(G * total / AU ** 3);
        bodies.forEach(b => { b.velocity.x = -omega * b.position.y; b.velocity.y = omega * b.position.x; });
      } else bodies.forEach(b => { b.velocity.x *= 0.95; b.velocity.y *= 0.95; b.name = `${b.name} · 非周期`; });
    }
    else if (selected === 'figureEight') bodies = figureEightSystem();
    else if (selected === 'collision') bodies = collisionSystem();
    else if (selected === 'blackHole') bodies = blackHoleSystem();
    else {
      const mode = selected === 'binary' ? binaryCase : selected;
      bodies = binarySystem(mode, separation, massA, massB);
      if (selected === 'binary' && (speedFactor !== 1 || direction !== 0)) {
        const [a, b] = bodies;
        const vx = b.velocity.x - a.velocity.x, vy = b.velocity.y - a.velocity.y;
        const theta = direction * Math.PI / 180;
        b.velocity.x += vx * (speedFactor * Math.cos(theta) - 1) - vy * speedFactor * Math.sin(theta);
        b.velocity.y += vx * speedFactor * Math.sin(theta) + vy * (speedFactor * Math.cos(theta) - 1);
        name = `双体 · ${binaryCase === 'circular' ? '自定义' : binaryCase === 'elliptical' ? '椭圆' : '逃逸'}`;
      }
    }
    onLoad(bodies, config, name); onClose();
  };
  return <Modal title="实验预设" eyebrow="INITIAL CONDITION LIBRARY" onClose={onClose} wide>
    <p className="modal-description">所有案例只设定质量、位置与速度。运动完全由 N 体引力与数值积分产生。</p>
    <div className="preset-grid">{cards.map(card => { const Icon = card.icon; return <button key={card.key} className={`preset-card ${selected === card.key ? 'selected' : ''}`} style={{ '--preset-color': card.color } as React.CSSProperties} onClick={() => { setSelected(card.key); if (card.key === 'elliptical' || card.key === 'escape') setBinaryCase(card.key); }}><Icon size={29} strokeWidth={1.15}/><span className="eyebrow">{card.subtitle}</span><strong>{card.title}</strong><p>{card.detail}</p><ChevronRight size={15}/></button>; })}</div>
    {(selected === 'binary' || selected === 'elliptical' || selected === 'escape') && <div className="preset-parameters"><h3>双体初始条件</h3><div className="three-columns"><Field label="中心质量" hint="kg"><input type="number" value={massA} onChange={e => setMassA(Number(e.target.value))}/></Field><Field label="伴星质量" hint="kg"><input type="number" value={massB} onChange={e => setMassB(Number(e.target.value))}/></Field><Field label="初始距离" hint="m"><input type="number" value={separation} onChange={e => setSeparation(Number(e.target.value))}/></Field></div><div className="three-columns"><Field label="速度倍率"><input type="number" min="0.01" step="0.01" value={speedFactor} onChange={e => setSpeedFactor(Number(e.target.value))}/></Field><Field label="速度方向偏转" hint="°"><input type="number" value={direction} onChange={e => setDirection(Number(e.target.value))}/></Field><Field label="预设轨道"><select value={selected === 'binary' ? binaryCase : selected} onChange={e => setBinaryCase(e.target.value as typeof binaryCase)}><option value="circular">圆轨道</option><option value="elliptical">椭圆轨道</option><option value="escape">逃逸轨道</option></select></Field></div></div>}
    {selected === 'three' && <div className="preset-parameters"><h3>三体质量 · 单位 0.1 M☉</h3><div className="three-columns">{masses.map((mass, i) => <Field key={i} label={`天体 ${i + 1}`} hint="× 0.1 M☉"><input type="number" min="0.0001" step="0.1" value={mass} onChange={e => setMasses(masses.map((m, j) => i === j ? Number(e.target.value) : m))}/></Field>)}</div><p className="field-note">等质量为拉格朗日旋转三角解；不等质量切换为一般非周期初态。可点击天体后精确编辑位置、速度。</p></div>}
    {selected === 'blackHole' && <div className="warning-note">黑洞运动使用 Newton 点质量近似；事件视界与吸积盘为视觉表达，不含广义相对论测地线、引力透镜或辐射流体力学。</div>}
    {selected === 'collision' && <div className="creator-note">两颗 2,000 km 半径小行星以 10 km/s 相向运动。可在引擎设置中选择弹性、完全非弹性或合并模型。</div>}
    <div className="modal-actions"><span className="selection-description">已选择：{current.title}<Sigma size={14}/></span><button className="button primary" onClick={load}>载入初始条件<ChevronRight size={16}/></button></div>
  </Modal>;
}
