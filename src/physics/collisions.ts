import type { Body, CollisionEvent, CollisionMode } from '../types'

export interface CollisionOptions {
  mode: CollisionMode
  /** 碰撞判定阈值：中心距离 < (r1+r2) * threshold */
  threshold?: number
  /** 弹性碰撞恢复系数，1 = 完全弹性 */
  restitution?: number
}

/**
 * 天体碰撞检测与求解。
 *
 * - merge   完全非弹性碰撞：动量守恒合并，半径按等密度体积守恒 r = (r1³+r2³)^(1/3)
 * - elastic 弹性碰撞近似：沿法线施加冲量，恢复系数 e（默认 1）
 * - none    关闭碰撞
 *
 * 说明：本模块不考虑潮汐、碎裂、熔融等真实物理过程，
 * 合并后的半径仅在"平均密度不变"假设下成立。
 */
export function resolveCollisions(
  bodies: Body[],
  opts: CollisionOptions,
  time = 0,
): CollisionEvent[] {
  const { mode } = opts
  if (mode === 'none') return []
  const threshold = opts.threshold ?? 0.9
  const restitution = opts.restitution ?? 1
  const events: CollisionEvent[] = []

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    if (!a.collisionEnabled) continue
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]
      if (!b.collisionEnabled) continue
      const dx = b.position.x - a.position.x
      const dy = b.position.y - a.position.y
      const dz = b.position.z - a.position.z
      const d2 = dx * dx + dy * dy + dz * dz
      const sumR = (a.radius + b.radius) * threshold
      if (d2 > sumR * sumR || d2 === 0) continue

      if (mode === 'merge') {
        events.push(mergePair(bodies, a, b, time))
        // 合并后数组长度变化，退出内层循环重新开始
        i = bodies.length
        break
      }

      // ---- 弹性碰撞 ----
      const d = Math.sqrt(d2)
      const nx = dx / d
      const ny = dy / d
      const nz = dz / d
      const vRel =
        (a.velocity.x - b.velocity.x) * nx +
        (a.velocity.y - b.velocity.y) * ny +
        (a.velocity.z - b.velocity.z) * nz
      // vRel > 0 表示正在靠近
      if (vRel > 0) {
        const invMassSum = 1 / a.mass + 1 / b.mass
        const impulse = ((1 + restitution) * vRel) / invMassSum
        if (!a.isStatic) {
          a.velocity.x -= (impulse / a.mass) * nx
          a.velocity.y -= (impulse / a.mass) * ny
          a.velocity.z -= (impulse / a.mass) * nz
        }
        if (!b.isStatic) {
          b.velocity.x += (impulse / b.mass) * nx
          b.velocity.y += (impulse / b.mass) * ny
          b.velocity.z += (impulse / b.mass) * nz
        }
        // 位置分离，避免下一帧重复碰撞
        const overlap = sumR - d
        if (overlap > 0) {
          const push = overlap / 2 + sumR * 0.002
          if (!a.isStatic) {
            a.position.x -= nx * push
            a.position.y -= ny * push
            a.position.z -= nz * push
          }
          if (!b.isStatic) {
            b.position.x += nx * push
            b.position.y += ny * push
            b.position.z += nz * push
          }
        }
        events.push({
          kind: 'elastic',
          aId: a.id,
          bId: b.id,
          aName: a.name,
          bName: b.name,
          time,
        })
      }
    }
  }
  return events
}

/** 完全非弹性合并（就地修改数组） */
function mergePair(bodies: Body[], a: Body, b: Body, time: number): CollisionEvent {
  const totalMass = a.mass + b.mass
  const big = a.mass >= b.mass ? a : b
  const small = a.mass >= b.mass ? b : a

  // 质心与动量守恒速度
  const cx = (a.position.x * a.mass + b.position.x * b.mass) / totalMass
  const cy = (a.position.y * a.mass + b.position.y * b.mass) / totalMass
  const cz = (a.position.z * a.mass + b.position.z * b.mass) / totalMass
  const vx = (a.velocity.x * a.mass + b.velocity.x * b.mass) / totalMass
  const vy = (a.velocity.y * a.mass + b.velocity.y * b.mass) / totalMass
  const vz = (a.velocity.z * a.mass + b.velocity.z * b.mass) / totalMass

  const merged: Body = {
    ...big,
    mass: totalMass,
    radius: Math.cbrt(a.radius ** 3 + b.radius ** 3),
    position: { x: cx, y: cy, z: cz },
    velocity: { x: vx, y: vy, z: vz },
    acceleration: { x: 0, y: 0, z: 0 },
    density: totalMass / ((4 / 3) * Math.PI * Math.cbrt(a.radius ** 3 + b.radius ** 3) ** 3),
    name: `${big.name}+${small.name}`,
    isStatic: big.isStatic && small.isStatic,
    collisionEnabled: true,
    luminosity: Math.max(a.luminosity, b.luminosity),
    type: a.type === 'star' || b.type === 'star' ? 'star' : big.type,
  }

  // 先记录保留位置，再删除被合并者，避免 indexOf 在 splice 之后失效
  const idxBig = bodies.indexOf(big)
  const idxSmall = bodies.indexOf(small)
  const keepIdx = Math.min(idxBig, idxSmall)
  bodies.splice(Math.max(idxBig, idxSmall), 1)
  bodies[keepIdx] = merged
  merged.acceleration = { x: 0, y: 0, z: 0 }

  return {
    kind: 'merge',
    aId: a.id,
    bId: b.id,
    aName: a.name,
    bName: b.name,
    time,
    mergedInto: merged.id,
  }
}
