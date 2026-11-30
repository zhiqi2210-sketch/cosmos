import type { Body, ForceEval } from '../types'

/**
 * Barnes–Hut 八叉树引力求解器。
 *
 * 把空间递归八等分，每个节点保存子树质量与质心；对一个天体的受力计算，
 * 若节点张开角 s/d < θ（s 为节点边长、d 为到质心距离）就用单极近似，
 * 否则递归进入子节点。复杂度 O(N log N)，用于数百至数千天体的场景。
 *
 * 与直接求和相比：
 *  - 牛顿第三定律不再严格对称（每体独立遍历），θ 越小越接近精确解；
 *  - 势能为单极近似，能量误差曲线会比直接求和粗糙（这是方法本身的代价）；
 *  - 软化长度 ε 仍然作用于单极项与叶子精确项，避免奇点。
 */

const MAX_DEPTH = 24

interface OctNode {
  cx: number
  cy: number
  cz: number
  half: number
  count: number
  mass: number
  comx: number
  comy: number
  comz: number
  children: OctNode[] | null
  body: Body | null
  /** 同一位置被折叠进来的额外质量（超过最大深度时） */
  extraMass: number
}

function makeNode(cx: number, cy: number, cz: number, half: number): OctNode {
  return {
    cx,
    cy,
    cz,
    half,
    count: 0,
    mass: 0,
    comx: 0,
    comy: 0,
    comz: 0,
    children: null,
    body: null,
    extraMass: 0,
  }
}

function childIndex(node: OctNode, x: number, y: number, z: number): number {
  return (x >= node.cx ? 1 : 0) | (y >= node.cy ? 2 : 0) | (z >= node.cz ? 4 : 0)
}

function subdivide(node: OctNode) {
  const h = node.half / 2
  node.children = new Array(8)
  for (let i = 0; i < 8; i++) {
    node.children[i] = makeNode(
      node.cx + (i & 1 ? h : -h),
      node.cy + (i & 2 ? h : -h),
      node.cz + (i & 4 ? h : -h),
      h,
    )
  }
}

function accumulate(node: OctNode, m: number, x: number, y: number, z: number) {
  const total = node.mass + m
  node.comx = (node.comx * node.mass + x * m) / total
  node.comy = (node.comy * node.mass + y * m) / total
  node.comz = (node.comz * node.mass + z * m) / total
  node.mass = total
  node.count++
}

function insert(node: OctNode, body: Body, depth: number) {
  const p = body.position
  // 空叶子：直接放进来
  if (node.count === 0) {
    node.body = body
    accumulate(node, body.mass, p.x, p.y, p.z)
    return
  }

  // 到达最大深度：折叠为聚合质量（位置重合的极端情形）
  if (depth >= MAX_DEPTH) {
    accumulate(node, body.mass, p.x, p.y, p.z)
    node.extraMass += body.mass
    return
  }

  // 叶子已有单个天体：细分后重新插入
  if (node.body) {
    const existing = node.body
    node.body = null
    node.mass = 0
    node.count = 0
    node.comx = node.comy = node.comz = 0
    node.extraMass = 0
    subdivide(node)
    const ei = childIndex(node, existing.position.x, existing.position.y, existing.position.z)
    insert(node.children![ei], existing, depth + 1)
    // 父节点统计需要重新汇总已有天体
    accumulate(node, existing.mass, existing.position.x, existing.position.y, existing.position.z)
  }

  const idx = childIndex(node, p.x, p.y, p.z)
  insert(node.children![idx], body, depth + 1)
  accumulate(node, body.mass, p.x, p.y, p.z)
}

function buildTree(bodies: Body[]): OctNode {
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (const b of bodies) {
    const p = b.position
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.z < minZ) minZ = p.z
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
    if (p.z > maxZ) maxZ = p.z
  }
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const cz = (minZ + maxZ) / 2
  const half = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2 + 1
  const root = makeNode(cx, cy, cz, half)
  for (const b of bodies) insert(root, b, 0)
  return root
}

function contains(node: OctNode, x: number, y: number, z: number): boolean {
  return (
    Math.abs(x - node.cx) <= node.half &&
    Math.abs(y - node.cy) <= node.half &&
    Math.abs(z - node.cz) <= node.half
  )
}

export interface BarnesHutOptions {
  theta: number
  /** 天体数低于该阈值时退回直接求和（由调用方处理） */
  G: number
  softening: number
}

/**
 * 用八叉树计算全部天体加速度，就地写入 body.acceleration。
 * 返回的 ForceEval 中势能为单极近似；minPairDistance / minPairTimescale 为 -1。
 */
export function computeAccelerationsBarnesHut(
  bodies: Body[],
  G: number,
  softening: number,
  theta: number,
): ForceEval {
  const n = bodies.length
  for (const b of bodies) {
    b.acceleration.x = 0
    b.acceleration.y = 0
    b.acceleration.z = 0
  }
  if (n === 0) {
    return { potential: 0, minPairDistance: -1, minPairTimescale: -1, maxAcceleration: 0, nodesVisited: 0 }
  }

  const root = buildTree(bodies)
  const eps2 = softening * softening
  const theta2 = theta * theta
  let potentialHalf = 0
  let maxAcceleration = 0
  let nodesVisited = 0

  for (const b of bodies) {
    const p = b.position
    let ax = 0
    let ay = 0
    let az = 0
    let phi = 0
    // 显式栈，避免深递归
    const stack: OctNode[] = [root]
    while (stack.length) {
      const node = stack.pop() as OctNode
      if (node.count === 0) continue
      nodesVisited++

      // 自身所在的叶子：跳过
      if (node.count === 1 && node.body === b) continue

      const dx = node.comx - p.x
      const dy = node.comy - p.y
      const dz = node.comz - p.z
      const r2 = dx * dx + dy * dy + dz * dz
      const d = Math.sqrt(r2)
      const size = node.half * 2
      const selfContained = contains(node, p.x, p.y, p.z)

      const useMonopole = !selfContained && (node.count === 1 || (size * size) / (r2 + 1e-30) < theta2)
      if (useMonopole) {
        const denom = Math.pow(r2 + eps2, 1.5)
        if (denom > 0 && Number.isFinite(denom)) {
          const factor = G * node.mass / denom
          ax += factor * dx
          ay += factor * dy
          az += factor * dz
          phi -= (G * node.mass) / Math.sqrt(r2 + eps2)
        }
        continue
      }

      if (node.children) {
        for (let i = 0; i < 8; i++) {
          const c = node.children[i]
          if (c.count > 0) stack.push(c)
        }
      }
    }
    b.acceleration.x = ax
    b.acceleration.y = ay
    b.acceleration.z = az
    potentialHalf += phi * b.mass
    if (!b.isStatic) {
      const a = Math.hypot(ax, ay, az)
      if (a > maxAcceleration) maxAcceleration = a
    }
  }

  return {
    potential: potentialHalf / 2,
    minPairDistance: -1,
    minPairTimescale: -1,
    maxAcceleration,
    nodesVisited,
  }
}
