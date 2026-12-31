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

    // The page asks for an AI provider only when the visitor sends something.
    document.querySelector("#agent-app")?.toggleAttribute("data-needs-key", needsKey)
    document.querySelector("#agent-app .ns-input")?.setAttribute("placeholder", "Describe your house")
    document.querySelector("#agent-app .ns-settings")?.setAttribute("open", "")
    window.dispatchEvent(new Event("agenticbuild:assistant"))
  } catch (error) {
    console.error("AgenticBuild assistant startup failed.", error)
    if (status) {
      status.textContent = "The assistant could not load. Reload the page to try again."
    }
  }
}

void startAssistant()
