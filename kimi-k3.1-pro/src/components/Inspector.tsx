import { useEffect, useState } from 'react';
import { ChevronDown, Crosshair, Info, RotateCcw, Sparkles } from 'lucide-react';
import type { CelestialBody } from '../physics/types';
import { AU, G, SOLAR_MASS, schwarzschildRadius } from '../physics/constants';
import { distance, length } from '../physics/vector';
import { validateBody } from '../celestial/body';
import { formatDistance, formatSpeed } from '../utils/format';
import { Field, IconButton, SectionTitle, Toggle } from './UI';

export default function Inspector({ body, bodies, onUpdate, onFocus, softening }: {
  body: CelestialBody | undefined; bodies: CelestialBody[]; onUpdate: (id: string, patch: Partial<CelestialBody>) => void; onFocus: () => void; softening: number;
}) {
  const [draft, setDraft] = useState<CelestialBody | null>(body ? structuredClone(body) : null);
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(body ? structuredClone(body) : null); setError(''); }, [body?.id]);
  if (!body || !draft) return <aside className="right-panel panel"><div className="empty-inspector"><Crosshair size={32}/><h3>选择一个天体</h3><p>在三维视图或对象列表中选择天体，查看和编辑物理参数。</p></div></aside>;
  const change = <K extends keyof CelestialBody>(key: K, value: CelestialBody[K]) => setDraft(prev => prev ? { ...prev, [key]: value } : prev);
  const vector = (kind: 'position' | 'velocity', axis: 'x' | 'y' | 'z', value: number) => setDraft(prev => prev ? { ...prev, [kind]: { ...prev[kind], [axis]: value } } : prev);
  const apply = () => {
    const validation = validateBody(draft);
    if (validation) { setError(validation); return; }
    onUpdate(body.id, draft); setError('');
  };
  const primary = bodies.filter(b => b.id !== body.id).sort((a, b) => b.mass - a.mass)[0];
  const separation = primary ? distance(body.position, primary.position) : 0;
  const mu = primary ? G * (body.mass + primary.mass) : 0;
  const period = separation > 0 && mu > 0 ? 2 * Math.PI * Math.sqrt(separation ** 3 / mu) : 0;
  return <aside className="right-panel panel">
    <div className="inspector-top"><span className="eyebrow">OBJECT INSPECTOR</span><IconButton label="聚焦选中天体" onClick={onFocus}><Crosshair size={16}/></IconButton></div>
    <div className="selected-object"><span className="large-body-icon" style={{ '--body-color': body.color } as React.CSSProperties}><Sparkles size={22}/></span><div><input value={draft.name} aria-label="天体名称" onChange={e => change('name', e.target.value)} onBlur={apply}/><p>{body.type === 'star' ? '恒星 · 引力辐射体' : body.type === 'blackHole' ? '黑洞 · 牛顿近似' : '天体 · N 体模拟'}</p></div><span className="object-id">#{body.id.slice(0, 4).toUpperCase()}</span></div>
    <div className="inspector-scroll">
      <section className="inspector-section"><SectionTitle>物理属性 <span className="tiny-tag">SI</span></SectionTitle>
        <div className="mass-card"><div><span>质量</span><strong>{(body.mass / SOLAR_MASS).toExponential(3)} <small>M☉</small></strong></div><span className="mass-unit">{body.mass.toExponential(4)} kg</span></div>
        <div className="two-columns"><Field label="质量" hint="kg"><input type="number" value={draft.mass} onChange={e => change('mass', Number(e.target.value))} onBlur={apply}/></Field><Field label="半径" hint="m"><input type="number" value={draft.radius} onChange={e => change('radius', Number(e.target.value))} onBlur={apply}/></Field></div>
        <div className="derived"><span>平均密度</span><span>{draft.density.toLocaleString('zh-CN', { maximumFractionDigits: 1 })} kg/m³</span></div>
        {body.type === 'blackHole' && <div className="derived"><span>史瓦西半径</span><span>{formatDistance(schwarzschildRadius(body.mass))}</span></div>}
        <Field label="显示颜色"><div className="color-field"><input type="color" value={draft.color} onChange={e => change('color', e.target.value)} onBlur={apply}/><input value={draft.color.toUpperCase()} onChange={e => change('color', e.target.value)} onBlur={apply} aria-label="十六进制颜色"/><span>RGB</span></div></Field>
      </section>
      <section className="inspector-section"><SectionTitle>初始状态 <span className="tiny-tag">3D</span></SectionTitle>
        {(['position', 'velocity'] as const).map(kind => <div className="vector-editor" key={kind}><div className="vector-heading"><span>{kind === 'position' ? '位置坐标' : '速度矢量'}</span><span>{kind === 'position' ? 'm' : 'm/s'}</span></div><div className="vector-grid">{(['x', 'y', 'z'] as const).map(axis => <label key={axis}><span className={`axis ${axis}`}>{axis.toUpperCase()}</span><input type="number" step="any" aria-label={`${kind === 'position' ? '位置' : '速度'} ${axis.toUpperCase()}`} value={draft[kind][axis]} onChange={e => vector(kind, axis, Number(e.target.value))} onBlur={apply}/></label>)}</div><div className="vector-summary"><span>{kind === 'position' ? '距原点' : '速率'}</span><span>{kind === 'position' ? formatDistance(length(body.position)) : formatSpeed(length(body.velocity))}</span></div></div>)}
        <p className="field-note"><Info size={12}/>修改将暂停并重置轨迹；显示单位 AU = {AU.toLocaleString()} m。</p>
      </section>
      <section className="inspector-section"><SectionTitle>轨道信息 <span className="tiny-tag">估计</span></SectionTitle>
        <div className="orbit-metrics"><div><span>相对 {primary?.name ?? '—'}</span><strong>{formatDistance(separation)}</strong></div><div><span>开普勒周期估计</span><strong>{period > 0 ? `${(period / (365.25 * 86400)).toPrecision(4)} 年` : '—'}</strong></div><div><span>当前加速度</span><strong>{body.acceleration ? `${length(body.acceleration).toExponential(3)} m/s²` : '—'}</strong></div></div>
        <p className="field-note">周期以主导伴星当前间距作半长轴近似；多体系统不保证周期闭合。</p>
      </section>
      <section className="inspector-section compact"><button className="collapsible" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>高级物理选项<ChevronDown size={15} className={advanced ? 'rotated' : ''}/></button>
        {advanced && <div><Toggle label="固定天体" detail="施力但不响应加速度" checked={draft.isStatic} onChange={v => { change('isStatic', v); onUpdate(body.id, { isStatic: v }); }}/><Toggle label="参与碰撞" detail="依据真实半径检测重叠" checked={draft.collisionEnabled} onChange={v => { change('collisionEnabled', v); onUpdate(body.id, { collisionEnabled: v }); }}/><Field label="软化参数说明"><div className="softening-readout">ε = {softening.toExponential(2)} m</div></Field></div>}
      </section>
      <button className="reset-body" onClick={() => { setDraft(structuredClone(body)); setError(''); }}><RotateCcw size={14}/>撤销未提交编辑</button>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
    <div className="inspector-foot"><span className="status-dot"/><span>真实物理参数</span><span>精度：64 bit</span></div>
  </aside>;
}
