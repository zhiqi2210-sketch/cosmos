import { Orbit, Save, Settings, HelpCircle, BarChart3, FlaskConical, Layers, Info, Download } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Segmented, Button, IconButton } from './ui'
import type { Mode } from '../types'
import { saveCurrentExperiment } from '../storage/experiments'

const MODES: { value: Mode; label: string }[] = [
  { value: 'universe', label: '宇宙' },
  { value: 'twoBody', label: '双体' },
  { value: 'threeBody', label: '三体' },
  { value: 'collision', label: '碰撞' },
  { value: 'blackhole', label: '黑洞' },
]

/** 每个实验模式的默认预设 */
const MODE_PRESET: Record<Mode, string> = {
  universe: 'solar',
  twoBody: 'binary-circular',
  threeBody: 'three-lagrange',
  collision: 'collision',
  blackhole: 'blackhole',
}

export default function TopBar() {
  const mode = useStore((s) => s.mode)
  const experimentName = useStore((s) => s.experimentName)
  const dirty = useStore((s) => s.dirty)
  const setMode = useStore((s) => s.setMode)
  const loadPreset = useStore((s) => s.loadPreset)
  const setExperimentName = useStore((s) => s.setExperimentName)
  const togglePanel = useStore((s) => s.togglePanel)
  const analysisOpen = useStore((s) => s.analysisOpen)
  const managerOpen = useStore((s) => s.managerOpen)
  const settingsOpen = useStore((s) => s.settingsOpen)
  const helpOpen = useStore((s) => s.helpOpen)
  const aboutOpen = useStore((s) => s.aboutOpen)
  const testsOpen = useStore((s) => s.testsOpen)
  const pushToast = useStore((s) => s.pushToast)

  const changeMode = (m: Mode) => {
    if (m === mode) return
    setMode(m)
    loadPreset(MODE_PRESET[m])
    pushToast('已切换实验模式', '载入该模式的默认实验预设', 'info')
  }

  const save = () => saveCurrentExperiment()

  return (
    <header className="topbar">
      <div className="brand">
        <svg className="brand-mark" viewBox="0 0 32 32" fill="none">
          <ellipse cx="16" cy="16" rx="13.2" ry="5.6" stroke="#3ee6d8" strokeWidth="1.1" transform="rotate(-26 16 16)" opacity="0.85" />
          <ellipse cx="16" cy="16" rx="9.4" ry="4" stroke="#7b8cff" strokeWidth="0.9" transform="rotate(38 16 16)" opacity="0.55" />
          <circle cx="16" cy="16" r="3.1" fill="#7b8cff" />
          <circle cx="16" cy="16" r="1.4" fill="#eaf2ff" />
          <circle cx="27.4" cy="10.2" r="1.5" fill="#3ee6d8" />
        </svg>
        <div className="brand-text">
          <div className="brand-title">COSMOS</div>
          <div className="brand-sub">Interactive Astrophysics Laboratory</div>
        </div>
      </div>

      <div className="exp-title">
        <div className="exp-title-label">当前实验 {dirty ? '· 未保存' : ''}</div>
        <input
          className="exp-title-input"
          value={experimentName}
          onChange={(e) => setExperimentName(e.target.value)}
          spellCheck={false}
        />
      </div>

      <div className="topbar-center">
        <Segmented options={MODES} value={mode} onChange={changeMode} />
      </div>

      <div className="topbar-right">
        <span className="v2-tag">v2 · 融合版</span>
        <IconButton title="实验管理" active={managerOpen} onClick={() => togglePanel('managerOpen')}>
          <Layers size={16} />
        </IconButton>
        <IconButton title="数据分析" active={analysisOpen} onClick={() => togglePanel('analysisOpen')}>
          <BarChart3 size={16} />
        </IconButton>
        <IconButton title="物理自检" className="mobile-hide" active={testsOpen} onClick={() => togglePanel('testsOpen')}>
          <FlaskConical size={16} />
        </IconButton>
        <IconButton title="设置" active={settingsOpen} onClick={() => togglePanel('settingsOpen')}>
          <Settings size={16} />
        </IconButton>
        <IconButton title="关于 / 版本谱系" className="mobile-hide" active={aboutOpen} onClick={() => togglePanel('aboutOpen')}>
          <Info size={16} />
        </IconButton>
        <IconButton title="帮助" className="mobile-hide" active={helpOpen} onClick={() => togglePanel('helpOpen')}>
          <HelpCircle size={16} />
        </IconButton>
        <Button variant="primary" onClick={save} title="保存当前实验到 IndexedDB">
          <Save size={13} />
          <span className="desktop-only">保存实验</span>
        </Button>
      </div>
    </header>
  )
}
