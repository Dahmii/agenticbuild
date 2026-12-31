// Builds the finance demo into finance-demo/dist. It copies the site and the official
// runtime, fills in AgenticBuild's address, then runs the official network builder.
//
//   node scripts/build_finance.mjs            for this computer
//   node scripts/build_finance.mjs --hosted   for the web (a build on Vercel does this itself)
import { spawnSync } from "node:child_process"
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { SITES } from "../public/sites.js"

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = path.join(root, "finance-demo")
const out = path.join(source, "dist")
const hosted = Boolean(process.env.VERCEL) || process.argv.includes("--hosted")
const agenticbuild = (hosted ? SITES.hosted : SITES.local).agenticbuild
if (!agenticbuild) {
  console.error("Add AgenticBuild's hosted address to public/sites.js first.")
  process.exit(1)
}

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
const skip = new Set(["dist", "vercel.json", ".vercel"])
for (const name of await readdir(source)) {
  if (!skip.has(name)) await cp(path.join(source, name), path.join(out, name), { recursive: true })
}
await cp(path.join(root, "public", "runtime"), path.join(out, "runtime"), { recursive: true })
for (const name of ["index.html", "agent-manifest.json", "kobo_and_key.hocon"]) {
  const file = path.join(out, name)
  await writeFile(file, (await readFile(file, "utf8")).replaceAll("__AGENTICBUILD__", agenticbuild))
}

const built = spawnSync(process.execPath, [
  path.join(root, "scripts", "build_network.mjs"), path.join(out, "kobo_and_key.hocon"),
  "--manifest", path.join(out, "agent-manifest.json"),
], { stdio: "inherit" })
process.exit(built.status ?? 1)
