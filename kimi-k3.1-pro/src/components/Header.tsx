import { Activity, Beaker, ChevronDown, Database, Download, Menu, Orbit, Save, Settings } from 'lucide-react';
import { IconButton } from './UI';

export default function Header({ name, onName, tab, onTab, onSave, onExport, onExperiments, onSettings, onMenu, saved }: {
  name: string; onName: (v: string) => void; tab: 'universe' | 'analysis'; onTab: (v: 'universe' | 'analysis') => void;
  onSave: () => void; onExport: () => void; onExperiments: () => void; onSettings: () => void; onMenu: () => void; saved: boolean;
}) {
  return <header className="app-header">
    <IconButton label="打开场景面板" onClick={onMenu} className="mobile-menu"><Menu size={19}/></IconButton>
    <div className="brand"><div className="brand-symbol"><Orbit size={26} strokeWidth={1.25}/><span/></div><div><h1>COSMOS<span className="brand-dot">®</span></h1><p>ASTROPHYSICS LABORATORY</p></div></div>
    <div className="header-separator"/>
    <div className="experiment-title"><span>当前实验 <i className={saved ? 'saved-dot' : 'unsaved-dot'}/></span><div><input value={name} onChange={e => onName(e.target.value)} aria-label="实验名称" maxLength={48}/><ChevronDown size={13}/></div></div>
    <nav className="workspace-tabs" aria-label="工作区"><button className={tab === 'universe' ? 'active' : ''} onClick={() => onTab('universe')}><Orbit size={15}/>宇宙视图</button><button className={tab === 'analysis' ? 'active' : ''} onClick={() => onTab('analysis')}><Activity size={15}/>数据分析</button></nav>
    <div className="header-actions"><button className="experiment-library" onClick={onExperiments}><Database size={15}/><span>实验库</span></button><button className="save-button" onClick={onSave}><Save size={15}/>保存实验</button><IconButton label="导出实验 JSON" onClick={onExport}><Download size={16}/></IconButton><IconButton label="物理引擎设置" onClick={onSettings}><Settings size={17}/></IconButton><div className="lab-badge" title="本地运行 · 无需服务器"><Beaker size={13}/><span>LAB</span></div></div>
  </header>;
}
