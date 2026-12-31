// Where the two sites live. After you deploy them, fill in the hosted addresses, with no
// slash at the end, then deploy both again.
export const SITES = {
  // The two names differ on purpose: browsers keep 127.0.0.1 and localhost apart, as they
  // keep two real websites apart.
  local: { agenticbuild: "http://127.0.0.1:8080", finance: "http://localhost:8081" },
  hosted: { agenticbuild: "https://agenticbuild-iota.vercel.app", finance: "https://kobo-and-key.vercel.app" },
}
