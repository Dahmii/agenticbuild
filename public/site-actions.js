// Every action calls the same functions as the page's own controls.
function page(method) {
  return args => {
    const api = window.AgenticBuildPage
    if (!api) return { ok: false, reason: "The page is still loading. Please try again shortly." }
    return api[method](args)
  }
}

const ROOM = { type: "string", maxLength: 40, description: "Room id from get_project, such as kitchen or bed1." }
const ROOM_TYPES = ["laundry", "study", "prayer", "pantry", "store", "toilet", "bathroom", "bedroom", "lounge", "dining", "kitchen", "balcony"]
const LOOKS = ["bright", "warm", "calm", "bold"]
const COLOURS = ["white", "cream", "sand", "clay", "sage", "sky", "navy", "charcoal"]

export function registerActions(actions) {
  actions.register({
    name: "get_project",
    description: "Read the visitor's current brief and sketch: what the brief still needs, every room's id, name, inside size in metres, wishes and finishes, the house and plot sizes, a rough block count with its basis, and things to check. Width runs side to side, depth back to front. It never returns their name, email or phone number.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: page("getProject"),
  })

  actions.register({
    name: "create_house",
    description: "Sketch a new house from the visitor's description, in one call, and put it on their brief. It replaces the sketch on screen. Every house already has a sitting room, dining, kitchen, store and bathrooms, and a two-floor house has stairs and a visitors' toilet. Returns the rooms made and what the brief still needs.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        bedrooms: { type: "integer", minimum: 1, maximum: 8, description: "Use 3 if they didn't say." },
        floors: { type: "integer", minimum: 1, maximum: 2, description: "2 for a duplex or storey building." },
        plot: { type: "string", enum: ["50x100", "60x120", "100x100"], description: "In feet, only if they said." },
        rooms: { type: "array", items: { type: "string", enum: ROOM_TYPES }, maxItems: 6, description: "Extra rooms they asked for." },
        look: { type: "string", enum: LOOKS, description: "Closest look, if they described a style." },
        outside: { type: "string", enum: COLOURS, description: "Outside colour, if they said." },
        wish: { type: "string", maxLength: 300, description: "Anything they want that the sketch can't show, such as a pool." },
        location: { type: "string", maxLength: 80, description: "Where it is, if they said." },
      },
      required: ["bedrooms", "floors"],
      additionalProperties: false,
    },
    execute: page("createHouse"),
  })

  actions.register({
    name: "update_brief",
    description: "Fill in the brief with what the visitor said. Use only what they said, never a guess. Returns what is still needed, or finished: true.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        location: { type: "string", maxLength: 80 },
        project_name: { type: "string", maxLength: 60 },
        stage: { type: "string", enum: ["idea", "planning", "design", "ready", "building", "renovation"] },
        budget: { type: "string", enum: ["below_5m", "5m_20m", "20m_50m", "50m_100m", "100m_250m", "above_250m", "not_sure"], description: "Naira." },
        start: { type: "string", enum: ["soon", "1_3_months", "3_6_months", "6_12_months", "over_a_year", "exploring"] },
        help: { type: "array", items: { type: "string", enum: ["survey", "architect", "structural", "electrical_plumbing", "quantity_surveyor", "builder", "interior", "not_sure"] }, maxItems: 7 },
        details: { type: "string", maxLength: 300, description: "Other facts, written as the visitor would, such as: I own the land. Never the house's size, rooms or style." },
      },
      additionalProperties: false,
    },
    execute: page("updateBrief"),
  })

  actions.register({
    name: "set_upstairs",
    description: "Add an upstairs to the visitor's current house, or remove it. Adding keeps the ground floor, finds a place for stairs and lays out bedrooms above.",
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
    description: "Change one room: its size, use, name, finish or feel. The light wish gives bigger windows and open widens its doorway, and both show in the sketch. quiet, storage and access are saved for the architect. Put other wishes for the room in note. reached_exactly: false means a wall could not move that far.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        room: ROOM,
        width_m: { type: "number", minimum: 1, maximum: 15, description: "New inside width." },
        depth_m: { type: "number", minimum: 1, maximum: 15, description: "New inside depth." },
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
        look: { type: "string", enum: LOOKS },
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
