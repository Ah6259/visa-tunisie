// Textes COMMUNS du parcours d'achat des Pass (30/11/2026, Ahmed : « tous les sites ont la même chose ; on modifie à UN endroit »).
// ORIGINAL : projets-ahmed/outils communs/pass-commun/pass_commun_textes.mjs — dans un site, ce fichier est une COPIE
// (tools/pass_commun_textes.mjs, écrite par synchroniser.py) : NE JAMAIS LA MODIFIER DANS LE SITE. Même logique que pass_commun_textes.py.
// Les textes eux-mêmes sont dans assets/pass-commun.js (bloc JSON entre /*PARCOURS-DEBUT*/ et /*PARCOURS-FIN*/), jamais ailleurs.
//   lire(module) · marque(cle, langues, parcours) · remplir(html, parcours) · verifierPage / verifierJs / verifierSite(racine) -> problèmes
//   node tools/pass_commun_textes.mjs [racine]   (code 1 au moindre problème ; appelé par le test de chaque site)
// ÉTAPE DE PAIEMENT COMMUNE (30/11/2026, règle § 74) : bloc JSON /*PAIEMENT-DEBUT*/ … /*PAIEMENT-FIN*/ du module (même logique que le .py) :
//   lirePaiement(module) · etapePaiement(parcours, paiement, langues, racine, montant, motif = null, code = "") · remplirPaiement(html, parcours, paiement)
//   cssPaiement(paiement) · installerCss(css, paiement) · verifierPaiement(html, parcours, paiement)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const DEBUT = "/*PARCOURS-DEBUT*/", FIN = "/*PARCOURS-FIN*/";
const PDEBUT = "/*PAIEMENT-DEBUT*/", PFIN = "/*PAIEMENT-FIN*/", CDEBUT = "/*PAIEMENT-COMMUN-DEBUT*/", CFIN = "/*PAIEMENT-COMMUN-FIN*/";
// étape de paiement écrite à la main (hors d'un bloc data-paie fait par etapePaiement) : interdit
const MAIN_PAIE = ['class="paie-etapes"', "appli-btn", "btn-appli", "aide-transfert", "aide-une", "data-paie-slot", "paie-applis", "a-taper"];
const MARQUE = () => /<([a-zA-Z][a-zA-Z0-9]*)(\s[^<>]*?\bdata-pc="([A-Za-z0-9]+)"[^<>]*)>([^<]*)<\/\1>/g;
const OUVRE = /<[a-zA-Z][^<>]*\bdata-pc="([A-Za-z0-9]+)"/g;
const ATTR_L = /\bdata-l="([a-z]{2})"/;
// bouton de preuve (il contient data-pc="boutonPreuve") avec un message écrit dans la page : interdit (le module l'écrit)
const WA_TEXTE = /<a\s[^>]*href="https:\/\/wa\.me\/21624321390\?text=[^"]*"[^>]*>(?:(?!<\/a>)[\s\S])*?data-pc="boutonPreuve"/;
const WA_MAIN = /je joins la capture du paiement|أرفق صورة الوصل|here is the payment screenshot/i;
const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const desc = t => String(t).replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

