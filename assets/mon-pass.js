/* Page « Mon Pass » (pass/mon-pass/, noindex) : le Pass Visa ouvert sur cet appareil.
   - code payé gardé (« visa-pass », assets/pass-acces.js) : la fiche CHIFFRÉE donne le NOM fixé à l'achat, le pays, la situation, la formule
     et la fin -> Pass complet à ce nom (protections 1 à 3 : nom fixé, nom sur chaque page et chaque feuille, 1 dossier par Pass) ;
   - sinon, ouverture de 24 h dès « J'ai payé » (§ 87.2, mémoire « pass-provisoire » du module commun) : guide + contrôle, SANS feuille
     (seules les feuilles nominatives s'impriment, après la vérification du paiement) ;
   - feuilles imprimées comptées sur l'appareil (protection 5 : 5 pour le Pass Visa, 60 pour le Pass Agence ; limite honnête : vider la
     mémoire du navigateur la remet à zéro) ;
   - Pass Agence : tous les pays, une feuille par client au nom du client (« Pass Agence de … » en pied de chaque feuille).
   - protections 4 et 6 (VISA.COMPTEUR, 15/12/2026) : avant d'ouvrir (code payé OU 24 h), VisaPass.compteur() demande au compteur
     en ligne si cet appareil a sa place (2 appareils par Pass Visa, 5 par Pass Agence ; code bloqué 7 jours si trop d'appareils
     différents en 24 h). Compteur en panne ou muet 5 s = le Pass s'ouvre quand même.
   - VISA.ALERTE (15/12/2026) : encart « Nouveautés de votre pays » = changements VALIDÉS du journal (C.nouveautes) pour ce pays depuis
     l'achat ; en haut du Pass si le dernier a moins de 30 jours, sinon en bas (avant la feuille). Le titulaire est aussi prévenu par e-mail.
   Le guide de chaque pays vient de assets/pass-contenu.json (même source que les pages gratuites). Tout est écrit avec textContent.
   Le dossier (dates, documents) n'est jamais envoyé ; jamais de numéro de passeport. */
