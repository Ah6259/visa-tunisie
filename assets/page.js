/* Visa Tunisie — script commun à toutes les pages (aucun script dans les pages : CSP stricte, § 75).
   Compteur de visites GoatCounter sans cookie (§ 54) ; nos contrôles ne comptent jamais (§ 45 : ils bloquent le compteur). */
var PREFIXE_GC = "/visa-tunisie";                 // préfixe du site dans le compteur commun
window.goatcounter = window.goatcounter || {};
window.goatcounter.path = function (p) { return PREFIXE_GC + p; };

/* Événement compté (anonyme, rien de personnel). nom : « clic/<nom> » ; § 87 : « pass-… » = vers le Pass, « gratuit-… » = gratuit */
function compter(chemin, titre) {
  try {
    if (window.goatcounter && typeof window.goatcounter.count === "function")
      window.goatcounter.count({ path: PREFIXE_GC + "/" + chemin, title: titre || chemin, event: true });
  } catch (x) { /* le site marche sans compteur */ }
}
window.compter = compter;

document.addEventListener("click", function (e) {
  var el = e.target && e.target.closest && e.target.closest("[data-clic]");
  if (!el) return;
  var nom = String(el.getAttribute("data-clic") || "").replace(/[^a-z0-9-]/g, "");
  if (nom) compter("clic/" + nom, el.textContent.trim().slice(0, 60));
});

/* Bouton « Partager » : menu de partage du téléphone, sinon WhatsApp avec le lien de la page */
document.addEventListener("click", function (e) {
  var b = e.target && e.target.closest && e.target.closest(".partager, [data-partager-video]");
  if (!b) return;
  var url = location.href.split("#")[0], titre = document.title;
  compter("partage" + location.pathname, "Partage");
  if (navigator.share) { navigator.share({ title: titre, url: url }).catch(function () {}); return; }
  window.open("https://wa.me/?text=" + encodeURIComponent(titre + " " + url), "_blank", "noopener");
});

/* Étapes « une par écran » (décision d'Ahmed du 14/12/2026 : 1 image + 1 phrase + 1 bouton, une étape par écran) :
   sans JavaScript toutes les étapes restent visibles (Google les lit) ; ici, une seule à la fois avec Précédent / Suivant. */
function brancherEcrans() {
  var listes = document.querySelectorAll("[data-ecrans]");
  for (var i = 0; i < listes.length; i++) (function (ol) {
    if (ol.getAttribute("data-branche")) return;
    ol.setAttribute("data-branche", "1");
    var items = ol.querySelectorAll(".ecran");
    if (items.length < 2) return;
    var n = 0;
    ol.classList.add("un-a-un");
    var nav = document.createElement("div");
    nav.className = "ecrans-nav";
    nav.innerHTML = '<button type="button" class="btn second" data-sens="-1">← Précédent</button><button type="button" class="btn" data-sens="1">Suivant →</button>';
    var tout = document.createElement("button");
    tout.type = "button"; tout.className = "ecrans-tout"; tout.textContent = "Voir toutes les étapes";
    ol.parentNode.insertBefore(nav, ol.nextSibling);
    nav.parentNode.insertBefore(tout, nav.nextSibling);
    var prec = nav.querySelector('[data-sens="-1"]'), suiv = nav.querySelector('[data-sens="1"]');
    function montrer() {
      for (var j = 0; j < items.length; j++) items[j].classList.toggle("actif", j === n);
      prec.disabled = n === 0; suiv.disabled = n === items.length - 1;
    }
    [prec, suiv].forEach(function (b) {          // un écouteur par bouton (pas sur la zone : cliquer_tout, § 66)
      b.addEventListener("click", function () {
        if (b.disabled) return;
        n = Math.max(0, Math.min(items.length - 1, n + Number(b.getAttribute("data-sens"))));
        montrer();
      });
    });
    tout.addEventListener("click", function () {
      var un = ol.classList.toggle("un-a-un");
      nav.hidden = !un;
      tout.textContent = un ? "Voir toutes les étapes" : "Une étape à la fois";
      if (un) montrer();
    });
    montrer();
  })(listes[i]);
}

/* Rangée du menu qui défile : signe au bout (DESIGN.1, § 77) */
function majDebordement() {
  var el = document.querySelectorAll(".menu .wrap");
  for (var i = 0; i < el.length; i++) el[i].classList.toggle("deborde-fin", el[i].scrollWidth - el[i].clientWidth - Math.abs(el[i].scrollLeft) > 4);
}
window.majDebordement = majDebordement;
document.addEventListener("scroll", majDebordement, true);
window.addEventListener("resize", majDebordement);

/* ---- Protection légère contre la copie (consigne d'Ahmed, 05/10/2026) ---- */
document.addEventListener("contextmenu", function (e) { if (e.target.closest && e.target.closest("img")) e.preventDefault(); });
document.addEventListener("dragstart", function (e) { if (e.target.closest && e.target.closest("img")) e.preventDefault(); });
document.addEventListener("copy", function (e) {
  var sel = window.getSelection && window.getSelection();
  if (!sel || sel.isCollapsed || !e.clipboardData) return;
  var n = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
  if (!n || n.closest("input, select, textarea, a") || !n.closest("main")) return;
  e.clipboardData.setData("text/plain", sel.toString() + "\n\nSource : " + location.href.split("?")[0] + " — © tous droits réservés");
  e.preventDefault();
});
/* Pas d'affichage dans le cadre (iframe) d'un autre site */
(function () {
  if (window.top === window.self || location.protocol === "file:") return;
  var meme = false;
  try { meme = window.top.location.hostname === location.hostname; } catch (e) { meme = false; }
  if (!meme) { try { window.top.location.href = location.href; } catch (e) { document.documentElement.style.display = "none"; } }
})();

/* Installation sur le téléphone : service worker PRUDENT (réseau d'abord), seulement en https */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", function () {
    try { navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {}); } catch (e) { /* le site marche sans */ }
  });
}

function demarrer() { brancherEcrans(); majDebordement(); setTimeout(majDebordement, 800); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
