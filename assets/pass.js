/* Page du Pass : prix visible + « Acheter » + « J'ai une question » (décision d'Ahmed du 14/12/2026), clics comptés (§ 87).
   Le paiement passera par le MODULE COMMUN outils communs/pass-commun/ (§ 70.8, réglage prêt : assets/pass-reglages.js, pas encore chargé).
   En attendant : « Acheter » compte la demande (seuil 5 personnes / 30 jours, sans rien de personnel) et ouvre le Pass d'exemple. */
(function () {
  "use strict";
  var choix = document.getElementById("pass-pays"), bientot = document.getElementById("achat-bientot");
  var demande = new URLSearchParams(location.search).get("pays");
  if (choix && demande && choix.querySelector('option[value="' + demande.replace(/[^a-z-]/g, "") + '"]')) choix.value = demande;
  var lien = document.querySelector("#pass-pays-lien a");
  function majLien() {                      // le choix du pays change le lien vers sa page gratuite
    if (!choix || !lien) return;
    var o = choix.options[choix.selectedIndex];
    lien.href = "/visa-" + choix.value + "/"; lien.textContent = "Visa " + o.textContent;
  }
  if (choix) { choix.addEventListener("change", majLien); majLien(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-acheter]");
    if (!b) return;
    var formule = b.getAttribute("data-acheter") === "agence" ? "agence" : "visa", pays = choix ? choix.value : "";
    if (window.compter) {
      window.compter("clic/pass-acheter-" + formule + (formule === "visa" && pays ? "-" + pays : ""), "Acheter : Pass " + formule + (pays ? " " + pays : ""));
      window.compter("demande/" + (formule === "agence" ? "agence" : pays || "inconnu"), "Demande de Pass");
    }
    if (bientot) {
      bientot.hidden = false;
      try { bientot.focus({ preventScroll: true }); bientot.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (x) {}
    }
  });
})();