(function () {
  "use strict";
  var VP = window.VisaPass, $ = function (id) { return document.getElementById(id); };
  if (!VP || !$("mon-pass")) return;
  var C = null, F = null, confirme = false, paysCourant = "", CLE_CTRL = "visa-controle-pass", CLE_IMP = "visa-impressions";

  function el(tag, cls, texte) { var x = document.createElement(tag); if (cls) x.className = cls; if (texte != null) x.textContent = texte; return x; }
  function vider(x) { while (x && x.firstChild) x.removeChild(x.firstChild); return x; }
  function dateFr(iso) { return /^\d{4}-\d{2}-\d{2}/.test(iso || "") ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : ""; }
  function heure(ms) { var d = new Date(ms); return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + " à " + d.getHours() + " h " + ("0" + d.getMinutes()).slice(-2); }
  function lireJson(k) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function ecrireJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* navigation privée */ } }
  function compter(n, t) { if (window.compter) window.compter(n, t); }
  function pays(id) { for (var i = 0; i < C.pays.length; i++) if (C.pays[i].id === id) return C.pays[i]; return C.pays[0]; }
  function agence() { return F && F.formule === "Pass Agence"; }
  function nomFeuille() { return agence() ? ($("mp-client").value || "").trim() : F.nom; }

  function statut(t, cls) { var s = $("code-status"); s.className = cls || ""; s.textContent = t; }
  var MESSAGES = {
    format: "Code au mauvais format : VISA- puis 6 lettres ou chiffres (ex. VISA-ABC234).",
    inconnu: "Ce code n'est pas encore activé. Après votre paiement, il marche dans les 10 minutes qui suivent la confirmation.",
    expire: "Ce Pass est terminé.",
    reseau: "Vérification impossible pour le moment (connexion) : réessayez dans un instant.",
    bloque: "Ce Pass est bloqué pour 7 jours : il a été ouvert depuis trop d'appareils différents en peu de temps. Si c'est une erreur, écrivez-nous sur WhatsApp au 24 321 390."
  };
  function refuse(r) {
    return "Ce Pass est déjà utilisé sur " + (r.limite || 2) + " appareils (la limite de ce Pass). Ouvrez-le sur l'un de ces appareils ; si vous avez changé d'appareil, écrivez-nous sur WhatsApp au 24 321 390.";
  }
  // Protections 4 et 6 : ouvre seulement si le compteur ne refuse pas (panne = ouvert quand même)
  function siAppareilAdmis(id, formule, ouvrirPass) {
    VP.compteur(id, formule).then(function (r) {
      if (r.etat === "refuse" || r.etat === "bloque") {
        $("mp-ouvert").hidden = true; $("mp-ferme").hidden = false;
        statut(r.etat === "bloque" ? MESSAGES.bloque : refuse(r), "err");
        compter("pass-appareil-" + r.etat, r.etat === "bloque" ? "Pass bloqué (trop d'appareils)" : "Pass refusé (appareil en trop)");
        return;
      }
      ouvrirPass();
    });
  }

  function nouveautes(p) {
    var s = $("mp-nouveautes");
    if (!s || !F) return;
    var debut = F.debut || (F.finMs ? new Date(F.finMs - 864e5).toISOString().slice(0, 10) : "");
    var liste = (C.nouveautes || []).filter(function (n) { return n.pays === p.id && n.date >= debut; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    $("mp-nouv-titre-texte").textContent = agence() ? "Nouveautés : " + p.nom : "Nouveautés de votre pays";
    var ul = vider($("mp-nouv-liste"));
    liste.forEach(function (n) { var li = el("li"); li.appendChild(el("b", "", dateFr(n.date) + " : ")); li.appendChild(document.createTextNode(n.texte)); ul.appendChild(li); });
    ul.hidden = !liste.length;
    $("mp-nouv-note").textContent = liste.length ? "Votre liste ci-dessous est déjà à jour."
      : p.nom + " : aucun changement des pages officielles depuis " + (debut ? "votre achat (" + dateFr(debut) + ")" : "votre achat")
        + ". Si une page change, ce Pass est mis à jour et vous êtes prévenu par e-mail.";
    var recent = liste.length && (Date.now() - Date.parse(liste[0].date + "T00:00:00Z")) < 30 * 864e5;
    var parent = $("mp-ouvert"), avant = recent ? $("mp-agence").nextSibling : $("feuille");
    if (avant && avant !== s) parent.insertBefore(s, avant);
    s.className = "carte nouveautes" + (recent ? " recente" : "");
    s.hidden = false;
  }

  function rendre(pid) {
    var p = pays(pid); paysCourant = p.id;
    nouveautes(p);
    var ul = vider($("mp-ecrans"));
    p.ecrans.forEach(function (x, i) {
      var li = el("li", "ecran-ligne");
      li.appendChild(el("b", "", "Étape " + (i + 1) + " : ")); li.appendChild(document.createTextNode(x.texte));
      if (x.detail) li.appendChild(el("span", "note", " " + x.detail));
      if (x.lien) { var a = el("a", "btn second", x.bouton || "Ouvrir la page officielle"); a.href = x.lien; a.rel = "noopener"; a.target = "_blank"; li.appendChild(el("br")); li.appendChild(a); }
      ul.appendChild(li);
    });
    $("mp-rdv").textContent = p.rendez_vous.texte + (p.rendez_vous.doute ? " (à confirmer sur le site officiel)" : "");
    var dp = vider($("mp-depots"));
    p.depots.forEach(function (d) { dp.appendChild(el("li", "", (d.ville ? d.ville + " : " : "") + (d.adresse || "adresse à vérifier sur le site officiel") + (d.doute ? " (à confirmer)" : ""))); });
    var docs = vider($("mp-docs")), garde = lireJson(CLE_CTRL)[p.id] || {};
    p.documents.forEach(function (d) {
      var l = el("label", "case-doc"), c = el("input"); c.type = "checkbox"; c.name = "doc"; c.value = d.id; c.checked = (garde.docs || []).indexOf(d.id) >= 0;
      l.appendChild(c); l.appendChild(el("span", "", " " + d.texte)); docs.appendChild(l);
      // 15/12/2026 (LIENS.SITES) : modèle gratuit de documents.clicvia.com sous le document concerné ; clic compté par page.js (data-clic)
      (d.modeles || []).forEach(function (m) {
        var pm = el("p", "petit modele-doc", "Modèle gratuit : "), a = el("a", "", m.nom);
        a.href = m.url; a.rel = "noopener"; a.target = "_blank"; a.setAttribute("data-clic", "lien-site-documents-" + m.slug);
        pm.appendChild(a); docs.appendChild(pm);
      });
    });
    $("mp-docs-note").textContent = p.documents_note || "";
    var f = $("mp-controle");
    ["depart", "retour", "depot", "pass_debut", "pass_fin", "assurance"].forEach(function (k) { if (garde[k] !== undefined && f.elements[k]) f.elements[k].value = garde[k]; });
    var sch = document.querySelectorAll("#mp-controle .schengen");
    for (var i = 0; i < sch.length; i++) sch[i].hidden = !p.schengen;
    var tb = vider($("mp-cout"));
    p.frais.forEach(function (x) {
      var tr = el("tr"); tr.appendChild(el("td", "", x.quoi)); tr.appendChild(el("td", "", x.texte + (x.doute && !/vérifier/.test(x.texte) ? " (à confirmer sur le site officiel)" : "")));
      tb.appendChild(tr);
    });
    $("mp-resultat").textContent = ""; $("mp-resultat").className = "controle-resultat";
    feuille();
  }

  function feuille() {
    var p = pays(paysCourant), nom = confirme ? nomFeuille() : "";
    var ol = vider($("mp-feuille-liste")), x = lireControle();
    p.documents.forEach(function (d) { var li = el("li", (x.docs || []).indexOf(d.id) >= 0 ? "fait" : ""); li.appendChild(el("span", "carre")); li.lastChild.setAttribute("aria-hidden", "true"); li.appendChild(document.createTextNode(d.texte)); ol.appendChild(li); });
    $("mp-feuille-nom").textContent = (nom || "Nom du demandeur") + " — visa " + p.nom + " — à présenter dans cet ordre";
    var pied = "Vérifié le " + dateFr(p.verifie_le) + " · visa.clicvia.com · usage personnel" + (confirme ? " · " + F.code : "");
    if (agence()) pied += " · Pass Agence de " + F.nom;
    $("mp-feuille-pied").textContent = pied;
    $("mp-entete").textContent = (agence() ? "Client : " + (nom || "…") + " · Pass Agence de " + F.nom : "Pass de " + (nom || "…")) + " · visa.clicvia.com · usage personnel";
    var lim = C.impressions[F.formule] || 5, n = (lireJson(CLE_IMP)[F.code] || 0);
    $("mp-impressions").textContent = confirme ? "Feuilles imprimées : " + n + " sur " + lim + "." : "La feuille à votre nom s'imprime dès que votre paiement est vérifié.";
  }

  function lireControle() {
    var f = $("mp-controle"), x = { docs: [] };
    Array.prototype.forEach.call(f.elements, function (e) { if (e.name === "doc") { if (e.checked) x.docs.push(e.value); } else if (e.name) x[e.name] = e.value; });
    return x;
  }
  function garderControle() { var t = lireJson(CLE_CTRL); t[paysCourant] = lireControle(); ecrireJson(CLE_CTRL, t); }

  function ouvrir(fiche, ok) {
    F = fiche; confirme = ok;
    $("mp-ferme").hidden = true; $("mp-ouvert").hidden = false;
    var p = pays(F.pays), sit = C.situations[F.situation] || "";
    $("mp-titulaire").textContent = agence() ? (ok ? "Pass Agence de " + F.nom : "Pass Agence provisoire (code " + F.code + ")") + " — tous les pays du site"
      : (ok ? "Pass de " + F.nom : "Pass provisoire (code " + F.code + ")") + " — " + p.nom + (sit ? " — " + sit : "");
    $("mp-etat").textContent = ok ? "Valable jusqu'au " + dateFr(F.fin) + "." : "Ouvert jusqu'au " + heure(F.finMs) + ", le temps de vérifier votre paiement. Sans paiement reçu, il se ferme ensuite tout seul.";
    $("mp-etat").className = "etat " + (ok ? "etat-ok" : "etat-verif");
    $("mp-agence").hidden = !agence();
    if (agence()) {
      var s = vider($("mp-pays"));
      C.pays.forEach(function (x) { var o = el("option", "", x.nom); o.value = x.id; s.appendChild(o); });
    }
    rendre(agence() ? C.pays[0].id : F.pays);
    compter(ok ? "pass-page-ouverte" : "pass-page-provisoire", "Mon Pass ouvert");
  }

  function demarrer() {
    var code = VP.garde();
    var suite = function () {
      var p = VP.provisoire();
      if (!p) return;
      VP.deriver(p.code).then(function (d) { return d.id; }, function () { return ""; }).then(function (id) {
        siAppareilAdmis(id, p.formule, function () {
          ouvrir({ code: p.code, nom: "", pays: p.pays || C.pays[0].id, situation: p.situation, formule: p.formule, finMs: p.fin }, false);
        });
      });
    };
    if (!code) { suite(); return; }
    VP.charger(code).then(function (r) {
      if (r.etat === "ok") { siAppareilAdmis(r.id, r.fiche.formule, function () { ouvrir(r.fiche, true); }); return; }
      if (r.etat === "reseau") statut(MESSAGES.reseau, "err");
      else { VP.oublier(); statut(MESSAGES[r.etat] || MESSAGES.inconnu, "err"); }
      suite();
    });
  }

  $("code-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("code-saisi").value;
    statut("Vérification de votre code…");
    VP.charger(code).then(function (r) {
      if (r.etat === "ok") siAppareilAdmis(r.id, r.fiche.formule, function () { VP.garder(code); statut(""); ouvrir(r.fiche, true); });
      else statut(MESSAGES[r.etat] || MESSAGES.inconnu, "err");
    });
  });
  $("mp-controle").addEventListener("submit", function (e) {
    e.preventDefault();
    var p = pays(paysCourant), x = lireControle();
    x.tousDocs = p.documents; x.schengen = p.schengen;
    var pb = window.VisaControle ? window.VisaControle.verifier(x) : [], r = vider($("mp-resultat"));
    r.className = "controle-resultat " + (pb.length ? "ko" : "ok");
    r.appendChild(el("h3", "", pb.length ? pb.length + " point" + (pb.length > 1 ? "s" : "") + " à corriger avant le dépôt" : "Feu vert : votre dossier est complet."));
    if (pb.length) { var ul = el("ul"); pb.forEach(function (t) { ul.appendChild(el("li", "", t)); }); r.appendChild(ul); }
    garderControle(); feuille();
    compter("clic/pass-controle", "Contrôle du dossier (Pass)");
  });
  $("mp-controle").addEventListener("change", function () { garderControle(); feuille(); });
  $("mp-pays").addEventListener("change", function () { rendre($("mp-pays").value); });
  $("mp-client").addEventListener("input", feuille);
  $("mp-imprimer").addEventListener("click", function () {
    var m = $("mp-impressions");
    if (!confirme) { m.textContent = "La feuille à votre nom s'imprime dès que votre paiement est vérifié."; return; }
    if (agence() && !nomFeuille()) { m.textContent = "Écrivez d'abord le nom du client (il est imprimé sur sa feuille)."; $("mp-client").focus(); return; }
    var t = lireJson(CLE_IMP), lim = C.impressions[F.formule] || 5, n = t[F.code] || 0;
    if (n >= lim) { m.textContent = "Limite atteinte : " + lim + " feuilles imprimées pour ce Pass. Écrivez-nous sur WhatsApp au 24 321 390 si besoin."; return; }
    t[F.code] = n + 1; ecrireJson(CLE_IMP, t); feuille();
    compter("clic/pass-imprimer", "Feuille du Pass imprimée");
    window.print();
  });
  $("mp-fermer").addEventListener("click", function () { VP.oublier(); location.reload(); });

  fetch("/assets/pass-contenu.json", { cache: "no-cache" }).then(function (r) { return r.json(); })
    .then(function (c) { C = c; demarrer(); })
    .catch(function () { statut(MESSAGES.reseau, "err"); });
})();
