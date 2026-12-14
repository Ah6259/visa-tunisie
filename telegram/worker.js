// Robot Telegram À BOUTONS « J'ai une question » de visa.clicvia.com (décision d'Ahmed du 14/12/2026) — Worker Cloudflare (gratuit).
// Réponses tirées des MÊMES fiches que le site : https://visa.clicvia.com/assets/reponses.json (écrit par tools/construire.py).
// Jamais de réponse inventée, jamais d'IA en direct, Ahmed ne répond jamais. Question écrite hors menu = carnet ANONYME (KV, sans
// identifiant Telegram, sans nom, numéros longs effacés), relu chaque semaine par la tâche Claude programmée (ajout au menu).
// Secrets du Worker (jamais dans le dépôt) : BOT_TOKEN (BotFather), WEBHOOK_SECRET (en-tête Telegram), CLE_LECTURE (lecture du carnet).
// KV : CARNET. Messages muets (disable_notification, § 78).
const SOURCE = "https://visa.clicvia.com/assets/reponses.json";
let cache = { t: 0, d: null };

async function reponses(fetcher = fetch) {
  if (cache.d && Date.now() - cache.t < 3600e3) return cache.d;
  const r = await fetcher(SOURCE, { cf: { cacheTtl: 600 } });
  if (!r.ok) throw new Error("fiches " + r.status);
  cache = { t: Date.now(), d: await r.json() };
  return cache.d;
}
const fr = iso => iso.split("-").reverse().join("/");
const clavier = lignes => ({ inline_keyboard: lignes });

export function menuPays(d) {
  const b = d.pays.map(p => ({ text: p.nom, callback_data: "p:" + p.id }));
  const lignes = []; for (let i = 0; i < b.length; i += 2) lignes.push(b.slice(i, i + 2));
  return { text: "Visa depuis la Tunisie : choisissez votre pays.\nSite indépendant, non officiel.", reply_markup: clavier(lignes) };
}
export function menuSujets(p) {
  return { text: `Visa ${p.nom} : votre question ?`, reply_markup: clavier([...p.sujets.map(s => [{ text: s.question, callback_data: `s:${p.id}:${s.id}` }]), [{ text: "← Pays", callback_data: "menu" }]]) };
}
export function reponse(p, s) {
  const etat = p.etat === "en_verification" ? "⚠ En cours de vérification : suivez le lien officiel.\n" : "";
  const text = `${s.question} — ${p.nom}\n${etat}\n` + s.reponse.map(x => "• " + x).join("\n") + `\n\nVérifié le ${fr(p.verifie_le)}.`;
  return { text: text.slice(0, 4000), reply_markup: clavier([[{ text: "Page officielle", url: p.officiel }, { text: "Fiche " + p.nom, url: p.fiche }],
    [{ text: "← Autres questions", callback_data: "p:" + p.id }, { text: "← Pays", callback_data: "menu" }]]) };
}
export function anonyme(t) {
  return String(t || "").replace(/@\S+/g, "@…").replace(/\d[\d\s]{5,}\d/g, "…").replace(/[A-Z]{1,2}\d{6,}/gi, "…").slice(0, 300);
}

async function tg(env, methode, corps, fetcher = fetch) {
  return fetcher(`https://api.telegram.org/bot${env.BOT_TOKEN}/${methode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
}

export async function traiter(maj, env, fetcher = fetch) {
  const d = await reponses(fetcher);
  if (maj.callback_query) {
    const q = maj.callback_query, chat = q.message.chat.id, id = q.message.message_id, v = String(q.data || "");
    let m = menuPays(d);
    const [k, pid, sid] = v.split(":"), p = d.pays.find(x => x.id === pid);
    if (k === "p" && p) m = menuSujets(p);
    if (k === "s" && p) { const s = p.sujets.find(x => x.id === sid); if (s) m = reponse(p, s); }
    await tg(env, "answerCallbackQuery", { callback_query_id: q.id }, fetcher);
    await tg(env, "editMessageText", { chat_id: chat, message_id: id, ...m, disable_web_page_preview: true }, fetcher);
    if (env.CARNET) await compter(env, k === "s" ? `sujet:${pid}:${sid}` : k === "p" ? `pays:${pid}` : "menu");
    return "bouton";
  }
  if (maj.message) {
    const chat = maj.message.chat.id, t = String(maj.message.text || "");
    if (!/^\/start\b/.test(t) && t.trim() && env.CARNET) {
      const jour = new Date().toISOString().slice(0, 10);
      await env.CARNET.put(`q:${jour}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify({ date: jour, texte: anonyme(t) }), { expirationTtl: 86400 * 120 });
    }
    const m = menuPays(d);
    if (!/^\/start\b/.test(t)) m.text = "Merci : votre question est notée, sans votre nom. Elle sera ajoutée au menu.\n\n" + m.text;
    await tg(env, "sendMessage", { chat_id: chat, ...m, disable_notification: true }, fetcher);
    if (env.CARNET) await compter(env, /^\/start\b/.test(t) ? "ouverture" : "question-hors-menu");
    return "message";
  }
  return "rien";
}
async function compter(env, nom) {
  const k = `compte:${new Date().toISOString().slice(0, 10)}:${nom}`;
  await env.CARNET.put(k, String(Number(await env.CARNET.get(k) || 0) + 1), { expirationTtl: 86400 * 400 });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "POST" && u.pathname === "/telegram") {
      if (!env.WEBHOOK_SECRET || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) return new Response("non", { status: 403 });
      try { await traiter(await req.json(), env); } catch (e) { /* Telegram ne doit pas renvoyer en boucle */ }
      return new Response("ok");
    }
    if (req.method === "GET" && u.pathname === "/carnet") {           // lecture du carnet par la tâche Claude programmée
      if (!env.CLE_LECTURE || u.searchParams.get("cle") !== env.CLE_LECTURE) return new Response("non", { status: 403 });
      const l = await env.CARNET.list({ prefix: u.searchParams.get("prefixe") || "q:" });
      const out = []; for (const k of l.keys) out.push({ cle: k.name, valeur: await env.CARNET.get(k.name) });
      return Response.json(out);
    }
    if (u.pathname === "/sante") {                                      // test quotidien : fiches lisibles et bien formées
      try { const d = await reponses(); return Response.json({ ok: d.pays.length > 0 && d.pays.every(p => p.sujets.length >= 4), maj: d.maj }); }
      catch (e) { return Response.json({ ok: false }, { status: 503 }); }
    }
    return new Response("Robot Telegram de visa.clicvia.com", { status: 200 });
  },
};
