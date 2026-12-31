// What this site's own assistant can do. Each action calls the functions the page uses.
import { describePage, setPlanForVisitor, setProject } from "./js/finance.js"

const text = description => ({ type: "string", maxLength: 300, description })
const number = (minimum, maximum, description) => ({ type: "number", minimum, maximum, description })

export function registerActions(actions) {
  actions.register({
    name: "get_finance_page",
    description: "Read the numbers, the repayment result, the project shown from AgenticBuild and the papers lenders often ask for. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => describePage(),
  })
  actions.register({
    name: "set_loan_numbers",
    description: "Fill in the calculator with numbers the visitor gave, and return the repayment. Never choose an interest rate or a cost for them.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        total: number(1, 1e12, "Total cost of the build in naira."),
        own: number(0, 1e12, "Money the visitor already has, in naira."),
        rate: number(0, 100, "Yearly interest rate in percent."),
        years: number(1, 40, "Years to repay."),
      },
      additionalProperties: false,
    },
    execute: args => setPlanForVisitor(args),
  })
  actions.register({
    name: "show_project",
    description: "Show on this page what AgenticBuild just shared, so the visitor can check it. Use only facts from its reply.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        house: text("The house in one sentence."), location: text("Location."), stage: text("Stage."),
        budget: text("Budget, as given."), start: text("Start time."), help_needed: text("Professionals needed."), other: text("Anything else that was shared."),
      },
      required: ["house"],
      additionalProperties: false,
    },
    execute: args => setProject(args),
  })
}
