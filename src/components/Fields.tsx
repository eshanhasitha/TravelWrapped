import { ChevronDown, Check } from 'lucide-react'
export function Choice({
  label,
  value,
  values,
  onChange,
}: {
  label: string
  value: string | number
  values: readonly (string | number | [string, string])[]
  onChange: (s: string) => void
}) {
  return (
    <label className="field">
      {label}
      <span className="select">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {values.map((v) =>
            Array.isArray(v) ? (
              <option key={v[0]} value={v[0]}>
                {v[1]}
              </option>
            ) : (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
        <ChevronDown size={16} />
      </span>
    </label>
  )
}
export function Toggle({ label, on, set }: { label: string; on: boolean; set: (b: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => set(!on)}>
      {label}
      <span>{on && <Check size={12} />}</span>
    </button>
  )
}
export function Heading({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className="heading">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      {children}
    </div>
  )
}
export const times = (s: number) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((n) => String(n).padStart(2, '0')).join(':')
