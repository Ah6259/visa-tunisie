/* RÉGLAGE DU PASS de visa.clicvia.com pour le MODULE COMMUN outils communs/pass-commun/ (§ 70.8, § 87) — PRÊT, PAS ENCORE BRANCHÉ.
   À copier dans assets/pass-reglages.js QUAND la § 87 sera finie dans le module (autre session, 14/12/2026), avec la copie exacte
   du module (synchroniser.py après l'ajout du site dans sites.json). Voir LISEZMOI.md de ce dossier. */
PassCommun.brancher({
  site: "visa",                                   // clé de outils communs/email-clients/sites.json (à ajouter)
  type: "pass-code",                              // code tapé sur le site (comme Outils pratiques, Code de la route)
  langues: ["fr"],                                // français d'abord (décision d'Ahmed du 14/12/2026)
  nomSite: { fr: "Visa Tunisie" },
  emailAuto: true,                                // e-mail automatique de confirmation (api-email.clicvia.com) une fois le site branché
  code: { alphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", longueur: 6, affiche: function (b) { return "VISA-" + b; } },
  formules: {
    "Pass Visa": { prix: 29, wa: { fr: "Pass Visa 29 DT" } },       // 1 personne, 1 pays, 1 situation, 6 mois
    "Pass Agence": { prix: 149, wa: { fr: "Pass Agence 149 DT" } }  // plusieurs clients, 1 mois
  },
  formuleDefaut: "Pass Visa",
  // § 87 : nom, téléphone, e-mail = les 3 premières cases ; le NOM est celui du DEMANDEUR (fixé à l'achat, imprimé sur chaque feuille)
  etapes: ["nom", "telephone", "email", function (c) {
    return c.extra.pays || c.formule === "Pass Agence" ? null : { fr: "Choisissez votre pays." };
  }, "formule", "conditions"],
  textes: { conditions: { fr: "J'accepte les conditions : usage personnel, un seul demandeur (Pass Visa), 2 appareils au plus." } },
  lire: function (c) {                            // pays et situation (1 dossier par Pass) ; jamais de numéro de passeport
    c.extra.pays = c.val("pays"); c.extra.situation = c.val("situation");
  },
  formspree: function (d, c) { d.set("pays", c.extra.pays || ""); d.set("situation", c.extra.situation || ""); },
  email: function (c) { return { pays: c.extra.pays || "", situation: c.extra.situation || "" }; },
  // essayerCode / dejaActif / passOuvert : même vérification que « J'ai un code » (fichier d'accès chiffré du dépôt privé visa-pass,
  // modèle Immobilier § 75 10 : PBKDF2 150 000 tours + AES-256-GCM) — à écrire au branchement.
});
