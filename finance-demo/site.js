// Shows one screen at a time and starts the official Agentic Web runtime.
import { EXAMPLE, PAPERS, allGiven, budgetStart, getState, loanOf, naira, onChange, problemWith, repayment, reset, setPaper, setPlan, setProject, short } from "./js/finance.js"
import { House } from "./js/house.js"
import { askForHouse, projectFrom } from "./js/partner.js"

const byId = id => document.getElementById(id)
const make = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className })
const press = (id, action) => byId(id).addEventListener("click", action)
const yearsIn = years => `${years} ${years === 1 ? "year" : "years"}`

// Small notes for this tab: the screen to come back to, and words waiting for an AI.
const note = {
  get: key => { try { return sessionStorage.getItem(`kobo-and-key:${key}`) } catch { return null } },
  set: (key, value) => { try { value ? sessionStorage.setItem(`kobo-and-key:${key}`, value) : sessionStorage.removeItem(`kobo-and-key:${key}`) } catch { /* storage is blocked */ } },
}

/* Screens */

const screens = [...document.querySelectorAll("[data-for]")]
let screen = "home"
let asking = null // the request to AgenticBuild that is waiting for the visitor
let changing = false // one answer is being changed, not the whole set

// A screen needs the answers that come before it.
function allowed(to) {
  const { given, project } = getState()
  if (to === "house") return project ? to : "home"
  if (to === "result" || to === "papers") return allGiven() ? to : "cost"
  if (to === "rate" && !given.has("own")) return allowed("own")
  if (to === "own" && !given.has("total")) return "cost"
  return ["home", "connect", "bring", "cost", "own", "rate"].includes(to) ? to : "home"
}

function show(to) {
  if (to !== screen) { quiet(); asking?.abort() }
  screen = to
  document.body.dataset.screen = to
  for (const part of screens) part.hidden = !part.dataset.for.split(" ").includes(to)
  if (to !== "connect") note.set("screen", to)
  draw()
}
function go(to, { replace = false, focus = true } = {}) {
  show(allowed(to))
  history[replace ? "replaceState" : "pushState"]({ screen, changing }, "")
  scrollTo(0, 0)
  if (focus) [...document.querySelectorAll("h1")].find(heading => heading.checkVisibility())?.focus({ preventScroll: true })
}
addEventListener("popstate", event => {
  changing = Boolean(event.state?.changing)
  const to = event.state?.screen ?? "home"
  show(allowed(to === "bring" || to === "connect" ? "home" : to)) // these two only make sense once
})

/* Home and the house from AgenticBuild */

const LABELS = { location: "Location", budget: "Budget", stage: "Stage", start: "Start", help_needed: "Help needed", other: "Also shared" }
const started = () => Boolean(getState().project || getState().given.size)

function drawHome() {
  byId("home-main").textContent = started() ? "Continue" : "Bring my house"
  byId("home-other").textContent = started() ? "Start again" : "Type my own numbers"
}
press("brand", () => go("home"))
press("home-main", () => started() ? go(allGiven() ? "result" : getState().project && !getState().given.size ? "house" : "rate") : bring())
press("home-other", () => {
  if (!started()) return ask()
  reset()
  byId("home-main").focus()
})
function ask() { changing = false; go("cost") }

function drawProject() {
  const { project } = getState()
  if (!project) return
  const list = make("dl")
  for (const [key, label] of Object.entries(LABELS)) {
    if (!project[key]) continue
    const row = make("div")
    row.append(make("dt", label), make("dd", project[key]))
    list.append(row)
  }
  byId("project").replaceChildren(make("p", "Shared by you from AgenticBuild"), make("h2", project.house.replace(/ m²/g, "\u00a0m²")), list, make("p", "It clears when you close this tab.", "small"))
  byId("house-next").textContent = allGiven() ? "Your numbers are ready too." : "Three quick questions and you’ll see what it costs each month."
}
press("house-continue", () => allGiven() ? go("result") : ask())

/* The three questions */

const QUESTIONS = {
  cost: { field: "total", title: "What will the build cost?", low: 5e6, high: () => 3e8, step: 1e6, next: "own", back: () => getState().project ? "house" : "home" },
  own: { field: "own", title: "How much do you have?", low: 0, high: () => Math.min(Math.max(getState().plan.total - 1e6, 1e6), 1e12), step: 1e6, next: "rate", back: () => "cost" },
  rate: { field: "rate", title: "What’s the yearly interest?", low: 0, high: () => 40, step: 0.5, next: "result", back: () => "own" },
}
const amount = byId("amount")
const slider = byId("amount-slider")
const fit = (element, words) => element.style.setProperty("--length", String(Math.max(words.length, 6)))
const write = value => screen === "rate" ? `${value}%` : naira(value)

