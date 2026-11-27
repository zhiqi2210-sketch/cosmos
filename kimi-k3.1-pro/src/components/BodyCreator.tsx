import { useState } from 'react';
import { Plus } from 'lucide-react';
import { createBody, validateBody } from '../celestial/body';
import { PRESETS } from '../celestial/presets';
import type { BodyType, CelestialBody } from '../physics/types';
import { AU, EARTH_MASS, EARTH_RADIUS, G, SOLAR_MASS } from '../physics/constants';
import { vec } from '../physics/vector';
import { Field, Modal } from './UI';

export default function BodyCreator({ bodies, onClose, onCreate }: { bodies: CelestialBody[]; onClose: () => void; onCreate: (body: CelestialBody) => void }) {
  const [name, setName] = useState('新行星');
  const [type, setType] = useState<BodyType>('planet');
  const [mass, setMass] = useState(EARTH_MASS);
  const [radius, setRadius] = useState(EARTH_RADIUS);
  const [color, setColor] = useState('#68b3c8');
  const [position, setPosition] = useState(2 * AU);
  const [speed, setSpeed] = useState(Math.sqrt(G * SOLAR_MASS / (2 * AU)));
  const [angle, setAngle] = useState(0);
  const [error, setError] = useState('');
  const choosePreset = (value: string) => {
    const preset = PRESETS.find(p => p.name === value);
    if (preset) { setName(preset.name); setType(preset.type); setMass(preset.mass); setRadius(preset.radius); setColor(preset.color); }
  };
  const create = () => {
    const theta = angle * Math.PI / 180;
    const body = createBody({ name, type, mass, radius, color, position: vec(position * Math.cos(theta), position * Math.sin(theta), 0), velocity: vec(-speed * Math.sin(theta), speed * Math.cos(theta), 0) });
    const validation = validateBody(body); if (validation) { setError(validation); return; }
    onCreate(body); onClose();
  };
  const primary = [...bodies].sort((a, b) => b.mass - a.mass)[0];
  return <Modal title="创建天体" eyebrow="NEW CELESTIAL BODY" onClose={onClose} wide>
    <div className="creator-grid"><div><div className="preset-picker"><span>从天文预设开始</span><select defaultValue="" onChange={e => choosePreset(e.target.value)}><option value="">自定义参数</option>{PRESETS.map(p => <option key={p.name}>{p.name}</option>)}</select></div>
      <div className="two-columns"><Field label="名称"><input value={name} onChange={e => setName(e.target.value)} autoFocus/></Field><Field label="天体类型"><select value={type} onChange={e => setType(e.target.value as BodyType)}><option value="star">恒星</option><option value="planet">行星</option><option value="moon">卫星</option><option value="asteroid">小行星</option><option value="comet">彗星</option></select></Field></div>
      <div className="two-columns"><Field label="质量" hint="kg"><input type="number" value={mass} onChange={e => setMass(Number(e.target.value))}/></Field><Field label="半径" hint="m"><input type="number" value={radius} onChange={e => setRadius(Number(e.target.value))}/></Field></div>
      <Field label="显示颜色"><div className="color-field"><input type="color" value={color} onChange={e => setColor(e.target.value)}/><span>{color.toUpperCase()}</span></div></Field>
    </div><div className="initial-condition-panel"><h3>初始条件</h3><Field label="相对原点距离" hint="m"><input type="number" value={position} onChange={e => setPosition(Number(e.target.value))}/></Field><Field label="切向速度" hint="m/s"><input type="number" value={speed} onChange={e => setSpeed(Number(e.target.value))}/></Field><Field label="轨道平面方位角" hint="°"><input type="number" value={angle} min={0} max={360} onChange={e => setAngle(Number(e.target.value))}/></Field><div className="creator-orbit" style={{ '--body-color': color } as React.CSSProperties}><div className="orbit-ring"><span className="creator-primary"/><span className="creator-secondary" style={{ transform: `rotate(${angle}deg) translateX(55px)` }}/></div><span>XY 平面 · 俯视示意</span></div><p>位置 ({position.toExponential(2)}, 0) m，速度与径向垂直。实际运动由所有天体引力积分产生。</p></div></div>
    <div className="creator-note">圆轨道初速参考：{primary ? `当前主导天体 ${primary.name}` : '无中心天体'} · √(GM/r) 仅为双体近似，不会强制锁定轨道。</div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>取消</button><button className="button primary" onClick={create}><Plus size={16}/>添加到宇宙</button></div>
  </Modal>;
}
