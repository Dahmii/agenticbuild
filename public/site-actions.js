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

// Every sketch action calls the same function as the page's own controls.
function page(method) {
  return args => {
    const api = window.AgenticBuildPage
    if (!api) return { ok: false, reason: "The house sketch is still loading. Please try again shortly." }
    return api[method](args)
  }
}

const ROOMS = ["living", "dining", "kitchen", "bed1", "bed2", "bed3", "bed4", "bath1", "bath2", "bath3", "toilet", "store", "corridor", "lobby"]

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

  actions.register({
    name: "get_house_sketch",
    description: "Read the visitor's current house sketch from the live page: one floor, with the id, name, inside width, depth and area of every room in metres, the house and plot sizes, a rough block count with its basis, and things to check. Call it before you answer any question about the sketch or change it, and again in each new turn, because the visitor can drag walls at any time. Width runs side to side and depth runs back to front. It changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("getHouseSketch"),
  })

  actions.register({
    name: "set_room_size",
    description: "Change the inside width, depth or both of one room in the visitor's sketch. Neighbouring rooms give or take the space, and the house grows only when they cannot. Returns the new sketch, and reached_exactly: false when a wall could not move far enough. Call it only when the visitor asks for a change. The visitor sees the change at once and can undo it.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        room: { type: "string", enum: ROOMS, description: "The room id from get_house_sketch." },
        width_m: { type: "number", minimum: 1, maximum: 15, description: "New inside width in metres, side to side. Leave out to keep it." },
        depth_m: { type: "number", minimum: 1, maximum: 15, description: "New inside depth in metres, back to front. Leave out to keep it." },
      },
      required: ["room"],
      additionalProperties: false,
    },
    execute: page("setRoomSize"),
  })

  actions.register({
    name: "start_house_sketch",
    description: "Replace the visitor's sketch with a new one-floor starter layout for 1 to 4 bedrooms. This drops their wall changes, though they can undo it. Call it only when the visitor asks for a different number of bedrooms or a fresh start. Returns the new sketch.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        bedrooms: { type: "integer", minimum: 1, maximum: 4, description: "Number of bedrooms the visitor asked for." },
        plot: { type: "string", enum: ["50x100", "60x120", "100x100"], description: "Plot size in feet, only if the visitor gave one." },
      },
      required: ["bedrooms"],
      additionalProperties: false,
    },
    execute: page("startHouseSketch"),
  })

  actions.register({
    name: "undo_house_change",
    description: "Undo the last change to the visitor's sketch, whoever made it. Call it only when the visitor asks to undo or go back. Returns the sketch after the undo.",
    effect: "write",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("undoHouseChange"),
  })
}