function hintFor() {
  const { plan, given, project } = getState()
  if (screen === "rate") return `We don’t suggest a rate. Ask a lender for theirs.${given.has("rate") ? "" : ` ${EXAMPLE.rate}% is only an example.`}`
  if (screen === "own") return `Savings you’ll put in. You’d borrow the rest.${given.has("own") ? "" : ` ${short(plan.own)} is only an example.`}`
  if (given.has("total")) return "A quantity surveyor can give you the real figure. A good guess is fine for now."
  if (budgetStart(project?.budget)) return `We started at ${short(plan.total)}, from your AgenticBuild budget of ${project.budget.replace(/^(Below|Above)/, word => word.toLowerCase())}. Change it if you know better.`
  return `${short(plan.total)} is only an example. A good guess is fine for now.`
}

function drawQuestion() {
  const question = QUESTIONS[screen]
  const { plan } = getState()
  const value = plan[question.field]
  byId("count").textContent = changing ? "" : `${Object.keys(QUESTIONS).indexOf(screen) + 1} of 3`
  byId("question-title").textContent = question.title
  byId("question-hint").textContent = hintFor()
  byId("question-next").textContent = changing ? "Done" : question.next === "result" ? "Show my monthly cost" : "Continue"
  // Never change the box while the visitor is typing in it.
  if (amount.dataset.field !== question.field || document.activeElement !== amount) {
    amount.value = write(value)
    fit(amount, amount.value)
    amount.dataset.field = question.field
    problem("")
  }
  amount.inputMode = screen === "rate" ? "decimal" : "numeric"
  amount.maxLength = 24
  Object.assign(slider, { min: question.low, max: question.high(), step: question.step })
  slider.value = value
  slider.setAttribute("aria-valuetext", write(value))
  fill(slider)
  byId("low").textContent = screen === "rate" ? "0%" : short(question.low)
  byId("high").textContent = screen === "rate" ? "40%" : short(question.high())
}
const fill = input => input.style.setProperty("--at", `${((input.value - input.min) / (input.max - input.min || 1)) * 100}%`)

function problem(words) {
  byId("question-error").textContent = words
  amount.setAttribute("aria-invalid", String(Boolean(words)))
}

function readAmount() {
  fit(amount, amount.value)
  const { field } = QUESTIONS[screen]
  const text = amount.value.replace(/[₦,\s%]/g, "")
  const value = text === "" ? NaN : Number(text)
  const { plan } = getState()
  // A lower cost is fine: the savings question comes next and starts again.
  const found = problemWith({ ...plan, [field]: value, ...(field === "total" ? { own: 0 } : {}) })
  problem(found?.reason ?? "")
  if (!found) setPlan({ [field]: value })
  return !found
}
amount.addEventListener("input", readAmount)
amount.addEventListener("blur", () => { 
  if (!QUESTIONS[screen] || byId("question-error").textContent) return
  amount.value = write(getState().plan[QUESTIONS[screen].field])
  fit(amount, amount.value)
})
slider.addEventListener("input", () => { problem(""); setPlan({ [QUESTIONS[screen].field]: Number(slider.value) }) })
byId("question").addEventListener("submit", event => {
  event.preventDefault()
  if (!readAmount()) return amount.focus()
  amount.blur()
  const { next } = QUESTIONS[screen]
  if (next === "result" || (changing && getState().given.has("own"))) return finish()
  go(next)
})
function finish() {
  changing = false
  setPlan({ years: getState().plan.years })
  go("result")
}
press("question-back", () => {
  if (!changing) return go(QUESTIONS[screen].back())
  changing = false
  go("result")
})

/* The result */

const sample = new House(byId("sample"))
sample.draw(EXAMPLE.total - EXAMPLE.own, EXAMPLE.rate, EXAMPLE.years)
const house = new House(byId("house"), byId("house-note"))
const years = byId("years")

function comparison(loan, { rate, years }) {
  if (rate === 0) return "At 0%, there’s no interest. More years only make each payment smaller."
  const other = years < 30 ? Math.min(years + 5, 30) : 25
  const now = repayment(loan, rate, years)
  const then = repayment(loan, rate, other)
  const [less, more] = [now.monthly - then.monthly, then.interest - now.interest]
  return less >= 0
    ? `Take ${yearsIn(other)} and you’d pay ${short(less)} less a month, but ${short(more)} more in interest.`
    : `Take ${yearsIn(other)} and you’d pay ${short(-less)} more a month, but ${short(-more)} less in interest.`
}

