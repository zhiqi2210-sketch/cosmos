import type { Body, CollisionEvent, CollisionMode } from '../types'

export interface CollisionOptions {
  mode: CollisionMode
  /** 碰撞判定阈值：中心距离 < (r1+r2) * threshold */
  threshold?: number
  /** 弹性碰撞恢复系数，1 = 完全弹性，0 = 完全非弹性 */
  restitution?: number
}

/**
 * 天体碰撞检测与求解。
 *
 * - merge     完全非弹性碰撞：动量守恒合并，半径按等密度体积守恒 r = (r1³+r2³)^(1/3)
 * - inelastic 完全非弹性碰撞（保留两体）：两者取共同质心速度，位置去重叠
 * - elastic   弹性碰撞近似：沿法线施加冲量，恢复系数 e∈[0,1]
 * - none      关闭碰撞
 *
 * 固定天体（isStatic）按无穷大质量处理：会被碰撞、会施力，但速度不被改变。
 * 说明：不含潮汐、碎裂、熔融与连续碰撞检测；合并半径仅在「平均密度不变」假设下成立。
 */
export function resolveCollisions(
  bodies: Body[],
  opts: CollisionOptions,
  time = 0,
): CollisionEvent[] {
  const { mode } = opts
  if (mode === 'none') return []
  const threshold = opts.threshold ?? 0.9
  const restitution = Math.min(1, Math.max(0, opts.restitution ?? 1))
  const events: CollisionEvent[] = []

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    if (!a.collisionEnabled) continue
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]
      if (!b.collisionEnabled) continue
      if (a.isStatic && b.isStatic) continue

      const dx = b.position.x - a.position.x
      const dy = b.position.y - a.position.y
      const dz = b.position.z - a.position.z
      const d2 = dx * dx + dy * dy + dz * dz
      if (!Number.isFinite(d2)) continue // 非有限坐标交给引擎的失稳检测处理
      const sumR = (a.radius + b.radius) * threshold
      if (d2 > sumR * sumR) continue

      const d = Math.sqrt(d2)
      const nx = d > 0 ? dx / d : 1
      const ny = d > 0 ? dy / d : 0
      const nz = d > 0 ? dz / d : 0
      const rvx = b.velocity.x - a.velocity.x
      const rvy = b.velocity.y - a.velocity.y
      const rvz = b.velocity.z - a.velocity.z
      const closingSpeed = -(rvx * nx + rvy * ny + rvz * nz) // >0 表示正在靠近
      const relativeSpeed = Math.hypot(rvx, rvy, rvz)

      if (mode === 'merge') {
        events.push(mergePair(bodies, a, b, time, relativeSpeed))
        // 合并后数组长度变化，退出内层循环重新开始
        i = bodies.length
        break
      }

      if (closingSpeed <= 1e-6) continue // 已经在分离，避免重复触发

      if (mode === 'inelastic') {
        const invA = a.isStatic ? 0 : 1 / a.mass
        const invB = b.isStatic ? 0 : 1 / b.mass
        const invSum = invA + invB
        if (invSum <= 0) continue
        // 固定天体按无穷大质量处理：另一体速度归零；否则两者取质心速度
        let vx = 0
        let vy = 0
        let vz = 0
        if (!a.isStatic && !b.isStatic) {
          const total = a.mass + b.mass
          vx = (a.mass * a.velocity.x + b.mass * b.velocity.x) / total
          vy = (a.mass * a.velocity.y + b.mass * b.velocity.y) / total
          vz = (a.mass * a.velocity.z + b.mass * b.velocity.z) / total
        }
        a.velocity.x = vx
        a.velocity.y = vy
        a.velocity.z = vz
        b.velocity.x = vx
        b.velocity.y = vy
        b.velocity.z = vz
        separate(a, b, nx, ny, nz, sumR - d, invA, invB, invSum)
        events.push({
          kind: 'inelastic',
          aId: a.id,
          bId: b.id,
          aName: a.name,
          bName: b.name,
          time,
          relativeSpeed,
        })
        continue
      }

      // ---- 弹性碰撞 ----
      const invA = a.isStatic ? 0 : 1 / a.mass
      const invB = b.isStatic ? 0 : 1 / b.mass
      const invSum = invA + invB
      if (invSum <= 0) continue
      const impulse = ((1 + restitution) * closingSpeed) / invSum
      if (!a.isStatic) {
        a.velocity.x -= (impulse * invA) * nx
        a.velocity.y -= (impulse * invA) * ny
        a.velocity.z -= (impulse * invA) * nz
      }
      if (!b.isStatic) {
        b.velocity.x += (impulse * invB) * nx
        b.velocity.y += (impulse * invB) * ny
        b.velocity.z += (impulse * invB) * nz
      }
      separate(a, b, nx, ny, nz, sumR - d, invA, invB, invSum)
      events.push({
        kind: 'elastic',
        aId: a.id,
        bId: b.id,
        aName: a.name,
        bName: b.name,
        time,
        relativeSpeed,
      })
    }
  }
  return events
}

/** 按质量反比推开重叠的两体（固定天体不动） */
function separate(
  a: Body,
  b: Body,
  nx: number,
  ny: number,
  nz: number,
  overlap: number,
  invA: number,
  invB: number,
  invSum: number,
) {
  if (overlap <= 0 || invSum <= 0) return
  const push = overlap + Math.min(a.radius, b.radius) * 0.001
  if (!a.isStatic) {
    a.position.x -= nx * push * (invA / invSum)
    a.position.y -= ny * push * (invA / invSum)
    a.position.z -= nz * push * (invA / invSum)
  }
  if (!b.isStatic) {
    b.position.x += nx * push * (invB / invSum)
    b.position.y += ny * push * (invB / invSum)
    b.position.z += nz * push * (invB / invSum)
  }
}

/** 完全非弹性合并（就地修改数组） */
function mergePair(bodies: Body[], a: Body, b: Body, time: number, relativeSpeed: number): CollisionEvent {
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
  const mergedRadius = Math.cbrt(a.radius ** 3 + b.radius ** 3)
  const fused = big.type === 'blackhole' || small.type === 'blackhole' ? 'blackhole' : a.type === 'star' || b.type === 'star' ? 'star' : big.type

  const merged: Body = {
    ...big,
    type: fused,
    mass: totalMass,
    radius: mergedRadius,
    position: { x: cx, y: cy, z: cz },
    velocity: { x: vx, y: vy, z: vz },
    acceleration: { x: 0, y: 0, z: 0 },
    density: totalMass / ((4 / 3) * Math.PI * mergedRadius ** 3),
    name: big.name,
    isStatic: big.isStatic && small.isStatic,
    collisionEnabled: true,
    luminosity: Math.max(a.luminosity, b.luminosity) + Math.min(a.luminosity, b.luminosity) * 0,
    seed: big.seed,
  }

  // 先记录保留位置，再删除被合并者，避免 indexOf 在 splice 之后失效
  const idxBig = bodies.indexOf(big)
  const idxSmall = bodies.indexOf(small)
  const keepIdx = Math.min(idxBig, idxSmall)
  bodies.splice(Math.max(idxBig, idxSmall), 1)
  bodies[keepIdx] = merged

  return {
    kind: 'merge',
    aId: a.id,
    bId: b.id,
    aName: a.name,
    bName: b.name,
    time,
    mergedInto: merged.id,
    relativeSpeed,
  }
}
