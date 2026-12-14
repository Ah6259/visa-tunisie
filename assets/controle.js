/* Contrôle du dossier (Pass d'exemple, puis Pass Visa) : de simples RÈGLES écrites (jamais appelé « IA », décision d'Ahmed du 14/12/2026).
   Tout reste sur l'appareil : mémoire locale du navigateur seulement (dates et cases cochées), rien n'est envoyé, aucun numéro de passeport.
   Règles (court séjour Schengen) : passeport valable 3 mois après le retour, délivré il y a moins de 10 ans ; dépôt au plus tard 15 jours
   et au plus tôt 6 mois avant le départ ; séjour de 90 jours au plus ; assurance de 30 000 € au moins ; tous les documents prêts. */
(function () {
  "use strict";
  var CLE = "visa-controle-exemple";
  var JOUR = 86400000;
  function date(v) { if (!/^\d{4}-\d{2}-\d{2}$/.test(v || "")) return null; var d = new Date(v + "T12:00:00Z"); return isNaN(d) ? null : d; }
  function plusMois(d, n) { var x = new Date(d.getTime()); x.setUTCMonth(x.getUTCMonth() + n); return x; }
  function fr(d) { return d.toISOString().slice(0, 10).split("-").reverse().join("/"); }

  /* Les règles, testables seules (window.VisaControle.verifier) : entrée = { depart, retour, depot, pass_debut, pass_fin, assurance, docs[], tousDocs[],
     schengen } ; schengen === false (Canada, États-Unis, Royaume-Uni, Pass Visa) : seules les règles communes (dates, documents), jamais celles de Schengen */
  function verifier(x) {
    if (x.schengen === false) return verifierHorsSchengen(x);
    var pb = [], dep = date(x.depart), ret = date(x.retour), depot = date(x.depot), pd = date(x.pass_debut), pf = date(x.pass_fin);
    if (!dep || !ret) pb.push("Indiquez vos dates de départ et de retour.");
    if (dep && ret && ret < dep) pb.push("La date de retour est avant le départ.");
    if (dep && ret && ret >= dep && (ret - dep) / JOUR + 1 > 90) pb.push("Séjour de plus de 90 jours : ce n'est plus un visa court séjour.");
    if (!pf) pb.push("Indiquez la date de fin de validité du passeport.");
    if (pf && ret && pf < plusMois(ret, 3)) pb.push("Passeport trop court : il doit être valable jusqu'au " + fr(plusMois(ret, 3)) + " au moins. Renouvelez-le avant le dépôt.");
    if (pd && dep && pd < plusMois(dep, -120)) pb.push("Passeport délivré il y a plus de 10 ans : il faut un passeport plus récent.");
    if (!depot) pb.push("Indiquez la date de votre rendez-vous de dépôt.");
    if (depot && dep && (dep - depot) / JOUR < 15) pb.push("Dépôt trop tard : au plus tard 15 jours avant le départ.");
    if (depot && dep && depot < plusMois(dep, -6)) pb.push("Dépôt trop tôt : au plus tôt 6 mois avant le départ.");
    if (String(x.assurance) !== "30000") pb.push("Assurance insuffisante : 30 000 € au moins, valable dans tout l'espace Schengen.");
    var manque = (x.tousDocs || []).filter(function (d) { return (x.docs || []).indexOf(d.id) < 0; });
    manque.forEach(function (d) { pb.push("Document manquant : " + d.texte + "."); });
    return pb;
  }
  function verifierHorsSchengen(x) {
    var pb = [], dep = date(x.depart), ret = date(x.retour), depot = date(x.depot), pf = date(x.pass_fin);
    if (!dep || !ret) pb.push("Indiquez vos dates de départ et de retour.");
    if (dep && ret && ret < dep) pb.push("La date de retour est avant le départ.");
    if (pf && ret && pf < ret) pb.push("Passeport expiré avant votre retour : renouvelez-le avant le dépôt (vérifiez la durée exigée sur le site officiel).");
    if (depot && dep && depot > dep) pb.push("Le rendez-vous de dépôt est après le départ.");
    var manque = (x.tousDocs || []).filter(function (d) { return (x.docs || []).indexOf(d.id) < 0; });
    manque.forEach(function (d) { pb.push("Document manquant : " + d.texte + "."); });
    return pb;
  }
  window.VisaControle = { verifier: verifier };

  var form = document.getElementById("controle-form");
  if (!form) return;
  var sortie = document.getElementById("controle-resultat");
  var tous = Array.prototype.map.call(form.querySelectorAll('input[name="doc"]'), function (c) {
    return { id: c.value, texte: c.parentNode.textContent.trim() };
  });
  var depart = {};                                            // valeurs de l'exemple (écrites dans la page)
  Array.prototype.forEach.call(form.elements, function (el) {
    if (el.name && el.name !== "doc") depart[el.name] = el.value;   // jamais les cases (un document s'appelle aussi « assurance »)
  });
  // l'exemple est pré-rempli : on coche ses documents (liste écrite dans la page par tools/construire.py via data-coches)
  var coches = (document.getElementById("exemple") || {}).getAttribute ? (document.getElementById("exemple").getAttribute("data-coches") || "").split(",") : [];

  function lire() {
    var x = { docs: [], tousDocs: tous };
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name === "doc") { if (el.checked) x.docs.push(el.value); }
      else if (el.name) x[el.name] = el.value;
    });
    return x;
  }
  function ecrire(x) {
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name === "doc") el.checked = (x.docs || []).indexOf(el.value) >= 0;
      else if (el.name && x[el.name] !== undefined) el.value = x[el.name];
    });
  }
  function garder() {
    var x = lire(); delete x.tousDocs;
    try { localStorage.setItem(CLE, JSON.stringify(x)); } catch (e) { /* mémoire pleine ou fermée : rien de grave */ }
  }
  function feuille(x) {
    var li = document.querySelectorAll(".feuille-liste li[data-doc]");
    for (var i = 0; i < li.length; i++) li[i].classList.toggle("fait", (x.docs || []).indexOf(li[i].getAttribute("data-doc")) >= 0);
  }
  function montrer() {
    var x = lire(), pb = verifier(x);
    sortie.className = "controle-resultat " + (pb.length ? "ko" : "ok");
    sortie.textContent = "";
    var h = document.createElement("h3");
    h.textContent = pb.length ? pb.length + " point" + (pb.length > 1 ? "s" : "") + " à corriger avant le dépôt" : "Feu vert : votre dossier est complet.";
    sortie.appendChild(h);
    if (pb.length) {
      var ul = document.createElement("ul");
      pb.forEach(function (t) { var li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
      sortie.appendChild(ul);
    }
    feuille(x);
    garder();
    if (window.compter) window.compter("clic/gratuit-controle", "Contrôle du dossier (exemple)");
  }
  function exemple() {
    var x = { docs: coches.filter(Boolean) };
    for (var k in depart) if (k !== "doc") x[k] = depart[k];
    ecrire(x);
  }
  var garde = null;
  try { garde = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { garde = null; }
  if (garde && typeof garde === "object") ecrire(garde); else exemple();
  feuille(lire());
  // l'exemple montre tout de suite son contrôle rempli (avec un point à corriger)
  var x0 = lire(), pb0 = verifier(x0);
  sortie.className = "controle-resultat " + (pb0.length ? "ko" : "ok");
  sortie.innerHTML = "";
  var h0 = document.createElement("h3");
  h0.textContent = pb0.length ? "Contrôle de l'exemple : " + pb0.length + " point" + (pb0.length > 1 ? "s" : "") + " à corriger" : "Feu vert : dossier complet.";
  sortie.appendChild(h0);
  var ul0 = document.createElement("ul");
  pb0.forEach(function (t) { var li = document.createElement("li"); li.textContent = t; ul0.appendChild(li); });
  if (pb0.length) sortie.appendChild(ul0);

  form.addEventListener("submit", function (e) { e.preventDefault(); montrer(); });
  form.addEventListener("change", function () { feuille(lire()); garder(); });
  document.getElementById("controle-reset").addEventListener("click", function () {
    try { localStorage.removeItem(CLE); } catch (e) {}
    exemple(); montrer();
  });
  var imp = document.getElementById("imprimer");
  if (imp) imp.addEventListener("click", function () {
    if (window.compter) window.compter("clic/gratuit-imprimer", "Feuille à imprimer (exemple)");
    window.print();
  });
})();
