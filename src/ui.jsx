import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { X, ChevronDown, CheckCircle2, ScanEye, Crosshair, Activity, BarChart3 } from 'lucide-react'
import { stages, levels } from '../shared/workflow'
export const Context = createContext(null)
export const useWorkspace = () => useContext(Context)

export function Brand() {
  return (
    <div className="brand">
      <img alt="" src="/mark.svg" />
      IncidentFlow
    </div>
  )
}
export function Avatar({ member, size = 30 }) {
  const name = member?.name || '?'
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={'avatar color' + (name.charCodeAt(0) % 6)}
    >
      {initials}
    </span>
  )
}
export function Person({ id }) {
  const { people } = useWorkspace()
  return people[id] ? (
    <span className="person">
      <Avatar member={people[id]} size={25} />
      {people[id].name}
    </span>
  ) : (
    <span className="muted">Unassigned</span>
  )
}
export function Status({ value }) {
  const index = stages.indexOf(value)
  const Icon = [ScanEye, Crosshair, Activity, CheckCircle2][index]
  return (
    <span className={'status status' + index}>
      <Icon size={13} strokeWidth={2.3} />
      {value}
    </span>
  )
}
export function Severity({ level, full }) {
  return (
    <span className={'severity sev' + level} title={levels[level - 1]}>
      <span aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} style={{ height: 2 + 3 * n, opacity: n <= 5 - level ? 1 : 0.2 }} />
        ))}
      </span>
      SEV-{level}
      {full ? ' · ' + levels[level - 1] : ''}
    </span>
  )
}
export function Select({ label, icon: Icon, children, className = '', ...props }) {
  return (
    <div className={'select ' + className}>
      {Icon && <Icon className="start" size={16} />}
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Modal({ title, children, close, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = prev
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className={wide ? 'wide' : ''}
    >
      <div className="modal-body">
        <div className="row spread modal-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Empty({ title, children, icon: Icon = BarChart3 }) {
  return (
    <div className="empty">
      <div>
        <Icon size={23} />
      </div>
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(fn) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return {
    submit,
    busy,
    error: error && (
      <p className="error" role="alert">
        {error}
      </p>
    ),
  }
}
export const ago = (at) => {
  const diff = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000))
  return diff < 1
    ? 'Just now'
    : diff < 60
      ? diff + 'm ago'
      : diff < 1440
        ? Math.floor(diff / 60) + 'h ago'
        : Math.floor(diff / 1440) + 'd ago'
}
export function duration(ms) {
  if (ms == null) return '—'
  const m = Math.max(1, Math.round(ms / 60000))
  return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'
}
export const stamp = (at) =>
  new Date(at).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
