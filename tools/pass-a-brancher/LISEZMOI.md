# Pass de visa.clicvia.com : ce qu'il reste à brancher (préparé le 14/12/2026)

**Consigne d'Ahmed (14/12/2026)** : brancher DÈS que la § 87 du module commun est finie (VISA.BRANCHER dans la liste de travail).

Le module commun `outils communs/pass-commun/` était en cours de modification (§ 87) par une autre session : rien n'y a été touché.
Aujourd'hui, « Acheter » (pass/) compte la demande (`/visa-tunisie/clic/pass-acheter-…`, `/visa-tunisie/demande/<pays>`) et ouvre le Pass d'exemple.

Une fois la § 87 finie :
1. `outils communs/pass-commun/sites.json` : ajouter `visa` (depot Ah6259/visa-tunisie, dossier_pc `visa Tunisie/site`, copie, recette « robot » :
   `python tools/construire.py`, tests `node tools/test_site.mjs`), puis `python3 "outils communs/pass-commun/synchroniser.py" --site visa`.
2. Copier `pass-reglages.js` (ce dossier) dans `assets/`, mettre `formulaire.html` dans la page pass/ (construire.py), charger les 2 scripts,
   CSP : `connect-src` + `https://api-email.clicvia.com`.
3. `outils communs/email-clients/sites.json` : bloc `visa` (BRANCHER-UN-SITE.md), robot email-clients ; adresse visa@clicvia.com (§ 86).
4. Dépôt PRIVÉ `visa-pass` (codes payés, bouton « paye ») + fichier d'accès chiffré (modèle Immobilier § 75.10) ; contenu du Pass (liste,
   écrans, contrôle, feuille au nom du client) chiffré avec la clé du code ; les 7 protections (nom fixé, 2 appareils, impressions limitées…).
5. Tableau de bord : site `visa` dans SITES de `tableau de bord/collecte.py` + seuil de demande 5 personnes / 30 jours (`demande/<pays>`).
