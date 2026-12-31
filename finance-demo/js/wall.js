// The wall: one block for each month of the loan, laid from the bottom row up. The orange
// part of a block is that month's interest, and the green part pays off the loan.
import { naira, repayment, schedule } from "./finance.js"

export class Wall {
  constructor(wall, note) {
    this.wall = wall
    this.note = note
    this.key = ""
    wall.addEventListener("pointerover", event => this.show(event))
    wall.addEventListener("click", event => this.show(event))
    wall.addEventListener("pointerleave", () => this.rest())
  }

  draw(loan, rate, years) {
    const key = `${loan}|${rate}|${years}`
    if (key === this.key) return
    this.key = key
    this.loan = { loan, rate, years, monthly: repayment(loan, rate, years).monthly }
    this.months = schedule(loan, rate, years)
    const across = this.months.length <= 60 ? 12 : this.months.length <= 240 ? 20 : 30
    const rows = []
    for (let start = 0; start < this.months.length; start += across) {
      const row = document.createElement("div")
      row.className = "row"
      for (let i = start; i < start + across; i++) {
        const block = document.createElement("i")
        if (i < this.months.length) {
          block.dataset.month = String(i)
          block.style.setProperty("--interest", `${(this.months[i].interest / this.loan.monthly * 100).toFixed(1)}%`)
        } else block.className = "gap"
        row.append(block)
      }
      rows.push(row)
    }
    this.wall.replaceChildren(...rows.reverse())
    this.wall.style.setProperty("--rows", String(rows.length))
    this.rest()
  }

  rest() {
    this.wall.querySelector(".on")?.classList.remove("on")
    if (this.months) this.note.textContent = `Each block is one month: ${this.months.length} in all, from the bottom up.`
  }

  show(event) {
    const month = event.target.dataset?.month
    if (month === undefined) return
    this.wall.querySelector(".on")?.classList.remove("on")
    event.target.classList.add("on")
    const { interest, owed } = this.months[Number(month)]
    this.note.textContent = `Month ${Number(month) + 1}: ${naira(interest)} is interest. You’d still owe ${naira(owed)}.`
  }
}
