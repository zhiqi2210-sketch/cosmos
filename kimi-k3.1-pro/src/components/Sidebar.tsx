import { useState } from 'react';
import { Atom, Circle, Copy, Crosshair, Globe2, Moon, Orbit, Plus, Rocket, Search, Sparkles, Trash2, X } from 'lucide-react';
import type { CelestialBody } from '../physics/types';
import { IconButton, SectionTitle } from './UI';

const icons = { star: Sparkles, planet: Globe2, moon: Moon, asteroid: Circle, comet: Rocket, blackHole: Orbit };
const labels = { star: '恒星', planet: '行星', moon: '卫星', asteroid: '小行星', comet: '彗星', blackHole: '黑洞' };
export default function Sidebar({ bodies, selectedId, onSelect, onFocus, onAdd, onPreset, onDuplicate, onRemove, onClose }: {
  bodies: CelestialBody[]; selectedId: string | null; onSelect: (id: string) => void; onFocus: (id: string) => void;
  onAdd: () => void; onPreset: () => void; onDuplicate: (id: string) => void; onRemove: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = bodies.filter(b => b.name.toLowerCase().includes(query.toLowerCase()));
  return <aside className="left-panel panel">
    <div className="panel-heading"><span className="eyebrow">SCENE EXPLORER</span><IconButton label="关闭场景面板" onClick={onClose} className="drawer-close"><X size={16}/></IconButton><SectionTitle action={<IconButton label="创建天体" onClick={onAdd}><Plus size={16}/></IconButton>}>场景对象 <span className="count">{bodies.length}</span></SectionTitle></div>
    <div className="search-box"><Search size={14}/><input placeholder="搜索天体…" value={query} onChange={e => setQuery(e.target.value)} aria-label="搜索天体"/></div>
    <div className="body-list">{filtered.map(body => {
      const Icon = icons[body.type];
      return <div key={body.id} className={`body-row ${selectedId === body.id ? 'selected' : ''}`}>
        <button className="body-main" onClick={() => onSelect(body.id)}><span className="body-icon" style={{ '--body-color': body.color } as React.CSSProperties}><Icon size={16}/></span><span className="body-label"><strong>{body.name}</strong><small>{labels[body.type]}{body.isStatic ? ' · 固定' : ''}</small></span><span className="selection-mark"/></button>
        <div className="body-actions"><IconButton label={`聚焦${body.name}`} onClick={() => onFocus(body.id)}><Crosshair size={13}/></IconButton><IconButton label={`复制${body.name}`} onClick={() => onDuplicate(body.id)}><Copy size={13}/></IconButton><IconButton label={`删除${body.name}`} onClick={() => onRemove(body.id)} disabled={bodies.length <= 1}><Trash2 size={13}/></IconButton></div>
      </div>;
    })}</div>
    {!filtered.length && <p className="list-empty">没有匹配的天体</p>}
    <button className="create-button" onClick={onAdd}><Plus size={16}/>创建新天体<span>＋</span></button>
    <div className="presets-block"><div className="subheading"><span>实验预设</span><span className="tiny-tag">IC</span></div><button className="preset-feature" onClick={onPreset}><div className="preset-art"><Orbit size={35} strokeWidth={0.8}/><span/><span/></div><div><strong>探索经典系统</strong><p>双体 · 三体 · 太阳系</p></div><span>↗</span></button><button className="text-link" onClick={onPreset}>查看全部实验模板 <span>→</span></button></div>
    <div className="sidebar-footer"><span className="status-dot"/><span>本地模拟环境</span><Atom size={13}/><span className="mono">SI</span></div>
  </aside>;
}
