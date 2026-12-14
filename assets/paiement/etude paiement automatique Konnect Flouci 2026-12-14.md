# Étude : paiement en ligne AUTOMATIQUE des Pass (Konnect, Flouci et autres) — 14/12/2026

Étude sans engagement. Aucun compte créé, rien payé, aucun formulaire rempli.
Règle de lecture : ce qui est écrit **sans mention** a été lu le 14/12/2026 sur une page officielle du fournisseur (lien donné).
**NON VÉRIFIÉ** = lu ailleurs (blog, article de presse) ou déduit : à confirmer avant de décider.

## 1. En deux phrases

- **Le problème** : aujourd'hui le client paie sur ton numéro personnel (D17, Flouci, izi, Wafacash), puis tu confirmes à la main.
  Pour que le Pass s'ouvre tout seul, il faut un **compte marchand** chez un « facilitateur de paiement » agréé par la BCT, qui
  prévient notre Worker par un **webhook** quand le paiement est fait.
- **Le blocage principal n'est pas technique, il est administratif** : Flouci exige noir sur blanc un **extrait RNE + la patente**
  (identifiant fiscal). Konnect parle de « freelances » et de « documents d'identification » sans dire lesquels. Un particulier sans
  aucun statut ne peut donc, a priori, ouvrir ni l'un ni l'autre. La porte la plus simple semble être le **statut d'auto-entrepreneur**.

## 2. Tableau comparatif

