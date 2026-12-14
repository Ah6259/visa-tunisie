/* « J'ai une question » : menu de BOUTONS (décision d'Ahmed du 14/12/2026), réponses préparées tirées des MÊMES fiches que le site
   (assets/reponses.json, écrit par tools/construire.py ; le futur robot Telegram lit le même fichier). Jamais de réponse inventée,
   jamais d'IA en direct. Chaque choix est compté (anonyme). */
(function () {
  "use strict";
  var zonePays = document.getElementById("q-pays"), zoneSujets = document.getElementById("q-sujets"), zoneRep = document.getElementById("q-reponse");
  var titre = document.getElementById("q-titre");
  if (!zonePays) return;
  var donnees = null;
  function fr(iso) { return iso.split("-").reverse().join("/"); }
  function el(tag, cls, texte) { var x = document.createElement(tag); if (cls) x.className = cls; if (texte !== undefined) x.textContent = texte; return x; }
  function charger() {
    if (donnees) return Promise.resolve(donnees);
    return fetch("/assets/reponses.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { donnees = d; return d; });
  }
  function choisirPays(id) {
    charger().then(function (d) {
      var p = d.pays.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      Array.prototype.forEach.call(zonePays.querySelectorAll("button"), function (b) { b.classList.toggle("choisi", b.getAttribute("data-q-pays") === id); });
      titre.textContent = "2. Votre question (" + p.nom + ")";
      zoneSujets.textContent = ""; zoneSujets.hidden = false; zoneRep.hidden = true;
      p.sujets.forEach(function (s) {
        var b = el("button", "btn second", s.question); b.type = "button";
        b.addEventListener("click", function () { repondre(p, s); });
        zoneSujets.appendChild(b);
      });
      if (window.compter) window.compter("clic/gratuit-question-pays-" + id, "Question : " + p.nom);
    }).catch(function () {
      zoneRep.hidden = false; zoneRep.textContent = "Réponses indisponibles pour le moment : ouvrez la fiche du pays.";
    });
  }
  function repondre(p, s) {
    zoneRep.textContent = ""; zoneRep.hidden = false;
    zoneRep.appendChild(el("h3", "", s.question + " — " + p.nom));
    if (p.etat === "en_verification") zoneRep.appendChild(el("p", "badge doute", "En cours de vérification : suivez le lien officiel."));
    var ul = el("ul");
    s.reponse.forEach(function (t) { ul.appendChild(el("li", "", t)); });
    zoneRep.appendChild(ul);
    zoneRep.appendChild(el("p", "petit", "Vérifié le " + fr(p.verifie_le) + "."));
    var ligne = el("div", "achat-ligne");
    var a1 = el("a", "btn", "Page officielle"); a1.href = p.officiel; a1.rel = "noopener"; a1.target = "_blank";
    var a2 = el("a", "btn second", "Fiche " + p.nom); a2.href = p.fiche;
    ligne.appendChild(a1); ligne.appendChild(a2); zoneRep.appendChild(ligne);
    try { zoneRep.focus({ preventScroll: true }); zoneRep.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (x) {}
    if (window.compter) window.compter("clic/gratuit-question-" + p.id + "-" + s.id, s.question + " (" + p.nom + ")");
  }
  zonePays.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-q-pays]");
    if (b) choisirPays(b.getAttribute("data-q-pays"));
  });
  var depuis = new URLSearchParams(location.search).get("pays");
  if (depuis && /^[a-z-]{2,20}$/.test(depuis)) choisirPays(depuis);
})();
