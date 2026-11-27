import { Component, useEffect, type ReactNode } from 'react'
import { PanelLeft, PanelRight, Triangle } from 'lucide-react'
import TopBar from './components/TopBar'
import LeftPanel from './components/LeftPanel'
import RightPanel from './components/RightPanel'
import BottomBar from './components/BottomBar'
import AnalysisPanel from './components/AnalysisPanel'
import ExperimentManager from './components/ExperimentManager'
import { SettingsModal, HelpModal, TestPanel } from './components/Dialogs'
import Toasts from './components/Toasts'
import UniverseCanvas from './scenes/UniverseCanvas'
import PhysicsLoop from './components/PhysicsLoop'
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
          <div style={{ fontSize: 11, maxWidth: 420, lineHeight: 1.7 }}>
            当前浏览器或设备可能不支持 WebGL2。请尝试更新浏览器或开启硬件加速。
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

export default function App() {
  const loadPreset = useStore((s) => s.loadPreset)
  const togglePaused = useStore((s) => s.togglePaused)
  const stepOnce = useStore((s) => s.stepOnce)
  const resetSimulation = useStore((s) => s.resetSimulation)
  const requestFit = useStore((s) => s.requestFit)
  const setMobilePanel = useStore((s) => s.setMobilePanel)

  useEffect(() => {
    // 支持 URL 参数深链：?preset=solar-inner&focus=地球&paused=1
    const q = new URLSearchParams(window.location.search)
    const preset = q.get('preset')
    loadPreset(preset && findPreset(preset) ? preset : 'solar')
    refreshExperimentList()
    if (q.get('paused') === '1') useStore.getState().setPaused(true)
    if (q.get('analysis') === '1') useStore.setState({ analysisOpen: true })
    const focusName = q.get('focus')
    if (focusName) {
      devFlags.instantFocus = true
      window.setTimeout(() => {
        const b = useStore.getState().bodies.find((x) => x.name === focusName)
        if (b) useStore.getState().focusBody(b.id)
      }, 600)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (e.code === 'Space') {
        e.preventDefault()
        togglePaused()
      } else if (e.code === 'KeyS') {
        stepOnce()
      } else if (e.code === 'KeyR') {
        resetSimulation()
      } else if (e.code === 'KeyF') {
        requestFit()
      } else if (e.code === 'Escape') {
        setMobilePanel('none')
        const s = useStore.getState()
        if (s.analysisOpen || s.managerOpen || s.settingsOpen || s.helpOpen || s.testsOpen) {
          s.togglePanel('analysisOpen')
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePaused, stepOnce, resetSimulation, requestFit, setMobilePanel])

  return (
    <div className="app">
      <PhysicsLoop />
      <TopBar />
      <div className="viewport">
        <CanvasBoundary>
          <UniverseCanvas />
        </CanvasBoundary>
        <LeftPanel />
        <RightPanel />
        <BottomBar />
        <MobileControls />
      </div>
      <AnalysisPanel />
      <ExperimentManager />
      <SettingsModal />
      <HelpModal />
      <TestPanel />
      <Toasts />
    </div>
  )
}
