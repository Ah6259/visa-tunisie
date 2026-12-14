/* Page du Pass (pass/) : ce qui est PROPRE à ce site autour du module commun (assets/pass-commun.js + assets/pass-reglages.js, § 70.8, § 87).
   - pays demandé dans l'adresse (?pays=italie) choisi d'avance ; le choix du pays change le lien vers sa page gratuite ;
   - Pass Agence choisi : pays et situation cachés (tous les pays, une feuille par client) ;
   - clic sur une offre compté (clic/pass-acheter-…, demande/<pays> : seuil de demande du tableau de bord, rien de personnel) ;
   - « J'ai déjà un code » : vérifié par assets/pass-acces.js (fichier d'accès chiffré), puis « Ouvrir mon Pass ».
   Fonctions données au réglage : window.VisaAchat (essayer, montrerPret). Aucun texte commun du parcours ici (ils sont dans le module). */
(function () {
  "use strict";
  var choix = document.getElementById("pass-pays");
  var demande = new URLSearchParams(location.search).get("pays");
  if (choix && demande && choix.querySelector('option[value="' + demande.replace(/[^a-z-]/g, "") + '"]')) choix.value = demande;
  var lien = document.querySelector("#pass-pays-lien a");
  function majLien() {
    if (!choix || !lien) return;
    var o = choix.options[choix.selectedIndex];
    lien.href = "/visa-" + choix.value + "/"; lien.textContent = "Visa " + o.textContent;
  }
  if (choix) { choix.addEventListener("change", majLien); majLien(); }

  var form = document.getElementById("pass-form");
  function formule() { var r = form && form.querySelector('input[name="formule"]:checked'); return r ? r.value : "Pass Visa"; }
  function majFormule() {
    var agence = formule() === "Pass Agence", z = document.querySelectorAll(".pour-visa");
    for (var i = 0; i < z.length; i++) z[i].hidden = agence;
  }
  if (form) { form.addEventListener("change", majFormule); majFormule(); }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-choisir-formule]");
    if (!b) return;
    var agence = b.getAttribute("data-choisir-formule") === "Pass Agence", pays = choix ? choix.value : "";
    if (window.compter) {
      window.compter("clic/pass-acheter-" + (agence ? "agence" : "visa" + (pays ? "-" + pays : "")), "Choisir : " + (agence ? "Pass Agence" : "Pass Visa " + pays));
      window.compter("demande/" + (agence ? "agence" : pays || "inconnu"), "Demande de Pass");
    }
    setTimeout(majFormule, 0);
  });

  // « Ouvrir mon Pass » (code activé ou Pass ouvert 24 h)
  function montrerPret(texte) {
    var p = document.getElementById("pass-pret"), t = document.getElementById("pass-pret-texte");
    if (!p) return;
    if (t && texte) t.textContent = texte;
    p.hidden = false;
  }
  var MESSAGES = {
    format: "Code au mauvais format : VISA- puis 6 lettres ou chiffres (ex. VISA-ABC234).",
    inconnu: "Ce code n'est pas encore activé. Après votre paiement, il marche dans les 10 minutes qui suivent la confirmation.",
    expire: "Ce Pass est terminé.",
    reseau: "Vérification impossible pour le moment (connexion) : réessayez dans un instant."
  };
  // même vérification que le retour automatique du module (essayerCode du réglage)
  function essayer(code) {
    return window.VisaPass.charger(code).then(function (r) {
      if (r.etat === "ok") window.VisaPass.garder(code);
      return r;
    });
  }
  var cf = document.getElementById("code-form");
  if (cf) cf.addEventListener("submit", function (e) {
    e.preventDefault();
    var st = document.getElementById("code-status"), code = document.getElementById("code-saisi").value;
    st.className = ""; st.textContent = "Vérification de votre code…";
    essayer(code).then(function (r) {
      if (r.etat === "ok") {
        st.className = "ok"; st.textContent = "Code reconnu : Pass de " + r.fiche.nom + ".";
        if (window.compter) window.compter("pass-ouvert-code", "Code tapé : Pass ouvert");
        location.href = "/pass/mon-pass/";
      } else { st.className = "err"; st.textContent = MESSAGES[r.etat] || MESSAGES.inconnu; }
    });
  });
  // un Pass déjà gardé sur cet appareil : bouton « Ouvrir mon Pass » montré tout de suite
  if (window.VisaPass && (window.VisaPass.garde() || window.VisaPass.provisoire())) montrerPret("Un Pass est ouvert sur cet appareil.");
  window.VisaAchat = { essayer: essayer, montrerPret: montrerPret };
})();
