import { useState } from 'react';
import { Info, Settings2 } from 'lucide-react';
import type { CollisionModel, EngineConfig, Integrator } from '../physics/types';
import { Field, Modal, Toggle } from './UI';

export default function Settings({ config, onUpdate, onClose }: { config: EngineConfig; onUpdate: (patch: Partial<EngineConfig>) => void; onClose: () => void }) {
  const [dt, setDt] = useState(config.dt), [softening, setSoftening] = useState(config.softening);
  const [error, setError] = useState('');
  const save = () => {
    if (!Number.isFinite(dt) || dt <= 0) { setError('时间步长必须大于零'); return; }
    if (!Number.isFinite(softening) || softening < 0) { setError('软化参数必须是非负有限值'); return; }
    onUpdate({ dt, softening }); onClose();
  };
  return <Modal title="物理引擎设置" eyebrow="NUMERICAL INTEGRATION" onClose={onClose}>
    <div className="settings-intro"><Settings2 size={22}/><div><strong>确定性数值计算</strong><p>更改参数将暂停模拟、清除历史轨迹，并重新标定能量误差。</p></div></div>
    <Field label="数值积分算法"><select value={config.integrator} onChange={e => onUpdate({ integrator: e.target.value as Integrator })}><option value="verlet">Velocity Verlet · 推荐</option><option value="euler">Semi-implicit Euler · 对照</option></select></Field>
    <div className="algorithm-description"><strong>{config.integrator === 'verlet' ? '二阶辛积分 · 适合长期引力轨道' : '一阶辛 Euler · 计算简单，误差更大'}</strong><p>{config.integrator === 'verlet' ? '半步速度更新 → 位置推进 → 重算加速度 → 半步速度更新。相同初态与参数可重复。' : '先更新速度再更新位置。适用于基础对照，不建议过大时间步。'}</p></div>
    <div className="two-columns"><Field label="固定时间步长 Δt" hint="s"><input type="number" min="0.000001" step="any" value={dt} onChange={e => setDt(Number(e.target.value))}/></Field><Field label="软化参数 ε" hint="m"><input type="number" min="0" step="any" value={softening} onChange={e => setSoftening(Number(e.target.value))}/></Field></div>
    <div className="physics-formula"><span> softened acceleration </span><code>aᵢ = Σ Gmⱼ(rⱼ−rᵢ) / (|rⱼ−rᵢ|² + ε²)³ᐟ²</code></div>
    <div className="warning-note"><Info size={16}/><span>ε 是 Plummer 数值软化，不是真实物理半径。ε &gt; 0 会改变短距离引力与势能；ε = 0 为原始牛顿反平方定律。近距相遇请减小 Δt。</span></div>
    <Toggle label="启用碰撞检测" detail="真实半径重叠 · 离散检测，不是连续碰撞" checked={config.collisionsEnabled} onChange={v => onUpdate({ collisionsEnabled: v })}/>
    <Field label="碰撞模型"><select value={config.collisionModel} onChange={e => onUpdate({ collisionModel: e.target.value as CollisionModel })}><option value="elastic">弹性碰撞 · 法向恢复系数 1</option><option value="inelastic">完全非弹性 · 共同速度接触</option><option value="merge">完全非弹性合并 · 体积守恒</option></select></Field>
    <div className="model-notes"><p>碰撞保持总动量；仅弹性近似保持动能。接触位置修正属于数值近似。未实现连续碰撞检测、潮汐、碎裂或相对论。</p></div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>取消</button><button className="button primary" onClick={save}>应用引擎参数</button></div>
  </Modal>;
}
