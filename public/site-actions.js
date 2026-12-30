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

const ROOM = { type: "string", maxLength: 40, description: "Room id from get_house_sketch, such as kitchen or bed1." }
const ROOM_TYPES = ["laundry", "study", "prayer", "pantry", "store", "toilet", "bathroom", "bedroom", "lounge", "dining", "kitchen", "balcony"]
const COLOURS = ["white", "cream", "sand", "clay", "sage", "sky", "navy", "charcoal"]

export function registerActions(actions) {
  actions.register({
    name: "get_project_brief",
    description: "Read the visitor's current project brief from the live page: type, name, location, stage, description, services, budget, timeline and whether it is finished. It never returns their name, email or phone number. Do not infer missing values.",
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
    description: "Read the visitor's current sketch, one floor or two: every room's id, name, inside size in metres, wishes, notes and finishes, plus the look, house and plot sizes, a rough block count with its basis, and things to check. Width runs side to side, depth runs back to front.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("getHouseSketch"),
  })

  actions.register({
    name: "set_room_size",
    description: "Change the inside width, depth or both of one room. Neighbouring rooms give or take the space, and the house grows only when they cannot. Returns what changed, and reached_exactly: false when a wall could not move far enough.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        room: ROOM,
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
    description: "Replace the sketch with a new starter layout: 1 to 4 bedrooms on one floor, or 3 to 5 on two floors (a duplex). This drops added rooms and wall changes, so use it only for a fresh start. To add a bedroom, use add_room.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        bedrooms: { type: "integer", minimum: 1, maximum: 5, description: "Number of bedrooms the visitor asked for." },
        floors: { type: "integer", minimum: 1, maximum: 2, description: "2 for a duplex or storey building. Default 1." },
        plot: { type: "string", enum: ["50x100", "60x120", "100x100"], description: "Plot size in feet, only if the visitor gave one." },
      },
      required: ["bedrooms"],
      additionalProperties: false,
    },
    execute: page("startHouseSketch"),
  })

  actions.register({
    name: "set_upstairs",
    description: "Add an upstairs to the visitor's current house, or remove it. Adding keeps the ground floor, finds a place for stairs and lays out bedrooms above. Every room id upstairs starts with up-, such as up-bed1 for the first bedroom there.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: { upstairs: { type: "boolean", description: "true to add, false to remove." } },
      required: ["upstairs"],
      additionalProperties: false,
    },
    execute: page("setUpstairs"),
  })

  actions.register({
    name: "add_room",
    description: "Add a room. The page finds a good place with a way in, and makes the house bigger if needed. Use the closest type, and a name for anything else, such as type study with name Gym. Returns where it went and how many other spots there are.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ROOM_TYPES, description: "The closest kind of room." },
        name: { type: "string", maxLength: 30, description: "The visitor's own name for the room, if it differs from the type." },
        beside: { type: "string", maxLength: 40, description: "Id of a room it must touch, only if the visitor said so." },
        floor: { type: "string", enum: ["ground", "upstairs"], description: "Which floor, if the visitor said. Default: the one on screen." },
      },
      required: ["type"],
      additionalProperties: false,
    },
    execute: page("addRoom"),
  })

  actions.register({
    name: "try_another_spot",
    description: "Move the room that was just added to the next good place.",
    effect: "write",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("tryAnotherSpot"),
  })

  actions.register({
    name: "change_room",
    description: "Change what a room is for or how it should feel. The light wish gives bigger windows and open widens its doorway, and both show in the sketch. quiet, storage and access are saved for the architect. Put other wishes for the room in note.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        room: ROOM,
        use: { type: "string", enum: ROOM_TYPES, description: "New use, such as turning the store into a laundry." },
        name: { type: "string", maxLength: 30, description: "New name." },
        wishes: { type: "array", items: { type: "string", enum: ["light", "open", "quiet", "storage", "access"] }, maxItems: 5, description: "Wishes to add." },
        note: { type: "string", maxLength: 300, description: "Anything else the visitor said about this room, in their words." },
        floor: { type: "string", enum: ["tiles", "wood", "terrazzo", "stone"], description: "Floor finish." },
        walls: { type: "string", enum: COLOURS, description: "Closest wall colour." },
      },
      required: ["room"],
      additionalProperties: false,
    },
    execute: page("changeRoom"),
  })

  actions.register({
    name: "remove_room",
    description: "Remove a room. The rooms next to it take the space. Refuses when others can only be reached through it.",
    effect: "write",
    inputSchema: { type: "object", properties: { room: ROOM }, required: ["room"], additionalProperties: false },
    execute: page("removeRoom"),
  })

  actions.register({
    name: "set_house_style",
    description: "Set the whole house's look or outside colour, or save a wish the sketch can't show, such as a pool. A look repaints every room: bright (white, tiles), warm (cream, clay, wood), calm (sage, sky, wood), bold (navy, charcoal, stone).",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        look: { type: "string", enum: ["bright", "warm", "calm", "bold"], description: "The closest look to what the visitor described." },
        outside: { type: "string", enum: COLOURS, description: "Closest outside wall colour." },
        wish: { type: "string", maxLength: 300, description: "The wish, in the visitor's words." },
      },
      additionalProperties: false,
    },
    execute: page("setHouseStyle"),
  })

  actions.register({
    name: "undo_house_change",
    description: "Undo the last change to the sketch, whoever made it.",
    effect: "write",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("undoHouseChange"),
  })
}
