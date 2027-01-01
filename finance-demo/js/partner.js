// Asks AgenticBuild for the visitor's house without an AI. It uses the same official window as
// the assistant does: AgenticBuild shows what would be shared, and the visitor chooses there.
import { ActionBridgeClient, sameOriginAsset } from "../runtime/action-transport.js"

const words = value => (typeof value === "string" ? value.trim().slice(0, 300) : "")

// The reply comes from another site, so keep only short text under the names this page shows.
export function projectFrom(shared) {
  const { house, project_type, location, stage, budget, start, help_needed, description, wishes } = shared ?? {}
  const project = {
    house: words(house?.summary).replace(/\s*\(.*$/, "") || // without the measurements that follow
      words(project_type) || "Your project",
    location: words(location), stage: words(stage), budget: words(budget), start: words(start), help_needed: words(help_needed),
    other: [words(description), words(wishes)].filter(Boolean).join("\n"),
  }
  return Object.fromEntries(Object.entries(project).filter(([, text]) => text))
}

// `site` comes from allowed_peers in this site's own manifest. Resolves with what was shared.
export async function askForHouse(site, signal) {
  const response = await fetch(new URL("/agent-manifest.json", site), { signal })
  if (!response.ok) throw new Error("AgenticBuild did not answer.")
  const { brand, actions } = await response.json()
  const client = new ActionBridgeClient(sameOriginAsset(new URL(site).origin, actions.bridge), brand?.replace(/ Assistant$/, ""))
  const stop = () => client.dispose()
  signal.addEventListener("abort", stop, { once: true })
  try {
    await client.connect(true, signal)
    return await client.request("execute", { name: "share_house", args: {}, requestId: crypto.randomUUID(), slyData: {} })
  } finally {
    signal.removeEventListener("abort", stop)
    client.dispose()
  }
}
