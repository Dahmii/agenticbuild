// Boots the official Agentic Web browser runtime for AgenticBuild.
async function startAssistant() {
  const status = document.querySelector("#assistant-status")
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
