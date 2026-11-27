import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useStore } from '../store/useStore'

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertTriangle,
}

export default function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  if (!toasts.length) return null
  return (
    <div className="toasts">
      {toasts.map((t) => {
        const Icon = ICONS[t.tone]
        const color =
          t.tone === 'success'
            ? 'var(--ok)'
            : t.tone === 'warning'
              ? 'var(--warn)'
              : t.tone === 'danger'
                ? 'var(--danger)'
                : 'var(--accent)'
        return (
          <div key={t.id} className={`toast ${t.tone}`} onClick={() => dismiss(t.id)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Icon size={13} color={color} />
              <span className="toast-title">{t.title}</span>
              <X size={11} style={{ marginLeft: 'auto', opacity: 0.4 }} />
            </div>
            {t.detail && <div className="toast-detail">{t.detail}</div>}
          </div>
        )
      })}
    </div>
  )
}
