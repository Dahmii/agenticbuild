# AgenticBuild

AgenticBuild is an open, agent-accessible construction project discovery and enquiry platform.

## Current prototype

The current application lets a visitor create a construction project brief covering:

- Project type, name, location and current stage
- Project description and requested construction services
- Estimated budget and intended timeline
- Contact details (optional), shown only on the visitor's own copy of the brief

The visitor describes a house in the chat. The assistant draws it with `website_create_house`, the page asks for the missing details, and the assistant can also fill in the brief with `website_update_brief`. `website_get_project` reads both. They use the same live state as the page, and reading deliberately excludes the visitor's name, email address and phone number.

The assistant cannot yet search a provider directory, verify professionals, prepare or submit real enquiries, contact providers, persist projects to an account, or track provider replies.

The project details are kept in this browser tab only (session storage), so they survive the reload that saving an AI key causes. A short summary, without contact details, also stays in this browser (local storage) so the visitor can share it with another website. Contact details are never stored and are cleared on reload. Nothing is saved to a database. When the visitor asks the assistant to read the brief, the relevant project details and chat messages are sent to the AI provider selected in the runtime settings. Contact details are not included in the agent action.

## House sketch

Visitors choose one floor or two, start from 1 to 5 bedrooms, drag walls on a floor plan and see the same house in 3D. They can add rooms, and the site finds good places for them. They can also choose looks, floors, colours and wishes. The assistant can do all of this from a plain request, and every change can be undone.

- `src/sketch/plan.ts`: starter layouts, wall limits, doors, windows, measurements and checks
- `src/sketch/rooms.ts`: finds and scores places for new rooms, and removes or reuses rooms
- `src/sketch/taste.ts`: looks, floors, colours and wishes
- `src/sketch/store.ts`: the shared sketch, undo, and what the assistant can do
- `src/sketch/PlanView.tsx` and `scene.ts`: the floor plan and the 3D view (three.js, loaded after the plan)

Two-floor houses share their outside walls, and the stairs stay lined up when walls move. The sketch is for discussion and is not a building plan. Block counts assume 3 m walls and 10 blocks per square metre, without waste, foundation or fence.

## Interface

The site shows one screen at a time (`src/App.tsx`): home, describe, building, a few questions, and the result. While the assistant works, `src/sketch/building-site.ts` shows a crane and blocks, then the real house goes up. Without a connected AI, `src/guess.ts` picks the closest starter house from the visitor's words. The drawing tools open with "Edit by hand". The example on the home screen is in `src/Hero.tsx`. The brief can be printed, saved as a PDF or copied as text. Form options, checks and draft storage are in `src/brief.ts`, the brief is `src/BriefCard.tsx`, and `public/assistant.css` styles the official chat without changing `public/runtime/`. The typeface, Radio Canada, is bundled with the site and includes the naira sign.

## Agentic Web integration

The website uses the official browser runtime and network conventions from the Cognizant Open Agentic Web Challenge.

- Network: `agenticbuild`
- Front agent: `agenticbuild_assistant`
- Website actions: listed in `public/site-actions.js` and `public/agent-manifest.json`
- Network URL after deployment: `https://<your-domain>/agenticbuild`

The runtime files in `public/runtime/` are copied unchanged from the official Agentic Web repository. Do not edit those files directly.

## Stack

- React 19
- TypeScript
- Vite
- Tailwind CSS (available in the project; current interface uses its existing stylesheet)
- Official Agentic Web browser runtime

## Local development

Use Node.js 22 or newer for the official network build and validation scripts.

Install dependencies:

```bash
npm install
```

Build and validate the agent network, then build the website:

```bash
npm run build:network
npm run check:network
npm run build
```

Serve the built site using the Agentic Web server (rather than `vite preview`, because the official server supplies the required headers for public agent-network files):

```bash
npm run serve:agent
```

Open http://127.0.0.1:8080/ and expand **AI model settings**. Add your own AI provider key and select **Save and start**. Never paste an API key into source code, a public file or a chat message.

For local testing, use an API key with a low spending limit. When finished, delete the saved setup in the runtime settings and close the browser tab.

## Important limitations

- Project briefs last only as long as the browser tab, apart from the sharing summary, which stays until the visitor clears this site's data. Contact details are cleared when the page is refreshed.
- The assistant only has access to the project through its website actions.
- No real construction providers are listed, contacted or verified.
- No enquiry or quotation is submitted.
- The runtime sends visitor messages and project data it reads to the AI provider selected by the visitor.
- The public network configuration and agent instructions are visible to anyone.

Official challenge repository: https://github.com/cognizant-ai-labs/agentic-web

## Sharing a house with another website

`finance-demo/` is a second, separate website: Kobo & Key, a made-up finance site with its own assistant. It shows how an independent agent can use an AgenticBuild project with the visitor's permission.

1. The visitor presses “Bring my house”. With an AI connected, the finance site's own assistant asks AgenticBuild's assistant for it. Without one, the page opens the same AgenticBuild window itself (`finance-demo/js/partner.js`), so anyone can try sharing without a key.
2. The chat asks them to allow contact with AgenticBuild. Nothing is shared before that.
3. AgenticBuild opens its own window. The visitor ticks what to share, or refuses.
4. The finance site gets only the ticked parts, once.

- `src/share.ts` keeps a short project summary in this browser (local storage). It never holds the visitor's name, email or phone number.
- `public/bridge/bridge-actions.js` lists what is shared and which sites may ask.
- `public/bridge/share-house.js` is the window where the visitor decides.
- `public/sites.js` holds both sites' addresses.

AgenticBuild's assistant runs in the visitor's browser on their own AI key, so one shared request uses about 7,000 tokens.

### Run both sites

```bash
npm run build
npm run serve:agent
```

In a second terminal:

```bash
npm run serve:finance
```

Open http://127.0.0.1:8080 and http://localhost:8081 in the same browser. Use exactly those names.

### Deploy both sites

1. Deploy this repository as AgenticBuild. Put its address in `hosted.agenticbuild` in `public/sites.js` and push.
2. Create a second Vercel project from the same repository, with **Root Directory** set to `finance-demo`.
3. Put the second address in `hosted.finance` and push, so that AgenticBuild accepts it.
