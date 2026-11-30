import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'

/**
 * 物理推进循环。
 * 独立于 React Three Fiber 的 useFrame 挂载，因此即使 WebGL 不可用、
 * 3D 场景初始化失败，N 体计算与数据分析仍然照常运行。
 *
 * v2 变化：
 *  - 每帧受计算预算限制（默认 12 ms），超预算时给出 throttled 状态而不是悄悄丢时间；
 *  - 合并碰撞后立即同步 store 数组引用，消灭「幽灵天体」；
 *  - 数值失稳时自动暂停并把错误交给 UI 横幅。
 */
export default function PhysicsLoop() {
  const pausedRef = useRef(useStore.getState().paused)
  const speedRef = useRef(useStore.getState().speed)
  const bodiesRef = useRef(useStore.getState().bodies)
  const uiTimer = useRef(0)
  const metricTimer = useRef(0)
  const toastTimer = useRef(0)

  useEffect(() => {
    const unsub = useStore.subscribe((s) => {
      pausedRef.current = s.paused
      speedRef.current = s.speed
      if (s.bodies !== bodiesRef.current) {
        bodiesRef.current = s.bodies
        controller.sync(s.bodies)
      }
    })
    return unsub
  }, [])

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.12)
      last = now
      const bodies = bodiesRef.current
      if (!pausedRef.current && !controller.error) {
        controller.advance(bodies, dt, speedRef.current)
      }

      const events = controller.drainEvents()
      if (events.length) {
        // 合并碰撞会就地 splice 天体数组，必须让 store 换新引用并同步选中项
        useStore.getState().syncStructures()
        for (const e of events) {
          if (e.type === 'collision' && now - toastTimer.current > 600) {
            toastTimer.current = now
            const ev = e.event
            if (ev.kind === 'merge') {
              useStore.getState().pushToast(
                '天体合并',
                `${ev.aName} + ${ev.bName} → 完全非弹性合并（相对速度 ${((ev.relativeSpeed ?? 0) / 1000).toFixed(1)} km/s）`,
                'warning',
              )
            } else if (ev.kind === 'elastic') {
              useStore.getState().pushToast(
                '弹性碰撞',
                `${ev.aName} ↔ ${ev.bName} · ${((ev.relativeSpeed ?? 0) / 1000).toFixed(1)} km/s`,
                'info',
              )
            } else {
              useStore.getState().pushToast('非弹性碰撞', `${ev.aName} ↔ ${ev.bName}`, 'info')
            }
          }
        }
      }

      if (controller.error) {
        if (!useStore.getState().simError) {
          useStore.getState().setSimError(controller.error)
          useStore.getState().setPaused(true)
        }
      }

      uiTimer.current += dt
      if (uiTimer.current > 0.1) {
        uiTimer.current = 0
        useStore.getState().setSnapshot(controller.snapshot, controller.time)
      }
      if (useStore.getState().analysisOpen) {
        metricTimer.current += dt
        if (metricTimer.current > 0.35) {
          metricTimer.current = 0
          useStore.getState().setSnapshot(controller.snapshot, controller.time, controller.metrics)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return null
}