export function lire(module) {
  const s = fs.existsSync(module) ? fs.readFileSync(module, "utf8") : String(module);
  if (!s.includes(DEBUT) || !s.includes(FIN)) throw new Error("ÉCHEC : bloc PARCOURS absent de " + String(module).slice(0, 80));
  return JSON.parse(s.split(DEBUT)[1].split(FIN)[0]);
}
export function languePage(html) { const m = /<html[^>]*\blang="([a-z]{2})"/.exec(html); return m ? m[1] : "fr"; }
export function marque(cle, langues, parcours, balise = "span") {
  const o = parcours[cle];
  return langues.map(l => `<${balise} data-l="${l}" data-pc="${cle}">${esc(o[l] != null ? o[l] : o.fr)}</${balise}>`).join("");
}
export function remplir(html, parcours) {
  const defaut = languePage(html);
  return html.replace(MARQUE(), (tout, b, attrs, cle, txt) => {
    const o = parcours[cle], lm = ATTR_L.exec(attrs), L = lm ? lm[1] : defaut;
    if (!o || o[L] == null) return tout;
    const av = /^\s*/.exec(txt)[0], ap = txt.trim() ? /\s*$/.exec(txt)[0] : "";
    return `<${b}${attrs}>${av}${esc(o[L])}${ap}</${b}>`;
  });
}
// ===================== ÉTAPE DE PAIEMENT COMMUNE (30/11/2026, règle § 74) =====================
export function lirePaiement(module) {
  const s = fs.existsSync(module) ? fs.readFileSync(module, "utf8") : String(module);
  if (!s.includes(PDEBUT) || !s.includes(PFIN)) throw new Error("ÉCHEC : bloc PAIEMENT absent de " + String(module).slice(0, 80));
  return JSON.parse(s.split(PDEBUT)[1].split(PFIN)[0]);
}
const escCode = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function etapePaiement(parcours, Y, langues, racine, montant, motif = null, code = "") {
  const applis = Y.applis.map(a => Y.appli.split("{AIDE}").join(a.aide ? Y.aide : "").split("{ID}").join(a.id).split("{NOM}").join(a.nom)
    .split("{IOS}").join(a.ios).split("{ANDROID}").join(a.android).split("{R}").join(racine)).join("");
  const numero = langues.map(l => `<span data-l="${l}"><bdi dir="ltr">${Y.numero[l] != null ? Y.numero[l] : Y.numero.fr}</bdi></span>`).join("");
  let h = Y.modele.join("").split("{MODE}").join(motif === null ? "code" : "avant").split("{APPLIS}").join(applis).split("{NUMERO}").join(numero)
    .split("{MOTIF_CLASSE}").join(motif === null ? " motif-avec-code" : "");
  if (motif === null) h = h.split("{MOTIF}").join(Y.motifCode.split("{CODE}").join(escCode(code)));
  h = h.replace(/\{T:([A-Za-z0-9]+)\}/g, (t, k) => marque(k, langues, parcours));
  return h.split("{MONTANT}").join(montant).split("{MOTIF}").join(motif !== null ? motif : "");
}
function finEquilibree(html, debut, balise) {
  const rx = new RegExp("<(/?)" + balise + "\\b[^>]*>", "g"); rx.lastIndex = debut; let n = 0, m;
  while ((m = rx.exec(html))) { n += m[1] ? -1 : 1; if (n === 0) return rx.lastIndex; }
  return -1;
}
export function blocsPaiement(html) {
  const r = [], rx = /<div class="paie" data-paie="(code|avant)">/g; let m;
  while ((m = rx.exec(html))) {
    const f = finEquilibree(html, m.index, "div");
    if (f < 0) { r.push([m.index, html.length, m[1]]); break; }
    r.push([m.index, f, m[1]]); rx.lastIndex = f;
  }
  return r;
}
function slot(b, nom) {
  const m = new RegExp('<span[^>]*\\bdata-paie-slot="' + nom + '"[^>]*>').exec(b);
  if (!m) return null;
  const f = finEquilibree(b, m.index, "span");
  return f > 0 ? [m.index + m[0].length, f - "</span>".length] : null;
}
const sansSlot = (b, nom) => { const s = slot(b, nom); return s ? b.slice(0, s[0]) + b.slice(s[1]) : b; };
export function formePaiement(b, mode) {
  b = sansSlot(b, "montant");
  if (mode === "avant") b = sansSlot(b, "motif");
  return b.replace(/src="[^"]*?assets\/paiement\//g, 'src="assets/paiement/').replace(/\sdata-l="[a-z]{2}"/g, "").replace(/\sdata-paie-vivant="1"/g, "")
    .replace(/>[^<]*</g, "><").replace(/(<span data-pc="([A-Za-z0-9]+)"><\/span>)(?:<span data-pc="\2"><\/span>)+/g, "$1")
    .replace(/(<span><bdi dir="ltr"><\/bdi><\/span>)+/g, "$1");
}
export function remplirPaiement(html, parcours, Y) {
  const defaut = languePage(html); let out = "", i = 0;
  for (const [d, f, mode] of blocsPaiement(html)) {
    const b = html.slice(d, f), langues = [...new Set([...b.matchAll(/\bdata-l="([a-z]{2})"/g)].map(x => x[1]))];
    const sm = slot(b, "montant"), montant = sm ? b.slice(sm[0], sm[1]) : "";
    let motif = null;
    if (mode === "avant") { const so = slot(b, "motif"); motif = so ? b.slice(so[0], so[1]) : ""; }
    const mr = /src="([^"]*?)assets\/paiement\//.exec(b);
    out += html.slice(i, d) + etapePaiement(parcours, Y, langues.length ? langues : [defaut], mr ? mr[1] : "", montant, motif);
    i = f;
  }
  return out + html.slice(i);
}
export const cssPaiement = Y => Y.css.join("\n");
export function installerCss(css, Y) {
  const bloc = cssPaiement(Y);
  if (css.includes(CDEBUT) && css.includes(CFIN)) { const [a, reste] = [css.slice(0, css.indexOf(CDEBUT)), css.slice(css.indexOf(CDEBUT))]; return a + bloc + reste.slice(reste.indexOf(CFIN) + CFIN.length); }
  return css.replace(/\n*$/, "") + "\n" + bloc + "\n";
}
export function verifierPaiement(html, parcours, Y, nom = "page") {
  const pb = []; let reste = "", i = 0;
  for (const [d, f, mode] of blocsPaiement(html)) {
    reste += html.slice(i, d); i = f;
    const attendu = etapePaiement(parcours, Y, ["fr"], "", "", mode === "code" ? null : "");
    if (formePaiement(html.slice(d, f), mode) !== formePaiement(attendu, mode)) pb.push(`${nom} : étape de paiement (${mode}) différente du modèle du module (reconstruire le site ; jamais écrite à la main)`);
  }
  reste += html.slice(i);
  const x = MAIN_PAIE.find(m => reste.includes(m));
  if (x) pb.push(`${nom} : étape de paiement écrite à la main (« ${x} » hors d'une étape faite par etapePaiement du module)`);
  return pb;
}
const variantes = t => [t, esc(t), t.replace(/'/g, "&#39;"), t.replace(/'/g, "&#x27;"), esc(t).replace(/"/g, "&quot;").replace(/'/g, "&#x27;")];
export function verifierPage(html, parcours, nom = "page", paiement = null) {
  const pb = paiement ? verifierPaiement(html, parcours, paiement, nom) : [], defaut = languePage(html);
  if ((html.match(OUVRE) || []).length !== (html.match(MARQUE()) || []).length) pb.push(`${nom} : un élément data-pc contient du HTML (seulement du texte)`);
  for (const m of html.matchAll(MARQUE())) {
    const o = parcours[m[3]], lm = ATTR_L.exec(m[2]), L = lm ? lm[1] : defaut;
    if (!o) pb.push(`${nom} : clé inconnue data-pc="${m[3]}"`);
    else if (o[L] != null && desc(m[4]).trim() !== o[L]) pb.push(`${nom} : repli de data-pc="${m[3]}" (${L}) différent du module : « ${desc(m[4]).trim().slice(0, 60)} »`);
  }
  const reste = html.replace(MARQUE(), ""), serre = reste.replace(/>\s+|\s+</g, x => x.trim());
  for (const [cle, o] of Object.entries(parcours)) {
    if (cle.startsWith("wa")) continue;
    for (const t of Object.values(o)) {
      if (t.length < 8) continue;
      // texte court : seulement s'il forme tout un élément (« Nouvelle commande » cité dans une phrase est permis)
      const long = t.length >= 25, vs = long ? variantes(t) : variantes(t).map(v => ">" + v + "<");
      if (vs.some(v => (long ? reste : serre).includes(v))) pb.push(`${nom} : texte commun « ${t.slice(0, 50)} » écrit hors d'un élément data-pc="${cle}"`);
    }
  }
  if (WA_TEXTE.test(html)) pb.push(`${nom} : lien WhatsApp avec un message écrit dans la page (le module l'écrit : href="https://wa.me/21624321390")`);
  pb.push(...verifierFormulaire(html, nom));
  return pb;
}
// § 87 (14/12/2026) : formulaire d'achat COURT et sans nom technique. Dans une page qui charge le module : aucun nom de service technique
// dans le texte visible (Formspree, Resend : seulement dans les attributs et la page Confidentialité) ; tout formulaire d'achat (champ « nom »)
// commence par les 3 cases nom, téléphone, e-mail et son bouton d'envoi porte le texte commun data-pc="boutonCommande".
export const TECHNIQUES = /\b(formspree|resend)\b/i;
export function texteVisible(html) {
  return html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
}
export function verifierFormulaire(html, nom = "page") {
  const pb = [], m = TECHNIQUES.exec(texteVisible(html));
  if (m) pb.push(`${nom} : nom technique « ${m[1]} » dans le texte visible (§ 87 : le retirer ; texte commun data-pc="donneesForm")`);
  for (const f of html.match(/<form\b[\s\S]*?<\/form>/gi) || []) {
    if (!/\bname="nom"/.test(f)) continue;
    const cases = [...f.matchAll(/<(input|select|textarea)\b[^>]*>/gi)].map(x => x[0])
      .filter(x => !/\btype="(hidden|checkbox|radio|submit|button)"/i.test(x) && !/\bname="_gotcha"/.test(x))
      .map(x => (/\bname="([^"]*)"/.exec(x) || [])[1] || "");
    if (cases.slice(0, 3).join() !== "nom,telephone,email") pb.push(`${nom} : formulaire d'achat : les 3 premières cases doivent être nom, telephone, email (§ 87), trouvé « ${cases.slice(0, 3).join(", ")} »`);
    const bt = /<button\b[^>]*type="submit"[^>]*>[\s\S]*?<\/button>/i.exec(f);
    // site GRATUIT (Conférences) : data-pc="boutonGratuit" (« Je m'inscris gratuitement », sans « puis je paie », 21/12/2026)
    if (!bt || !/data-pc="bouton(Commande|Gratuit)"/.test(bt[0])) pb.push(`${nom} : formulaire d'achat : bouton d'envoi sans le texte commun data-pc="boutonCommande" (« Je m'inscris, puis je paie », § 87 ; site gratuit : boutonGratuit)`);
  }
  return pb;
}
const sansCommentaires = js => js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
export function verifierJs(source, parcours, nom = "script") {
  const pb = [], lits = sansCommentaires(source).match(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) || [];
  for (const lit of lits) {
    if (MAIN_PAIE.some(x => x !== "a-taper" && lit.includes(x))) pb.push(`${nom} : étape de paiement écrite dans le script (${lit.slice(0, 60)}…) : elle est écrite à la construction par etapePaiement du module`);
    if (WA_MAIN.test(lit)) pb.push(`${nom} : message WhatsApp écrit à la main (${lit.slice(0, 60)}…) : utiliser PassCommun.lienWaSansCommande / lienWa / messageWa`);
    for (const [cle, o] of Object.entries(parcours)) for (const t of Object.values(o))
      if (t.length >= 14 && !cle.startsWith("wa") && lit.includes(t)) pb.push(`${nom} : texte commun « ${t.slice(0, 50)} » écrit dans le script : utiliser PassCommun.texteCommun("${cle}", langue)`);
  }
  return pb;
}
const IGNORES = new Set([".git", "node_modules", "tools", "donnees", "donnees-internes", "robot", "__pycache__"]);
export function verifierSite(racine) {
  const module = path.join(racine, "assets", "pass-commun.js");
  if (!fs.existsSync(module)) return [`${racine} : assets/pass-commun.js absent`];
  const P = lire(module), Y = lirePaiement(module), pb = []; let n = 0;
  const css = path.join(racine, "assets", "style.css"), cs = fs.existsSync(css) ? fs.readFileSync(css, "utf8") : "";
  if (!cs.includes(CDEBUT) || !cs.includes(CFIN) || cs.slice(cs.indexOf(CDEBUT), cs.indexOf(CFIN) + CFIN.length) !== cssPaiement(Y))
    pb.push(`${racine} : assets/style.css sans le style commun de l'étape de paiement, ou différent du module (lancer synchroniser.py)`);
  for (const [f, h] of Object.entries(Y.fichiers)) {
    const c = path.join(racine, "assets", "paiement", f);
    if (!fs.existsSync(c) || crypto.createHash("sha256").update(fs.readFileSync(c)).digest("hex") !== h) pb.push(`${racine} : assets/paiement/${f} absent ou différent du module (lancer synchroniser.py)`);
  }
  const marcher = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const ch = path.join(d, e.name), rel = path.relative(racine, ch);
      if (e.isDirectory()) { if (!IGNORES.has(e.name)) marcher(ch); continue; }
      if (e.name.endsWith(".html")) {
        const h = fs.readFileSync(ch, "utf8");
        if (h.includes("pass-commun.js")) { n++; pb.push(...verifierPage(h, P, rel, Y)); }
      } else if (e.name.endsWith(".js") && rel.startsWith("assets") && e.name !== "pass-commun.js") pb.push(...verifierJs(fs.readFileSync(ch, "utf8"), P, rel));
    }
  };
  marcher(racine);
  if (!n) pb.push(`${racine} : aucune page ne charge pass-commun.js (pages pas construites ?)`);
  return pb;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pb = verifierSite(process.argv[2] || ".");
  for (const x of pb) console.log("ÉCHEC : " + x);
  console.log("textes communs du parcours : " + (pb.length ? pb.length + " problème(s)" : "tout est bon"));
  process.exit(pb.length ? 1 : 0);
}
