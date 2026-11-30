import { Component, useEffect, type ReactNode } from 'react'
import { Camera, Grid3x3, Maximize2, PanelLeft, PanelRight, Target, Triangle, AlertTriangle, RotateCcw, X, Box } from 'lucide-react'
import TopBar from './components/TopBar'
import LeftPanel from './components/LeftPanel'
import RightPanel from './components/RightPanel'
import BottomBar from './components/BottomBar'
import AnalysisPanel from './components/AnalysisPanel'
import ExperimentManager from './components/ExperimentManager'
import { SettingsModal, HelpModal, TestPanel, AboutModal } from './components/Dialogs'
import Toasts from './components/Toasts'
import UniverseCanvas from './scenes/UniverseCanvas'
import PhysicsLoop from './components/PhysicsLoop'
import { IconButton } from './components/ui'
import { useStore } from './store/useStore'
import { refreshExperimentList } from './storage/experiments'
import { findPreset } from './physics/presets'
import { devFlags } from './utils/devFlags'

class CanvasBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            color: 'var(--muted)',
            textAlign: 'center',
            padding: 24,
          }}
        >
          <Triangle size={28} color="var(--warn)" />
          <div style={{ fontSize: 14, color: 'var(--text)' }}>3D 场景初始化失败</div>
          <div style={{ fontSize: 11, maxWidth: 440, lineHeight: 1.7 }}>
            当前浏览器或设备可能不支持 WebGL2。物理计算与数据分析仍在后台正常运行，可以在「数据处理」中导出结果。
            <br />
            <span style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>{String(this.state.error.message || this.state.error)}</span>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function MobileControls() {
  const setMobilePanel = useStore((s) => s.setMobilePanel)
  const mobilePanel = useStore((s) => s.mobilePanel)
  return (
    <>
      <button
        className="icon-btn mobile-only"
        title="场景面板"
        onClick={() => setMobilePanel(mobilePanel === 'left' ? 'none' : 'left')}
        style={{
          position: 'absolute',
          left: 12,
          bottom: 82,
          zIndex: 28,
          background: 'rgba(10,16,30,.85)',
          border: '1px solid var(--line)',
        }}
      >
        <PanelLeft size={16} />
      </button>
      <button
        className="icon-btn mobile-only"
        title="检查器"
        onClick={() => setMobilePanel(mobilePanel === 'right' ? 'none' : 'right')}
        style={{
          position: 'absolute',
          right: 12,
          bottom: 82,
          zIndex: 28,
          background: 'rgba(10,16,30,.85)',
          border: '1px solid var(--line)',
        }}
      >
        <PanelRight size={16} />
      </button>
    </>
  )
}

/** 视口右上角的视图工具条 */
function ViewportTools() {
  const viewMode = useStore((s) => s.viewMode)
  const setViewMode = useStore((s) => s.setViewMode)
  const showGrid = useStore((s) => s.showGrid)
  const showBarycenter = useStore((s) => s.showBarycenter)
  const setShow = useStore((s) => s.setShow)
  const requestRequest = useStore((s) => s.requestCapture)
  const requestFit = useStore((s) => s.requestFit)

  return (
    <div className="viewport-tools">
      <button
        className={`icon-btn ${viewMode === 'top' ? 'active' : ''}`}
        title="透视 / 俯视切换"
        onClick={() => setViewMode(viewMode === 'top' ? 'perspective' : 'top')}
      >
        <Box size={14} />
      </button>
      <button
        className={`icon-btn ${showGrid ? 'active' : ''}`}
        title="坐标网格"
        onClick={() => setShow('showGrid', !showGrid)}
      >
        <Grid3x3 size={14} />
      </button>
      <button
        className={`icon-btn ${showBarycenter ? 'active' : ''}`}
        title="系统质心"
        onClick={() => setShow('showBarycenter', !showBarycenter)}
      >
        <Target size={14} />
      </button>
      <button className="icon-btn" title="适配视图 (F)" onClick={() => requestFit()}>
        <Maximize2 size={14} />
      </button>
      <button className="icon-btn" title="导出当前画面 PNG (P)" onClick={requestRequest}>
        <Camera size={14} />
      </button>
    </div>
  )
}

