export type Brief = {
  projectType: string
  projectName: string
  location: string
  stage: string
  description: string
  services: string[]
  budget: string
  timeline: string
  name: string
  email: string
  phone: string
}

export type Project = Omit<Brief, 'name' | 'email' | 'phone'>

export const emptyBrief: Brief = {
  projectType: '', projectName: '', location: '', stage: '', description: '',
  services: [], budget: '', timeline: '', name: '', email: '', phone: '',
}

export const projectTypes = [
  'Residential building', 'Commercial building', 'Renovation or remodelling',
  'Infrastructure or civil works', 'Industrial project', 'Other',
]

export const stages = [
  'Just an idea', 'Planning and feasibility', 'Design in progress',
  'Ready to build', 'Construction in progress', 'Renovation or upgrade',
]

export const budgets = [
  'Below ₦5 million', '₦5m – ₦20m', '₦20m – ₦50m', '₦50m – ₦100m',
  '₦100m – ₦250m', 'Above ₦250m', 'Not sure yet',
]

export const timelines = [
  'As soon as possible', 'Within 1–3 months', 'Within 3–6 months',
  'Within 6–12 months', 'More than a year from now', 'Still exploring',
]

export const NOT_SURE = 'Not sure yet'

// Listed in the order a new building usually needs them.
export const services = [
  { name: 'Land surveying & geotechnical investigation', does: 'Measures the plot and tests the soil' },
  { name: 'Architecture & design', does: 'Plans the layout and prepares the drawings' },
  { name: 'Structural engineering', does: 'Designs the foundation, columns, beams and slabs' },
  { name: 'Building services (MEP)', does: 'Designs electrical, plumbing and cooling systems' },
  { name: 'Quantity surveying', does: 'Works out materials, quantities and cost' },
  { name: 'Construction & project delivery', does: 'Builds the project and runs the site' },
  { name: 'Interior design', does: 'Plans finishes, fittings and furniture' },
]

export function toggleService(selected: string[], service: string): string[] {
  if (selected.includes(service)) return selected.filter(item => item !== service)
  if (service === NOT_SURE) return [NOT_SURE]
  return [...selected.filter(item => item !== NOT_SURE), service]
}

export type FieldErrors = Partial<Record<keyof Brief, string>>

export function checkStep(brief: Brief, step: number): FieldErrors {
  const errors: FieldErrors = {}
  if (step === 0) {
    if (!brief.projectType) errors.projectType = 'Choose the closest project type.'
    if (!brief.location.trim()) errors.location = 'Enter a town, city or area.'
    if (!brief.stage) errors.stage = 'Choose the stage you are at.'
  }
  if (step === 1) {
    if (!brief.description.trim()) errors.description = 'Describe the project in a sentence or two.'
    if (!brief.services.length) errors.services = 'Choose at least one, or “Not sure yet”.'
  }
  if (step === 2) {
    if (!brief.budget) errors.budget = 'Choose a range, or “Not sure yet”.'
    if (!brief.timeline) errors.timeline = 'Choose a start time, or “Still exploring”.'
  }
  if (step === 3 && brief.email.trim() && !/^\S+@\S+\.\S+$/.test(brief.email.trim())) {
    errors.email = 'Enter a full email address, like name@example.com, or leave it empty.'
  }
  return errors
}

// Short codes for the assistant, in the same order as the choices above.
const codes = {
  stage: ['idea', 'planning', 'design', 'ready', 'building', 'renovation'],
  budget: ['below_5m', '5m_20m', '20m_50m', '50m_100m', '100m_250m', 'above_250m', 'not_sure'],
  start: ['soon', '1_3_months', '3_6_months', '6_12_months', 'over_a_year', 'exploring'],
  help: ['survey', 'architect', 'structural', 'electrical_plumbing', 'quantity_surveyor', 'builder', 'interior', 'not_sure'],
}

