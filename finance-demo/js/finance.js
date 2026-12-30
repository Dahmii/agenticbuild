// The repayment sums and the page's state. The form and the assistant both change it here.

export const PAPERS = [
  ["Proof of who you are", "A government ID and proof of address"],
  ["Proof of income", "Payslips, or business records if you work for yourself"],
  ["Bank statements", "Often for the last 6 to 12 months"],
  ["Land papers", "Proof that you own the land, such as a certificate of occupancy"],
  ["Approved building plan", "Drawings approved by the planning authority. An architect prepares them"],
  ["Bill of quantities", "The full cost of materials and labour. A quantity surveyor prepares it"],
]

const LIMITS = {
  total: [1, 1e12, "Enter the total cost of the build."],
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

const state = { plan: { total: null, own: null, rate: null, years: null }, project: null }
const listeners = new Set()
export const onChange = listener => { listeners.add(listener) }
const changed = () => listeners.forEach(listener => listener())

export function problemWith(plan) {
  for (const [field, [low, high, reason]] of Object.entries(LIMITS)) {
    const value = plan[field]
    if (value !== null && (!Number.isFinite(value) || value < low || value > high)) return { field, reason }
  }
  if (plan.total !== null && plan.own !== null && plan.own >= plan.total) return { field: "own", reason: "The money you have already covers the build, so there is nothing to borrow." }
  return null
}

export function setPlan(next) {
  const plan = { ...state.plan, ...next }
  const problem = problemWith(plan)
  if (problem) return { ok: false, ...problem }
  state.plan = plan
  changed()
  return { ok: true, ...describe() }
}

export function setProject(project) {
  state.project = project
  changed()
  return { ok: true, showing: project }
}

export function describe() {
  const { total, own, rate, years } = state.plan
  const missing = Object.entries(state.plan).filter(([, value]) => value === null).map(([field]) => ({
    total: "total cost", own: "money they have", rate: "yearly interest rate", years: "years to repay",
  })[field])
  const loan = total !== null && own !== null ? total - own : null
  const sum = loan !== null && rate !== null && years !== null ? repayment(loan, rate, years) : null
  return {
    numbers: { total_cost: total === null ? null : naira(total), own_money: own === null ? null : naira(own), yearly_interest_percent: rate, years },
    still_needed: missing,
    amount_to_borrow: loan === null ? null : naira(loan),
    monthly_repayment: sum && naira(sum.monthly),
    total_interest: sum && naira(sum.interest),
    basis: "Equal monthly repayments at a fixed rate, with no fees or insurance.",
  }
}

export const getState = () => state
export const describePage = () => ({ ok: true, ...describe(), project_from_agenticbuild: state.project, papers_lenders_often_ask_for: PAPERS.map(([name, what]) => `${name}: ${what}`) })
