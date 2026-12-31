// Saves a short summary of the project in this browser, for the window in
// public/bridge/share-house.js. That window shows it to the visitor and shares only the
// parts they tick. The visitor's name, email and phone number are never in it.
import { notesIn } from './brief'
import type { Brief } from './brief'
import { countBedrooms, facts, planSentence, plots } from './sketch/plan'
import type { Plan, PlotId } from './sketch/plan'
import { tasteLines } from './sketch/taste'

const KEY = 'agenticbuild:share:1'

type Part = { id: string; label: string; text: string; data?: unknown; on: boolean }

export function saveShareSummary(brief: Brief, plan: Plan, plot: PlotId, started: boolean) {
  try {
    if (!started && !localStorage.getItem(KEY)) return // nothing of the visitor's own yet
    const numbers = facts(plan, plot)
    const sentence = planSentence(plan, plot)
    const taste = tasteLines(plan)
    const parts: Part[] = [
      {
        id: 'house', label: 'House sketch', text: sentence, on: true,
        data: {
          summary: sentence, bedrooms: countBedrooms(plan), floors: plan.other ? 2 : 1,
          floor_area_m2: Math.round(numbers.floorArea), plot: plots[plot].label,
        },
      },
      { id: 'project_type', label: 'Project type', text: brief.projectType, on: true },
      { id: 'location', label: 'Location', text: brief.location.trim(), on: true },
      { id: 'stage', label: 'Stage', text: brief.stage, on: true },
      { id: 'budget', label: 'Budget', text: brief.budget, on: true },
      { id: 'start', label: 'Start', text: brief.timeline, on: true },
      { id: 'help_needed', label: 'Help needed', text: brief.services.join(', '), on: true },
      // Free text can hold something private, so the visitor has to add it on purpose.
      { id: 'description', label: 'Your description', text: notesIn(brief.description, sentence), on: false },
      { id: 'wishes', label: 'What you\u2019d like', text: taste.join('\n'), on: false },
    ]
    localStorage.setItem(KEY, JSON.stringify({ parts: parts.filter(part => part.text) }))
  } catch {
    // Storage is blocked: sharing with other websites is unavailable, and the rest works.
  }
}

export type SiteLinks = { agenticbuild: string; finance: string }

export async function loadSiteLinks(): Promise<SiteLinks | null> {
  try {
    const url = new URL('sites.js', document.baseURI).href
    const { SITES } = await import(/* @vite-ignore */ url)
    const local = ['127.0.0.1', 'localhost'].includes(location.hostname)
    return (local ? SITES.local : SITES.hosted) as SiteLinks
  } catch {
    return null
  }
}
