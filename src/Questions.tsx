import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { NOT_SURE, budgets, checkStep, services, stages, timelines, toggleService } from './brief'
import type { Brief } from './brief'
import { FieldError, TextField } from './fields'

// The brief's questions, one at a time. Picking an answer moves on by itself.
export type Question = 'location' | 'stage' | 'budget' | 'timeline' | 'services' | 'description' | 'contact'

const titles: Record<Question, [string, string]> = {
  location: ['Where will you build?', 'A town or area is enough.'],
  stage: ['How far along are you?', 'Pick the closest one.'],
  budget: ['What’s your budget?', 'A rough range helps your architect plan.'],
  timeline: ['When would you like to start?', 'You can change this later.'],
  services: ['Who do you need?', 'Choose as many as you like.'],
  description: ['Describe the project.', 'Add anything your architect should know.'],
  contact: ['How can they reach you?', 'Optional. This goes on your printed brief. The assistant can’t see it, and it clears when you reload.'],
}
const lists = { stage: stages, budget: budgets, timeline: timelines } as const

type Props = {
  brief: Brief
  asking: Question[]
  onAnswer: (part: Partial<Brief>) => void
  onDone: () => void
  onBack: () => void
}

export function Questions({ brief, asking, onAnswer, onDone, onBack }: Props) {
  const [at, setAt] = useState(0)
  const [errors, setErrors] = useState<Partial<Record<keyof Brief, string>>>({})
  const heading = useRef<HTMLHeadingElement>(null)
  const moving = useRef(0)
  const question = asking[Math.min(at, asking.length - 1)]
  const [title, hint] = titles[question]

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [at])
  useEffect(() => () => window.clearTimeout(moving.current), [])

  const next = () => { setErrors({}); if (at + 1 < asking.length) setAt(at + 1); else onDone() }
  const pick = (part: Partial<Brief>) => {
    onAnswer(part)
    window.clearTimeout(moving.current)
    moving.current = window.setTimeout(next, 260) // long enough to see the choice land
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const step = { location: 0, services: 1, description: 1, contact: 3 }[question as 'location']
    const found = checkStep(brief, step)
    const mine = question === 'contact' ? found : { [question]: found[question as keyof Brief] }
    if (Object.values(mine).some(Boolean)) return setErrors(mine)
    next()
  }
  const text = (key: 'location' | 'description' | 'name' | 'email' | 'phone') => ({
    id: key, value: brief[key], 'aria-invalid': errors[key] ? true : undefined, 'aria-describedby': errors[key] ? `${key}-error` : undefined,
    onChange: (event: { target: { value: string } }) => { onAnswer({ [key]: event.target.value }); setErrors({}) },
  })

  return (
    <form className="question" onSubmit={submit} noValidate key={question}>
      {asking.length > 1 && <p className="count">{at + 1} of {asking.length}</p>}
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      <p className="lead">{hint}</p>

      {(question === 'stage' || question === 'budget' || question === 'timeline') && (
        <div className="options">
          {lists[question].map(option => (
            <button type="button" key={option} aria-pressed={brief[question] === option} onClick={() => pick({ [question]: option })}>{option}</button>
          ))}
        </div>
      )}

      {question === 'location' && <>
        <label className="sr-only" htmlFor="location">Town or area</label>
        <input className="big-input" {...text('location')} placeholder="Akobo, Ibadan" autoComplete="off" />
        <FieldError id="location-error" message={errors.location} />
      </>}

      {question === 'description' && <>
        <label className="sr-only" htmlFor="description">Description</label>
        <textarea className="big-input" {...text('description')} rows={5} />
        <FieldError id="description-error" message={errors.description} />
      </>}

      {question === 'services' && <>
        <div className="options options-many">
          {[...services, { name: NOT_SURE, does: 'Your architect can advise you' }].map(({ name, does }) => (
            <button type="button" key={name} aria-pressed={brief.services.includes(name)} onClick={() => { onAnswer({ services: toggleService(brief.services, name) }); setErrors({}) }}>
              {name}<span>{does}</span>
            </button>
          ))}
        </div>
        <FieldError id="services-error" message={errors.services} />
      </>}

      {question === 'contact' && <>
        <TextField label="Name" id="name"><input className="big-input" {...text('name')} autoComplete="name" /></TextField>
        <TextField label="Phone" id="phone"><input className="big-input" {...text('phone')} type="tel" autoComplete="tel" /></TextField>
        <TextField label="Email" id="email" error={errors.email}><input className="big-input" {...text('email')} type="email" autoComplete="email" /></TextField>
      </>}

      <div className="question-end">
        {!(question in lists) && <button type="submit" className="button">{at + 1 < asking.length ? 'Continue' : 'Done'}</button>}
        <button type="button" className="link" onClick={() => (at ? setAt(at - 1) : onBack())}>Back</button>
      </div>
    </form>
  )
}
