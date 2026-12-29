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

    if (status) {
      status.textContent = needsKey
        ? "Assistant connected. Add your AI provider key in AI model settings to start chatting."
        : "Assistant connected to your project brief."
    }
  } catch (error) {
    console.error("AgenticBuild assistant startup failed.", error)
    if (status) {
      status.textContent = "The assistant could not load. You can still use the project form directly."
    }
  }
}

void startAssistant()
