// Test du Worker Telegram sans réseau : réponses = fiches du site (assets/reponses.json), boutons, carnet anonyme, messages muets.
import { readFileSync } from "fs";
import { traiter, anonyme } from "./worker.js";
const fiches = JSON.parse(readFileSync(new URL("../assets/reponses.json", import.meta.url), "utf8"));
const envois = [], kv = new Map();
const fetcher = async (u, o) => {
  if (u.startsWith("https://visa.clicvia.com/")) return { ok: true, json: async () => fiches };
  envois.push({ m: u.split("/").pop(), corps: JSON.parse(o.body) }); return { ok: true };
};
const env = { BOT_TOKEN: "x", CARNET: { put: async (k, v) => kv.set(k, v), get: async k => kv.get(k) } };
const err = []; const ok = (c, t) => c || err.push(t);
await traiter({ message: { chat: { id: 1 }, text: "/start" } }, env, fetcher);
ok(envois[0].m === "sendMessage" && envois[0].corps.disable_notification === true, "menu : message muet attendu");
ok(envois[0].corps.reply_markup.inline_keyboard.flat().length === fiches.pays.length, "menu : un bouton par pays");
await traiter({ callback_query: { id: "a", data: "s:espagne:cout", message: { chat: { id: 1 }, message_id: 5 } } }, env, fetcher);
const rep = envois.find(e => e.m === "editMessageText").corps.text;
ok(rep.includes("57,810") && rep.includes("Vérifié le"), "réponse coût Espagne = fiche du site + date : " + rep.slice(0, 120));
await traiter({ message: { chat: { id: 99 }, text: "Mon passeport AB1234567, tel 22 333 444, ali@x.tn : délai ?" } }, env, fetcher);
const note = [...kv.entries()].find(([k]) => k.startsWith("q:"));
ok(note && !/1234567|22 333 444|ali@x|99/.test(note[1]), "carnet : question non anonyme " + (note && note[1]));
ok(anonyme("ok") === "ok", "anonyme");
if (err.length) { console.log("ÉCHEC test_worker :\n  - " + err.join("\n  - ")); process.exit(1); }
console.log("test_worker : tout est bon");
