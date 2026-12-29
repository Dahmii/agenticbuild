import type { ReactNode } from 'react'

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p className="field-error" id={id}>{message}</p> : null
}

type ChoiceProps = {
  legend: string
  name: string
  options: readonly string[]
  value: string
  error?: string
  onChange: (value: string) => void
}

// One-tap choices instead of a dropdown, so every option is visible. These are real
// radio buttons, so the keyboard and screen readers work as people expect.
export function Choice({ legend, name, options, value, error, onChange }: ChoiceProps) {
  return (
    <fieldset className="field" aria-describedby={error ? `${name}-error` : undefined}>
      <legend>{legend}</legend>
      <div className="choices">
        {options.map(option => (
          <label className="choice" key={option}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} data-invalid={error ? true : undefined} />
            <span>{option}</span>
          </label>
        ))}
      </div>
      <FieldError id={`${name}-error`} message={error} />
    </fieldset>
  )
}

type TextProps = {
  label: string
  id: string
  optional?: boolean
  error?: string
  hint?: string
  children: ReactNode
}

export function TextField({ label, id, optional, error, hint, children }: TextProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <span className="optional"> (optional)</span>}</label>
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {children}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}
