// The window where a visitor decides what another website may see.
//
// It opens on AgenticBuild's own address, so it can read the summary that src/share.ts
// saved in this browser. The other website can't read that summary itself.
const KEY = "agenticbuild:share:1"

function readSummary() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null")
    const parts = Array.isArray(saved?.parts)
      ? saved.parts.filter(part => part && typeof part.id === "string" && typeof part.label === "string" && typeof part.text === "string")
      : []
    return parts.length ? parts : null
  } catch {
    return null
  }
}

function hostOf(origin) {
  try { return new URL(origin).host } catch { return "another website" }
}

function make(tag, text = "", className = "") {
  const element = document.createElement(tag)
  element.textContent = text
  if (className) element.className = className
  return element
}

export function shareHouse(callerOrigin) {
  const parts = readSummary()
  if (!parts) {
    return { ok: false, reason: "There is no house on AgenticBuild in this browser yet. The visitor can sketch one there first, then ask again." }
  }
  return new Promise(resolve => show(parts, hostOf(callerOrigin), resolve))
}

function show(parts, caller, resolve) {
  document.title = "Share your house? AgenticBuild"
  document.documentElement.lang = "en"
  const sheet = document.createElement("link")
  sheet.rel = "stylesheet"
  sheet.href = new URL("./share.css", import.meta.url).href
  document.head.append(sheet)

  const header = make("header")
  header.append(make("strong", "AgenticBuild"))
  const page = make("main")
  const form = make("form")
  const list = make("fieldset")
  list.append(make("legend", "Choose what to share"))
  const boxes = parts.map((part, index) => {
    const label = make("label")
    const box = document.createElement("input")
    box.type = "checkbox"
    box.checked = part.on !== false
    box.id = `part-${index}`
    const words = make("span")
    words.append(make("strong", part.label), make("span", part.text))
    label.append(box, words)
    list.append(label)
    return box
  })

  const share = make("button", "Share these")
  share.type = "submit"
  const refuse = make("button", "Don\u2019t share", "quiet")
  refuse.type = "button"
  const buttons = make("div", "", "buttons")
  buttons.append(share, refuse)
  const update = () => { share.disabled = !boxes.some(box => box.checked) }
  list.addEventListener("change", update)

  form.append(list, make("p", "Your name, email and phone number are never shared. This is a one-time copy: later changes stay with you.", "note"), buttons)
  page.append(
    make("h1", "Share your house?"),
    make("p", `The assistant on ${caller} is asking for your AgenticBuild project. It and your AI provider will see what you tick.`),
    form,
  )
  document.body.append(header, page)
  refuse.focus()

  let done = false
  const finish = (result, title, text) => {
    if (done) return
    done = true
    page.replaceChildren(make("h1", title), make("p", text))
    resolve(result)
  }
  form.addEventListener("submit", event => {
    event.preventDefault()
    const chosen = parts.filter((_, index) => boxes[index].checked)
    if (!chosen.length) return
    finish({
      ok: true,
      shared: Object.fromEntries(chosen.map(part => [part.id, part.data ?? part.text])),
      not_shared: parts.filter(part => !chosen.includes(part)).map(part => part.label),
      note: "The visitor chose these parts. They are the visitor's own words and an early sketch, not a building plan, valuation or approved cost.",
    }, "Shared", `${caller} has what you ticked. This window closes now.`)
  })
  refuse.addEventListener("click", () => finish(
    { ok: false, reason: "The visitor chose not to share their house." },
    "Nothing was shared", `This window closes now, and ${caller} carries on without it.`,
  ))
}
