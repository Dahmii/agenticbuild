// Draws the page, connects the form and starts the official Agentic Web runtime.
import { PAPERS, describe, getState, naira, onChange, problemWith, setPlan } from "./js/finance.js"

const byId = id => document.getElementById(id)
const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text })
const form = byId("plan")
const fields = ["total", "own", "rate", "years"]

const LABELS = { house: "House", location: "Location", stage: "Stage", budget: "Budget", start: "Start", help_needed: "Help needed", other: "Also shared" }

function draw() {
  const { plan, project } = getState()
  for (const name of fields) {
    const input = form.elements[name]
    if (input === document.activeElement) continue // never overwrite what the visitor is typing
    const value = plan[name]
    input.value = value === null ? "" : name === "total" || name === "own" ? value.toLocaleString("en-NG") : String(value)
  }

  const facts = describe()
  const result = byId("result")
  result.replaceChildren()
  if (facts.monthly_repayment) {
    result.append(make("p", "You would repay"), Object.assign(make("p", facts.monthly_repayment), { className: "big" }), make("p", `a month for ${plan.years} years. You would borrow ${facts.amount_to_borrow} and pay ${facts.total_interest} in interest.`))
  } else {
    result.append(make("p", facts.amount_to_borrow ? `You would need to borrow ${facts.amount_to_borrow}. Add the interest rate and years to see the monthly amount.` : "Fill in the numbers to see the monthly amount."))
  }

  const box = byId("project")
  box.replaceChildren()
  if (!project) {
    box.append(make("p", "Nothing here yet. Ask the assistant below to get your house from AgenticBuild."))
    return
  }
  const list = document.createElement("dl")
  for (const [key, label] of Object.entries(LABELS)) {
    if (!project[key]) continue
    const row = document.createElement("div")
    row.append(make("dt", label), make("dd", project[key]))
    list.append(row)
  }
  box.append(list, make("p", "You shared this from AgenticBuild. It clears when you close or reload this page."))
}

function readForm() {
  const plan = {}
  for (const name of fields) {
    const text = form.elements[name].value.replace(/[₦,\s%]/g, "")
    plan[name] = text === "" ? null : Number(text)
  }
  const problem = problemWith(plan)
  byId("plan-error").textContent = problem?.reason ?? ""
  for (const name of fields) form.elements[name].setAttribute("aria-invalid", String(problem?.field === name))
  if (!problem) setPlan(plan)
}

form.addEventListener("submit", event => { event.preventDefault(); readForm() })
form.addEventListener("change", readForm)
onChange(() => { byId("plan-error").textContent = ""; draw() })
for (const [name, what] of PAPERS) {
  const item = document.createElement("li")
  item.append(make("strong", name), make("span", what))
  byId("papers").append(item)
}
draw()

for (const button of document.querySelectorAll(".questions button")) {
  button.addEventListener("click", () => {
    const input = document.querySelector("#agent-app .ns-input")
    if (input) { input.value = button.textContent; input.focus() }
  })
}

const status = byId("assistant-status")
try {
  const base = new URL("./", import.meta.url).href
  const { boot } = await import("./runtime/index.js")
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href })
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo")
  status.textContent = needsKey ? "To start chatting, connect an AI provider in AI model settings." : "Ready."
} catch (error) {
  console.error("The assistant could not start.", error)
  status.textContent = "The assistant could not load. You can still use the calculator."
}