| | **Konnect** (konnect.network) | **Flouci** (flouci.com) | **ClicToPay** (Monétique Tunisie / SMT, par une banque) | **Paymee** | **GPG Checkout** | **Stripe** |
|---|---|---|---|---|---|---|
| Agrément | « facilitateur de paiement certifié par la Banque Centrale de Tunisie » (FAQ officielle) | Partenaire bancaire qui valide chaque dossier (doc officielle) | Système interbancaire tunisien | Fintech tunisienne (NON VÉRIFIÉ) | Ancienne passerelle (NON VÉRIFIÉ) | — |
| Qui peut ouvrir | « Freelances, PME, grandes entreprises et organisations » ; KYC (personne) ou KYB (entreprise) | « toutes les entreprises enregistrées » : **auto-entrepreneur**, entreprise individuelle, SUARL, SARL, SA | Commerçant avec une banque ; registre et matricule fiscal (NON VÉRIFIÉ) | NON VÉRIFIÉ | NON VÉRIFIÉ | **Tunisie absente** de la liste des pays (stripe.com/global) |
| Documents | « vos documents d'identification » (liste non publiée) | Extrait RNE PDF < 3 mois avec QR, **patente**, RIB tunisien (TN59…), CIN + vidéo selfie, lien de démo du site, **cachet**, contrat signé à la main (pages 9 et 11) | RNE, matricule fiscal, RIB, conditions de vente (NON VÉRIFIÉ, guide Kolonell) | — | — | — |
| Délai d'ouverture | « généralement actif en quelques minutes » (FAQ) ; KYC en plus (délai non écrit) | Non écrit : revue Flouci, puis décision de la banque partenaire, puis activation | 3 à 6 semaines (NON VÉRIFIÉ) | — | — | — |
| Carte tunisienne | Oui, **1,3 %** | Oui, **1,3 % HT** | Oui, 1,5 à 2,5 % (NON VÉRIFIÉ) | Oui (fiche Shopify) | Cartes SMT (NON VÉRIFIÉ) | — |
| e-dinar (La Poste) | Oui, **1,3 %** | Non écrit (NON VÉRIFIÉ) | Oui via La Poste (NON VÉRIFIÉ) | — | Oui (NON VÉRIFIÉ) | — |
| Wallet | Wallet Konnect (`wallet` dans l'API) | Wallet Flouci (1,3 % HT) + « mpayment » (paiement mobile interbancaire) | — | Compte Paymee (NON VÉRIFIÉ) | — | — |
| D17 | Non cité | Non cité (peut-être via « mpayment » : NON VÉRIFIÉ) | — | — | — | — |
| Carte étrangère | Oui, **2,9 %** | Oui, **3 % HT** (page tarifs) | Selon contrat, plus cher (NON VÉRIFIÉ) | Oui (fiche Shopify) | — | — |
| Frais fixes / mois | Aucun abonnement, aucun frais d'installation ; **2 DT par virement bancaire** | Offre API « Starter 0 / mois » ou « Plus 19,99 / mois » (différence non expliquée) ; frais de demande de versement (montant non écrit) | Frais d'adhésion selon la banque (NON VÉRIFIÉ) | — | — | — |
| Versement | Viré **automatiquement** sur ton compte bancaire ; délai affiché opération par opération dans le tableau de bord | **Manuel** : bouton « Demander un règlement », traité aux heures de bureau | J+1 à J+3 (NON VÉRIFIÉ) | — | — | — |
| Lien de paiement sans site | Oui (SMS, e-mail, WhatsApp) | Oui (via l'API) | — | Oui (NON VÉRIFIÉ) | — | — |
| API + webhook | Oui : `POST /payments/init-payment`, webhook **GET** `?payment_ref=…` **sans signature** → relire `GET /payments/:id` | Oui : `POST https://developers.flouci.com/api/v2/generate_payment`, webhook v2 **signé** (HMAC-SHA256, 5 nouvelles tentatives) + `verify_payment` | Oui (plugins), docs non lues | NON VÉRIFIÉ | — | — |
| Mode test | Oui : `https://dashboard.sandbox.konnect.network` | Oui : clé « TEST APP » + cartes de test, dès le dépôt du RNE | — | — | — | — |
| Montant minimum | Non écrit | 100 millimes | — | — | — | — |
| Remboursement | Non écrit | Oui, API « Refund Payment » | — | — | — | — |

Sources officielles lues : https://konnect.network/ (FAQ), https://konnect.network/pricing/, https://konnect.network/services/payment-gateway/,
https://docs.konnect.network/docs/fr/overview/getting-started et ses pages « initiate-payment », « webhook », « get-payment-details » ;
https://docs.flouci.com/getting-started/create-an-account.md, https://docs.flouci.com/api-reference/generate-transaction.md,
https://docs.flouci.com/api-reference/payment-webhooks.md, https://docs.flouci.com/api-reference/verify-transaction.md,
https://docs.flouci.com/essentials/testing.md, https://docs.flouci.com/dashboard/settlements.md, https://www.flouci.com/fr/pricing/virtual-offer ;
https://stripe.com/global. Non officiel (NON VÉRIFIÉ) : guide kolonell.com 2026 (ClicToPay, fourchettes), modules Drupal (GPG), fiche Shopify (Paymee).

Points flous à faire préciser par écrit avant de signer :
- Konnect affiche « 0,0 % » dans un encadré de sa page d'accueil mais 1,3 % / 2,9 % dans sa FAQ et sa page tarifs : **retenir 1,3 % / 2,9 %**.
  Konnect ne dit pas si ses taux sont HT ou TTC. « 2 DT par virement bancaire » : on ne sait pas si c'est le versement vers ton compte
  ou un client qui paie par virement (NON VÉRIFIÉ).
- Flouci : taux « HT » (TVA 19 % en plus, NON VÉRIFIÉ qu'elle s'applique à toi) ; frais de « demande de règlement » non chiffrés ;
  quelle offre API (Starter 0 ou Plus 19,99) est obligatoire pour un site.

## 3. Coût réel par Pass (calcul fait le 14/12/2026 sur les taux ci-dessus)

| Pass | Konnect carte TN / e-dinar (1,3 %) | Konnect carte étrangère (2,9 %) | Flouci carte TN / wallet (1,3 % HT ; 1,547 % si TVA 19 %) | Flouci carte étrangère (3 % HT ; 3,57 % si TVA) |
|---|---|---|---|---|
| **29 DT** | 0,377 DT → tu reçois **28,62 DT** | 0,841 DT → 28,16 DT | 0,377 à 0,449 DT → 28,55 à 28,62 DT | 0,870 à 1,035 DT → 27,96 à 28,13 DT |
| **149 DT** (Pass Agence, 1 mois) | 1,937 DT → **147,06 DT** | 4,321 DT → 144,68 DT | 1,937 à 2,305 DT → 146,70 à 147,06 DT | 4,470 à 5,319 DT → 143,68 à 144,53 DT |
| **9 DT** (plus petit Pass) | 0,117 DT | 0,261 DT | 0,117 à 0,139 DT | 0,270 à 0,321 DT |

À ajouter :
- Konnect : 2 DT par virement (si c'est le versement vers ta banque : 1 virement par mois = 2 DT, pas 2 DT par Pass ; NON VÉRIFIÉ).
- Flouci : 0 ou 19,99 par mois selon l'offre API exigée + frais de demande de règlement (montant inconnu).
- Avec 10 Pass de 29 DT par mois : Konnect ≈ 3,77 DT + 2 DT = **≈ 5,8 DT/mois** ; Flouci ≈ 3,8 à 4,5 DT (+ 19,99 DT si l'offre Plus est
  obligatoire). Konnect est moins cher dès qu'il y a un abonnement chez Flouci.
- Coût caché commun : le **statut** (auto-entrepreneur ou patente) et sa déclaration (voir § 6).

## 4. Ce qu'Ahmed devrait faire lui-même (gestes, dans l'ordre)

Étape 0 — décider du statut (sans lui, aucun compte marchand) :
1. Vérifier si l'activité « vente de services numériques en ligne » entre dans le **régime auto-entrepreneur** (créé par le décret-loi
   n° 2020-33 ; plafond 75 000 DT de chiffre d'affaires par an ; contribution d'environ 0,5 % du chiffre d'affaires + cotisation sociale ;
   inscription sur la plateforme électronique du ministère de l'Emploi, carte délivrée sous 15 jours). Sources de presse (businessnews.com.tn
   24/06/2026) : NON VÉRIFIÉ sur un texte officiel, et les « freelances des plateformes numériques » ne sont **pas encore** inclus.
   → Geste : demander au bureau de contrôle des impôts (ou à un comptable) : « Une vente de Pass numériques sur mes sites web entre-t-elle dans
   le régime auto-entrepreneur, sinon quelle patente ? ». Sinon : patente classique (régime forfaitaire) — NON VÉRIFIÉ, à demander au même endroit.
2. Point à vérifier avec Konnect : un compte « freelance » est-il possible avec la seule CIN ? Message à envoyer à contact@konnect.network
   (adresse lue sur leur site) :
   « Bonjour, je suis une personne physique en Tunisie. Je vends des abonnements numériques (9 à 149 DT) sur mes sites web. Puis-je ouvrir
   un compte marchand Konnect avec l'API et le webhook : (1) sans RNE ni patente, seulement avec ma CIN ? (2) en auto-entrepreneur ?
   Quels documents exactement ? Vos taux 1,3 % et 2,9 % sont-ils HT ou TTC ? Les 2 TND par virement : est-ce le versement vers mon compte
   bancaire ? Quel est le délai de versement ? Les remboursements sont-ils possibles ? Merci. »

Étape 1 — compte de TEST (gratuit, sans engagement, aucune somme réelle) :
- Konnect : ouvrir https://dashboard.sandbox.konnect.network , créer un compte de test, puis dans le tableau de bord copier la **clé API**
  (`x-api-key`) et l'**identifiant du wallet** (`receiverWalletId`) et les donner à Claude **par le secret du Worker** (jamais dans un fichier).
- Flouci (seulement si RNE + patente) : sur app.flouci.com → « Compte professionnel » → déposer l'extrait RNE → la clé « TEST APP »
  apparaît dans « Accepter en ligne » > « API ».

Étape 2 — compte RÉEL (après l'essai réussi de Claude en mode test) :
- Konnect : https://dashboard.konnect.network/auth/register → vérification d'identité (KYC) → RIB.
- Flouci : app.flouci.com → « Activer les paiements » → 9 étapes (8 pour une entreprise individuelle) : e-mail pro, tranche de chiffre
  d'affaires, description 100-500 caractères, IBAN TN59…, « Intégration site web » (adresse du site + lien de démo du parcours d'achat),
  patente, 2 contacts, vidéo selfie avec la CIN (≈ 2 min), puis imprimer le contrat, **signer et tamponner les pages 9 et 11 à la main**,
  tout scanner en un PDF, « Téléverser le contrat signé ».
- Après l'activation : copier la clé API RÉELLE dans le secret du Worker (Claude le fait avec toi), faire **un achat réel de 9 DT**
  avec ta propre carte (règle du petit essai d'abord, § 61.4), puis le rembourser ou le garder.

## 5. Branchement au Worker `api-email.clicvia.com` (proposé, rien n'est fait)

Aujourd'hui l'activation se fait par le bouton GitHub du dépôt privé de chaque site, qui reçoit le **code de commande** (champ `code`)
(`CONSIGNES.md` § 4). L'idée : le Worker appuie lui-même sur ce bouton quand le paiement est confirmé.

1. **Créer le paiement** — nouvelle route `POST /paiement/creer` (appelée par `pass-commun.js` après le formulaire) :
   reçoit `{site, formule, code}` ; le Worker lit le **prix dans SA propre table** (jamais le prix envoyé par le téléphone) ;
   appelle Konnect `POST …/payments/init-payment` avec `x-api-key` (secret), `receiverWalletId`, `token: "TND"`,
   `amount` en millimes (29 DT = 29000), `orderId: <site>:<code>`, `acceptedPaymentMethods: ["bank_card","e-DINAR","wallet"]`,
   `webhook: https://api-email.clicvia.com/paiement/konnect`, `lifespan` (ex. 60 min) ; garde `paymentRef` → code dans le carnet KV
   (déjà utilisé par le Worker) ; renvoie `payUrl` au site, qui y envoie le client.
   (L'adresse de base de l'API Konnect n'est pas écrite sur les pages lues : la prendre dans la doc « credentials » du tableau de bord.)
2. **Webhook** — route `GET /paiement/konnect?payment_ref=…` : le webhook Konnect **n'est pas signé** ; donc le Worker **relit** le
   paiement (`GET /payments/:id` avec la clé) et n'accepte que si `payment.status = "completed"`, une transaction `success`,
   `token = "TND"`, montant = prix de la table, `orderId` connu et pas déjà traité (KV : « déjà activé » = on ne refait rien).
   Selon la doc, avec un webhook « non silencieux » les liens de retour sont ignorés : le client arrive probablement sur cette adresse,
   donc la route **redirige ensuite le navigateur** vers la page du Pass (à vérifier en mode test).
3. **Ouverture du Pass** — le Worker appelle l'API GitHub « workflow_dispatch » du workflow d'activation du dépôt privé du site avec
   `code` (jeton GitHub à droits minimaux, en secret du Worker) ; Alertes Telegram : même chose. Puis e-mail au client (« Votre Pass est
   ouvert ») + copie à Ahmed. Le site, qui essaie déjà le code tout seul au retour (`pass-commande`), ouvre le Pass dès que l'empreinte est publiée.
4. **Flouci (variante)** : `POST https://developers.flouci.com/api/v2/generate_payment` (en-tête `Authorization: Bearer PUBLIC:PRIVE`,
   `amount` en millimes, `developer_tracking_id` = code, `accept_card: true`, `webhook` + `webhook_version: 2`) ; le webhook v2 est signé
   (`X-Flouci-Signature`, HMAC-SHA256 avec la clé privée, horodatage) → vérifier la signature (Web Crypto du Worker), puis quand même
   `GET …/api/v2/verify_payment/{payment_id}` (`status = "SUCCESS"`) avant d'ouvrir. Flouci renvoie jusqu'à 5 fois si le Worker ne répond pas 2xx.
5. **Garde-fous** : tests (paiement réussi, échoué, webhook en double, faux webhook, montant modifié, code inconnu) ; le paiement manuel
   actuel (D17 / WhatsApp) **reste** comme secours ; une ligne « paiement auto » dans `defauts a reparer.json` si un webhook échoue
   (le paiement encaissé mais Pass non ouvert = Ahmed prévenu par e-mail tout de suite).
6. Minutes GitHub : chaque activation lance un workflow privé (≈ 1 min) : sans souci à quelques dizaines de ventes par mois.

## 6. Fiscalité et change (pour un particulier)

- Vendre régulièrement des Pass = activité professionnelle : il faut un **statut** (auto-entrepreneur ou patente) et **déclarer** le
  chiffre d'affaires (l'auto-entrepreneur télédéclare chaque trimestre — NON VÉRIFIÉ, presse). Le compte marchand rend tout traçable :
  chaque encaissement arrive sur ton compte bancaire et la BCT a renforcé ses contrôles (circulaire n° 2026-10 du 25/09/2026, d'après
  businessnews.com.tn : NON VÉRIFIÉ sur le texte).
- Facture / reçu : Konnect annonce des « e-reçus » ; Flouci a une page « Invoices » dans son tableau de bord (contenu non lu). Facture
  conforme pour un auto-entrepreneur : NON VÉRIFIÉ, à demander au comptable.
- **Carte étrangère** : avec Konnect (et Flouci), le client étranger paie par Visa/Mastercard et **tu encaisses en dinars en Tunisie**
  (« vous encaissez en Tunisie », FAQ Konnect). Tu n'as pas de compte en devises à ouvrir ni de rapatriement à faire toi-même : c'est le
  facilitateur qui gère le change (NON VÉRIFIÉ en détail). Stripe et PayPal « marchand » ne sont pas une option légale simple en Tunisie
  (Stripe : pays absent ; encaisser en devises sur un compte étranger reste encadré par la réglementation des changes — NON VÉRIFIÉ).

## 7. Risques

- **Statut** : sans RNE/patente, Flouci est impossible ; Konnect incertain. Risque principal = démarches administratives et petite
  charge fiscale nouvelle.
- **Fournisseur** : petites fintechs ; un avis WordPress (janvier 2025) signale une version du module Konnect qui ne redirigeait pas
  (sans effet pour nous : on n'utilise pas WordPress, mais à surveiller). Changement de tarifs possible (taux « indicatifs »).
- **Technique** : webhook Konnect non signé → obligation de relire le paiement (prévu) ; webhook perdu → Pass non ouvert alors que le
  client a payé → bouton « J'ai payé » qui relit le paiement + e-mail à Ahmed.
- **Litiges / remboursements** : contestation de carte possible surtout pour les cartes étrangères ; Konnect n'écrit rien sur les
  remboursements (Flouci : API de remboursement).
- **Données** : nom, téléphone, e-mail envoyés au fournisseur (préciser dans la page Confidentialité).

## 8. Recommandation

1. **Konnect en premier choix** : moins cher (1,3 % sans abonnement, versement automatique), accepte carte TN, e-dinar, wallet et
   **carte étrangère** (2,9 %), lien de paiement + API + mode test public, et il cite les « freelances » : c'est la seule chance
   d'ouverture sans société. Coût : ≈ 0,38 DT sur un Pass de 29 DT, ≈ 1,94 DT sur 149 DT.
2. **Flouci en second** (si Konnect refuse ou s'il faut de toute façon un RNE) : API plus soignée (webhook signé, remboursements),
   mais RNE + patente + contrat signé et tamponné obligatoires, versement manuel, offre API peut-être payante (19,99/mois).
3. **ClicToPay, Paymee, GPG** : pas retenus (pas de tarifs publics lus, démarches bancaires plus longues, docs non trouvées).
   **Stripe : impossible** (Tunisie absente).
4. Ordre conseillé : (a) envoyer la question à Konnect (§ 4) et demander au contrôle fiscal pour l'auto-entrepreneur ;
   (b) en parallèle, compte **sandbox Konnect** → Claude branche le Worker en mode test sur UN site (Code de la route, Pass 9 DT) ;
   (c) compte réel + achat d'essai de 9 DT ; (d) les 8 sites via le module commun (`pass-commun.js` + Worker, § 77).
   Le paiement manuel actuel reste en secours tant que le paiement automatique n'a pas 30 jours sans incident.
