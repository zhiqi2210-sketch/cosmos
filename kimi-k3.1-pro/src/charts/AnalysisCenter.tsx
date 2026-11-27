import { useMemo, useRef, useState } from 'react';
import { Activity, BarChart3, Download, LineChart, Orbit, Table2 } from 'lucide-react';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js';
import type { CelestialBody, Experiment, SimulationSample } from '../physics/types';
import { DAY } from '../physics/constants';
import { exportSamplesCSV } from '../utils/export';
import { formatEnergy, formatTime, scientific } from '../utils/format';
import { Empty, Field } from '../components/UI';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);
type Metric = 'position' | 'speed' | 'acceleration' | 'kinetic' | 'potential' | 'energy' | 'momentum' | 'angular' | 'separation';
const metrics: { value: Metric; label: string }[] = [
  { value: 'energy', label: '总能量' }, { value: 'kinetic', label: '动能' }, { value: 'potential', label: '势能' },
  { value: 'speed', label: '速度' }, { value: 'position', label: '位置' }, { value: 'acceleration', label: '加速度' },
  { value: 'momentum', label: '动量' }, { value: 'angular', label: '角动量' }, { value: 'separation', label: '粒子间距' },
];
const colors = ['#69c5d2', '#a899dc', '#d9b37b', '#6b9fd5', '#ba88ad'];
export default function AnalysisCenter({ bodies, samples, name, experiments, onLoadExperiment }: {
  bodies: CelestialBody[]; samples: SimulationSample[]; name: string; experiments: Experiment[]; onLoadExperiment: (id: string) => void;
}) {
  const [bodyId, setBodyId] = useState('system'), [metric, setMetric] = useState<Metric>('energy');
  const [range, setRange] = useState('all'), [compareId, setCompareId] = useState('');
  const chartRef = useRef<ChartJS<'line'>>(null);
  const compared = experiments.find(e => e.id === compareId);
  const filtered = useMemo(() => {
    if (range === 'all' || samples.length < 2) return samples;
    const end = samples.at(-1)!.time, start = end - Number(range);
    return samples.filter(s => s.time >= start);
  }, [samples, range]);
  const chart = useMemo(() => {
    const systemMetric = ['energy', 'kinetic', 'potential', 'momentum', 'angular'].includes(metric);
    const labels = filtered.map(s => s.time / DAY);
    const currentEnergy = samples.at(-1)?.energy ?? 0;
    const unit = metric === 'speed' ? 'm/s' : metric === 'position' || metric === 'separation' ? 'm' : metric === 'acceleration' ? 'm/s²' : metric === 'momentum' ? 'kg·m/s' : metric === 'angular' ? 'kg·m²/s' : 'J';
    const value = (s: SimulationSample, id: string): number => {
      if (metric === 'energy') return s.energy;
      if (metric === 'kinetic') return s.kinetic;
      if (metric === 'potential') return s.potential;
      if (metric === 'momentum') return Math.hypot(s.momentum.x, s.momentum.y, s.momentum.z);
      if (metric === 'angular') return Math.hypot(s.angularMomentum.x, s.angularMomentum.y, s.angularMomentum.z);
      const b = s.bodies.find(b => b.id === id);
      if (!b) return NaN;
      if (metric === 'speed') return b.speed;
      if (metric === 'acceleration') return b.acceleration;
      if (metric === 'position') return Math.hypot(b.position.x, b.position.y, b.position.z);
      if (metric === 'separation') return NaN;
      return b[metric];
    };
    const ids = systemMetric ? ['system'] : bodyId === 'system' ? bodies.map(b => b.id) : [bodyId];
    const separationValue = (s: SimulationSample, source: CelestialBody[], index: number) => {
      const a = s.bodies.find(b => b.id === source[index]?.id), b = s.bodies.find(b => b.id === source[(index + 1) % source.length]?.id);
      return a && b ? Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z) : NaN;
    };
    const datasets = ids.map((id, i) => ({
      label: id === 'system' ? '系统' : bodies.find(b => b.id === id)?.name ?? id,
      data: filtered.map(s => metric === 'separation' ? separationValue(s, bodies, bodies.findIndex(b => b.id === id)) : value(s, id)), borderColor: colors[i % colors.length], backgroundColor: colors[i % colors.length],
      pointRadius: 0, borderWidth: 1.7, tension: 0.15,
    }));
    if (compared) {
      const cSamples = compared.samples.filter(s => range === 'all' || s.time >= compared.samples.at(-1)!.time - Number(range));
      const selectedBody = bodies.find(b => b.id === bodyId);
      const comparedBodies = bodyId === 'system' ? compared.bodies : compared.bodies.filter(b => b.name === selectedBody?.name && b.type === selectedBody.type);
      const cIds = systemMetric ? ['system'] : comparedBodies.map(b => b.id);
      datasets.push(...cIds.map((id, i) => ({
        label: `${compared.name} · ${compared.bodies.find(b => b.id === id)?.name ?? '系统'}`,
        data: cSamples.map(s => metric === 'separation' ? separationValue(s, compared.bodies, compared.bodies.findIndex(b => b.id === id)) : value(s, id)), borderColor: colors[i % colors.length], backgroundColor: colors[i % colors.length], borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5, tension: 0.15,
      })));
    }
    return { labels, datasets, unit,
      suggestedMin: metric === 'energy' && currentEnergy !== 0 ? currentEnergy - Math.abs(currentEnergy) * 1e-10 : undefined,
      suggestedMax: metric === 'energy' && currentEnergy !== 0 ? currentEnergy + Math.abs(currentEnergy) * 1e-10 : undefined };
  }, [filtered, metric, bodyId, bodies, compared, range, samples]);
  const exportPNG = () => {
    const a = document.createElement('a'); a.href = chartRef.current?.canvas.toDataURL('image/png') ?? ''; a.download = `${name}-${metric}.png`; a.click();
  };
  const current = samples.at(-1);
  return <div className="analysis-center">
    <div className="analysis-header"><div><span className="eyebrow">SCIENTIFIC DATA CENTER</span><h2>模拟数据分析</h2><p>{name} · {samples.length.toLocaleString()} 个真实状态样本</p></div><div className="analysis-header-actions"><button className="button secondary" onClick={exportPNG} disabled={!samples.length}><Download size={15}/>导出图表</button><button className="button primary" onClick={() => exportSamplesCSV(samples, name)} disabled={!samples.length}><Download size={15}/>导出 CSV</button></div></div>
    <div className="analysis-metric-grid">{[
      { label: '系统总能量', value: current ? formatEnergy(current.energy) : '—', icon: Activity },
      { label: '动能', value: current ? formatEnergy(current.kinetic) : '—', icon: BarChart3 },
      { label: '引力势能', value: current ? formatEnergy(current.potential) : '—', icon: Orbit },
      { label: '相对能量误差', value: current ? `${(current.relativeEnergyError * 100).toExponential(3)} %` : '—', icon: LineChart },
    ].map(m => <div className="analysis-metric" key={m.label}><div><span>{m.label}</span><m.icon size={15}/></div><strong>{m.value}</strong><small>{m.label === '相对能量误差' ? '|E(t) − E₀| / |E₀| · 实算' : '全部天体 · SI 单位'}</small></div>)}</div>
    <div className="chart-panel"><div className="chart-toolbar"><Field label="分析对象"><select value={bodyId} onChange={e => setBodyId(e.target.value)}><option value="system">整个系统</option>{bodies.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field><Field label="时间范围"><select value={range} onChange={e => setRange(e.target.value)}><option value="all">全部记录</option><option value={DAY}>最近 1 天</option><option value={7 * DAY}>最近 7 天</option><option value={30 * DAY}>最近 30 天</option></select></Field><Field label="对比实验"><select value={compareId} onChange={e => setCompareId(e.target.value)}><option value="">不对比</option>{experiments.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field></div>
      <div className="chart-metric-tabs">{metrics.map(m => <button key={m.value} className={metric === m.value ? 'active' : ''} onClick={() => setMetric(m.value)}>{m.label}</button>)}</div>
      <div className="chart-title"><span>{metrics.find(m => m.value === metric)?.label} / 时间</span><span>横轴：模拟时间（天） · 纵轴：{chart.unit}</span></div>
      <div className="main-chart">{filtered.length ? <Line ref={chartRef} data={{ labels: chart.labels, datasets: chart.datasets }} options={{ responsive: true, maintainAspectRatio: false, animation: false, normalized: true, spanGaps: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: true, position: 'bottom', labels: { color: '#95a3b9', boxWidth: 18, boxHeight: 2, font: { size: 11 }, padding: 18 } }, tooltip: { backgroundColor: '#101a2a', borderColor: '#2b3b51', borderWidth: 1, titleColor: '#d7e2f0', bodyColor: '#a8b8ca', padding: 12, callbacks: { title: items => `模拟时间 ${Number(items[0].label).toFixed(4)} 天` } } },
        scales: { x: { ticks: { color: '#718197', maxTicksLimit: 10, callback: (_v, i) => Number(chart.labels[i]).toFixed(2) }, grid: { color: '#1b263533' }, border: { color: '#2c3b4b' }, title: { display: true, text: '模拟时间 / 天', color: '#718197', font: { size: 10 } } }, y: { type: 'linear', suggestedMin: chart.suggestedMin, suggestedMax: chart.suggestedMax, ticks: { color: '#718197', maxTicksLimit: 6, callback: v => scientific(Number(v), 1) }, grid: { color: '#243042' }, border: { color: '#2c3b4b' }, title: { display: true, text: chart.unit, color: '#718197', font: { size: 10 } } } },
      }}/> : <Empty><Table2 size={28}/><p>运行或单步推进后生成时间序列。</p></Empty>}</div>
    </div>
    <div className="analysis-bottom"><section><div className="subheading">守恒量监测<span className="tiny-tag">LIVE</span></div>{current && <div className="conservation-table"><div><span>总动量 |P|</span><strong>{Math.hypot(current.momentum.x, current.momentum.y, current.momentum.z).toExponential(5)} kg·m/s</strong></div><div><span>总角动量 |L|</span><strong>{Math.hypot(current.angularMomentum.x, current.angularMomentum.y, current.angularMomentum.z).toExponential(5)} kg·m²/s</strong></div><div><span>模拟时间</span><strong>{formatTime(current.time, true)}</strong></div><div><span>最近样本</span><strong>{filtered.length} / {samples.length} 点</strong></div></div>}</section><section><div className="subheading">数据说明</div><p className="analysis-note">图表不生成随机数据，全部来自积分器采样。位置为相对坐标系原点距离；速度、加速度为矢量模长；单天体势能为与所有其他天体相互作用之和，因此单体势能总和为系统势能的 2 倍。碰撞/合并会改变系统机械能，误差仍相对实验初态计算。</p></section></div>
    {compared && <div className="compare-note">正在对比：<strong>{name}</strong>（实线）与 <strong>{compared.name}</strong>（虚线）。横轴为各自模拟时间，若需逐时刻对齐请使用相同时间步长。<button onClick={() => onLoadExperiment(compared.id)}>载入对比实验 →</button></div>}
  </div>;
}
