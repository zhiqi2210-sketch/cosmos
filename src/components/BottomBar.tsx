import { Pause, Play, RotateCcw, SkipForward, Activity } from 'lucide-react'
import { useStore } from '../store/useStore'
import { formatSimTime, formatSpeedRate } from '../utils/format'
import { IconButton, Slider } from './ui'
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
  const dtEff = snapshot.effectiveDt || params.dt
  const adaptiveActive = params.adaptive && dtEff < params.dt * 0.98

  return (
    <div className="bottombar">
      <div className="transport">
        <IconButton title="恢复初始状态 (R)" onClick={resetSimulation}>
          <RotateCcw size={15} />
        </IconButton>
        <IconButton className="play-btn" title={paused ? '继续模拟 (Space)' : '暂停模拟 (Space)'} onClick={togglePaused}>
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </IconButton>
        <IconButton title="单步推进 (S)" onClick={stepOnce} disabled={!paused}>
          <SkipForward size={15} />
        </IconButton>
      </div>

      <div className="time-block">
        <div className="time-main">
          {t.value}
          <small>{t.unit}</small>
        </div>
        <div className="time-sub">模拟时间 · {paused ? '已暂停' : snapshot.throttled ? '推进受限' : '运行中'}</div>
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
        <div className="meta-chip" title={adaptiveActive ? `自适应已把步长缩小到 ${dtEff.toFixed(1)} s` : '设定步长'}>
          <span>Δt{adaptiveActive ? '·自适应' : ''}</span>
          <b style={{ color: adaptiveActive ? 'var(--warn)' : undefined }}>
            {dtEff >= 3600 ? `${(dtEff / 3600).toFixed(2)} h` : `${dtEff.toFixed(0)} s`}
          </b>
        </div>
        <div className="meta-chip" title={`每帧最大 ${params.maxStepsPerFrame} 步 · 当前每秒 ${Math.round(snapshot.stepsPerSecond)} 步`}>
          <span>步/s</span>
          <b>{snapshot.stepsPerSecond < 10 ? snapshot.stepsPerSecond.toFixed(1) : Math.round(snapshot.stepsPerSecond)}</b>
        </div>
        <div className="meta-chip" title="相对能量误差（相对当前基线 E₀）">
          <span>ΔE</span>
          <b style={{ color: errPct > 0.1 ? 'var(--warn)' : 'var(--accent)' }}>
            {errPct < 1e-6 ? '<1e-6' : errPct.toExponential(1)}%
          </b>
        </div>
        {snapshot.throttled && (
          <div className="meta-chip warn" title="每帧计算预算不足，模拟时间推进慢于请求">
            <span>预算</span>
            <b>
              <Activity size={11} /> 受限
            </b>
          </div>
        )}
        <div className="meta-chip">
          <span>FPS</span>
          <b>{fps}</b>
        </div>
      </div>
    </div>
  )
}
