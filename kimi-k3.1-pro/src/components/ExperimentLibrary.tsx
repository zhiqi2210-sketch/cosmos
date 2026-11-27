import { useRef, useState } from 'react';
import { Copy, Download, FileJson, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import type { Experiment } from '../physics/types';
import { exportExperimentJSON } from '../utils/export';
import { IconButton, Modal } from './UI';

export default function ExperimentLibrary({ experiments, currentName, onClose, onNew, onSaveAs, onLoad, onDuplicate, onDelete, onImport }: {
  experiments: Experiment[]; currentName: string; onClose: () => void; onNew: () => void; onSaveAs: () => void; onLoad: (record: Experiment) => void;
  onDuplicate: (record: Experiment) => Promise<void>; onDelete: (id: string) => Promise<void>; onImport: (record: Experiment) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const importFile = async (file: File) => {
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object') throw new Error();
      const data = raw as Partial<Experiment>;
      if (!data.name || !Array.isArray(data.bodies) || !data.config || !Array.isArray(data.initialBodies)) throw new Error();
      if (!['verlet', 'euler'].includes(data.config.integrator) || !Number.isFinite(data.config.dt) || data.config.dt <= 0 || !Number.isFinite(data.config.softening) || data.config.softening < 0 || !['elastic', 'inelastic', 'merge'].includes(data.config.collisionModel) || typeof data.config.collisionsEnabled !== 'boolean') throw new Error();
      const validVector = (v: unknown) => !!v && typeof v === 'object' && Object.values(v).length === 3 && Object.values(v).every(n => typeof n === 'number' && Number.isFinite(n));
      if (data.bodies.length === 0 || data.bodies.some(b => !b.id || !b.name || !['star','planet','moon','asteroid','comet','blackHole'].includes(b.type) || !Number.isFinite(b.mass) || b.mass <= 0 || !Number.isFinite(b.radius) || b.radius <= 0 || !validVector(b.position) || !validVector(b.velocity) || !validVector(b.acceleration))) throw new Error();
      if (data.initialBodies.length === 0 || data.initialBodies.some(b => !b.id || !Number.isFinite(b.mass) || b.mass <= 0 || !validVector(b.position) || !validVector(b.velocity))) throw new Error();
      if (data.samples && (!Array.isArray(data.samples) || data.samples.some(s => !Number.isFinite(s.time) || !Number.isFinite(s.energy) || !Array.isArray(s.bodies)))) throw new Error();
      await onImport({ ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), samples: Array.isArray(data.samples) ? data.samples : [], time: Number(data.time) || 0 } as Experiment);
      onClose();
    } catch { setError('无法导入：请使用 COSMOS 导出且包含有效初始条件的 JSON 文件。'); }
  };
  return <Modal title="实验管理" eyebrow="LOCAL EXPERIMENT LIBRARY" onClose={onClose} wide>
    <div className="library-toolbar"><span><span className="status-dot"/>IndexedDB 本地存储 · 无需账户</span><div><button className="button secondary" onClick={onNew}><Plus size={14}/>新建实验</button><button className="button secondary" onClick={() => fileRef.current?.click()}><Upload size={14}/>导入 JSON</button><input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = ''; }}/></div></div>
    <div className="current-experiment"><div><span className="eyebrow">CURRENT WORKSPACE</span><h3>{currentName}</h3></div><button className="button primary" onClick={onSaveAs}><FileJson size={15}/>另存当前实验</button></div>
    <div className="experiment-records">{experiments.length === 0 ? <div className="empty-library"><FolderOpen size={32}/><h3>还没有保存的实验</h3><p>保存当前初始条件、模拟状态和历史数据，随时继续研究。</p></div> : experiments.map(record => <article className="experiment-record" key={record.id}><div className="record-icon"><FileJson size={21}/></div><div className="record-main"><h3>{record.name}</h3><p>{record.bodies.length} 个天体 · {record.config.integrator === 'verlet' ? 'Velocity Verlet' : 'Semi-implicit Euler'} · Δt {record.config.dt}s</p><small>更新于 {new Date(record.updatedAt).toLocaleString('zh-CN')} · {record.samples.length} 个样本</small></div><div className="record-actions"><button className="button secondary" onClick={() => { onLoad(record); onClose(); }}><FolderOpen size={14}/>载入</button><IconButton label={`复制${record.name}`} onClick={() => void onDuplicate(record)}><Copy size={15}/></IconButton><IconButton label={`导出${record.name}`} onClick={() => exportExperimentJSON(record)}><Download size={15}/></IconButton><IconButton label={`删除${record.name}`} onClick={() => void onDelete(record.id)}><Trash2 size={15}/></IconButton></div></article>)}</div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="library-note">保存内容包括初始天体、当前状态、积分算法、时间步长、软化参数、模拟时间与最多 3000 个历史样本。复制实验会生成独立 ID。</div>
  </Modal>;
}
