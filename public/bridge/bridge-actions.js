// What AgenticBuild shares with other websites' assistants. The build names this file in
// bridge/agent-manifest.json. Only the sites in CALLERS can use it.
import { SITES } from "../sites.js"
import { shareHouse } from "./share-house.js"

const CALLERS = [SITES.local.finance, SITES.hosted.finance].filter(Boolean)

export function registerActions(actions) {
  actions.register({
    name: "share_house",
    description: "Ask the visitor to share their house and project from AgenticBuild with the site they are on. A window opens on AgenticBuild, where they see exactly what would be shared, choose the parts and confirm. Returns only the parts they chose, or ok false with the reason. It never returns their name, email or phone number.",
    // Sharing can't be taken back, so it always needs the visitor's own click in the window.
    effect: "irreversible",
    availability: "bridge",
    callerOrigins: CALLERS,
    confirmsInWindow: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: (args, context) => shareHouse(context?.callerOrigin),
  })
}
