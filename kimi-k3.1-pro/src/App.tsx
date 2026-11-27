import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Box, Check, ChevronDown, CircleDot, Crosshair, Grid2X2, Layers3, Maximize2, MousePointer2, Move3D, Orbit, Rotate3D, Ruler, Tag, X } from 'lucide-react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Inspector from './components/Inspector';
import UniverseScene from './scenes/UniverseScene';
import BodyCreator from './components/BodyCreator';
import PresetLab from './components/PresetLab';
import Settings from './components/Settings';
import TimeControls from './components/TimeControls';
import ExperimentLibrary from './components/ExperimentLibrary';
import AnalysisCenter from './charts/AnalysisCenter';
import { IconButton } from './components/UI';
import { useSimulation } from './hooks/useSimulation';
import { solarSystem } from './celestial/presets';
import { deleteExperiment, listExperiments, saveExperiment } from './storage/db';
import type { Experiment } from './physics/types';
import { exportExperimentJSON } from './utils/export';
import { formatDistance, formatSpeed } from './utils/format';
import { distance, length } from './physics/vector';

type ModalName = 'create' | 'presets' | 'settings' | 'library' | null;
export default function App() {
  const sim = useSimulation(solarSystem());
  const { state } = sim;
  const [tab, setTab] = useState<'universe' | 'analysis'>('universe');
  const [modal, setModal] = useState<ModalName>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [showOrbits, setShowOrbits] = useState(true), [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(false), [showBarycenter, setShowBarycenter] = useState(false), [trailLength, setTrailLength] = useState(2000);
  const [vectorMode, setVectorMode] = useState<'none' | 'velocity' | 'acceleration' | 'gravity'>('none');
  const [viewMode, setViewMode] = useState<'perspective' | 'top'>('perspective');
  const [focus, setFocus] = useState<{ id: string; serial: number } | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState('');
  const [showViewOptions, setShowViewOptions] = useState(false);
  const refreshExperiments = useCallback(() => { void listExperiments().then(setExperiments).catch(() => setToast('无法读取本地实验库')); }, []);
  useEffect(refreshExperiments, [refreshExperiments]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3200); return () => clearTimeout(timer); }, [toast]);
  const focusBody = useCallback((id: string) => { sim.select(id); setFocus({ id, serial: Date.now() }); setTab('universe'); }, [sim]);
  const selected = state.bodies.find(b => b.id === state.selectedId);
  const save = async () => {
    try { await saveExperiment(sim.saveRecord()); refreshExperiments(); setToast('实验已保存到本地实验库'); }
    catch { setToast('保存失败：浏览器本地存储不可用'); }
  };
  const loadRecord = (record: Experiment) => { sim.loadRecord(record); setToast(`已载入「${record.name}」`); };
  const duplicate = async (record: Experiment) => {
    await saveExperiment({ ...record, id: crypto.randomUUID(), name: `${record.name} 副本`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); refreshExperiments();
  };
  const remove = async (id: string) => { await deleteExperiment(id); refreshExperiments(); setToast('实验已从本地库删除'); };
  const clippedTrails = Object.fromEntries(Object.entries(state.trails).map(([id, points]) => [id, points.slice(-trailLength)]));
  const primary = selected ? state.bodies.filter(b => b.id !== selected.id).sort((a, b) => b.mass - a.mass)[0] : undefined;
  return <div className="app-shell">
    <Header name={state.experimentName} onName={sim.setName} tab={tab} onTab={setTab} onSave={() => void save()} onExport={() => exportExperimentJSON(sim.saveRecord())} onExperiments={() => setModal('library')} onSettings={() => setModal('settings')} onMenu={() => setDrawer(!drawer)} saved={!state.dirty}/>
    <div className={`workspace ${tab === 'analysis' ? 'analysis-workspace' : ''}`}>
      <div className="universe-layout" hidden={tab !== 'universe'}>
        {drawer && <button className="drawer-backdrop" aria-label="关闭面板" onClick={() => setDrawer(false)}/>}
        <div className={`sidebar-wrap ${drawer ? 'drawer-open' : ''}`}><Sidebar bodies={state.bodies} selectedId={state.selectedId} onSelect={sim.select} onFocus={focusBody} onAdd={() => setModal('create')} onPreset={() => { setDrawer(false); setModal('presets'); }} onDuplicate={sim.duplicateBody} onRemove={sim.removeBody} onClose={() => setDrawer(false)}/></div>
        <main className="universe-main">
          <div className="scene-toolbar"><div className="view-title"><span className="status-dot"/><span>实时宇宙视图</span><span className="view-coordinate">惯性坐标系 · XY 轨道平面</span></div><div className="view-actions"><button className="view-select" onClick={() => setShowViewOptions(!showViewOptions)}><Layers3 size={14}/><span>视图选项</span><ChevronDown size={12}/></button><IconButton label="切换透视或俯视" onClick={() => setViewMode(viewMode === 'perspective' ? 'top' : 'perspective')} active={viewMode === 'top'}><Box size={16}/></IconButton><IconButton label="全屏视图" onClick={() => { const el = document.querySelector('.universe-main'); if (document.fullscreenElement) void document.exitFullscreen(); else void el?.requestFullscreen().catch(() => setToast('浏览器不支持全屏模式')); }}><Maximize2 size={15}/></IconButton></div></div>
          <div className="scene-stage">
            <UniverseScene bodies={state.bodies} trails={clippedTrails} selectedId={state.selectedId} onSelect={sim.select} showOrbits={showOrbits} showLabels={showLabels} vectorMode={vectorMode} focusRequest={focus} viewMode={viewMode} softening={state.config.softening} showBarycenter={showBarycenter}/>
            {showGrid && <div className="screen-grid" aria-hidden="true"/>}
            {showViewOptions && <div className="view-options"><div className="subheading">场景显示<button onClick={() => setShowViewOptions(false)} aria-label="关闭视图选项"><X size={13}/></button></div><label><input type="checkbox" checked={showOrbits} onChange={e => setShowOrbits(e.target.checked)}/><Orbit size={14}/>计算轨迹</label><label><input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)}/><Tag size={14}/>天体标签</label><label><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)}/><Grid2X2 size={14}/>坐标参考网格</label><label><input type="checkbox" checked={showBarycenter} onChange={e => setShowBarycenter(e.target.checked)}/><Crosshair size={14}/>系统质心</label><div className="trail-control"><span>轨迹保留长度</span><select value={trailLength} onChange={e => setTrailLength(Number(e.target.value))}><option value={100}>100 点</option><option value={500}>500 点</option><option value={2000}>2,000 点</option></select></div><button className="text-link" onClick={sim.clearTrails}>清除现有轨迹 →</button></div>}
            <div className="scene-info"><span className="eyebrow">NEWTONIAN N-BODY</span><div><span>{state.bodies.length} 个天体</span><i/><span>64-bit 浮点</span></div><p>万有引力 · 全相互作用</p></div>
            <div className="camera-controls"><IconButton label="旋转视角" active onClick={() => setToast('鼠标左键拖拽旋转视角')}><Rotate3D size={16}/></IconButton><IconButton label="平移视角" onClick={() => setToast('鼠标右键拖拽平移；滚轮缩放')}><Move3D size={16}/></IconButton><IconButton label="聚焦选中天体" onClick={() => selected && focusBody(selected.id)} disabled={!selected}><Crosshair size={16}/></IconButton></div>
            <div className="vector-legend"><label><span>矢量叠加</span><select value={vectorMode} onChange={e => setVectorMode(e.target.value as typeof vectorMode)}><option value="none">隐藏矢量</option><option value="velocity">速度方向</option><option value="acceleration">加速度方向</option><option value="gravity">引力矢量</option></select></label>{vectorMode !== 'none' && <small>方向真实 · 长度按天体视觉半径归一化</small>}</div>
            <div className="scene-bottom-left"><span><MousePointer2 size={12}/>拖拽旋转</span><span>滚轮缩放</span><span>右键平移</span></div>
            <div className="scale-indicator"><Ruler size={14}/><div/><span>1 AU = 30 scene units</span></div>
            <div className="scene-model-note">位置按 AU 等比例 · 天体尺寸为感知缩放 · 非真实比例</div>
          </div>
          <div className="selection-strip"><div><CircleDot size={14}/><span>{selected?.name ?? '未选择天体'}</span></div><div><span>相对距离</span><strong>{selected && primary ? formatDistance(distance(selected.position, primary.position)) : '—'}</strong></div><div><span>速度</span><strong>{selected ? formatSpeed(length(selected.velocity)) : '—'}</strong></div><div><span>质量</span><strong>{selected ? `${selected.mass.toExponential(3)} kg` : '—'}</strong></div><button onClick={() => setTab('analysis')}>查看完整数据 <span>↗</span></button></div>
          <TimeControls running={state.running} time={state.time} speed={state.speed} config={state.config} energy={state.sample.energy} error={state.sample.relativeEnergyError} onPlay={sim.play} onStep={sim.step} onReset={sim.reset} onSpeed={sim.setSpeed} onSettings={() => setModal('settings')} sampleCount={state.samples.length} onExport={() => setTab('analysis')}/>
        </main>
        <Inspector body={selected} bodies={state.bodies} onUpdate={sim.updateBody} onFocus={() => selected && focusBody(selected.id)} softening={state.config.softening}/>
      </div>
      {tab === 'analysis' && <AnalysisCenter bodies={state.bodies} samples={state.samples} name={state.experimentName} experiments={experiments} onLoadExperiment={id => { const record = experiments.find(e => e.id === id); if (record) loadRecord(record); }}/>} 
    </div>
    <footer className="status-bar"><span><span className={`status-dot ${state.running ? 'active' : ''}`}/>{state.error ? '模拟已暂停' : state.running ? '模拟运行中' : '模拟已就绪'}</span><span>积分器 <strong>{state.config.integrator === 'verlet' ? 'Velocity Verlet' : 'Semi-implicit Euler'}</strong></span><span>ε <strong>{state.config.softening.toExponential(1)} m</strong></span><span className="status-spacer"/><span>Newtonian gravity · Non-relativistic</span><span className="version">COSMOS v1.0</span></footer>
    {state.error && <div className="simulation-error" role="alert"><AlertTriangle size={18}/><span>{state.error}</span><button onClick={sim.reset}>恢复初始状态</button><IconButton label="关闭错误提示" onClick={sim.play}><X size={15}/></IconButton></div>}
    {state.events.length > 0 && <div className="event-toast"><CircleDot size={18}/><div><strong>检测到碰撞事件</strong><span>{state.events.at(-1)?.bodies.join(' ↔ ')} · 相对速度 {formatSpeed(state.events.at(-1)?.relativeSpeed ?? 0)}</span></div><button onClick={sim.clearEvents}>知道了</button></div>}
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
    {modal === 'create' && <BodyCreator bodies={state.bodies} onClose={() => setModal(null)} onCreate={sim.addBody}/>}
    {modal === 'presets' && <PresetLab onClose={() => setModal(null)} onLoad={sim.loadBodies}/>}
    {modal === 'settings' && <Settings config={state.config} onUpdate={sim.updateConfig} onClose={() => setModal(null)}/>}
    {modal === 'library' && <ExperimentLibrary experiments={experiments} currentName={state.experimentName} onClose={() => setModal(null)} onNew={() => { sim.loadBodies(solarSystem(), state.config, '未命名实验'); setModal(null); setTab('universe'); }} onSaveAs={() => { void save(); setModal(null); }} onLoad={loadRecord} onDuplicate={duplicate} onDelete={remove} onImport={async record => { await saveExperiment(record); loadRecord(record); refreshExperiments(); }}/>}
  </div>;
}
