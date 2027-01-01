// The repayment sums and the page's state. The form and the assistant both change it here.

export const PAPERS = [
  { id: "identity", name: "Proof of who you are", what: "A government ID and proof of address" },
  { id: "income", name: "Proof of income", what: "Payslips, or business records if you work for yourself" },
  { id: "bank", name: "Bank statements", what: "Often for the last 6 to 12 months" },
  { id: "land", name: "Land papers", what: "Proof that you own the land, such as a certificate of occupancy" },
  { id: "plan", name: "Approved building plan", what: "An architect prepares the drawings, and the planning authority approves them" },
  { id: "quantities", name: "Bill of quantities", what: "The full cost of materials and labour, prepared by a quantity surveyor" },
]

const LIMITS = {
  total: [1, 1e12, "Enter what the build will cost."],
  own: [0, 1e12, "Enter the money you already have, or 0."],
  rate: [0, 100, "Enter a yearly interest rate from 0 to 100."],
  years: [1, 40, "Enter 1 to 40 years."],
}

export const naira = value => `₦${Math.round(value).toLocaleString("en-NG")}`
const tidy = value => String(Number(value.toFixed(value < 100 ? 1 : 0)))
export const short = value => value < 1e6 ? naira(value) : value < 1e9 ? `₦${tidy(value / 1e6)}m` : `₦${Number((value / 1e9).toFixed(2))}bn`

// The standard sum for a loan repaid in equal monthly amounts.
export function repayment(loan, rate, years) {
  const months = Math.round(years * 12)
  const monthly = rate === 0 ? loan / months : (loan * (rate / 1200)) / (1 - (1 + rate / 1200) ** -months)
  return { monthly, months, interest: monthly * months - loan }
}

// Each year's interest, its share of that year's payments, and what is still owed after it.
export function byYear(loan, rate, years) {
  const { monthly } = repayment(loan, rate, years)
  let owed = loan
  return Array.from({ length: years }, () => {
    let interest = 0
    for (let month = 0; month < 12; month++) {
      const due = owed * (rate / 1200)
      interest += due
      owed = Math.max(owed + due - monthly, 0)
    }
    return { interest, share: interest / (monthly * 12), owed }
  })
}

// Numbers to start from. `given` holds the ones that are the visitor's own, so neither the page
// nor the assistant ever passes an example off as theirs.
export const EXAMPLE = { total: 60_000_000, own: 20_000_000, rate: 20, years: 10 }
const FIELDS = Object.keys(EXAMPLE)
const SAVED = "kobo-and-key:1"

const fresh = () => ({ plan: { ...EXAMPLE }, given: new Set(), project: null, ready: new Set() })
let state = restore()
const listeners = new Set()
export const onChange = listener => { listeners.add(listener) }
export const getState = () => state
export const allGiven = () => FIELDS.every(field => state.given.has(field))

// Connecting an AI reloads the page, so keep everything in this tab. It clears when the tab closes.
function restore() {
  try {
    const { plan, given, project, ready } = JSON.parse(sessionStorage.getItem(SAVED))
    if (!problemWith(plan)) return { plan, given: new Set(given), project, ready: new Set(ready) }
  } catch { /* nothing saved, or storage is blocked */ }
  return fresh()
}
function changed(by = "visitor") {
  try { sessionStorage.setItem(SAVED, JSON.stringify({ ...state, given: [...state.given], ready: [...state.ready] })) } catch { /* storage is blocked */ }
  listeners.forEach(listener => listener(by))
}

export function reset() {
  state = fresh()
  changed()
}

export function problemWith(plan) {
  for (const [field, [low, high, reason]] of Object.entries(LIMITS)) {
    const value = plan[field]
    if (!Number.isFinite(value) || value < low || value > high) return { field, reason }
  }
  if (plan.own >= plan.total) return { field: "own", reason: "The money you have covers the build, so there is nothing to borrow." }
  return null
}

// A starting figure that fits the others: a third of the build, in round numbers.
const someOf = total => Math.floor(total / 3 / 1e6) * 1e6

// The visitor answers on the page. Lowering the cost below their savings asks for the savings again.
export function setPlan(next) {
  const plan = { ...state.plan, ...next }
  const given = new Set([...state.given, ...Object.keys(next)])
  if ("total" in next && plan.own >= plan.total) { plan.own = someOf(plan.total); given.delete("own") }
  return save(plan, given)
}

// The assistant fills in only what the visitor said. Examples move out of the way.
export function setPlanForVisitor(next) {
  const plan = { ...state.plan, ...next }
  const given = new Set([...state.given, ...Object.keys(next)])
  if (plan.own >= plan.total && !given.has("own")) plan.own = someOf(plan.total)
  if (plan.own >= plan.total && !given.has("total")) plan.total = plan.own * 3 || EXAMPLE.total
  return save(plan, given, "assistant")
}

function save(plan, given, by) {
  const problem = problemWith(plan)
  if (problem) return { ok: false, ...problem }
  Object.assign(state, { plan, given })
  changed(by)
  return { ok: true, ...describe() }
}

// "₦50m – ₦100m" starts the cost question at ₦75m. It stays a starting point, not an answer.
export function budgetStart(budget = "") {
  const found = [...budget.matchAll(/(\d[\d,.]*)\s*(million|billion|bn|m|b)\b/gi)]
    .map(([, digits, unit]) => Number(digits.replace(/,/g, "")) * (unit[0].toLowerCase() === "b" ? 1e9 : 1e6)).filter(Number.isFinite)
  return found.length ? (found[0] + found.at(-1)) / 2 : null
}

export function setProject(project) {
  state.project = project
  const start = budgetStart(project.budget)
  if (start && !state.given.has("total")) {
    state.plan.total = start
    if (!state.given.has("own") || state.plan.own >= start) { state.plan.own = someOf(start); state.given.delete("own") }
  }
  changed("assistant")
  return { ok: true, showing: project, next: "The page now asks for the cost, savings and interest. Do not ask for them yourself." }
}

export function setPaper(id, ready) {
  if (ready) state.ready.add(id)
  else state.ready.delete(id)
  changed()
}

export function loanOf({ total, own, rate, years }) {
  const loan = total !== null && own !== null ? total - own : null
  return { loan, sum: loan !== null && rate !== null && years !== null ? repayment(loan, rate, years) : null }
}

export function describe() {
  const plan = Object.fromEntries(FIELDS.map(field => [field, state.given.has(field) ? state.plan[field] : null]))
  const names = { total: "cost of the build", own: "money they have", rate: "yearly interest rate", years: "years to repay" }
  const { loan, sum } = loanOf(plan)
  return {
    numbers: { cost: plan.total === null ? null : naira(plan.total), own_money: plan.own === null ? null : naira(plan.own), yearly_interest_percent: plan.rate, years: plan.years },
    still_needed: Object.keys(names).filter(field => plan[field] === null).map(field => names[field]),
    amount_to_borrow: loan === null ? null : naira(loan),
    monthly_repayment: sum && naira(sum.monthly),
    total_interest: sum && naira(sum.interest),
    basis: "Equal monthly repayments at a fixed rate, with no fees or insurance.",
    ...(allGiven() ? {} : { note: "The page shows example numbers for what is still needed. They are not the visitor's." }),
  }
}

export const describePage = () => ({
  ok: true, ...describe(), project_from_agenticbuild: state.project,
  papers_lenders_often_ask_for: PAPERS.map(({ id, name, what }) => `${name}: ${what}${state.ready.has(id) ? " (visitor has it ready)" : ""}`),
})
