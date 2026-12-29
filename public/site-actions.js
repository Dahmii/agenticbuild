// Agent actions read the same live project state used by the React form.
function getProjectBrief() {
  const page = window.AgenticBuildPage
  if (!page) {
    return {
      ok: false,
      reason: "The project form is still loading. Please try again shortly.",
    }
  }

  // The page API intentionally excludes the visitor's name, email and phone number.
  return {
    ok: true,
    ...page.getProjectBrief(),
  }
}

export function registerActions(actions) {
  actions.register({
    name: "get_project_brief",
    description: "Read the visitor's current construction project brief from the live page. Call this whenever the visitor asks what project details have been entered, asks for a summary, or asks a question that depends on their project details. Call it again in every turn that needs current project information. The result includes project type, project name, location, stage, description, requested services, budget, timeline and whether the brief is still in progress or ready for review. It never returns the visitor's name, email address or phone number. Do not infer missing values.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: getProjectBrief,
  })
}
