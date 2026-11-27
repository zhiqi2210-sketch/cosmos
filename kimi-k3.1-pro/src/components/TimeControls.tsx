import { Gauge, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { EngineConfig } from '../physics/types';
import { formatEnergy, formatTime } from '../utils/format';
import { IconButton } from './UI';

export default function TimeControls({ running, time, speed, config, energy, error, onPlay, onStep, onReset, onSpeed, onSettings, sampleCount = 1, onExport }: {
  running: boolean; time: number; speed: number; config: EngineConfig; energy: number; error: number;
  onPlay: () => void; onStep: () => void; onReset: () => void; onSpeed: (v: number) => void; onSettings: () => void;
  sampleCount?: number; onExport?: () => void;
}) {
  return <div className="time-console"><div className="transport"><button className={`play-button ${running ? 'running' : ''}`} onClick={onPlay} aria-label={running ? '暂停模拟' : '运行模拟'}>{running ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button><IconButton label="单步推进" onClick={onStep}><SkipForward size={18}/></IconButton><IconButton label="恢复初始状态" onClick={onReset}><RotateCcw size={16}/></IconButton><div className="transport-divider"/><div className="sim-clock"><span>SIMULATION TIME</span><strong>{formatTime(time, true)}</strong></div></div>
    <div className="speed-control"><div><Gauge size={13}/><span>时间倍率</span><select aria-label="常用时间倍率" value={speed} onChange={e => onSpeed(Number(e.target.value))}>{[1, 10, 60, 100, 600, 1000, 3600, 10000, 86400, 100000, 1000000].map(v => <option key={v} value={v}>{v.toLocaleString()}×</option>)}</select></div><input type="range" min="0" max="6" step="0.1" value={Math.log10(speed)} onChange={e => onSpeed(Math.round(10 ** Number(e.target.value)))} aria-label="模拟时间倍率"/><div className="speed-labels"><span>1×</span><span>100×</span><span>10⁴×</span><span>10⁶×</span></div></div>
    <div className="live-physics"><div><span>系统总能量</span><strong>{formatEnergy(energy)}</strong></div><div><span>能量误差</span><strong className={error > 1e-4 ? 'warning-text' : ''}>{(error * 100).toExponential(2)}%</strong></div></div>
    <button className="engine-chip" onClick={onSettings}><span className="status-dot"/><span>{config.integrator === 'verlet' ? 'Velocity Verlet' : 'Semi-implicit Euler'}</span><small>Δt {config.dt.toLocaleString()} s</small></button>
    <div className="simulation-timeline"><span>0</span><div className="timeline-track"><i style={{ width: `${Math.min(100, sampleCount / 30)}%` }}/><b style={{ left: `${Math.min(100, sampleCount / 30)}%` }}/></div><span>{formatTime(time)}</span><small>{sampleCount.toLocaleString()} 个样本</small>{onExport && <button onClick={onExport}>导出数据 ↗</button>}</div>
  </div>;
}
