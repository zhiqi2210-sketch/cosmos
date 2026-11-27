import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'

/**
 * 物理推进循环。
 * 独立于 React Three Fiber 的 useFrame 挂载，因此即使 WebGL 不可用、
 * 3D 场景初始化失败，N 体计算与数据分析仍然照常运行。
 */
export default function PhysicsLoop() {
  const pausedRef = useRef(useStore.getState().paused)
  const speedRef = useRef(useStore.getState().speed)
  const bodiesRef = useRef(useStore.getState().bodies)
  const uiTimer = useRef(0)
  const metricTimer = useRef(0)
  const lastToast = useRef(0)

  useEffect(() => {
    const unsubPaused = useStore.subscribe((s) => {
      pausedRef.current = s.paused
      speedRef.current = s.speed
    })
    const unsubBodies = useStore.subscribe((s) => {
      bodiesRef.current = s.bodies
    })
    return () => {
      unsubPaused()
      unsubBodies()
    }
  }, [])

  useEffect(() => {
    const prevBodies = { current: useStore.getState().bodies }
    controller.sync(prevBodies.current)
    const unsub = useStore.subscribe((s) => {
      if (s.bodies !== prevBodies.current) {
        prevBodies.current = s.bodies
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
      if (!pausedRef.current) controller.advance(bodies, dt, speedRef.current)

      const events = controller.drainEvents()
      if (events.length) {
        for (const e of events) {
          if (e.type === 'collision' && e.event.kind === 'merge') {
            if (now - lastToast.current > 400) {
              lastToast.current = now
              useStore.getState().pushToast(
                '天体合并',
                `${e.event.aName} + ${e.event.bName} → 完全非弹性碰撞`,
                'warning',
              )
            }
          }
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
