/* Visa Tunisie — filtres de la liste des pays (accueil), sans rechargement (VISA.MONDE, 15/12/2026).
   Même solution que les annuaires (08/12/2026) : barre titrée en haut [Rechercher] [Continent] [Type de visa] + affichage ;
   adresse partageable (?q=…&continent=…&type=…&ordre=az) ; sans JavaScript, les groupes par continent restent utilisables. */
(function () {
  var form = document.getElementById("filtres");
  if (!form) return;
  var groupes = document.getElementById("groupes"), az = document.getElementById("liste-az"), res = document.getElementById("filtres-resultat");
  var champs = { q: form.elements.q, continent: form.elements.continent, type: form.elements.type, ordre: form.elements.ordre };
  var boutons = [].slice.call(groupes.querySelectorAll(".pays-btn"));
  function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").trim(); }
  function garde(b, f) {
    if (f.continent && b.getAttribute("data-continent") !== f.continent) return false;
    if (f.type) {
      var t = b.getAttribute("data-type");
      if (f.type.indexOf("avant-") === 0) { if (t !== "avant" || b.getAttribute("data-centre") !== f.type.slice(6)) return false; }
      else if (t !== f.type) return false;
    }
    if (f.q && norm(b.getAttribute("data-nom")).indexOf(f.q) < 0) return false;
    return true;
  }
  function lire() {
    return { q: norm(champs.q.value), continent: champs.continent.value, type: champs.type.value, ordre: champs.ordre.value };
  }
  function appliquer(majAdresse) {
    var f = lire(), actif = !!(f.q || f.continent || f.type), vus = [];
    boutons.forEach(function (b) { var ok = garde(b, f); b.hidden = !ok; if (ok) vus.push(b); });
    [].forEach.call(groupes.querySelectorAll("details.groupe"), function (g) {
      var n = g.querySelectorAll(".pays-btn:not([hidden])").length;
      g.hidden = n === 0;
      if (actif && n) g.open = true;
    });
    if (f.ordre === "az") {
      az.textContent = "";
      vus.slice().sort(function (a, b) { return a.getAttribute("data-nom").localeCompare(b.getAttribute("data-nom"), "fr"); })
        .forEach(function (b) { var c = b.cloneNode(true); c.hidden = false; az.appendChild(c); });
      az.hidden = false; groupes.hidden = true;
    } else { az.hidden = true; groupes.hidden = false; }
    res.textContent = actif ? (vus.length ? vus.length + (vus.length > 1 ? " pays trouvés" : " pays trouvé") : "Aucun pays : changez un filtre.") : "";
    if (majAdresse && window.history && history.replaceState) {
      var p = new URLSearchParams();
      if (champs.q.value.trim()) p.set("q", champs.q.value.trim());
      ["continent", "type", "ordre"].forEach(function (k) { if (champs[k].value) p.set(k, champs[k].value); });
      var s = p.toString();
      history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + (location.hash || ""));
    }
  }
  var dep = new URLSearchParams(location.search);
  ["q", "continent", "type", "ordre"].forEach(function (k) {
    var v = dep.get(k);
    if (!v) return;
    if (k === "q") champs.q.value = v.slice(0, 40);
    else if ([].some.call(champs[k].options, function (o) { return o.value === v; })) champs[k].value = v;
  });
  form.addEventListener("input", function () { appliquer(true); });
  form.addEventListener("change", function () { appliquer(true); });
  form.addEventListener("submit", function (e) { e.preventDefault(); appliquer(true); });
  window.VisaFiltres = { appliquer: appliquer };
  appliquer(false);
  // § 97 (20/12/2026) : défiler seulement pour un VRAI filtre (?fbclid=, ?utm_… venus de Facebook gardaient le visiteur sous le titre)
  if (["q", "continent", "type", "ordre"].some(function (k) { return dep.get(k); }) && location.hash !== "#pays") { var s = document.getElementById("pays"); if (s && s.scrollIntoView) s.scrollIntoView(); }
})();
