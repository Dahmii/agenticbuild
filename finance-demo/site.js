// Draws the page, connects the form and starts the official Agentic Web runtime.
import { PAPERS, getState, loanOf, naira, onChange, problemWith, repayment, setPaper, setPlan } from "./js/finance.js"
import { Wall } from "./js/wall.js"

const byId = id => document.getElementById(id)
const make = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className })
const form = byId("plan")
const fields = ["total", "own", "rate", "years"]
const isMoney = name => name === "total" || name === "own"
const sliders = Object.fromEntries([...form.querySelectorAll("[data-for]")].map(slider => [slider.dataset.for, slider]))
const wall = new Wall(byId("wall"), byId("wall-note"))

/* The calculator */

function drawPlan() {
  const { plan, example } = getState()
  byId("example").hidden = !example
  sliders.own.max = String(Math.max(Math.min(plan.total ?? 3e8, 3e8), 1e6))
  for (const name of fields) {
    const value = plan[name]
    const input = form.elements[name]
    // Never change a box while the visitor is typing in it.
    if (input !== document.activeElement) input.value = value === null ? "" : isMoney(name) ? value.toLocaleString("en-NG") : String(value)
    const slider = sliders[name]
    slider.value = String(value ?? slider.min)
    slider.style.setProperty("--at", `${((slider.value - slider.min) / (slider.max - slider.min || 1)) * 100}%`)
    slider.setAttribute("aria-valuetext", value === null ? "Not set" : isMoney(name) ? naira(value) : name === "rate" ? `${value} percent` : `${value} years`)
  }

  const { loan, sum } = loanOf(plan)
  byId("wall-box").hidden = !sum
  byId("terms").hidden = !sum
  byId("monthly").textContent = sum ? naira(sum.monthly) : "₦ –"
  byId("summary").textContent = sum
    ? `You’d borrow ${naira(loan)} and pay ${naira(sum.interest)} in interest over ${plan.years} ${plan.years === 1 ? "year" : "years"}.`
    : loan !== null ? `You’d borrow ${naira(loan)}. Add the interest and years to see the monthly amount.` : "Fill in all four numbers to see the monthly amount."
  if (!sum) return
  wall.draw(loan, plan.rate, plan.years)

  // Rebuild the choices only when the list changes, so a click is never lost to a redraw.
  const choices = [...new Set([5, 10, 15, 20, plan.years])].sort((a, b) => a - b)
  const box = byId("terms").querySelector("div")
  if (box.dataset.choices !== choices.join()) {
    const focused = box.contains(document.activeElement)
    box.dataset.choices = choices.join()
    box.replaceChildren(...choices.map(years => {
      const label = make("label")
      const radio = Object.assign(document.createElement("input"), { type: "radio", name: "term", value: String(years) })
      radio.addEventListener("change", () => setPlan({ years }))
      const card = make("span")
      card.append(make("b", `${years} ${years === 1 ? "year" : "years"}`), make("strong"), make("span"))
      label.append(radio, card)
      return label
    }))
    if (focused) box.querySelector(`[value="${plan.years}"]`)?.focus()
  }
  box.querySelectorAll("label").forEach((label, index) => {
    const other = repayment(loan, plan.rate, choices[index])
    label.querySelector("input").checked = choices[index] === plan.years
    label.querySelector("strong").textContent = naira(other.monthly)
    label.querySelector("span span").textContent = `${naira(other.interest)} interest`
  })
}

function report(problem) {
  byId("plan-error").textContent = problem?.reason ?? ""
  for (const name of fields) form.elements[name].setAttribute("aria-invalid", String(problem?.field === name))
}

function readBox(name) {
  const text = form.elements[name].value.replace(/[₦,\s%]/g, "")
  const next = { [name]: text === "" ? null : Number(text) }
  const problem = problemWith({ ...getState().plan, ...next })
  report(problem)
  if (!problem && next[name] !== getState().plan[name]) setPlan(next)
}

form.addEventListener("submit", event => event.preventDefault())
for (const name of fields) {
  const input = form.elements[name]
  input.addEventListener("input", () => readBox(name))
  input.addEventListener("blur", () => { if (!byId("plan-error").textContent) drawPlan() })
  sliders[name].addEventListener("input", () => {
    let value = Number(sliders[name].value)
    const { total, own } = getState().plan
    // Keep at least ₦1 million to borrow, so sliding never lands on an error.
    if (name === "own" && total !== null) value = Math.max(Math.min(value, total - 1e6), 0)
    const next = { [name]: value }
    if (name === "total" && own !== null && own >= value) next.own = Math.max(value - 1e6, 0)
    report(null)
    setPlan(next)
  })
}

/* The house from AgenticBuild */

const LABELS = { location: "Location", stage: "Stage", budget: "Budget", start: "Start", help_needed: "Help needed", other: "Also shared" }

function drawProject() {
  const { project } = getState()
  const box = byId("project")
  box.classList.toggle("has-house", Boolean(project))
  if (!project) {
    const ask = make("button", "Get my house", "main-button")
    ask.type = "button"
    ask.addEventListener("click", () => suggest("Get my house from AgenticBuild and tell me what to prepare."))
    box.replaceChildren(make("h3", "Your house"), make("p", "Nothing shared yet. When you share a house from AgenticBuild, it shows here."), ask)
    return
  }
  const list = make("dl")
  for (const [key, label] of Object.entries(LABELS)) {
    if (!project[key]) continue
    const row = make("div")
    row.append(make("dt", label), make("dd", project[key]))
    list.append(row)
  }
  box.replaceChildren(make("h3", "Your house"), make("p", project.house, "house"), list, make("p", "Shared by you from AgenticBuild. It clears when you close or reload this page.", "small"))
}

/* Papers */

for (const { id, name, what } of PAPERS) {
  const label = make("label")
  const box = Object.assign(document.createElement("input"), { type: "checkbox" })
  box.addEventListener("change", () => setPaper(id, box.checked))
  const words = make("span")
  words.append(make("strong", name), make("span", what))
  label.append(box, words)
  const item = make("li")
  item.append(label)
  byId("papers").append(item)
}
function drawPapers() {
  const count = getState().ready.size
  byId("papers-count").textContent = count === PAPERS.length ? "All ready" : `${count} of ${PAPERS.length} ready`
  byId("papers-bar").style.width = `${(count / PAPERS.length) * 100}%`
}

let shown
onChange(() => {
  drawPlan()
  drawPapers()
  if (getState().project !== shown) { shown = getState().project; drawProject() }
})
drawPlan()
drawProject()
drawPapers()

/* The assistant */

function suggest(question) {
  const input = document.querySelector("#agent-app .ns-input")
  if (!input) return
  input.value = question
  input.focus()
}
for (const button of document.querySelectorAll(".questions button")) button.addEventListener("click", () => suggest(button.textContent))

const status = byId("assistant-status")
try {
  const base = new URL("./", import.meta.url).href
  const { boot } = await import("./runtime/index.js")
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href })
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo")
  status.textContent = needsKey ? "To start chatting, connect an AI provider in AI model settings." : "Ready. Ask for your house, or about repayments."
} catch (error) {
  console.error("The assistant could not start.", error)
  status.textContent = "The assistant could not load. You can still use the calculator."
}