function drawResult() {
  const { plan } = getState()
  const { loan, sum } = loanOf(plan)
  byId("monthly").textContent = naira(sum.monthly)
  fit(byId("monthly"), byId("monthly").textContent)
  byId("over").textContent = `a month for ${yearsIn(plan.years)}.`
  years.max = String(Math.max(30, plan.years))
  years.value = String(plan.years)
  years.setAttribute("aria-valuetext", yearsIn(plan.years))
  fill(years)
  byId("compare").textContent = comparison(loan, plan)
  const rows = [["Build cost", plan.total, "cost"], ["You have", plan.own, "own"], ["You borrow", loan, "own"], [`Interest at ${plan.rate}% a year`, sum.interest, "rate"]]
  // Each row opens the question behind it.
  byId("lines").replaceChildren(...rows.map(([label, value, question]) => {
    const row = make("button")
    row.type = "button"
    row.setAttribute("aria-label", `${label}: ${short(value)}. Change`)
    row.append(make("span", label), make("strong", short(value)))
    row.addEventListener("click", () => { changing = true; go(question) })
    return row
  }))
  house.draw(loan, plan.rate, plan.years)
}
years.addEventListener("input", () => setPlan({ years: Number(years.value) }))
press("to-papers", () => go("papers"))
press("to-result", () => go("result"))

/* Papers */

for (const { id, name, what } of PAPERS) {
  const label = make("label")
  const box = Object.assign(document.createElement("input"), { type: "checkbox" })
  box.dataset.paper = id
  box.addEventListener("change", () => setPaper(id, box.checked))
  const words = make("span")
  words.append(make("strong", name), make("span", what))
  label.append(box, words)
  const item = make("li")
  item.append(label)
  byId("papers").append(item)
  byId("papers-bar").append(make("i"))
}
function drawPapers() {
  const { ready } = getState()
  const title = ready.size === PAPERS.length ? "You’re ready." : ready.size ? `${ready.size} of ${PAPERS.length} ready.` : "What to get ready."
  if (byId("papers-title").textContent !== title) byId("papers-title").textContent = title
  PAPERS.forEach(({ id }, index) => {
    byId("papers").querySelector(`[data-paper="${id}"]`).checked = ready.has(id)
    byId("papers-bar").children[index].classList.toggle("on", ready.has(id))
  })
}

function draw() {
  if (screen === "home") drawHome()
  else if (screen === "house") drawProject()
  else if (QUESTIONS[screen]) drawQuestion()
  else if (screen === "result") drawResult()
  else if (screen === "papers") drawPapers()
  drawAssistant()
}

let shown = getState().project
onChange(by => {
  // The assistant changed something, so open the screen that shows it. Its reply stays in view.
  if (by === "assistant") {
    const { project } = getState()
    const next = project !== shown ? "house" : allGiven() && screen !== "result" ? "result" : ""
    shown = project
    if (next) {
      // The reply to a question stays in view. "Bring my house" ends at the house itself.
      const chatting = screen !== "bring"
      changing = false
      go(next, { focus: !chatting })
      return app.classList.toggle("quiet", !chatting)
    }
  }
  shown = getState().project
  draw()
})

/* The assistant. The official chat does the talking, and the page follows it. */

const BRING = "Bring my house from AgenticBuild."
const PLACEHOLDERS = { result: "What if I save ₦10m more?", papers: "What’s a bill of quantities?" }
const app = byId("agent-app")
const status = byId("assistant-status")
const chatInput = () => app.querySelector(".ns-input")
const needsKey = () => app.hasAttribute("data-needs-key")
const quiet = () => app.classList.add("quiet") // an old reply doesn't belong on a new screen
let loaded = false
let partner = "" // AgenticBuild's address, from this site's own manifest
let before = "home" // where the visitor was when we asked for a key

function say(words) {
  chatInput().value = words
  app.querySelector(".ns-send").click()
}
function bring() {
  if (!loaded) { note.set("say", BRING); return go("bring") }
  if (needsKey()) return bringWithoutAi()
  go("bring")
  drawBring()
  say(BRING)
}

