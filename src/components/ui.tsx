import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { X } from 'lucide-react'

/* ---------------- Buttons ---------------- */
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  iconOnly?: boolean
}

export function Button({ variant = 'default', size = 'md', iconOnly, className = '', children, ...rest }: BtnProps) {
  const cls = ['btn', variant !== 'default' ? variant : '', size === 'sm' ? 'sm' : '', iconOnly ? 'icon-only' : '', className]
    .filter(Boolean)
    .join(' ')
  return (
    <button className={cls} {...rest}>
      {children}
    </button>
  )
}

export function IconButton({
  active,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button className={`icon-btn ${active ? 'active' : ''} ${className}`} {...rest}>
      {children}
    </button>
  )
}

/* ---------------- Slider ---------------- */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  logarithmic = false,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  logarithmic?: boolean
}) {
  const pct = logarithmic
    ? ((Math.log10(Math.max(value, min)) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * 100
    : ((value - min) / (max - min)) * 100
  return (
    <div className="slider-wrap">
      <input
        type="range"
        min={logarithmic ? Math.log10(min) : min}
        max={logarithmic ? Math.log10(max) : max}
        step={logarithmic ? 0.002 : step}
        value={logarithmic ? Math.log10(Math.max(value, min)) : value}
        style={{ ['--p' as never]: `${Math.max(0, Math.min(100, pct))}%` }}
        onChange={(e) => {
          const raw = Number(e.target.value)
          onChange(logarithmic ? Math.pow(10, raw) : raw)
        }}
      />
      {format && <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', minWidth: 44, textAlign: 'right' }}>{format(value)}</span>}
    </div>
  )
}

/* ---------------- Number field ---------------- */
export function NumberField({
  value,
  onChange,
  label,
  unit,
  min,
  max,
  precision,
  scale = 1,
}: {
  value: number
  onChange: (v: number) => void
  label?: string
  unit?: string
  min?: number
  max?: number
  precision?: number
  /** 显示/输入所用的缩放（例如质量以 M☉ 显示时 scale = 1.98847e30） */
  scale?: number
}) {
  const shown = value / scale
  const display = Number.isFinite(shown)
    ? Math.abs(shown) >= 1e6 || (Math.abs(shown) < 1e-3 && shown !== 0)
      ? shown.toExponential(precision ?? 3)
      : shown.toFixed(precision ?? 3).replace(/\.?0+$/, '')
    : ''
  return (
    <div className="field">
      {label && (
        <label>
          {label}
          {unit && <span className="val">{unit}</span>}
        </label>
      )}
      <input
        className="input"
        defaultValue={display}
        key={`${label}-${shown}`}
        onBlur={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v)) {
            const real = v * scale
            onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, real)))
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
    </div>
  )
}

/* ---------------- Toggle ---------------- */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <div className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="toggle-track" />
      <span className="toggle-label">{label}</span>
    </div>
  )
}

/* ---------------- Segmented ---------------- */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div className="segmented" style={size === 'sm' ? { transform: 'scale(0.92)', transformOrigin: 'left center' } : undefined}>
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- Stat ---------------- */
export function Stat({
  label,
  value,
  unit,
  tone,
  title,
}: {
  label: string
  value: ReactNode
  unit?: string
  tone?: 'accent' | 'warn' | 'danger'
  title?: string
}) {
  return (
    <div className="stat" title={title}>
      <div className="stat-k">{label}</div>
      <div className={`stat-v ${tone ?? ''}`}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="section-label">{children}</div>
}

/* ---------------- Modal ---------------- */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined}>
        <div className="modal-head">
          <div style={{ flex: 1 }}>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <IconButton onClick={onClose} title="关闭">
            <X size={16} />
          </IconButton>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {hint && <span>{hint}</span>}
    </div>
  )
}
