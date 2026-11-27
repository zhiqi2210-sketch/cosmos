import { describe, expect, it } from 'vitest'
import { runPhysicsTests } from '../validation/physicsTests'

describe('COSMOS 物理引擎自检', () => {
  const results = runPhysicsTests()

  it('覆盖全部 A–G 测试项', () => {
    expect(results.map((r) => r.id)).toEqual(['A', 'B', 'C', 'C2', 'D', 'D2', 'E', 'F', 'G', 'G2'])
  })

  for (const r of results) {
    it(`测试 ${r.id} · ${r.name}`, () => {
      expect(
        r.passed,
        `${r.name} 失败：${r.detail}（${r.metric ?? ''}）`,
      ).toBe(true)
    })
  }
})
