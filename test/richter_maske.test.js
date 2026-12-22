// KI-Richter nur mit Maske (Sage Bau 04.K). Erfundene Daten, fetch abgefangen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lies = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const still = { info() {}, warn() {}, log() {} };

function welt(namen) {
  const w = {}; w.window = w; const anfragen = [];
  const fetch = async (u, i) => { anfragen.push((i && i.body) || ""); return { ok: false, status: 500 }; };
  for (const f of ["modules/pruefer-mail.js", "modules/25_pseudonym.js", "modules/04_match.js"]) {
    new Function("window", "globalThis", "console", "fetch", lies(f))(w, w, still, fetch);
  }
  if (namen) w.SAGE_KI_MASKE_NAMEN = namen;
  return { M: w.SbkimMatch, anfragen };
}
const KAND = [{ label: "Brief an Zenobia Quellwasser", text: "Zenobia Quellwasser" }];

test("ohne Namensliste geht nichts an die KI", async () => {
  const { M, anfragen } = welt();
  const r = await M.hybridMatch("Zenobia Quellwasser", KAND, { apiKey: "test" });
  assert.strictEqual(anfragen.length, 0);
  assert.strictEqual(r.available, false);
});

test("mit Maske steht kein Name in der Anfrage", async () => {
  const { M, anfragen } = welt(["Zenobia Quellwasser"]);
  await M.hybridMatch("Wo ist Zenobia Quellwasser?", KAND, { apiKey: "test" });
  assert.strictEqual(anfragen.length, 1);
  assert.doesNotMatch(anfragen[0], /zenobia|quellwasser/i);
});

test("jede Seite mit Modul 04 lädt die Maske davor, auch offline", () => {
  for (const f of ["index.html", "brain.html"]) {
    const s = lies(f);
    assert.ok(s.indexOf("modules/25_pseudonym.js") > -1 && s.indexOf("modules/25_pseudonym.js") < s.indexOf("modules/04_match.js"), f);
  }
  assert.match(lies("sbkim-sw.js"), /modules\/25_pseudonym\.js/);
});
