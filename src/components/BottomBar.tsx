import { Pause, Play, RotateCcw, SkipForward, Gauge } from 'lucide-react'
import { useStore } from '../store/useStore'
import { formatSimTime, formatSpeedRate, sci } from '../utils/format'
import { IconButton, Slider } from './ui'
import { INTEGRATOR_LABELS } from '../physics/integrators'
import { useEffect, useRef, useState } from 'react'

export default function BottomBar() {
  const paused = useStore((s) => s.paused)
  const togglePaused = useStore((s) => s.togglePaused)
  const resetSimulation = useStore((s) => s.resetSimulation)
  const stepOnce = useStore((s) => s.stepOnce)
  const speed = useStore((s) => s.speed)
  const setSpeed = useStore((s) => s.setSpeed)
  const simTime = useStore((s) => s.simTime)
  const snapshot = useStore((s) => s.snapshot)
  const params = useStore((s) => s.params)
  const uiTick = useStore((s) => s.uiTick)
  void uiTick

  const [fps, setFps] = useState(60)
  const last = useRef(performance.now())
  const frames = useRef(0)

  useEffect(() => {
    let raf = 0
    const loop = () => {
      const now = performance.now()
      frames.current++
      if (now - last.current > 800) {
        setFps(Math.round((frames.current * 1000) / (now - last.current)))
        frames.current = 0
        last.current = now
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const t = formatSimTime(simTime)
  const errPct = snapshot.energyError * 100

  return (
    <div className="bottombar">
      <div className="transport">
        <IconButton title="恢复初始状态" onClick={resetSimulation}>
          <RotateCcw size={15} />
        </IconButton>
        <IconButton
          className="play-btn"
          title={paused ? '继续模拟' : '暂停模拟'}
          onClick={togglePaused}
        >
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </IconButton>
        <IconButton title="单步推进" onClick={stepOnce} disabled={!paused}>
          <SkipForward size={15} />
        </IconButton>
      </div>

      <div className="time-block">
        <div className="time-main">
          {t.value}
          <small>{t.unit}</small>
        </div>
        <div className="time-sub">模拟时间 · {paused ? '已暂停' : '运行中'}</div>
      </div>

      <div className="speed-block">
        <div className="speed-head">
          <span>模拟速度</span>
          <b>{formatSpeedRate(speed)}</b>
        </div>
        <Slider
          logarithmic
          min={0.02}
          max={3650}
          value={speed}
          onChange={(v) => setSpeed(Math.round(v * 100) / 100)}
        />
      </div>

      <div className="meta-chips">
        <div className="meta-chip">
          <span>Δt</span>
          <b>{params.dt >= 3600 ? `${params.dt / 3600} h` : `${params.dt} s`}</b>
        </div>
        <div className="meta-chip">
          <span>积分器</span>
          <b>{INTEGRATOR_LABELS[params.integrator].split(' ')[0]}</b>
        </div>
        <div className="meta-chip">
          <span>ΔE</span>
          <b style={{ color: errPct > 0.1 ? 'var(--warn)' : 'var(--accent)' }}>
            {errPct < 1e-6 ? '<1e-6' : errPct.toExponential(1)}%
          </b>
        </div>
        <div className="meta-chip">
          <span>FPS</span>
          <b>{fps}</b>
        </div>
      </div>
    </div>
  )
}
