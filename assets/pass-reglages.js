/* Réglage du Pass de visa.clicvia.com pour le MODULE COMMUN (assets/pass-commun.js = copie exacte de projets-ahmed
   « outils communs/pass-commun/pass-commun.js » ; NE PAS la modifier ici, voir son LISEZMOI.md). Branché le 14/12/2026 (VISA.BRANCHER).
   Ici seulement ce qui est PROPRE à ce site : 2 formules (Pass Visa 29 DT / 6 mois, Pass Agence 149 DT / 1 mois), code VISA-XXXXXX,
   pays + situation (1 dossier par Pass ; jamais de numéro de passeport), ligne « pour_activer » du bouton « pass » du dépôt PRIVÉ
   visa-pass (Ahmed colle cette ligne : le robot active CE code et écrit la fiche chiffrée au NOM fixé à l'achat), vérification du code
   (assets/pass-acces.js), ouverture 24 h dès « J'ai payé » (§ 87.2). Chargé après pass-acces.js, pass.js et pass-commun.js. */
(function () {
  var PC = window.PassCommun, VP = window.VisaPass, VA = window.VisaAchat;
  if (!PC || !VP) return;
  function agence(c) { return c.formule === "Pass Agence"; }
  PC.brancher({
    site: "visa",                                   // clé du site dans email-clients/sites.json (e-mail automatique)
    type: "pass-code",                              // code tapé sur le site (« J'ai déjà un code »)
    langues: ["fr"],                                // une seule langue (décision d'Ahmed du 14/12/2026)
    nomSite: { fr: "Visa Tunisie" },
    emailAuto: true,
    ids: { form: "pass-form", statut: "pass-status", apres: "apres-pass", attente: "commande-attente", nouvelle: "nouvelle-commande" },
    code: { alphabet: VP.alphabet, longueur: 6, affiche: function (brut) { return "VISA-" + brut; } },
    formules: {
      "Pass Visa": { fr: "Pass Visa (29 DT, 6 mois)", prix: 29, wa: { fr: "Pass Visa (6 mois)" } },
      "Pass Agence": { fr: "Pass Agence (149 DT, 1 mois)", prix: 149, wa: { fr: "Pass Agence (1 mois)" } }
    },
    formuleDefaut: "Pass Visa",
    // § 87 : nom, téléphone, e-mail = les 3 premières cases ; le NOM est celui du DEMANDEUR (fixé à l'achat, imprimé sur chaque feuille)
    etapes: ["nom", "telephone", "email", "formule", function (c) {
      return agence(c) || c.extra.pays ? null : { fr: "Choisissez votre pays.", champ: "pays" };
    }, function (c) {
      return agence(c) || c.extra.situation ? null : { fr: "Choisissez votre situation.", champ: "situation" };
    }, "conditions"],
    textes: {
      conditions: { fr: "Cochez « J'accepte les conditions » (usage personnel, un seul demandeur)." },
      verification: { fr: "Vérification de votre code…" },
      attentePaiement: { fr: "En attente de votre paiement : dès qu'il est vérifié, votre code est activé et votre Pass s'ouvre ici." }
    },
    lire: function (c) {                            // 1 dossier par Pass : pays + situation (Pass Agence : tous les pays)
      c.extra.pays = agence(c) ? "tous" : c.val("pays");
      c.extra.situation = agence(c) ? "agence" : c.val("situation");
    },
    formspree: function (d, c) {
      d.set("email", c.email); d.set("pays", c.extra.pays); d.set("situation", c.extra.situation);
      d.set("_subject", c.formule + " — Visa Tunisie — code " + c.code);
    },
    // ligne prête à coller dans le bouton GitHub « pass » du dépôt privé visa-pass (case « ligne »)
    pourActiver: function (c) {
      return "action: paye ; site: visa ; code: " + c.code + " ; nom: " + c.nom.replace(/;/g, ",") + " ; telephone: " + c.tel + " ; email: " + c.email +
        " ; formule: " + c.formule + " ; pays: " + c.extra.pays + " ; situation: " + c.extra.situation;
    },
    email: function (c) { return { pays: c.extra.pays, situation: c.extra.situation }; },
    apresEnvoi: function (c) { VP.commande({ code: c.code, pays: c.extra.pays, situation: c.extra.situation, formule: c.formule }); },
    apresAuRetour: true,
    classesEtat: { attentePaiement: "attente", attenteImpossible: "err" },
    // même vérification que « J'ai déjà un code » (fichier d'accès chiffré pass/acces.json)
    essayerCode: function (code) {
      return (VA ? VA.essayer(code) : VP.charger(code)).then(function (r) { return { etat: r.etat === "format" ? "inconnu" : r.etat, fin: r.fin }; });
    },
    dejaActif: function (cmd, code) { return VP.garde() === VP.normaliser(code); },
    // § 87.2 : « J'ai payé » touché = Pass ouvert 24 h sur cet appareil (sans la feuille à imprimer, qui attend le nom confirmé)
    ouvrirProvisoire: function () { if (VA) VA.montrerPret("Votre Pass est ouvert pendant 24 heures, le temps de vérifier votre paiement."); },
    passOuvert: function (r) {
      if (VA && r && r.etat === "ok") VA.montrerPret("Paiement reçu : votre Pass est activé, à votre nom.");
    },
    nouvelle: function (p) { try { p.form.reset(); p.form.scrollIntoView({ block: "start" }); } catch (x) {} }
  });
})();