// The visitor's own notes: the description without the sentence the page writes from the sketch.
export function notesIn(description: string, sentence: string): string {
  const bare = sentence.replace(/\.$/, '')
  return description.split(sentence).join(' ').split(bare).join(' ').replace(/\s+/g, ' ').replace(/^[\s.]+/, '').trim()
}

export type BriefUpdate = { location?: string; project_name?: string; stage?: string; budget?: string; start?: string; help?: string[]; details?: string }

export function applyUpdate(brief: Brief, { location, project_name, stage, budget, start, help, details }: BriefUpdate): Brief | { reason: string; field: string } {
  const pick = (kind: keyof typeof codes, options: readonly string[], code: string) => options[codes[kind].indexOf(code)]
  // This site is for planning a home, so that is the type until the visitor picks another.
  const next = { ...brief, projectType: brief.projectType || 'Residential building' }
  if (location?.trim()) next.location = location.trim()
  if (project_name?.trim()) next.projectName = project_name.trim()
  if (details?.trim()) next.description = [brief.description.trim(), details.trim()].filter(Boolean).join(' ').slice(0, 1000)
  const choices = [['stage', 'stage', stages, stage], ['budget', 'budget', budgets, budget], ['start', 'timeline', timelines, start]] as const
  for (const [kind, field, options, code] of choices) {
    if (code === undefined) continue
    const value = pick(kind, options, code)
    if (!value) return { reason: `Choose ${kind} from ${codes[kind].join(', ')}.`, field: kind }
    next[field] = value
  }
  if (help?.length) {
    const names = help.map(code => pick('help', [...services.map(service => service.name), NOT_SURE], code))
    if (names.some(name => !name)) return { reason: `Choose help from ${codes.help.join(', ')}.`, field: 'help' }
    next.services = names.reduce((all, name) => (all.includes(name) ? all : toggleService(all, name)), next.services)
  }
  return next
}

// What the brief still needs, in words the assistant can use in a question.
export function stillMissing(brief: Brief): string[] {
  return [
    ...(!brief.location.trim() ? ['location'] : []), ...(!brief.stage ? ['stage: how far along they are'] : []),
    ...(!brief.budget ? ['budget range in naira'] : []), ...(!brief.timeline ? ['start: when they want to begin'] : []),
    ...(!brief.services.length ? ['help: which professionals they need'] : []),
  ]
}

export function briefAsText(brief: Brief, taste: string[] = []): string {
  const rows: [string, string][] = [
    ['Project', brief.projectName || 'Unnamed project'], ['Type', brief.projectType],
    ['Location', brief.location], ['Stage', brief.stage], ['Description', brief.description],
    ['Help needed', brief.services.join(', ')], ['Budget', brief.budget], ['Start', brief.timeline],
    ['What I’d like', taste.map(line => `\n- ${line}`).join('')],
    ['Contact', [brief.name, brief.email, brief.phone].filter(Boolean).join(', ')],
  ]
  return rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n')
}

// Saving an AI key reloads the page, so keep the project details for this browser tab.
// Contact details are never stored: the visitor enters them again after a reload.
const DRAFT_KEY = 'agenticbuild:draft'

type Draft = { project: Project; step: number; finished: boolean }

export function loadDraft(): { brief: Brief; step: number; finished: boolean } {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    if (draft?.project && Array.isArray(draft.project.services)) {
      return {
        brief: { ...emptyBrief, ...draft.project },
        step: Math.min(Math.max(Number(draft.step) || 0, 0), 3),
        finished: draft.finished === true,
      }
    }
  } catch {
    // Storage is blocked or the draft is unreadable: start with an empty brief.
  }
  return { brief: emptyBrief, step: 0, finished: false }
}

export function saveDraft(brief: Brief, step: number, finished: boolean) {
  const { name, email, phone, ...project } = brief
  const draft: Draft = { project, step, finished }
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Storage is blocked: the brief still works until the page reloads.
  }
}
