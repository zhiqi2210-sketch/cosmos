const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']

function sup(n: number): string {
  const s = String(n)
    .split('')
    .map((c) => (c === '-' ? '⁻' : SUP[Number(c)] ?? c))
    .join('')
  return s
}

/** 3.24×10³³ 形式 */
export function sci(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—'
  if (x === 0) return '0'
  const exp = Math.floor(Math.log10(Math.abs(x)))
  const mant = x / Math.pow(10, exp)
  return `${mant.toFixed(digits)}×10${sup(exp)}`
}

export function fixed(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '—'
  return x.toFixed(digits)
}

export function formatMass(kg: number): { value: string; unit: string } {
  if (!Number.isFinite(kg)) return { value: '—', unit: '' }
  if (kg >= 1e28) return { value: fixed(kg / 1.98847e30, 3), unit: 'M☉' }
  if (kg >= 1e22) return { value: fixed(kg / 5.97237e24, 3), unit: 'M⊕' }
  if (kg >= 1e6) return { value: sci(kg, 2), unit: 'kg' }
  return { value: fixed(kg, 1), unit: 'kg' }
}

export function formatRadius(m: number): { value: string; unit: string } {
  if (!Number.isFinite(m)) return { value: '—', unit: '' }
  if (m >= 1e8) return { value: fixed(m / 6.957e8, 3), unit: 'R☉' }
  return { value: fixed(m / 1000, 0), unit: 'km' }
}

export function formatDistance(m: number): { value: string; unit: string } {
  if (!Number.isFinite(m)) return { value: '—', unit: '' }
  const au = m / 1.495978707e11
  if (au >= 0.01) return { value: fixed(au, 3), unit: 'AU' }
  return { value: fixed(m / 1000, 0), unit: 'km' }
}

export function formatSpeed(mps: number): { value: string; unit: string } {
  if (!Number.isFinite(mps)) return { value: '—', unit: '' }
  return { value: fixed(mps / 1000, 2), unit: 'km/s' }
}

export function formatAcceleration(a: number): { value: string; unit: string } {
  if (!Number.isFinite(a)) return { value: '—', unit: '' }
  if (Math.abs(a) < 1e-3) return { value: sci(a, 2), unit: 'm/s²' }
  return { value: fixed(a, 3), unit: 'm/s²' }
}

export function formatEnergy(j: number): string {
  if (!Number.isFinite(j)) return '—'
  if (Math.abs(j) >= 1e30 || (Math.abs(j) < 1e-3 && j !== 0)) return `${sci(j, 3)} J`
  return `${fixed(j, 2)} J`
}

export function formatMomentum(p: number): string {
  if (!Number.isFinite(p)) return '—'
  return `${sci(p, 3)} kg·m/s`
}

export function formatAngularMomentum(l: number): string {
  if (!Number.isFinite(l)) return '—'
  return `${sci(l, 3)} kg·m²/s`
}

/** 模拟时间：根据量级自动选择 单位 */
export function formatSimTime(seconds: number): { value: string; unit: string; full: string } {
  if (!Number.isFinite(seconds)) return { value: '—', unit: '', full: '—' }
  const abs = Math.abs(seconds)
  if (abs < 3600) {
    return { value: fixed(seconds / 60, 1), unit: 'min', full: `${fixed(seconds, 1)} s` }
  }
  if (abs < 86400 * 2) {
    return { value: fixed(seconds / 3600, 1), unit: 'hr', full: `${fixed(seconds / 3600, 2)} hr` }
  }
  if (abs < 86400 * 365.25 * 1.5) {
    return { value: fixed(seconds / 86400, 1), unit: 'days', full: `${fixed(seconds / 86400, 2)} d` }
  }
  return {
    value: fixed(seconds / (86400 * 365.25), 2),
    unit: 'yr',
    full: `${fixed(seconds / (86400 * 365.25), 3)} yr`,
  }
}

export function formatPercent(x: number, digits = 3): string {
  return `${(x * 100).toFixed(digits)}%`
}

export function formatClock(seconds: number): string {
  const sign = seconds < 0 ? '-' : ''
  const s = Math.abs(seconds)
  const days = Math.floor(s / 86400)
  const hours = Math.floor((s % 86400) / 3600)
  const mins = Math.floor((s % 3600) / 60)
  return `${sign}${days}d ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function formatDate(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 模拟速度（天/秒）的展示 */
export function formatSpeedRate(daysPerSec: number): string {
  if (daysPerSec >= 365) return `${(daysPerSec / 365.25).toFixed(1)} yr/s`
  if (daysPerSec >= 1) return `${daysPerSec.toFixed(1)} d/s`
  return `${(daysPerSec * 24).toFixed(1)} hr/s`
}
