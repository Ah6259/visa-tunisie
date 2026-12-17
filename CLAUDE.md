# Visa Tunisie — visa.clicvia.com (dépôt Ah6259/visa-tunisie, public)

## EN TOUT PREMIER (règle commune 24/11/2026)
- La mémoire générale, les « update workflow » et le journal de TOUS les sites sont dans le dépôt PRIVÉ **`Ah6259/projets-ahmed`**
  (le dépôt général), PAS ici.
- **Au début de CHAQUE session, avant de répondre quoi que ce soit** : si `../projets-ahmed` n'existe pas, le brancher
  (`add_repo` Ah6259/projets-ahmed, puis `git clone --depth 30 https://github.com/Ah6259/projets-ahmed ../projets-ahmed`) ; sinon `git pull` ;
  puis `python3 "debut de session.py" visa` dans `../projets-ahmed` et en résumer le résultat à Ahmed.
- « Dernier workflow / dernière mise à jour » = regarder `git log` de projets-ahmed ET de ce dépôt (toutes branches), jamais un seul.

## Ce que fait le site (créé le 14/12/2026, VISA.CONSTR)
- Aide au visa DEPUIS LA TUNISIE : France, Italie, Allemagne, Espagne, Canada, États-Unis, Royaume-Uni ; pages TLScontact, VFS Global, BLS.
- Site NON OFFICIEL (mention en bas de chaque page ; bandeau du haut retiré le 14/12, demande d Ahmed). Une seule langue : français (décision d'Ahmed 14/12/2026).
- Pass d'exemple complet ouvert à tous (`/pass/exemple/`, « Mohamed Exemple ») ; contrôle du dossier dans le navigateur
  (localStorage seulement, JAMAIS de numéro de passeport).

## Règles propres à ce site
- Données : `donnees/pays/<pays>.json` = source UNIQUE (pages, questions, Pass, Telegram). Statut de chaque chiffre :
  `sur` (badge vérifié), `confirmer` (montré avec « à confirmer sur le site officiel »), `verifier` (jamais montré, lien officiel).
- Le robot `tools/veille.py` (veille.yml, chaque jour 5 h 17) ne lit QUE les pages officielles que robots.txt autorise.
  JAMAIS VFS, TLScontact, france-visas, bmeia, ni aucun système de rendez-vous ; jamais contourner Cloudflare/captcha (liste INTERDITS).
- Page changée = pays « en cours de vérification » ; la Veille IA (tâche Claude) relit, corrige le JSON puis
  `python tools/veille.py --valider <pays> "<ce qui a changé>"`, `python tools/construire.py`, tests, envoi.
- Preuves des conditions d'utilisation : `projets-ahmed/visa Tunisie/preuves conditions d'utilisation/<date>/`.
- Achat des Pass (29 DT / 149 DT) : BRANCHÉ le 14/12/2026 sur le module commun (`assets/pass-commun.js`, copie : JAMAIS modifiée ici ;
  réglage `assets/pass-reglages.js`). Code `VISA-XXXXXX` ; bouton « paye » du dépôt PRIVÉ `Ah6259/visa-pass` -> `pass/acces.json`
  (fiche chiffrée PBKDF2 + AES-GCM : nom fixé, pays, situation, formule, fin ; `assets/pass-acces.js`, vecteur commun avec ses tests).
  Pass ouvert : `pass/mon-pass/` (noindex, `assets/mon-pass.js`, guide `assets/pass-contenu.json` construit depuis les fiches) ;
  24 h dès « J'ai payé » sans feuille ; feuilles comptées (5 / 60) sur l'appareil.
- Protections 4 et 6 (VISA.COMPTEUR, 15/12/2026) : Worker Cloudflare GRATUIT `pass-compteur` (https://pass-compteur.clicvia.com,
  code dans projets-ahmed `outils communs/pass-compteur/`, KV `pass-compteur`). Mon Pass (code payé ET 24 h) envoie l'identifiant haché
  du code + un numéro d'appareil au hasard (`visa-appareil`) : 2 appareils par Pass Visa, 5 par Pass Agence ; 3 (Agence 5) appareils
  refusés en 24 h = code bloqué 7 jours tout seul ; appareil absent 30 jours = place libérée. Compteur en panne = Pass ouvert quand même.
  CSP : `https://pass-compteur.clicvia.com` dans connect-src (testé). Débloquer avant 7 jours = effacer la fiche du code dans le KV.
- Robot Telegram : `telegram/` (Worker Cloudflare), pas encore déployé (bot à créer par Ahmed chez BotFather).

## Construire et tester
- `python tools/construire.py` (puis `--verifier`), `node tools/test_site.mjs` (après `npm install --no-save --no-package-lock jsdom@30` ; il compare aussi le module avec projets-ahmed et l'e-mail avec le vrai `verifier()` s'il est à côté),
  `python tools/test_veille.py`, `node telegram/test_worker.mjs`.
- Avant « en ligne » : `python "outils visibilite/controle_complet.py" visa` (dans projets-ahmed) -> ANOMALIES 0.

## Liens vers documents.clicvia.com (15/12/2026, LIENS.SITES)
- Fiche pays : `"modeles": [{"slug", "doc": n° du document (1 = premier)}]` ; noms dans `MODELES` de construire.py ; pages FR seulement (`/fr/<slug>/`).
- Page pays : une petite ligne « Modèles gratuits à remplir » sous les 3 documents gratuits (jamais la liste du Pass) ; Pass (mon-pass.js) et Pass d'exemple
  (`modele` dans site.json) : « Modèle gratuit : … » sous le document concerné. Clics comptés `clic/lien-site-documents-<slug>`. Test dans test_site.mjs.
- Choix (fiches officielles lues le 15/12) : prise en charge = France, Italie (mineurs/étudiants : ressources des parents), États-Unis, Royaume-Uni ;
  autorisation de voyage d'un mineur = Italie, Allemagne (signée par les deux parents, légalisée) ; attestation de travail = tous ; demande de congé = France.

## Tous les pays, régimes, cours DT, carte, filtres (15/12/2026, VISA.MONDE)
- Fiches légères : `donnees/pays/<id>.json` avec `"fiche": "legere"` (régime `sans_visa|evisa|arrivee|avant`, `regime_statut` `sur|confirmer`,
  `duree`, `demarche`, `centre` si avant, `frais` = `{quoi, montant (nombre ou null), monnaie ISO, statut, source}`, `liens`, `veille`, `continent`,
  `iso2`, `iso_num`). Les 7 fiches détaillées ont aussi `continent`, `regime`, `iso2`, `iso_num`. construire.py : `TOUS` = toutes,
  `PAYS` = les 7 détaillées (Pass, questions, reponses.json, Telegram, menu), `LEGERS` = page courte `page_legere` (pas de Pass).
- Frais : « ≈ N DT (cours BCT du JJ/MM/AAAA) » arrondi, depuis `donnees/cours.json` écrit par `tools/cours.py` (étape du robot `veille`) :
  BCT (cours moyens interbancaires) croisée avec la BCE (écart EUR/USD > 3 % refusé ; monnaies absentes de la BCT calculées par l'euro ;
  franc CFA = parité fixe). Prix `verifier` ou `null` = « Prix à vérifier sur le site officiel », jamais un chiffre.
- Accueil : `choix_pays()` = barre de filtres (solution des annuaires) + groupes par continent repliés ; `assets/filtres.js` (?q, ?continent,
  ?type, ?ordre=az ; type `avant-<centre>` = tlscontact, vfs, bls, almaviva, ambassade, autre).
- Carte : `/carte/` (`page_carte`, `assets/carte.js` zoom) ; fond `donnees/carte-monde.json` fait par `tools/carte_monde.mjs` (Natural Earth 1:110m).
- Drapeaux : flag-icons MIT ; fichier > 20 Ko remplacé par une version simple (Mexique, Équateur, Oman, voir LICENCE.txt).
- Tests : `controlerMonde()` / `scriptsMonde()` dans test_site.mjs (badge = régime, ≈ DT + date du cours, aucun prix `verifier`, filtres,
  carte -> bonne fiche, poids de l'accueil ≤ 300 Ko) ; `cours_dt()` dans test_veille.py.

## Alerte « page officielle changée » du Pass (15/12/2026, VISA.ALERTE partie 1 — EN SERVICE)
- Valider un changement : `python tools/veille.py --valider <pays> "<ce qui a changé>"` (texte COURT : il part tel quel dans l'e-mail aux clients) ;
  changement sans intérêt pour le client : `--sans-alerte`. La ligne du journal porte `alerte`, `id`, `ref` (pays du Pass seulement).
- Mon Pass : encart « Nouveautés de votre pays » (`pass-contenu.json` -> `nouveautes`, changements depuis l'achat ; en haut si < 30 jours).
- E-mail : robot `alerte-pass.yml` (à l'envoi de `donnees/journal.json`) + fin de `veille.yml` -> `POST https://api-email.clicvia.com/visa-nouveautes`
  (Worker de projets-ahmed `outils communs/email-clients/`, voir son LISEZMOI) ; liste privée des titulaires envoyée par le robot visa-pass (jeton GitHub OIDC).
  § 88 : jamais la nuit (22 h - 8 h Tunis) ; ce qui est validé la nuit part à 8 h 00 (cron 7 h UTC de alerte-pass.yml).
  Une fois par changement et par client ; jamais d'adresse e-mail dans ce dépôt (test `aucune_adresse_client()` de test_veille.py).
- Essai sans vrai client : `curl -X POST https://api-email.clicvia.com/visa-essai -d '{"ahmed":true}'` (faux clients vers delivered@resend.dev).
- **Design system commun clicvia-ds (§ 91, lot 3, 17/12/2026)** : `assets/clicvia-ds/` = copie du module de projets-ahmed (JAMAIS modifiée ici :
  `python "outils communs/design-system/synchroniser.py" --site visa`). tete() de construire.py : `<html class="ds">`, police Figtree hébergée
  (avant : police du système), module chargé juste avant style.css avec le même `?v=` (empreinte des deux fichiers), CSP `font-src 'self'`.
  Couleur du site = `--p` (bleu canard, clair en sombre) ; arrondis / ombres / polices = jetons `--ds-*` ; pied `.ds-pied` signé Clicvia (le filet
  marine du pied est gardé). Pas de sélecteur de langue : site en français seulement (décision du 14/12). Test « clicvia-ds (§ 91) » dans test_site.mjs.