/** 数值失稳 / 精度警告横幅 */
function SimulationBanner() {
  const simError = useStore((s) => s.simError)
  const simWarning = useStore((s) => s.simWarning)
  const resetSimulation = useStore((s) => s.resetSimulation)
  const dismiss = useStore((s) => s.dismissSimError)

  if (!simError && !simWarning) return null
  return (
    <div className={`sim-banner ${simError ? 'danger' : 'warn'}`}>
      <AlertTriangle size={15} />
      <div className="sim-banner-text">
        <b>{simError ? '模拟已暂停：数值状态异常' : '精度警告'}</b>
        <span>{simError ? simError.message : simWarning}</span>
      </div>
      {simError && (
        <button className="btn sm" onClick={resetSimulation}>
          <RotateCcw size={12} /> 恢复初始状态
        </button>
      )}
      <button className="mini-btn" title="关闭" onClick={dismiss}>
        <X size={13} />
      </button>
    </div>
  )
}

export default function App() {
  const loadPreset = useStore((s) => s.loadPreset)
  const togglePaused = useStore((s) => s.togglePaused)
  const stepOnce = useStore((s) => s.stepOnce)
  const resetSimulation = useStore((s) => s.resetSimulation)
  const requestFit = useStore((s) => s.requestFit)
  const setMobilePanel = useStore((s) => s.setMobilePanel)
  const closePanels = useStore((s) => s.closePanels)
  const mobilePanel = useStore((s) => s.mobilePanel)
  const viewMode = useStore((s) => s.viewMode)
  const setViewMode = useStore((s) => s.setViewMode)
  const requestCapture = useStore((s) => s.requestCapture)

  useEffect(() => {
    // 移除首屏加载占位
    document.getElementById('boot')?.remove()

    // URL 深链：?preset=solar-inner&focus=地球&paused=1&analysis=1&view=top
    const q = new URLSearchParams(window.location.search)
    const preset = q.get('preset')
    loadPreset(preset && findPreset(preset) ? preset : 'solar')
    refreshExperimentList()
    if (q.get('paused') === '1') useStore.getState().setPaused(true)
    if (q.get('analysis') === '1') useStore.getState().togglePanel('analysisOpen')
    if (q.get('view') === 'top') setViewMode('top')
    const focusName = q.get('focus')
    if (focusName) {
      devFlags.instantFocus = true
      window.setTimeout(() => {
        const b = useStore.getState().bodies.find((x) => x.name === focusName)
        if (b) useStore.getState().focusBody(b.id)
      }, 500)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if (e.code === 'Escape') {
        closePanels()
        return
      }
      if (typing) return
      if (e.code === 'Space') {
        e.preventDefault()
        togglePaused()
      } else if (e.code === 'KeyS') {
        e.preventDefault()
        useStore.getState().setPaused(true)
        stepOnce()
      } else if (e.code === 'KeyR') {
        resetSimulation()
      } else if (e.code === 'KeyF') {
        requestFit()
      } else if (e.code === 'KeyG') {
        setViewMode(useStore.getState().viewMode === 'top' ? 'perspective' : 'top')
      } else if (e.code === 'KeyP') {
        requestCapture()
      } else if (e.key === '?') {
        useStore.getState().togglePanel('helpOpen')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePaused, stepOnce, resetSimulation, requestFit, closePanels, setViewMode, requestCapture])

  return (
    <div className="app">
      <PhysicsLoop />
      <TopBar />
      <div className="viewport">
        <CanvasBoundary>
          <UniverseCanvas />
        </CanvasBoundary>
        <ViewportTools />
        <SimulationBanner />
        <LeftPanel />
        <RightPanel />
        <BottomBar />
        <MobileControls />
        {mobilePanel !== 'none' && <div className="drawer-backdrop" onClick={() => setMobilePanel('none')} />}
        {viewMode === 'top' && <div className="view-badge">俯视图 · 按 G 返回透视</div>}
      </div>
      <AnalysisPanel />
      <ExperimentManager />
      <SettingsModal />
      <HelpModal />
      <AboutModal />
      <TestPanel />
      <Toasts />
    </div>
  )
}