// Without an AI, the page asks AgenticBuild itself. The visitor agrees and chooses there either way.
async function bringWithoutAi() {
  go("bring")
  asking?.abort()
  const mine = asking = new AbortController()
  drawBring()
  app.classList.remove("quiet") // the official card that opens the window shows in the chat
  let reason = "Nothing was shared. You can try again, or type your own numbers."
  try {
    const answer = await askForHouse(partner, mine.signal)
    if (mine.signal.aborted) return
    if (answer?.ok) { asking = null; return void setProject(projectFrom(answer.shared)) }
    if (/no house/i.test(answer?.reason)) reason = NO_HOUSE
  } catch (error) {
    if (mine.signal.aborted) return
    console.warn("AgenticBuild shared nothing.", error)
  }
  asking = null
  quiet()
  drawBring(reason)
}
const NO_HOUSE = "There’s no house on AgenticBuild in this browser yet. Plan one there, then try again."
function drawBring(problem = "") {
  byId("bring-title").textContent = problem ? "Your house isn’t here yet." : "Bringing your house."
  byId("bring-note").textContent = problem || "AgenticBuild opens its own window. You choose what to share there."
  if (problem === NO_HOUSE) {
    const link = Object.assign(make("a", "Open AgenticBuild"), { href: partner, target: "_blank", rel: "noopener" })
    byId("bring-note").append(" ", link)
  }
  byId("bring-again").hidden = !problem
  byId("bring-ai").hidden = !needsKey()
  app.classList.remove("answer")
}
function connect(words = "") {
  note.set("say", words)
  before = screen
  go("connect")
}
function drawAssistant() {
  const waiting = note.get("say")
  byId("connect-title").textContent = needsKey() ? "Connect an AI." : "Your AI."
  byId("connect-why").textContent = waiting === BRING ? "It asks AgenticBuild for your house, and you choose what to share. Your messages go to the AI provider you pick." : "It answers your questions here. Your messages and numbers go to the AI provider you pick."
  byId("without-ai").textContent = needsKey() ? "Continue without AI" : "Close"
  chatInput()?.setAttribute("placeholder", PLACEHOLDERS[screen] ?? "Ask a question")
}
press("more", () => byId("more").textContent = app.toggleAttribute("data-more") ? "Fewer options" : "More options")
press("more", () => byId("more").setAttribute("aria-expanded", String(app.hasAttribute("data-more"))))
press("ai-settings", () => connect())
press("without-ai", () => {
  const own = note.get("say") === BRING
  note.set("say", "")
  if (own) bring()
  else go(before)
})
press("bring-again", bring)
press("bring-ai", () => connect(BRING))
press("bring-own", () => { note.set("say", ""); ask() })

// Without a connected AI, keep the visitor's words and ask for one.
function hold(event) {
  if (!needsKey()) return
  const sending = event.type === "click" ? event.target.closest(".ns-send") : event.key === "Enter" && event.target.closest(".ns-input")
  if (!sending) return
  event.preventDefault()
  event.stopPropagation()
  const words = chatInput().value.trim()
  if (words) connect(words)
}
app.addEventListener("click", hold, true)
app.addEventListener("keydown", hold, true)

let busy = false
new MutationObserver(() => {
  const now = app.querySelector(".ns-inputbar")?.dataset.turnActive === "true"
  if (now === busy) return
  busy = now
  if (busy) app.classList.remove("quiet")
  const failed = !busy && !getState().project
  if (!needsKey()) drawBring(failed ? " " : "") // the assistant's own reply gives the reason
  app.classList.toggle("answer", failed) // it replied without a house, so let the visitor write back
  if (!busy) drawAssistant()
}).observe(app, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-turn-active"] })

// Open where the visitor was. Saving a key reloads the page, so this also carries on from there.
const last = note.get("screen") ?? "home"
show(allowed(last === "bring" && !note.get("say") ? "home" : last))
history.replaceState({ screen, changing }, "")

try {
  const base = new URL("./", import.meta.url).href
  const { boot } = await import("./runtime/index.js")
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href })
  app.toggleAttribute("data-needs-key", !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo"))
  app.querySelector(".ns-settings")?.setAttribute("open", "")
  // The page already explains how to start, so drop the chat's own copy. Later problems still show here.
  if (needsKey()) app.querySelector("#ns-profile-hint").textContent = ""
  partner = engine.top.manifest.allowed_peers[0]
  loaded = true
  drawAssistant()
  const waiting = note.get("say")
  if (waiting && needsKey()) {
    if (waiting !== BRING) chatInput().value = waiting
    else { note.set("say", ""); if (screen === "bring") bringWithoutAi() }
  }
  else if (waiting) {
    note.set("say", "")
    if (waiting === BRING) go("bring", { replace: true })
    say(waiting)
  }
} catch (error) {
  console.error("The assistant could not start.", error)
  status.textContent = "The assistant could not load. You can still type your own numbers."
}
