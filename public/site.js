// Boots the official Agentic Web browser runtime for AgenticBuild.

// React draws the assistant section after this script starts, so wait for it.
async function waitForElement(selector, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const element = document.querySelector(selector)
    if (element) return element
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  return null
}

async function startAssistant() {
  const status = await waitForElement("#assistant-status")
  const siteBase = new URL("./", import.meta.url).href

  try {
    const { boot } = await import("./runtime/index.js")
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    })

    const needsKey = !booted.engine.mockLLM
      && !booted.engine.publisherFundedLLM
      && (!booted.engine.byokKey || booted.engine.byokKey === "demo")

    // Until an AI provider is connected, its settings come first.
    document.querySelector("#agent-app")?.toggleAttribute("data-needs-key", needsKey)
    if (status) {
      status.textContent = needsKey
        ? "First, connect an AI provider below. Then describe your house."
        : "Say it in your own words. You can undo anything the assistant does."
    }
  } catch (error) {
    console.error("AgenticBuild assistant startup failed.", error)
    if (status) {
      status.textContent = "The assistant could not load. You can still start without AI."
    }
  }
}

void startAssistant()
