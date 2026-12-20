// Tests du site Visa Tunisie (jsdom, sans réseau), lancés à chaque envoi (tests.yml) et avant toute publication.
// Contenu, SEO, sécurité (§ 75), règles d'Ahmed (non officiel, étapes ≤ 12 mots, chiffres non vérifiés jamais « sûrs », aucun concurrent,
// jamais de numéro de passeport), une seule langue (§ 73), liens internes, scripts (étapes une par écran, contrôle du dossier, questions,
// « Acheter »). SABOTAGES=1 : chaque sabotage d'une copie doit être vu.
import { readFileSync, existsSync, readdirSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const lire = f => readFileSync(join(RACINE, f), "utf8");
const tousPays = readdirSync(join(RACINE, "donnees/pays")).map(f => JSON.parse(lire("donnees/pays/" + f)));
const pays = tousPays.filter(p => p.fiche !== "legere");          // les 7 fiches détaillées (Pass, questions, Telegram)
const legers = tousPays.filter(p => p.fiche === "legere");        // VISA.MONDE (15/12/2026) : fiches courtes
const site = JSON.parse(lire("donnees/site.json"));
let erreurs = [];
const ok = (c, t) => { if (!c) erreurs.push(t); return c; };

function pagesHtml(dossier = "") {
  const out = [];
  for (const n of readdirSync(join(RACINE, dossier))) {
    if (/^(node_modules|tools|donnees|\.git|\.github|assets)$/.test(n)) continue;
    const c = join(dossier, n);
    if (statSync(join(RACINE, c)).isDirectory()) out.push(...pagesHtml(c));
    else if (n === "index.html") out.push(c.replace(/\\/g, "/"));
  }
  return out;
}
// 15/12/2026 (LIENS.SITES) : modèles gratuits de documents.clicvia.com, une fois par page, en français (fr/), clic compté lien-site-documents-<slug>
for (const f of readdirSync(join(RACINE, "donnees/pays"))) {
  const p = JSON.parse(lire("donnees/pays/" + f)), h = lire(p.chemin + "index.html");
  for (const m of p.modeles || []) {
    const lien = `href="https://documents.clicvia.com/fr/${m.slug}/" rel="noopener" target="_blank" data-clic="lien-site-documents-${m.slug}"`;
    ok(h.split(lien).length === 2, `${p.chemin} : lien vers le modèle ${m.slug} (documents.clicvia.com/fr/), une seule fois, clic compté`);
    ok(!m.doc || (m.doc >= 1 && m.doc <= p.documents.length), `${f} : modèle ${m.slug} relié à un document qui existe`);
  }
  ok(!/documents\.clicvia\.com\/(?!fr\/)/.test(h), `${p.chemin} : liens vers documents.clicvia.com toujours en français (fr/)`);
}
const CONCURRENTS = /axa[- ]schengen|izivisas|europevisacheck|atlys|visahq|visaguide|schengenvisainfo|traveltodo|fikrat ?safar|visa-algerie\.|lesafriques/i;

function controlerPage(chemin, h) {
  const d = new JSDOM(h).window.document;
  const ici = "/" + chemin.replace(/index\.html$/, "");
  ok(d.documentElement.lang === "fr", `${chemin} : <html lang="fr"> attendu`);
  ok(d.querySelectorAll("h1").length === 1, `${chemin} : un seul h1`);
  const t = d.title;
  ok(t.length >= 20 && t.length <= 60, `${chemin} : titre de 20 à 60 caractères (${t.length})`);
  const desc = d.querySelector('meta[name="description"]')?.content || "";
  ok(desc.length >= 50 && desc.length <= 155, `${chemin} : description de 50 à 155 caractères (${desc.length})`);
  ok(d.querySelector('link[rel="canonical"]')?.href === "https://visa.clicvia.com" + ici, `${chemin} : canonical`);
  ok(d.querySelector('meta[http-equiv="content-language"]')?.content === "fr", `${chemin} : content-language`);
  ok(!d.querySelector('link[hreflang]') && !/\?lang=/.test(h), `${chemin} : une seule langue (aucun hreflang ni ?lang=)`);
  ok(/noai, noimageai/.test(d.querySelector('meta[name="robots"]')?.content || ""), `${chemin} : meta noai`);
  const csp = d.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || "";
  ok(/object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && !/unsafe-inline|unsafe-eval/.test(csp), `${chemin} : CSP stricte`);
  for (const s of d.querySelectorAll("script")) {
    const src = s.getAttribute("src");
    if (!src) ok(s.type === "application/ld+json", `${chemin} : script dans la page (interdit)`);
    else ok(src.startsWith("/assets/") || /^(\.\.\/)+assets\/video-son\.js$/.test(src) || src === "https://gc.zgo.at/count.js", `${chemin} : script externe non permis ${src}`);
  }
  ok(!!d.querySelector('script[data-goatcounter="https://prix-eaux-tunisie.goatcounter.com/count"]'), `${chemin} : GoatCounter`);
  ok(d.querySelector(".mention-non-officiel")?.textContent.includes("non officiel"), `${chemin} : mention « non officiel »`);
  ok(!!d.querySelector('button.partager'), `${chemin} : bouton Partager`);
  ok(!!d.querySelector('a[href="https://clicvia.com/"]') && !!d.querySelector('a[href="https://clicvia.com/confidentialite/"]') && !!d.querySelector('a[href="https://clicvia.com/conditions/"]'), `${chemin} : liens portail / confidentialité / conditions`);
  ok(!CONCURRENTS.test(d.body.textContent + h), `${chemin} : nom d'un concurrent`);
  ok(!/drapeau officiel|emblème officiel|site officiel de l'ambassade/i.test(d.body.textContent), `${chemin} : ne doit pas se présenter comme officiel`);
  ok(!d.querySelector('input[name*="passeport" i]:not([type="date"]), input[name*="passport" i]'), `${chemin} : champ de numéro de passeport interdit`);
  for (const a of d.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (/^https?:/.test(href)) { ok(/noopener/.test(a.rel || ""), `${chemin} : lien externe sans noopener ${href}`); continue; }
    if (/^(mailto|tel):/.test(href)) continue;
    const u = new URL(href, "https://visa.clicvia.com" + ici);
    if (u.hostname !== "visa.clicvia.com") continue;
    const f = u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname;
    ok(existsSync(join(RACINE, f)), `${chemin} : lien interne cassé ${href}`);
  }
  for (const im of d.querySelectorAll("img")) ok(im.hasAttribute("alt"), `${chemin} : image sans alt`);
  // § 30 : nombre + unité jamais coupés dans le texte visible
  const texte = d.body.textContent;
  ok(!/\d (DT|€|CAD|USD|£)(?!\w)/.test(texte), `${chemin} : espace ordinaire entre un nombre et son unité (§ 30) : ${(texte.match(/.{0,20}\d (DT|€|CAD|USD|£)(?!\w).{0,5}/) || [""])[0]}`);
  return d;
}

function controlerDonnees() {
  ok(pays.length === 7, "7 pays prioritaires attendus");
  for (const p of pays) {
    for (const x of [...p.etapes]) ok(x.texte.split(/\s+/).length <= 12, `${p.id} : étape de plus de 12 mots « ${x.texte} »`);
    for (const x of [...p.frais, ...p.depots, p.rendez_vous]) ok(["sur", "confirmer", "verifier"].includes(x.statut), `${p.id} : statut inconnu`);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(p.verifie_le), `${p.id} : date « vérifié le »`);
    // un chiffre non vérifié n'est jamais affiché comme sûr : la page montre un badge « à confirmer / à vérifier » pour chacun
    const h = lire(p.chemin + "index.html"), d = new JSDOM(h).window.document;
    const doutes = [...p.frais, ...p.depots, p.rendez_vous].filter(x => x.statut !== "sur").length;
    ok(d.querySelectorAll(".badge.doute").length >= doutes, `${p.id} : ${doutes} information(s) non vérifiée(s) mais seulement ${d.querySelectorAll(".badge.doute").length} badge(s)`);
    for (const x of p.frais.filter(x => x.statut === "verifier")) ok(!x.montant, `${p.id} : montant NON VÉRIFIÉ écrit (${x.quoi})`);
    ok(d.body.textContent.includes("Vérifié le") || d.body.textContent.includes("En cours de vérification"), `${p.id} : « vérifié le » absent`);
  }
  for (const x of site.exemple.ecrans) ok(x.texte.split(/\s+/).length <= 12, `exemple : étape de plus de 12 mots « ${x.texte} »`);
  const rep = JSON.parse(lire("assets/reponses.json"));
  ok(rep.pays.length === pays.length && rep.pays.every(r => r.sujets.length >= 4), "reponses.json : une entrée complète par pays");
  for (const r of rep.pays) {
    const p = pays.find(x => x.id === r.id);
    const cout = r.sujets.find(s => s.id === "cout").reponse.join(" ");
    for (const f of p.frais.filter(f => f.statut !== "sur")) ok(cout.includes("site officiel"), `reponses.json ${p.id} : « ${f.quoi} » non vérifié sans renvoi au site officiel`);
  }
}

// ---- VISA.MONDE (15/12/2026) : régimes, badges, frais en DT au cours BCT, aucun chiffre « verifier » affiché, filtres, carte, poids ----
const REGIMES = { sans_visa: "Sans visa", arrivee: "Visa à l'arrivée", evisa: "e-Visa", avant: "Visa avant le départ" };
const CONTINENTS = ["europe-schengen", "europe-hors-schengen", "afrique", "moyen-orient", "asie", "amerique-nord", "amerique-sud"];
const cours = existsSync(join(RACINE, "donnees/cours.json")) ? JSON.parse(lire("donnees/cours.json")) : null;
const dateFr = iso => iso.split("-").reverse().join("/");
const arrondiDt = v => v < 20 ? Math.max(1, Math.round(v)) : v < 200 ? 5 * Math.round(v / 5) : 10 * Math.round(v / 10);
const sansEsp = t => t.replace(/[\s  ]+/g, " ");

function controlerMonde() {
  ok(legers.length >= 40, "VISA.MONDE : au moins 40 fiches légères attendues (" + legers.length + ")");
  ok(cours && /^\d{4}-\d{2}-\d{2}$/.test(cours.date) && cours.taux.EUR > 1 && cours.taux.USD > 1, "donnees/cours.json : cours BCT daté avec EUR et USD");
  const ids = new Set();
  for (const p of tousPays) {
    ok(!ids.has(p.iso_num) && /^\d{3}$/.test(p.iso_num || "") && /^[a-z]{2}$/.test(p.iso2 || ""), `${p.id} : codes ISO (iso2, iso_num unique)`); ids.add(p.iso_num);
    ok(REGIMES[p.regime] && CONTINENTS.includes(p.continent), `${p.id} : régime et continent connus`);
    const dr = join(RACINE, "assets/drapeaux", p.id + ".svg");
    ok(existsSync(dr) && statSync(dr).size <= 20480, `${p.id} : drapeau présent et ≤ 20 Ko`);
  }
  const acc = new JSDOM(lire("index.html")).window.document;
  for (const p of tousPays) {
    const b = acc.querySelector(`#groupes a.pays-btn[href="/${p.chemin}"]`);
    ok(b && b.dataset.type === p.regime && b.dataset.continent === p.continent && b.querySelector(`.badge-regime.r-${p.regime}`)?.textContent === REGIMES[p.regime],
      `accueil : bouton ${p.id} avec le badge « ${REGIMES[p.regime]} » du bon régime et le bon continent`);
  }
  for (const p of pays) {
    const d = new JSDOM(lire(p.chemin + "index.html")).window.document;
    ok(p.regime === "avant", `${p.id} : fiche détaillée = visa avant le départ`);
  }
  for (const p of legers) {
    const h = lire(p.chemin + "index.html"), d = new JSDOM(h).window.document;
    ok(["sur", "confirmer"].includes(p.regime_statut), `${p.id} : régime « sur » ou « confirmer » (jamais publié sans source)`);
    ok(p.liens.length >= 1 && /^https:\/\//.test(p.liens[0].url.replace(/^http:/, "https:")), `${p.id} : lien officiel`);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(p.verifie_le) && /Vérifié le|En cours de vérification/.test(d.body.textContent), `${p.id} : « vérifié le »`);
    const badge = d.querySelector(".regime-ligne .badge-regime");
    ok(badge && badge.classList.contains("r-" + p.regime) && badge.textContent === REGIMES[p.regime], `${p.id} : badge « ${REGIMES[p.regime]} » cohérent avec le régime`);
    ok((p.regime_statut === "sur") === !d.querySelector(".regime-ligne .badge.doute"), `${p.id} : régime non vérifié = « à confirmer » à côté du badge`);
    ok(new RegExp(`^(Visa ${p.nom}|${p.nom} sans visa|${p.nom} :)`).test(d.title) && /Tunisiens/.test(d.title), `${p.id} : titre « Visa ${p.nom} pour Tunisiens… » (${d.title})`);
    const lignes = [...d.querySelectorAll("main li")].filter(li => li.querySelector(".quoi")).map(li => sansEsp(li.textContent));
    for (const f of p.frais) {
      ok(["sur", "confirmer", "verifier"].includes(f.statut), `${p.id} : statut de frais inconnu`);
      const li = lignes.find(t => t.includes(sansEsp(f.quoi)));
      ok(!!li, `${p.id} : ligne de frais « ${f.quoi} » absente`);
      if (!li) continue;
      if (f.statut === "verifier" || f.montant == null) {
        ok(/Prix à vérifier sur le site officiel/.test(li) && !(f.montant && li.includes(String(f.montant))), `${p.id} : prix NON VÉRIFIÉ affiché (${f.quoi})`);
        continue;
      }
      ok(f.statut === "sur" ? /vérifié/.test(li) : /à confirmer sur le site officiel/.test(li), `${p.id} : badge du prix « ${f.quoi} » selon son statut`);
      if (f.montant > 0 && f.monnaie !== "TND") {
        const t = cours.taux[f.monnaie] ?? cours.croises[f.monnaie];
        if (t) ok(li.includes(`≈ ${sansEsp(String(arrondiDt(f.montant * t)))} DT (cours BCT du ${dateFr(cours.date)}`), `${p.id} : équivalent en DT avec la date du cours BCT (${f.quoi}) : ${li}`);
      }
    }
    ok(!d.querySelector('a[href^="/pass/?pays="]'), `${p.id} : pas de Pass pour une fiche légère`);
  }
  // poids de l'accueil (§ 58 : ≤ ~300 Ko) : page + CSS + scripts + logo + drapeaux du groupe ouvert
  const ouverts = [...acc.querySelectorAll("#groupes details[open] img.drapeau")].map(i => i.getAttribute("src").slice(1));
  const poids = ["index.html", "assets/style.css", "assets/page.js", "assets/filtres.js", "assets/avis.js", "assets/logo.svg", ...ouverts]
    .reduce((n, f) => n + statSync(join(RACINE, f)).size, 0);
  ok(poids <= 300 * 1024, `accueil trop lourd : ${Math.round(poids / 1024)} Ko (≤ 300 Ko)`);
  // carte : chaque pays de nos fiches est un lien vers SA fiche ; aucun lien vers une page absente
  const carte = new JSDOM(lire("carte/index.html")).window.document;
  const liens = [...carte.querySelectorAll("svg.carte-monde a")];
  for (const p of tousPays) {
    const a = liens.find(x => x.getAttribute("href") === "/" + p.chemin);
    ok(a && a.getAttribute("aria-label") === `${p.nom} : ${REGIMES[p.regime]}` && a.querySelector(".r-" + p.regime), `carte : ${p.id} relié à sa fiche, couleur du régime`);
  }
  ok(liens.length === tousPays.length, `carte : ${liens.length} liens pour ${tousPays.length} pays`);
  ok(carte.querySelectorAll(".lignes a").length === tousPays.length, "carte : liste équivalente (lecteur d'écran) complète");
  const vs = JSON.parse(lire("donnees/veille.json"));
  for (const p of legers) for (const s of p.veille) ok(typeof s.robot === "boolean" && (s.robot || s.raison), `${p.id} : source de veille sans raison`);
  ok(vs && typeof vs === "object", "veille.json lisible");
}

async function scriptsMonde() {
  const ouvrir = async (chemin, recherche, fichiers) => {
    const dom = new JSDOM(lire(chemin), { url: "https://visa.clicvia.com/" + chemin.replace(/index\.html$/, "") + recherche, runScripts: "outside-only", pretendToBeVisual: true });
    const w = dom.window; w.goatcounter = { count() {} };
    for (const f of ["assets/page.js", ...fichiers]) w.eval(lire(f));
    return w;
  };
  const vus = w => [...w.document.querySelectorAll("#groupes .pays-btn:not([hidden])")].map(b => b.getAttribute("href")).sort();
  const attendus = f => tousPays.filter(f).map(p => "/" + p.chemin).sort();
  let w = await ouvrir("index.html", "?continent=afrique&type=sans_visa", ["assets/filtres.js"]);
  ok(JSON.stringify(vus(w)) === JSON.stringify(attendus(p => p.continent === "afrique" && p.regime === "sans_visa")), "filtres : Afrique + Sans visa = la bonne liste : " + vus(w).join(","));
  ok([...w.document.querySelectorAll("#groupes details.groupe")].filter(g => !g.hidden).length === 1, "filtres : seuls les groupes qui ont des pays restent");
  ok(/pays trouvé/.test(w.document.getElementById("filtres-resultat").textContent), "filtres : nombre de pays trouvés annoncé");
  const f = w.document.getElementById("filtres");
  f.elements.continent.value = ""; f.elements.type.value = "avant-vfs"; f.dispatchEvent(new w.Event("change", { bubbles: true }));
  const vfs = tousPays.filter(p => p.regime === "avant" && (p.fiche === "legere" ? /vfs/i.test(p.centre || "") : p.prestataire === "vfs"));
  ok(JSON.stringify(vus(w)) === JSON.stringify(vfs.map(p => "/" + p.chemin).sort()), "filtres : « Par dossier, chez VFS Global » = la bonne liste : " + vus(w).join(","));
  ok(/type=avant-vfs/.test(w.location.search), "filtres : adresse partageable (?type=avant-vfs) : " + w.location.search);
  f.elements.type.value = "evisa"; f.dispatchEvent(new w.Event("change", { bubbles: true }));
  ok(JSON.stringify(vus(w)) === JSON.stringify(attendus(p => p.regime === "evisa")), "filtres : « Visa électronique » = la bonne liste");
  f.elements.type.value = ""; f.elements.q.value = "cote d'ivoi"; f.dispatchEvent(new w.Event("input", { bubbles: true }));
  ok(vus(w).length === 1 && vus(w)[0] === "/visa-cote-d-ivoire/", "recherche par nom (sans accents) : « cote d'ivoi » -> Côte d'Ivoire : " + vus(w));
  w = await ouvrir("index.html", "?ordre=az", ["assets/filtres.js"]);
  const az = [...w.document.querySelectorAll("#liste-az .pays-btn")].map(b => b.dataset.nom);
  ok(az.length === tousPays.length && w.document.getElementById("groupes").hidden && az.every((x, i) => !i || az[i - 1].localeCompare(x, "fr") <= 0), "affichage A à Z : tous les pays, triés par nom");
  w = await ouvrir("carte/index.html", "", ["assets/carte.js"]);
  w.document.querySelector('[data-zoom="1"]').click();
  ok(w.VisaCarte.niveau > 1 && /%/.test(w.document.getElementById("carte-monde").style.width), "carte : bouton + agrandit la carte");
}

async function scripts() {
  const page = async (chemin, ...fichiers) => {
    const dom = new JSDOM(lire(chemin), { url: "https://visa.clicvia.com/" + chemin.replace(/index\.html$/, ""), runScripts: "outside-only", pretendToBeVisual: true });
    const w = dom.window; w.compte = [];
    w.goatcounter = { count: o => w.compte.push(o.path) };
    w.print = () => { w.imprime = true; };
    for (const f of ["assets/page.js", ...fichiers]) w.eval(lire(f));
    w.goatcounter.count = o => w.compte.push(o.path);
    await new Promise(r => setTimeout(r, 20));
    return w;
  };
  // étapes une par écran
  let w = await page("visa-france/index.html");
  const ol = w.document.querySelector("[data-ecrans]");
  ok(ol.classList.contains("un-a-un") && w.document.querySelectorAll(".ecran.actif").length === 1, "étapes : une seule visible à la fois");
  w.document.querySelector('.ecrans-nav [data-sens="1"]').click();
  ok(w.document.querySelectorAll(".ecran")[1].classList.contains("actif"), "étapes : « Suivant » ne montre pas l'étape 2");
  w.document.querySelector('a[data-clic^="pass-vers-achat"]').click();
  ok(w.compte.some(p => p === "/visa-tunisie/clic/pass-vers-achat-france"), "clic vers le Pass non compté : " + w.compte.join(","));
  // contrôle du dossier (exemple pré-rempli : passeport trop court + attestation de congé manquante)
  w = await page("pass/exemple/index.html", "assets/controle.js");
  const res = w.document.getElementById("controle-resultat");
  ok(/2 points à corriger/.test(res.textContent), "exemple : contrôle rempli attendu avec 2 points à corriger, vu : " + res.textContent.slice(0, 120));
  ok(/Passeport trop court/.test(res.textContent) && /attestation de congé/i.test(res.textContent), "exemple : les 2 points attendus");
  ok(w.document.getElementById("c-assurance").value === "30000", "exemple : assurance pré-remplie à 30 000 €");
  const V = w.VisaControle.verifier;
  const bon = { depart: "2027-05-10", retour: "2027-05-24", depot: "2027-04-12", pass_debut: "2019-03-02", pass_fin: "2028-01-01", assurance: "30000", docs: ["a"], tousDocs: [{ id: "a", texte: "A" }] };
  ok(V(bon).length === 0, "contrôle : un dossier bon doit avoir le feu vert " + V(bon).join(" | "));
  ok(V({ ...bon, depot: "2027-05-01" }).some(t => /trop tard/.test(t)), "contrôle : dépôt moins de 15 jours avant");
  ok(V({ ...bon, depot: "2026-10-01" }).some(t => /trop tôt/.test(t)), "contrôle : dépôt plus de 6 mois avant");
  ok(V({ ...bon, retour: "2027-09-10" }).some(t => /90 jours/.test(t)), "contrôle : séjour de plus de 90 jours");
  ok(V({ ...bon, pass_debut: "2016-01-01" }).some(t => /10 ans/.test(t)), "contrôle : passeport de plus de 10 ans");
  ok(V({ ...bon, assurance: "0" }).some(t => /Assurance/.test(t)), "contrôle : assurance trop faible");
  ok(V({ ...bon, docs: [] }).some(t => /Document manquant/.test(t)), "contrôle : document manquant");
  w.document.querySelector('input[value="conge"]').click();
  w.document.getElementById("c-pass-fin").value = "2028-01-01";
  w.document.getElementById("controle-form").dispatchEvent(new w.Event("submit", { cancelable: true }));
  ok(/Feu vert/.test(res.textContent), "contrôle : après correction, feu vert attendu");
  const garde = JSON.parse(w.localStorage.getItem("visa-controle-exemple") || "{}");
  ok(garde.pass_fin === "2028-01-01" && !JSON.stringify(garde).match(/[A-Z]\d{6,}/), "contrôle : gardé sur l'appareil, sans numéro");
  w.document.getElementById("imprimer").click();
  ok(w.imprime, "feuille : « Imprimer » ne lance pas l'impression");
  // ---- ACHAT DU PASS (VISA.BRANCHER, 14/12/2026) : module commun assets/pass-commun.js (§ 70.8, § 87) + réglage assets/pass-reglages.js ----
  const VECTEUR = { code: "VISA-ABC234", id: "bb9430430617e14d8767b5e9163559c4",   // même vecteur que tools/test_pass.py du dépôt privé visa-pass
    c: "AAAAAAAAAAAAAAAAvTreZWVpLJwZwYUB7rrkAypKNcaUvTnst9LznJaUt9b++gM3ggOzSy64dsqKDaXkh1x1wXxjttrfy8Gj0FQ7fegy1hnJXIh6QRstT0BknypISmQFIHuDuYCltHRudPyIIem0vcyTnjRnLHjD/jkcfzaa5VGp1SN7uiGFYcYIhqQD6vZPes8bduAtzA2ti8sfTijZL2XSDpZmfhTMfHwpwruG25mh0dd/wWJq2g==" };
  const ACCES = { v: 1, codes: { [VECTEUR.id]: { fin: "2099-06-14", c: VECTEUR.c } } };
  const ouvrirPass = async (chemin, fichiers, { stockage = {}, acces = ACCES, formspree = true, compteur = null, contenu = null, maintenant = null } = {}) => {
    const dom = new JSDOM(lire(chemin), { url: "https://visa.clicvia.com/" + chemin.replace(/index\.html$/, "") + (chemin.startsWith("pass/index") ? "?pays=italie" : ""), runScripts: "outside-only", pretendToBeVisual: true });
    const w = dom.window; w.compte = []; w.envois = []; w.emails = []; w.compteurs = [];
    Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    for (const [k, v] of Object.entries(stockage)) w.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    w.fetch = async (u, o) => {
      u = String(u);
      if (u.includes("formspree")) { w.envois.push(Object.fromEntries(o.body.entries())); return { ok: formspree, status: formspree ? 200 : 500 }; }
      if (u.includes("api-email")) { w.emails.push(JSON.parse(o.body)); return { ok: true }; }
      if (u === "https://pass-compteur.clicvia.com/compter") {   // VISA.COMPTEUR : sans réponse prévue = compteur en panne
        const b = JSON.parse(o.body); w.compteurs.push(b);
        if (!compteur) throw new Error("compteur en panne");
        return { ok: true, json: async () => compteur(b) };
      }
      if (u.startsWith("/pass/acces.json")) return { ok: true, json: async () => acces };
      if (u.startsWith("/assets/pass-contenu.json")) return { ok: true, json: async () => ({ ...JSON.parse(lire("assets/pass-contenu.json")), ...(contenu || {}) }) };
      throw new Error("réseau interdit " + u);
    };
    w.goatcounter = { count: o => w.compte.push(o.path) };
    if (maintenant) w.Date.now = () => maintenant;
    w.print = () => { w.imprime = (w.imprime || 0) + 1; };
    for (const f of ["assets/page.js", ...fichiers]) w.eval(lire(f));
    w.goatcounter.count = o => w.compte.push(o.path);
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    await new Promise(r => setTimeout(r, 900));
    return w;
  };
  const SCRIPTS_PASS = ["assets/pass-acces.js", "assets/pass.js", "assets/pass-commun.js", "assets/pass-reglages.js"];
  { // textes communs du parcours d'achat = module (data-pc), formulaire § 87, étape de paiement commune
    const { verifierSite } = await import(pathToFileURL(join(RACINE, "tools/pass_commun_textes.mjs")).href);
    const pb = verifierSite(RACINE);
    ok(!pb.length, "module commun : " + pb.slice(0, 3).join(" | "));
    const { createHash } = await import("crypto");
    ok(createHash("sha256").update(readFileSync(join(RACINE, "assets/pass-commun.js"))).digest("hex") === lire("assets/pass-commun.empreinte").trim(), "assets/pass-commun.js modifié dans le site (empreinte)");
    const PROJ = [process.env.PROJETS_AHMED, join(RACINE, "../projets-ahmed"), join(RACINE, "../..")].filter(Boolean).find(x => existsSync(join(x, "outils communs/pass-commun/pass-commun.js")));
    if (PROJ) ok(readFileSync(join(PROJ, "outils communs/pass-commun/pass-commun.js")).equals(readFileSync(join(RACINE, "assets/pass-commun.js"))), "copie du module différente de projets-ahmed (synchroniser.py)");
    ok(/connect-src[^;]*https:\/\/api-email\.clicvia\.com/.test(lire("pass/index.html")), "CSP pass/ : api-email.clicvia.com manque dans connect-src");
    { // 20/12/2026 (Ahmed) : inscription simplifiée — rien sous le bouton, pas de « renouvellement automatique », 4 avantages courts avec icône
      const h = lire("pass/index.html"), lis = (h.match(/<ul class="cases compacts">([\s\S]*?)<\/ul>/) || [])[1] || "";
      ok(!/data-pc="donneesForm"/.test(h) && !/renouvellement automatique/.test(h) && /data-pc="boutonCommande"/.test(h)
        && (lis.match(/<li>/g) || []).length === 4 && /<li>📋/.test(lis), "pass/ : inscription simplifiée du 20/12 (phrase sous le bouton, renouvellement, avantages compacts)"); }
    const ordre = (lire("pass/index.html").match(/assets\/[a-z-]+\.js/g) || []).filter(x => SCRIPTS_PASS.includes(x));
    ok(ordre.join() === SCRIPTS_PASS.join(), "pass/ : scripts dans l'ordre pass-acces, pass, pass-commun, pass-reglages : " + ordre.join());
    const ac = JSON.parse(lire("pass/acces.json"));
    ok(ac.sel === "visa-pass-v1" && ac.tours === 150000 && typeof ac.codes === "object", "pass/acces.json : format du fichier d'accès");
  }
  w = await ouvrirPass("pass/index.html", SCRIPTS_PASS);
  const D = w.document, t = x => (x ? x.textContent.replace(/\s+/g, " ").trim() : "");
  ok(D.getElementById("pass-pays").value === "italie" && D.querySelector("#pass-pays-lien a")?.getAttribute("href") === "/visa-italie/", "Pass : ?pays=italie choisi d'avance, lien vers sa page gratuite");
  D.querySelector('[data-choisir-formule="Pass Visa"]').click();
  ok(w.compte.includes("/visa-tunisie/clic/pass-acheter-visa-italie") && w.compte.includes("/visa-tunisie/demande/italie"), "Choisir : clic et demande non comptés " + w.compte.join(","));
  ok(D.querySelector('input[name="formule"][value="Pass Visa"]').checked, "Choisir le Pass Visa : formule cochée");
  D.querySelector('input[name="formule"][value="Pass Agence"]').click(); D.getElementById("pass-form").dispatchEvent(new w.Event("change", { bubbles: true }));
  ok([...D.querySelectorAll(".pour-visa")].every(x => x.hidden), "Pass Agence : pays et situation cachés");
  D.querySelector('input[name="formule"][value="Pass Visa"]').click(); D.getElementById("pass-form").dispatchEvent(new w.Event("change", { bubbles: true }));
  const F = D.getElementById("pass-form"), v = (n, x) => { F.querySelector(`[name=${n}]`).value = x; };
  F.dispatchEvent(new w.Event("submit", { cancelable: true }));
  ok(/nom/i.test(t(D.getElementById("pass-status"))) && !w.envois.length, "formulaire vide : erreur « nom », rien envoyé");
  v("nom", "Sami Ben Ali"); v("telephone", "98 765 432"); v("email", "sami@exemple.tn"); v("situation", "salarie");
  F.querySelector("[name=conditions]").checked = true;
  F.dispatchEvent(new w.Event("submit", { cancelable: true }));
  await new Promise(r => setTimeout(r, 50));
  const code = t(D.getElementById("code-commande")), env = w.envois[0] || {};
  ok(/^VISA-[A-HJ-NP-Z2-9]{6}$/.test(code) && F.hidden && !D.getElementById("apres-pass").hidden, "envoi : « Dernière étape » avec le code VISA-XXXXXX : " + code);
  ok(env.pour_activer === `action: paye ; site: visa ; code: ${code} ; nom: Sami Ben Ali ; telephone: 98765432 ; email: sami@exemple.tn ; formule: Pass Visa ; pays: italie ; situation: salarie`,
    "ligne pour_activer du bouton « paye » : " + env.pour_activer);
  ok(env.code === code && env.pays === "italie" && env.situation === "salarie" && !/passeport/i.test(JSON.stringify(env)), "Formspree : code, pays, situation ; jamais de passeport");
  const em = w.emails[0] || {};
  ok(w.emails.length === 1 && em.site === "visa" && em.code === code && em.formule === "Pass Visa" && em.pays === "italie" && em.situation === "salarie", "e-mail automatique : JSON " + JSON.stringify(em));
  { const dossierEmail = [join(RACINE, "../projets-ahmed/outils communs/email-clients"), join(RACINE, "../../outils communs/email-clients")].find(x => existsSync(join(x, "worker.js")));
    if (dossierEmail) {
      const { mkdtempSync, writeFileSync } = await import("fs"), { tmpdir } = await import("os");
      const f = join(mkdtempSync(join(tmpdir(), "email-")), "worker.mjs");
      writeFileSync(f, readFileSync(join(dossierEmail, "worker.js"), "utf8").replace("/*SITES_ICI*/ {}", readFileSync(join(dossierEmail, "sites.json"), "utf8").trim()));
      const W = await import(pathToFileURL(f).href), r = W.verifier(em, "https://visa.clicvia.com");
      ok(r.d && !r.erreur, "e-mail automatique : JSON refusé par le vrai verifier() du service : " + JSON.stringify(r.erreur));
      const ag = W.verifier({ ...em, formule: "Pass Agence", pays: "tous", situation: "agence" }, "https://visa.clicvia.com");
      ok(ag.d && !ag.erreur, "e-mail automatique (Pass Agence) refusé : " + JSON.stringify(ag.erreur));
    } else console.log("(verifier() du service d'e-mail sauté : projets-ahmed absent)"); }
  const memo = JSON.parse(w.localStorage.getItem("pass-commande") || "{}"), cmd = JSON.parse(w.localStorage.getItem("visa-commande") || "{}");
  ok(memo.code && cmd.pays === "italie" && !/Sami|98765432|sami@/.test(Object.keys(w.localStorage).map(k => w.localStorage.getItem(k)).join(" ")), "mémoire : commande + pays, rien de personnel");
  const wa = decodeURIComponent(D.getElementById("pass-preuve-apres").href);
  ok(wa.includes("29 DT") && wa.includes(code) && wa.includes("Sami Ben Ali"), "WhatsApp « J'ai payé » : prix, code, nom : " + wa);
  D.getElementById("pass-preuve-apres").click();
  await new Promise(r => setTimeout(r, 20));
  const prov = JSON.parse(w.localStorage.getItem("pass-provisoire") || "{}");
  ok(prov.site === "visa" && prov.fin - prov.debut === 864e5 && !D.getElementById("pass-pret").hidden, "§ 87.2 : « J'ai payé » = Pass ouvert 24 h + « Ouvrir mon Pass »");
  // code tapé
  const VP = w.VisaPass;
  ok((await VP.deriver("VISA-ABC234")).id === VECTEUR.id, "identifiant PBKDF2 JS = Python (vecteur commun)");
  ok(VP.normaliser("visa abc 234") === "VISA-ABC234" && VP.normaliser("abc234") === "VISA-ABC234" && !VP.normaliser("VISA-ABC23O"), "normaliser le code");
  let r = await VP.charger("abc234");
  ok(r.etat === "ok" && r.fiche.nom === "Sami Ben Ali" && r.fiche.pays === "italie", "code payé : fiche déchiffrée (nom fixé) " + r.etat);
  ok((await VP.charger("VISA-ZZZ234")).etat === "inconnu" && (await VP.charger("XX")).etat === "format", "code inconnu / au mauvais format");
  // Mon Pass : code confirmé
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"], { stockage: { "visa-pass": { code: "VISA-ABC234" } } });
  const M = w.document;
  ok(!M.getElementById("mp-ouvert").hidden && t(M.getElementById("mp-titulaire")) === "Pass de Sami Ben Ali — Italie — Salarié", "Mon Pass : titulaire " + t(M.getElementById("mp-titulaire")));
  ok(t(M.getElementById("mp-feuille-nom")).startsWith("Sami Ben Ali — visa Italie") && t(M.getElementById("mp-entete")).startsWith("Pass de Sami Ben Ali"), "nom sur la feuille et en tête de chaque page imprimée");
  ok(M.querySelectorAll("#mp-docs input[name=doc]").length >= 5 && M.querySelectorAll("#mp-ecrans li").length >= 2, "Mon Pass : documents et étapes du pays");
  for (let i = 0; i < 6; i++) M.getElementById("mp-imprimer").click();
  ok(w.imprime === 5 && /Limite atteinte/.test(t(M.getElementById("mp-impressions"))), "impressions limitées à 5 (Pass Visa) : " + w.imprime);
  M.getElementById("mp-controle").dispatchEvent(new w.Event("submit", { cancelable: true }));
  ok(/Indiquez vos dates/.test(t(M.getElementById("mp-resultat"))), "Mon Pass : contrôle du dossier");
  // VISA.COMPTEUR (protections 4 et 6) : ce qui part au compteur, panne = ouvert, 3e appareil refusé, code bloqué
  { const b = w.compteurs[0] || {};
    ok(w.compteurs.length === 1 && b.site === "visa" && b.id === VECTEUR.id && /^[0-9a-f]{32}$/.test(b.appareil) && b.formule === "Pass Visa"
      && !/VISA-|Sami|Ben Ali/.test(JSON.stringify(w.compteurs)), "compteur : seulement identifiant haché + appareil au hasard + formule : " + JSON.stringify(b));
    ok(w.localStorage.getItem("visa-appareil") === b.appareil, "compteur : numéro d'appareil gardé sur l'appareil");
    ok(/connect-src[^;]*https:\/\/pass-compteur\.clicvia\.com/.test(lire("pass/mon-pass/index.html")), "CSP mon-pass : pass-compteur.clicvia.com manque dans connect-src"); }
  ok(!M.getElementById("mp-ouvert").hidden, "compteur en panne : le Pass s'ouvre quand même");
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"],
    { stockage: { "visa-pass": { code: "VISA-ABC234" } }, compteur: () => ({ etat: "refuse", limite: 2 }) });
  ok(w.document.getElementById("mp-ouvert").hidden && /déjà utilisé sur 2 appareils/.test(t(w.document.getElementById("code-status"))), "3e appareil : Pass NON ouvert, message « déjà utilisé sur 2 appareils » : " + t(w.document.getElementById("code-status")));
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"],
    { stockage: { "visa-pass": { code: "VISA-ABC234" } }, compteur: () => ({ etat: "bloque", limite: 2, jusqua: Date.now() + 6e8 }) });
  ok(w.document.getElementById("mp-ouvert").hidden && /bloqué/.test(t(w.document.getElementById("code-status"))), "code bloqué : Pass NON ouvert, message « bloqué »");
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"],
    { stockage: { "visa-pass": { code: "VISA-ABC234" } }, compteur: () => ({ etat: "ok", limite: 2 }) });
  ok(!w.document.getElementById("mp-ouvert").hidden, "compteur « ok » : Pass ouvert");
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"],
    { stockage: { "pass-provisoire": { site: "visa", code: "VISA-KKK234", debut: Date.now(), fin: Date.now() + 864e5 - 1000 }, "visa-commande": { code: "VISA-KKK234", pays: "canada", situation: "etudiant", formule: "Pass Visa" } },
      compteur: () => ({ etat: "refuse", limite: 2 }) });
  ok(w.document.getElementById("mp-ouvert").hidden && w.compteurs.length === 1 && /^[0-9a-f]{32}$/.test(w.compteurs[0].id), "§ 87.2 : Pass de 24 h compté aussi (3e appareil refusé)");
  // Mon Pass : ouverture de 24 h (sans feuille)
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"],
    { stockage: { "pass-provisoire": { site: "visa", code: "VISA-KKK234", debut: Date.now(), fin: Date.now() + 864e5 - 1000 }, "visa-commande": { code: "VISA-KKK234", pays: "canada", situation: "etudiant", formule: "Pass Visa" } } });
  ok(/Pass provisoire/.test(t(w.document.getElementById("mp-titulaire"))) && /Canada/.test(t(w.document.getElementById("mp-titulaire"))), "24 h : Pass provisoire du pays de la commande");
  w.document.getElementById("mp-imprimer").click();
  ok(!w.imprime && w.document.querySelector("#mp-controle .schengen").hidden, "24 h : aucune feuille imprimée sans paiement vérifié ; Canada sans règles Schengen");
  ok(w.VisaControle.verifier({ schengen: false, depart: "2027-05-10", retour: "2027-08-30", docs: [], tousDocs: [] }).length === 0, "hors Schengen : pas de règle des 90 jours");
  // VISA.ALERTE (15/12/2026) : encart « Nouveautés de votre pays » (changements VALIDÉS depuis l'achat du 14/12/2026, pays du Pass seulement)
  { const NOUV = { nouveautes: [{ date: "2027-01-10", pays: "italie", texte: "Nouveau formulaire de demande" }, { date: "2027-01-12", pays: "canada", texte: "Autre pays" },
                                { date: "2026-11-02", pays: "italie", texte: "Avant l'achat" }] };
    const MP = ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"], S = { "visa-pass": { code: "VISA-ABC234" } };
    w = await ouvrirPass("pass/mon-pass/index.html", MP, { stockage: S, contenu: NOUV, maintenant: Date.parse("2027-01-20T10:00:00Z") });
    const N = w.document.getElementById("mp-nouveautes"), tn = t(N);
    ok(N && !N.hidden && /Nouveautés de votre pays/.test(tn) && tn.includes("10/01/2027 : Nouveau formulaire de demande") && /déjà à jour/.test(tn), "Mon Pass : encart Nouveautés avec le changement validé : " + tn);
    ok(!tn.includes("Autre pays"), "Mon Pass : changement d'un AUTRE pays jamais montré");
    ok(!tn.includes("Avant l'achat"), "Mon Pass : changement d'avant l'achat jamais montré");
    const sections = [...w.document.querySelectorAll("#mp-ouvert > section")].map(x => x.id || x.getAttribute("aria-labelledby"));
    ok(sections.indexOf("mp-nouveautes") < sections.indexOf("mp-rdv-titre") && N.classList.contains("recente"), "Mon Pass : changement de moins de 30 jours = encart EN HAUT : " + sections.join(","));
    w = await ouvrirPass("pass/mon-pass/index.html", MP, { stockage: S, contenu: NOUV, maintenant: Date.parse("2027-03-20T10:00:00Z") });
    const s2 = [...w.document.querySelectorAll("#mp-ouvert > section")].map(x => x.id || x.getAttribute("aria-labelledby"));
    ok(s2.indexOf("mp-nouveautes") > s2.indexOf("mp-cout-titre") && !w.document.getElementById("mp-nouveautes").classList.contains("recente"), "Mon Pass : changement ancien = encart en bas : " + s2.join(","));
    w = await ouvrirPass("pass/mon-pass/index.html", MP, { stockage: S, contenu: { nouveautes: [] } });
    ok(/Italie : aucun changement des pages officielles depuis votre achat \(14\/12\/2026\)/.test(t(w.document.getElementById("mp-nouveautes"))), "Mon Pass : aucun changement = phrase claire");
    const pc = JSON.parse(lire("assets/pass-contenu.json"));
    ok(Array.isArray(pc.nouveautes) && pc.nouveautes.every(n => /^\d{4}-\d{2}-\d{2}$/.test(n.date) && pc.pays.some(p => p.id === n.pays) && n.texte), "pass-contenu.json : nouveautes (date, pays du Pass, texte)");
    ok(/id="mp-nouveautes"/.test(lire("pass/mon-pass/index.html")), "Mon Pass : section mp-nouveautes absente"); }
  // sans rien : formulaire « Ouvrir mon Pass »
  w = await ouvrirPass("pass/mon-pass/index.html", ["assets/pass-acces.js", "assets/controle.js", "assets/mon-pass.js"]);
  ok(w.document.getElementById("mp-ouvert").hidden && !w.document.getElementById("mp-ferme").hidden, "Mon Pass sans code : fermé, champ du code");
  // questions
  w = await page("questions/index.html");
  w.fetch = async () => ({ ok: true, json: async () => JSON.parse(lire("assets/reponses.json")) });
  w.eval(lire("assets/questions.js"));
  w.document.querySelector('[data-q-pays="espagne"]').click();
  await new Promise(r => setTimeout(r, 20));
  const sujets = w.document.querySelectorAll("#q-sujets button");
  ok(sujets.length >= 4, "questions : pas de boutons de sujets après le choix du pays");
  sujets[1].click();
  ok(/57,810/.test(w.document.getElementById("q-reponse").textContent), "questions : la réponse « coût » Espagne doit venir de la fiche (57,810 DT)");
}

