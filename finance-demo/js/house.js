// The house the loan builds: one row for each year, laid from the ground up. The orange part
// of a row is that year's interest, and the green part pays off the loan.
import { byYear, short } from "./finance.js"

const RESTING = "Each row is a year, from the ground up. At the roof, the loan is paid off."

export class House {
  // Without a note, it is only a picture.
  constructor(rows, note) {
    this.rows = rows
    this.note = note
    this.key = ""
    if (!note) return
    rows.tabIndex = 0
    rows.setAttribute("role", "slider")
    rows.setAttribute("aria-label", "Year of the loan")
    const at = event => [...rows.children].indexOf(event.target.closest(".year"))
    for (const name of ["pointerover", "click"]) rows.addEventListener(name, event => { if (at(event) >= 0) this.show(at(event)) })
    rows.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") this.rest() })
    rows.addEventListener("blur", () => this.rest())
    rows.addEventListener("keydown", event => {
      const last = this.years.length - 1
      const to = { ArrowUp: this.year + 1, ArrowRight: this.year + 1, ArrowDown: this.year - 1, ArrowLeft: this.year - 1, Home: 0, End: last }[event.key]
      if (to === undefined) return
      event.preventDefault()
      this.show(Math.min(Math.max(to, 0), last))
    })
  }

  draw(loan, rate, years) {
    const key = [loan, rate, years].join()
    if (key === this.key) return
    this.key = key
    this.years = byYear(loan, rate, years)
    this.rows.style.setProperty("--gap", years > 16 ? "2px" : "4px")
    this.rows.replaceChildren(...this.years.map(({ share }) => {
      const year = Object.assign(document.createElement("div"), { className: "year" })
      if (share > 0) {
        const interest = Object.assign(document.createElement("i"), { className: "interest" })
        interest.style.width = `${(share * 100).toFixed(1)}%`
        year.append(interest)
      }
      year.append(Object.assign(document.createElement("i"), { className: "paid" }))
      return year
    }))
    if (this.note) {
      this.rows.setAttribute("aria-valuemin", "1")
      this.rows.setAttribute("aria-valuemax", String(years))
      this.rest()
    }
  }

  rest() {
    this.year = -1
    this.rows.classList.remove("picking")
    this.rows.querySelector(".on")?.classList.remove("on")
    this.rows.setAttribute("aria-valuenow", "1")
    this.rows.setAttribute("aria-valuetext", "No year chosen")
    this.note.textContent = RESTING
  }

  show(index) {
    this.year = index
    this.rows.classList.add("picking")
    this.rows.querySelector(".on")?.classList.remove("on")
    this.rows.children[index].classList.add("on")
    const { interest, owed } = this.years[index]
    const words = `Year ${index + 1}: ${short(interest)} goes to interest. ${owed < 1 ? "The loan is paid off." : `You’d still owe ${short(owed)}.`}`
    this.rows.setAttribute("aria-valuenow", String(index + 1))
    this.rows.setAttribute("aria-valuetext", words)
    this.note.textContent = words
  }
}
