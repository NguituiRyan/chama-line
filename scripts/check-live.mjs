// Checks a deployed Chama Line from outside, with no Twilio credentials:
// health, config, the 404 page, and that Twilio's endpoints refuse anything
// unsigned (webhooks and the /relay WebSocket). It places no calls, costs nothing,
// and sends no secrets.
//
//   npm run check:live -- https://chamaline-xxxx.azurewebsites.net

import WebSocket from "ws";

const base = (process.argv[2] ?? process.env.PUBLIC_URL ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("usage: npm run check:live -- https://<your host>");
  process.exit(2);
}

let failed = 0;
const check = (ok, what, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed++;
};

async function get(path, init) {
  const t0 = performance.now();
  const res = await fetch(base + path, { redirect: "manual", ...init });
  return { res, ms: Math.round(performance.now() - t0), text: await res.text() };
}

try {
  const h = await get("/healthz");
  const health = h.res.ok ? JSON.parse(h.text) : {};
  check(h.res.ok && health.ok === true, "GET /healthz", `${h.res.status} in ${h.ms} ms`);
  check(String(health.brain ?? "").startsWith("claude:"), "Claude is the brain", health.brain);
  check(health.backupActive === false, "offline backup not active");

  const c = await get("/api/config");
  const cfg = c.res.ok ? JSON.parse(c.text) : {};
  check(cfg.twilio === true, "Twilio enabled (PUBLIC_URL and credentials set)");
  check(cfg.browserCalling === true, "browser calling enabled (API key and TwiML App set)");
  check(/^\+\d{8,15}$/.test(cfg.phoneNumber ?? ""), "phone number configured", cfg.phoneNumber || "none");

  const home = await get("/");
  check(home.res.ok && /Built by Rytrix/.test(home.text) && /rytrix\.co\.ke/.test(home.text), "home page loads with the Built by Rytrix footer", `${home.ms} ms`);
  const missing = await get("/no-such-page");
  check(missing.res.status === 404 && /Built by Rytrix/.test(missing.text), "unknown page -> styled 404 with footer", String(missing.res.status));

  const inbound = await get("/twiml/inbound", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "From=%2B15550100&To=%2B15550101" });
  check(inbound.res.status === 403, "unsigned POST /twiml/inbound is refused", String(inbound.res.status));
  const forged = await get("/twiml/inbound", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": "Zm9yZ2Vk" }, body: "From=%2B15550100" });
  check(forged.res.status === 403, "forged signature on /twiml/inbound is refused", String(forged.res.status));

  const wsStatus = await new Promise((resolve) => {
    const ws = new WebSocket(base.replace(/^http/, "ws") + "/relay");
    ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
    ws.on("open", () => {
      ws.close();
      resolve("opened");
    });
    ws.on("error", (e) => resolve(`error: ${e.message}`));
    setTimeout(() => resolve("timeout"), 10000);
  });
  check(wsStatus === 403, "unsigned /relay WebSocket is refused", String(wsStatus));

  const sim = await new Promise((resolve) => {
    const ws = new WebSocket(base.replace(/^http/, "ws") + "/sim");
    ws.on("open", () => {
      ws.close();
      resolve("opened");
    });
    ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
    ws.on("error", (e) => resolve(`error: ${e.message}`));
    setTimeout(() => resolve("timeout"), 10000);
  });
  check(sim === "opened", "WebSockets work through the host (/sim opens)", String(sim));
} catch (err) {
  check(false, "reach the host", err.message);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
