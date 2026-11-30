import { describe, expect, it } from 'vitest'
import { runPhysicsTests } from '../validation/physicsTests'

const EXPECTED_IDS = [
  'A',
  'B',
  'C',
  'C2',
  'D',
  'D2',
  'E',
  'F',
  'G',
  'G2',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
]

describe('COSMOS v2 物理引擎自检', () => {
  const results = runPhysicsTests()

  it('覆盖全部 A–N 测试项', () => {
    expect(results.map((r) => r.id)).toEqual(EXPECTED_IDS)
  })

  for (const r of results) {
    it(`测试 ${r.id} · ${r.name}`, () => {
      expect(r.passed, `${r.name} 失败：${r.detail}（${r.metric ?? ''}）`).toBe(true)
    })
  }
})