async function tout() {
  erreurs = [];
  const liste = pagesHtml();
  ok(liste.length >= 17, "pages attendues : " + liste.length);
  for (const c of liste) controlerPage(c, lire(c));
  controlerDonnees();
  controlerMonde();
  await scripts();
  await scriptsMonde();
  const rb = lire("robots.txt");
  ok(/User-agent: GPTBot[\s\S]*?Disallow: \//.test(rb) && /User-agent: Claude-User[\s\S]*?Allow: \//.test(rb) && rb.includes("Sitemap: https://visa.clicvia.com/sitemap.xml"), "robots.txt");
  ok(lire("CNAME").trim() === "visa.clicvia.com", "CNAME");
  const sm = lire("sitemap.xml");
  for (const c of liste.filter(c => !/content="noindex/.test(lire(c)))) ok(sm.includes("<loc>https://visa.clicvia.com/" + c.replace(/index\.html$/, "") + "</loc>"), "sitemap : manque " + c);
  // aucun secret
  const check = (t, c) => ok(c, t);
// clicvia-ds (§ 91, lot 3 du 17/12/2026) : design system commun chargé AVANT style.css (même ?v=), <html class="ds">, police hébergée dans
// le site (aucun Google Fonts : pages + CSP font-src 'self'), police de la langue préchargée, couleur d'identité --p, langue et pied communs
{ const ds = [], pagesDs = [];
  const tour = d => { for (const n of readdirSync(join(RACINE, d))) { const r = d ? d + "/" + n : n;
    if (/^(node_modules|tools|assets|donnees|captures|donnees|telegram|\.git)$/.test(n)) continue;
    if (statSync(join(RACINE, r)).isDirectory()) tour(r); else if (n === "index.html") pagesDs.push(r); } };
  tour("");
  for (const p of pagesDs) { const h = readFileSync(join(RACINE, p), "utf8");
    if (/fonts\.(googleapis|gstatic)\.com/.test(h)) ds.push(p + " : Google Fonts");
    if (!/<link rel="stylesheet" href="[^"]*assets\/style\.css/.test(h)) continue;
    const m = h.match(/<link rel="stylesheet" href="[^"]*assets\/clicvia-ds\/clicvia-ds\.css(\?v=\w+)?">\n<link rel="stylesheet" href="[^"]*assets\/style\.css(\?v=\w+)?">/);
    if (!m || m[1] !== m[2]) ds.push(p + " : module pas juste avant style.css (même ?v=)");
    if (/Content-Security-Policy/.test(h) && !/font-src 'self'/.test(h)) ds.push(p + " : CSP sans font-src 'self'");
    if (p.startsWith("video/")) continue;
    if (!/<html [^>]*class="ds"/.test(h)) ds.push(p + " : <html class=\"ds\"> absent");
    if (!new RegExp(`clicvia-ds/fonts/${/<html [^>]*lang="ar"/.test(h) ? "noto-kufi-arabic" : "figtree-latin"}\\.woff2" as="font"`).test(h)) ds.push(p + " : police de la langue non préchargée"); }
  check(`clicvia-ds (§ 91) : ${pagesDs.length} pages branchées (module avant style.css, class="ds", police hébergée, CSP font-src 'self') ${ds.slice(0, 4).join(" | ")}`, pagesDs.length > 0 && !ds.length);
  const cssDs = readFileSync(join(RACINE, "assets/style.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), jsDs = readFileSync(join(RACINE, "tools/construire.py"), "utf8");
  check("clicvia-ds (§ 91) : fichiers du module présents, couleur --p du site, polices du module (plus de pile Figtree / Noto Kufi dans style.css)",
    ["clicvia-ds.css", "fonts/figtree-latin.woff2", "fonts/noto-kufi-arabic.woff2"].every(f => existsSync(join(RACINE, "assets/clicvia-ds", f)))
    && /--p:/.test(cssDs) && !/Figtree,|"Noto Kufi Arabic",/.test(cssDs));
  check("clicvia-ds (§ 91) : pied signé Clicvia (.ds-signature)" + (false ? " et sélecteur de langue commun (.ds-langues « Fr | ع »)" : ""),
    /class="ds-signature"/.test(jsDs) && (!false || /class="ds-langues"/.test(jsDs))); }
  const tous = [];
  const parcourir = d => { for (const n of readdirSync(join(RACINE, d))) { if (/^(node_modules|\.git)$/.test(n)) continue; const c = join(d, n); statSync(join(RACINE, c)).isDirectory() ? parcourir(c) : /\.(js|mjs|py|json|html|yml|txt|md|toml)$/.test(n) && tous.push(c); } };
  parcourir("");
  for (const f of tous.filter(f => !/test_site\.mjs$/.test(f))) ok(!/(ghp_[A-Za-z0-9]{20,}|github_pat_|\b\d{8,10}:AA[A-Za-z0-9_-]{30,}|sk-[A-Za-z0-9]{20,}|BEGIN (RSA|OPENSSH) PRIVATE)/.test(lire(f)), "secret possible dans " + f);
  return erreurs;
}

const e = await tout();
if (e.length) { console.log("ÉCHEC test_site :\n  - " + e.join("\n  - ")); process.exit(1); }
console.log("test_site : tout est bon");
