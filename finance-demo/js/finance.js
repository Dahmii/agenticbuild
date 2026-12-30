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

// The standard sum for a loan repaid in equal monthly amounts.
export function repayment(loan, rate, years) {
  const months = Math.round(years * 12)
  const monthly = rate === 0 ? loan / months : (loan * (rate / 1200)) / (1 - (1 + rate / 1200) ** -months)
  return { monthly, months, interest: monthly * months - loan }
}

// Each month's interest and what is still owed after it.
export function schedule(loan, rate, years) {
  const { monthly, months } = repayment(loan, rate, years)
  let owed = loan
  return Array.from({ length: months }, () => {
    const interest = owed * (rate / 1200)
    owed = Math.max(owed + interest - monthly, 0)
    return { interest, owed }
  })
}

const EXAMPLE = { total: 60_000_000, own: 20_000_000, rate: 20, years: 10 }
const EMPTY = { total: null, own: null, rate: null, years: null }

// `example` is true until someone gives a number of their own, so the assistant never
// mistakes the example for the visitor's figures.
const state = { plan: EXAMPLE, example: true, project: null, ready: new Set() }
const listeners = new Set()
export const onChange = listener => { listeners.add(listener) }
const changed = () => listeners.forEach(listener => listener())
export const getState = () => state

export function problemWith(plan) {
  for (const [field, [low, high, reason]] of Object.entries(LIMITS)) {
    const value = plan[field]
    if (value !== null && (!Number.isFinite(value) || value < low || value > high)) return { field, reason }
  }
  if (plan.total !== null && plan.own !== null && plan.own >= plan.total) return { field: "own", reason: "The money you have covers the build, so there is nothing to borrow." }
  return null
}

function save(plan) {
  const problem = problemWith(plan)
  if (problem) return { ok: false, ...problem }
  state.plan = plan
  state.example = false
  changed()
  return { ok: true, ...describe() }
}

// The visitor sees all four numbers, so changing one keeps the rest.
export const setPlan = next => save({ ...state.plan, ...next })
// The assistant starts from nothing while the page still shows the example.
export const setPlanForVisitor = next => save({ ...(state.example ? EMPTY : state.plan), ...next })

export function setProject(project) {
  state.project = project
  changed()
  return { ok: true, showing: project }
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
  const plan = state.example ? EMPTY : state.plan
  const names = { total: "cost of the build", own: "money they have", rate: "yearly interest rate", years: "years to repay" }
  const { loan, sum } = loanOf(plan)
  return {
    numbers: { cost: plan.total === null ? null : naira(plan.total), own_money: plan.own === null ? null : naira(plan.own), yearly_interest_percent: plan.rate, years: plan.years },
    still_needed: Object.keys(names).filter(field => plan[field] === null).map(field => names[field]),
    amount_to_borrow: loan === null ? null : naira(loan),
    monthly_repayment: sum && naira(sum.monthly),
    total_interest: sum && naira(sum.interest),
    basis: "Equal monthly repayments at a fixed rate, with no fees or insurance.",
    ...(state.example ? { note: "The page shows example numbers. The visitor has not given their own yet." } : {}),
  }
}

export const describePage = () => ({
  ok: true, ...describe(), project_from_agenticbuild: state.project,
  papers_lenders_often_ask_for: PAPERS.map(({ id, name, what }) => `${name}: ${what}${state.ready.has(id) ? " (visitor has it ready)" : ""}`),
})
