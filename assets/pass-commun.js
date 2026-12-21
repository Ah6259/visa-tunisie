/* Parcours d'achat COMMUN des Pass Clicvia (règle commune § 70, PASS.1 du 25/11/2026) — UN seul script pour tous les sites.
   ORIGINAL : projets-ahmed/outils communs/pass-commun/pass-commun.js. Dans un site, ce fichier est une COPIE (assets/pass-commun.js) :
   NE JAMAIS LA MODIFIER DANS LE SITE. On améliore ICI, puis `python3 synchroniser.py` recopie partout (voir LISEZMOI.md).

   Ce que fait le module (consignes : CONSIGNES.md du même dossier) :
   - vérifie le formulaire : nom, téléphone (8 chiffres en Tunisie, ou international), e-mail, formule, conditions, + les vérifications
     propres au site (crochets) dans l'ordre choisi par le site ; piège anti-robot `_gotcha` (rempli = rien n'est envoyé) ;
   - crée le code de commande (crypto.getRandomValues) dans l'alphabet et la longueur DU site (format des codes vendus inchangé) ;
   - l'envoie à Formspree (mwlpakqj) avec la ligne `pour_activer … ; code: <CODE>` ;
   - demande l'e-mail automatique (api-email.clicvia.com) UNE fois par commande, sans attendre (jamais bloquant) ;
   - affiche la page « Dernière étape » ([data-code], [data-formule], liens WhatsApp « J'ai payé … » avec prix + code + formule + nom, liens Telegram) ;
   - garde la commande dans le téléphone (localStorage « pass-commande » : code, formule, date [+ lien Telegram] ; JAMAIS nom,
     téléphone ni e-mail ; 60 jours) ; au retour : bandeau « commande en attente » ; sites à code tapé : le code est essayé tout seul
     (crochet `essayerCode` du site) ; bouton « Nouvelle commande ».
   ES5 simple, aucun script en ligne (CSP). Textes FR / AR / EN ici ; un site ne change un texte que par son réglage (`textes`).

   Utilisation dans une page : balise script de « …/assets/pass-commun.js?v=… », puis celle de « …/assets/pass-reglages.js?v=… »
   (jamais la balise fermante écrite ici : certains tests recopient ce fichier DANS la page), où pass-reglages.js appelle  PassCommun.brancher({ … réglage du site … })  (forme du réglage : LISEZMOI.md). */
(function () {
  "use strict";
  var VERSION = "2026-12-21a";
  // dossier des images du paiement (« …/assets/paiement/ »), lu sur la balise de ce module (bandeau « Comment ça se passe ? », 20/12/2026)
  var DOSSIER_PAIE = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/pass-commun\.js.*$/, "paiement/") : ""; })();
  var FORMSPREE = "https://formspree.io/f/mwlpakqj";
  var EMAIL_API = "https://api-email.clicvia.com/inscription";
  var WHATSAPP = "21624321390";
  var CLE = "pass-commande", JOURS = 60;
  var B32 = "0123456789abcdefghijklmnopqrstuv";
  var EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // Textes communs. Un site peut en remplacer un par `textes: { cle: { fr, ar, en } }` dans son réglage.
  var TEXTES = {
    nom: { fr: "Indiquez votre nom.", ar: "اكتب اسمك.", en: "Enter your name." },
    telephone: { fr: "Téléphone : 8 chiffres, par exemple 24 321 390.", ar: "الهاتف: ⁦8⁩ أرقام، مثال ⁦24 321 390⁩.",
                 en: "Phone: 8 digits, for example 24 321 390." },
    telephoneInternational: { fr: "Téléphone : 8 à 15 chiffres, avec l'indicatif (ex. +216 24 321 390).",
                              en: "Phone: 8 to 15 digits, with country code (e.g. +216 24 321 390).", ar: "الهاتف: من ⁦8⁩ إلى ⁦15⁩ رقمًا مع رمز البلد." },
    emailVide: { fr: "Indiquez votre e-mail : vous y recevez votre code et les étapes du paiement.", ar: "اكتب بريدك الإلكتروني: يصلك عليه رمزك وخطوات الدفع.",
                 en: "Enter your e-mail: you receive your code and the payment steps there." },
    emailVideSansAuto: { fr: "Indiquez votre e-mail.", ar: "اكتب بريدك الإلكتروني.", en: "Enter your e-mail." },
    emailInvalide: { fr: "Indiquez une adresse e-mail valide.", ar: "اكتب بريدًا إلكترونيًا صحيحًا.", en: "Enter a valid e-mail address." },
    formule: { fr: "Choisissez une formule.", ar: "اختر صيغة.", en: "Choose a plan." },
    conditions: { fr: "Cochez « J'accepte les conditions de l'abonnement ».", ar: "يجب الموافقة على شروط الاشتراك.", en: "Tick “I accept the subscription terms”." },
    envoi: { fr: "Envoi…", ar: "جارٍ الإرسال…", en: "Sending…" },
    merci: { fr: "Merci ! Votre inscription a bien été envoyée.", ar: "شكرًا! تم إرسال تسجيلك.", en: "Thank you! Your sign-up has been sent." },
    // échec de Formspree, sites à alertes Telegram : le robot crée l'inscription seul, on continue (echec: "continuer")
    echecContinuer: { fr: "Inscription non envoyée (connexion), mais votre code fonctionne : ouvrez Telegram ci-dessous.",
                      ar: "لم يُرسل التسجيل (الاتصال)، لكن رمزك يعمل: افتح تيليغرام أسفله.",
                      en: "Sign-up not sent (connection), but your code works: open Telegram below." },
    // échec de Formspree, sites à code tapé : on reste sur le formulaire, MÊME code au nouvel essai (echec: "reessayer")
    echecReessayer: { fr: "Échec de l'envoi — vérifiez votre connexion et réessayez, ou écrivez-nous sur WhatsApp au 24 321 390.",
                      ar: "تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة، أو راسلنا عبر واتساب على ⁦24321390⁩.",
                      en: "Sending failed — check your connection and try again, or write to us on WhatsApp at +216 24 321 390." },
    verification: { fr: "Vérification de votre commande…", ar: "جارٍ التثبت من طلبك…", en: "Checking your order…" },
    attentePaiement: { fr: "En attente de votre paiement : dès qu'il est vérifié, votre Pass s'ouvrira tout seul ici.",
                       ar: "في انتظار دفعتك: بعد التثبت منها تُفتح باقتك هنا وحدها.",
                       en: "Waiting for your payment: once it is checked, your Pass will open here by itself." },
    attenteImpossible: { fr: "En attente de votre paiement (vérification impossible pour le moment : revenez plus tard).",
                         ar: "في انتظار دفعتك (التثبت غير ممكن الآن: عد لاحقًا).",
                         en: "Waiting for your payment (cannot check for now: come back later)." },
    // compteur d'appareils (COMPTEUR.TOUS, 15/12/2026) : {n} = limite d'appareils de ce Pass
    appareilRefuse: { fr: "Ce Pass est déjà utilisé sur {n} appareils (sa limite). Ouvrez-le sur l'un de ces appareils ; si vous avez changé d'appareil, écrivez-nous sur WhatsApp au 24 321 390.",
                      ar: "هذه الباقة مستعملة على ⁦{n}⁩ أجهزة (حدّها الأقصى). افتحها على أحد هذه الأجهزة؛ وإن غيّرت جهازك راسلنا عبر واتساب على ⁦24321390⁩.",
                      en: "This Pass is already used on {n} devices (its limit). Open it on one of them; if you changed device, write to us on WhatsApp at +216 24 321 390." },
    appareilBloque: { fr: "Ce Pass est bloqué pour 7 jours : il a été ouvert depuis trop d'appareils différents en peu de temps. Si c'est une erreur, écrivez-nous sur WhatsApp au 24 321 390.",
                      ar: "هذه الباقة موقوفة ⁦7⁩ أيام: فُتحت من أجهزة مختلفة كثيرة في وقت قصير. إن كان ذلك خطأ راسلنا عبر واتساب على ⁦24321390⁩.",
                      en: "This Pass is blocked for 7 days: it was opened on too many different devices in a short time. If this is a mistake, write to us on WhatsApp at +216 24 321 390." }
  };

  // ===== TEXTES COMMUNS DU PARCOURS D'ACHAT (30/11/2026, Ahmed : « tous les sites ont la même chose ; on modifie à UN endroit ») =====
  // Source UNIQUE de ces textes pour les 8 sites ET pour l'e-mail automatique. JSON STRICT entre les repères PARCOURS-DEBUT / PARCOURS-FIN :
  // il est lu aussi par tools/pass_commun_textes.py / .mjs (repli HTML écrit à la construction de chaque site) et par
  // email-clients/deployer.py + test_worker.mjs (e-mail). Dans une page, un élément `data-pc="<clé>"` (avec `data-l="fr|ar|en"` ou la langue
  // de la page) reçoit ce texte ; un site ne peut PAS le remplacer par son réglage. Changer un texte = ICI, puis synchroniser.py, reconstruire
  // chaque site, tests, envoyer (le robot pass-commun.yml le fait). Garde-fous : synchroniser.py --verifier, test_worker.mjs, test du site.
  // waPaye / waSansPrix / waCode : message WhatsApp de la preuve (décision d'Ahmed du 29/11/2026) : {prix}, {dinars} (mot arabe accordé), {site}.
  var PARCOURS = /*PARCOURS-DEBUT*/{
    "boutonPreuve": { "fr": "J'ai payé : envoyer la capture du reçu", "ar": "دفعت: أرسل صورة الوصل", "en": "I paid: send the receipt screenshot" },
    "sansCaptureAlertes": { "fr": "Sans capture et sans paiement reçu, les alertes ne sont pas activées.", "ar": "بدون صورة الوصل وبدون وصول الدفع، لا تُفعَّل التنبيهات.",
                            "en": "Without a screenshot and without the payment received, the alerts are not activated." },
    "sansCapturePass": { "fr": "Sans capture et sans paiement reçu, votre Pass n'est pas ouvert.", "ar": "بدون صورة الوصل وبدون وصول الدفع، لا تُفتح باقتك.",
                         "en": "Without a screenshot and without the payment received, your Pass is not opened." },
    "phraseCode": { "fr": "C'est votre numéro de commande : écrivez-le dans le motif du paiement, il nous sert à reconnaître votre paiement.",
                    "ar": "هذا رقم طلبك: اكتبه في خانة سبب الدفع، يساعدنا على التعرّف على دفعتك.",
                    "en": "This is your order number: write it in the payment reference, it helps us recognise your payment." },
    "phraseEmail": { "fr": "Vous le recevez aussi par e-mail.", "ar": "يصلك أيضًا عبر البريد الإلكتروني.", "en": "You also receive it by e-mail." },
    "promesseEmail": { "fr": "(vous y recevez votre code et les étapes du paiement)", "ar": "(يصلك عليه رمزك وخطوات الدفع)" },
    "filet": { "fr": "Vous avez oublié le code dans le motif ? Ce n'est pas grave : envoyez quand même la preuve sur WhatsApp, nous retrouvons votre demande.",
               "ar": "نسيت الرمز في سبب الدفع؟ لا بأس: أرسل الوصل على واتساب وسنجد طلبك.",
               "en": "Forgot the code in the payment reference? No problem: send the proof on WhatsApp anyway, we will find your order." },
    "nouvelleCommande": { "fr": "Nouvelle commande", "ar": "طلب جديد", "en": "New order" },
    "paieAppli": { "fr": "Ouvrez l'application pour le paiement :", "ar": "افتح التطبيق للدفع:", "en": "Open the app to pay:" },
    "paieOuvrir": { "fr": "Ouvrir ›", "ar": "افتح ›", "en": "Open ›" },
    "paieTransfert": { "fr": "Faites un transfert :", "ar": "قم بتحويل:", "en": "Make a transfer:" },
    "paieNumero": { "fr": "Numéro :", "ar": "الرقم:", "en": "Number:" },
    "paieMontant": { "fr": "Montant :", "ar": "المبلغ:", "en": "Amount:" },
    "paieMotif": { "fr": "Motif :", "ar": "سبب الدفع:", "en": "Reference:" },
    "paieNumCommande": { "fr": "(n° de commande)", "ar": "(رقم الطلب)", "en": "(order number)" },
    "paieCapture": { "fr": "Puis envoyez la capture du paiement par WhatsApp (bouton vert).", "ar": "ثم أرسل لقطة الدفع عبر واتساب (الزر الأخضر).",
                     "en": "Then send the payment screenshot on WhatsApp (green button)." },
    "paieConfiance": { "fr": "Vous payez directement dans l'application officielle (D17, izi, Flouci ou Wafacash) : nous ne voyons jamais vos codes.",
                       "ar": "تدفع مباشرة في التطبيق الرسمي (D17 أو izi أو Flouci أو Wafacash): لا نطّلع أبدًا على رموزك.",
                       "en": "You pay directly in the official app (D17, izi, Flouci or Wafacash): we never see your codes." },
    "paieVendeur": { "fr": "Vendu par Clicvia (clicvia.com), éditeur de sites web en Tunisie.",
                     "ar": "البائع: ⁨Clicvia⁩ (⁨clicvia.com⁩)، ناشر مواقع إلكترونية في تونس.",
                     "en": "Sold by Clicvia (clicvia.com), publisher of websites in Tunisia." },
    "waPaye": { "fr": "J'ai payé {prix} DT, je joins la capture du paiement pour {site}", "ar": "دفعت {prix} {dinars}، وأرفق صورة الوصل لـ{site}",
                "en": "I paid {prix} DT, here is the payment screenshot for {site}" },
    "waSansPrix": { "fr": "Je joins la capture du paiement pour {site}", "ar": "أرفق صورة الوصل لـ{site}", "en": "Here is the payment screenshot for {site}" },
    "waCode": { "fr": "code", "ar": "الرمز", "en": "code" },
    "boutonCommande": { "fr": "Je m'inscris, puis je paie", "ar": "أسجّل، ثم أدفع", "en": "Sign up, then pay" },
    "boutonGratuit": { "fr": "Je m'inscris gratuitement", "ar": "أسجّل مجانًا", "en": "Sign up for free" },
    "etapesTitre": { "fr": "Comment ça se passe ?", "ar": "كيف يتمّ ذلك؟", "en": "How does it work?" },
    "etape1": { "fr": "Inscription ici (30 secondes)", "ar": "التسجيل هنا (30 ثانية)", "en": "Sign up here (30 seconds)" },
    "etape2": { "fr": "Vous payez {prix} depuis votre téléphone, en 1 minute :", "ar": "تدفع {prix} من هاتفك في دقيقة واحدة:", "en": "You pay {prix} from your phone, in 1 minute:" },
    "etape3Alertes": { "fr": "Vos alertes commencent dès réception du paiement", "ar": "تبدأ تنبيهاتك فور وصول الدفع", "en": "Your alerts start as soon as the payment is received" },
    "etape3Pass": { "fr": "Votre Pass s'ouvre dès réception du paiement", "ar": "تُفتح باقتك فور وصول الدفع", "en": "Your Pass opens as soon as the payment is received" },
    "donneesForm": { "fr": "Votre nom, votre téléphone et votre e-mail servent seulement à vous envoyer votre code : ils ne sont jamais publiés ni vendus.",
                     "ar": "اسمك وهاتفك وبريدك الإلكتروني تُستعمل فقط لإرسال رمزك: لا تُنشر ولا تُباع أبدًا.",
                     "en": "Your name, phone and e-mail are only used to send you your code: they are never published or sold." },
    "provisoirePromesse": { "fr": "Après le paiement, touchez le bouton vert : votre Pass s'ouvre tout de suite, pendant 24 heures, le temps de vérifier votre paiement.",
                            "ar": "بعد الدفع، اضغط الزر الأخضر: تُفتح باقتك فورًا لمدة 24 ساعة، ريثما نتثبّت من دفعتك.",
                            "en": "After paying, tap the green button: your Pass opens right away for 24 hours while we check your payment." },
    "provisoireOuvert": { "fr": "Votre Pass est ouvert jusqu'au {fin}, le temps de vérifier votre paiement. Sans paiement reçu, il se ferme ensuite tout seul.",
                          "ar": "باقتك مفتوحة حتى {fin} ريثما نتثبّت من دفعتك. بدون وصول الدفع تُغلق بعدها وحدها.",
                          "en": "Your Pass is open until {fin} while we check your payment. Without payment received, it then closes by itself." },
    "provisoireDeja": { "fr": "Votre Pass s'ouvrira dès que votre paiement sera vérifié (l'ouverture immédiate de 24 heures a déjà servi sur ce téléphone ce mois-ci).",
                        "ar": "ستُفتح باقتك بعد التثبّت من دفعتك (الفتح الفوري لمدة 24 ساعة استُعمل على هذا الهاتف هذا الشهر).",
                        "en": "Your Pass will open once your payment is checked (the immediate 24-hour opening was already used on this phone this month)." }
  }/*PARCOURS-FIN*/;
  // ===== ÉTAPE DE PAIEMENT COMMUNE (30/11/2026, règle § 74 : un seul modèle, amélioré à UN endroit) =====
  // JSON STRICT entre PAIEMENT-DEBUT / PAIEMENT-FIN : balisage (modele, appli, aide, motifCode), style (css, recopié dans assets/style.css de
  // chaque site par synchroniser.py), applications (liens Google Play / App Store), empreintes des images (assets/paiement/). La page est
  // écrite à la construction de chaque site (pass_commun_textes.py / .mjs : etape_paiement) ; ce module la rend vivante (brancherPaiement :
  // App Store sur iPhone, « ? » qui montre l'écran de transfert de l'application, montant de la formule choisie après la commande).
  var PAIEMENT = /*PAIEMENT-DEBUT*/{
 "_lisez": "ÉTAPE DE PAIEMENT COMMUNE (règle § 74, CONSIGNES.md § 2 bis, 30/11/2026). Source UNIQUE du balisage, du style et des logos de l'étape de paiement des 8 sites. Lu par tools/pass_commun_textes.py / .mjs (construction des sites), par synchroniser.py (CSS recopiée dans assets/style.css, images dans assets/paiement/) et par l'e-mail. {T:clé} = texte commun du bloc PARCOURS ; {R} = chemin vers la racine du site.",
 "applis": [
  {
   "id": "d17",
   "nom": "D17",
   "android": "https://play.google.com/store/apps/details?id=tn.mobipost",
   "ios": "https://apps.apple.com/tn/app/digipostbank-d17/id1475640303",
   "aide": true
  },
  {
   "id": "izi",
   "nom": "izi",
   "android": "https://play.google.com/store/apps/details?id=tn.izi.consumer",
   "ios": "https://apps.apple.com/tn/app/izi/id1603653941",
   "aide": true
  },
  {
   "id": "flouci",
   "nom": "Flouci",
   "android": "https://play.google.com/store/apps/details?id=com.kaoun.flouci",
   "ios": "https://apps.apple.com/tn/app/flouci/id1486786024",
   "aide": false
  },
  {
   "id": "wafacash",
   "nom": "Wafacash",
   "android": "https://play.google.com/store/apps/details?id=com.b3g.wafacash.jibi",
   "ios": "https://apps.apple.com/tn/app/wafacash/id1200782472",
   "aide": false
  }
 ],
 "numero": {
  "fr": "24 321 390",
  "ar": "24321390",
  "en": "+216 24 321 390"
 },
 "modele": [
  "<div class=\"paie\" data-paie=\"{MODE}\"><ol class=\"paie-etapes\">",
  "<li>{T:paieAppli}<div class=\"paie-applis\">{APPLIS}</div><div class=\"paie-aide-zone\"></div></li>",
  "<li>{T:paieTransfert}<div class=\"a-taper-lignes\"><div>{T:paieNumero} <span class=\"a-taper\">{NUMERO}</span></div>",
  "<div>{T:paieMontant} <span class=\"a-taper\" data-paie-slot=\"montant\">{MONTANT}</span></div></div></li>",
  "<li><span class=\"motif-ligne{MOTIF_CLASSE}\">{T:paieMotif} <span data-paie-slot=\"motif\">{MOTIF}</span></span><br>{T:paieCapture}</li>",
  "</ol><p class=\"paie-confiance\">{T:paieConfiance}</p><p class=\"paie-vendeur\">{T:paieVendeur}</p></div>"
 ],
 "appli": "<span class=\"appli-groupe\"><a class=\"btn-appli\" data-app=\"{ID}\" data-ios=\"{IOS}\" href=\"{ANDROID}\" target=\"_blank\" rel=\"noopener noreferrer\"><img src=\"{R}assets/paiement/{ID}.webp\" alt=\"{NOM}\" width=\"44\" height=\"44\"><span class=\"appli-ouvrir\">{T:paieOuvrir}</span></a>{AIDE}</span>",
 "aide": "<details class=\"aide-une\" data-aide=\"{ID}\"><summary title=\"{NOM} ?\" aria-label=\"{NOM} ?\">?</summary></details>",
 "motifCode": "<span class=\"a-taper\"><bdi dir=\"ltr\" class=\"paie-code\" data-code>{CODE}</bdi></span> <small>{T:paieNumCommande}</small>",
 "css": [
  "/*PAIEMENT-COMMUN-DEBUT*/",
  "/* ÉTAPE DE PAIEMENT COMMUNE (règle § 74) : recopiée depuis le module commun du Pass (pass-commun.js, bloc PAIEMENT) par synchroniser.py. NE PAS MODIFIER ICI. */",
  ".paie-applis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px;max-width:300px}",
  ".appli-groupe{position:relative;display:block;min-width:0}",
  ".btn-appli{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 3px 4px;border-radius:14px;background:#fff;border:2px solid var(--p,#1F5FA8);box-shadow:0 3px 0 var(--p,#1F5FA8),0 4px 10px rgba(0,0,0,.18);text-decoration:none;transition:transform .08s,box-shadow .08s}",
  ".btn-appli img{width:100%;max-width:52px;height:auto;aspect-ratio:1;border-radius:10px;display:block}",
  ".btn-appli .appli-ouvrir{font-size:11.5px;white-space:nowrap;font-weight:800;color:#1A4F8C;line-height:1}",
  ".btn-appli:active{transform:translateY(3px);box-shadow:0 0 0 var(--p,#1F5FA8),0 1px 4px rgba(0,0,0,.18)}",
  ".aide-une{position:absolute;top:-9px;right:-7px;z-index:2;margin:0;padding:0;border:0;background:none}",
  "html[dir=\"rtl\"] .aide-une{right:auto;left:-7px}",
  ".aide-une>summary{list-style:none;cursor:pointer;box-sizing:border-box;width:24px;height:24px;min-height:0;padding:0;margin:0;gap:0;border:0;border-radius:50%;background:#F2B33D;color:#14202E;font-weight:800;font-size:14px;box-shadow:0 0 0 2px #fff;line-height:1;display:flex;align-items:center;justify-content:center;text-align:center;animation:paie-attire 1.6s ease-out .8s 3}",
  ".aide-une>summary::-webkit-details-marker{display:none}",
  ".aide-une>summary::after,.aide-une>summary::before{content:none!important}",
  ".aide-une[open]>summary{animation:none}",
  "@keyframes paie-attire{0%{box-shadow:0 0 0 0 rgba(242,179,61,.75);transform:scale(1)}35%{transform:scale(1.15)}70%{box-shadow:0 0 0 12px rgba(242,179,61,0);transform:scale(1)}100%{box-shadow:0 0 0 0 rgba(242,179,61,0)}}",
  "@media (prefers-reduced-motion:reduce){.aide-une>summary{animation:none}}",
  ".paie-aide-zone:empty{display:none}",
  ".paie-aide-image{margin:8px 0 0}",
  ".paie-aide-image img{width:100%;max-width:260px;height:auto;border-radius:12px;border:1px solid #E1E7EE;display:block}",
  ".paie-aide-image figcaption{font-weight:800;font-size:13px}",
  ".a-taper{display:inline-block;max-width:100%;background:#FFE08A;color:#14202E;border-radius:8px;padding:3px 10px;font-weight:800;line-height:1.3;letter-spacing:.3px}",
  ".a-taper-lignes{display:grid;gap:8px;margin-top:6px}",
  ".a-taper-lignes>div{line-height:1.3}",
  ".motif-ligne small{font-size:11px;font-weight:600;opacity:.85;letter-spacing:-.1px}",
  ".motif-avec-code .a-taper{padding:1px 6px;white-space:nowrap}",
  ".paie-vendeur{margin:6px 0 0;font-size:13px;font-weight:700}",
  ".pass-3-etapes{border:1px solid rgba(127,127,127,.35);border-radius:12px;padding:10px 12px;margin:6px 0 14px;font-size:.95em;line-height:1.45;text-align:start}",
  ".pass-3-etapes ol{margin:6px 0 0;padding-inline-start:1.3em}",
  ".pass-3-etapes li{margin:3px 0}",
  ".pass-3-logos{display:flex;gap:6px;margin-top:4px}",
  ".pass-3-logos img{width:30px;height:30px;border-radius:6px;display:inline-block;background:#fff}",
  "/*PAIEMENT-COMMUN-FIN*/"
 ],
 "fichiers": {
  "d17.webp": "09892253f3ed637662d3f84ba03bd1148b077a669b4cdbd9dc40401c37d847ba",
  "email-d17.png": "4a88b70c2fd041e865a51ab66041fb1ef4c6bf1266909246ac5870308cb568b2",
  "email-flouci.png": "9692f4985e5a1228648e97ac7b61ada393f94684a992595292a6e2e9125bea17",
  "email-izi.png": "dd4280a890d3b8048b7334031fe3a1cf3a32ce6540291f1ea122242c5734158e",
  "email-wafacash.png": "a0022e858c2819450cb42e74236a3cfc5f8a1a18118996cc7fcf1d2da8ed8fd8",
  "flouci.webp": "ebe018c46c5c9d55eb3b418d42e707c7bc4dca72985d4a7021e2901a1c9cd879",
  "izi.webp": "95600e20335d28f34a8f3aafa92507c9901d2b7fda2fb8a2041aaef06d060402",
  "transfert2-d17.svg": "ab9dbaf0dde7069a5a75cae23c287952c7134ce1bb4821643f5da26ce4f48642",
  "transfert2-izi.svg": "b8000825e5053ceecaf25cc3ada777a85f03e1b824f0ded397c240691cd4a2cc",
  "wafacash.webp": "46a82dea994c81402eea660ae5d6e144aef9aec4fef71c2e66386c30dd13ea4d"
 }
}/*PAIEMENT-FIN*/;
  for (var kp in PARCOURS) if (Object.prototype.hasOwnProperty.call(PARCOURS, kp)) TEXTES[kp] = PARCOURS[kp];

  // ---- petits outils (aussi utilisés par les réglages des sites) ----
  function coches(form, nom) {
    var res = [], c = form.querySelectorAll('input[name="' + nom + '"]');
    for (var i = 0; i < c.length; i++) if (c[i].checked) res.push(c[i].value);
    return res;
  }
  // téléphone tunisien : 8 chiffres (espaces et indicatif 216 acceptés) -> « 24321390 », sinon ""
  function telephoneTn(v) {
    var n = String(v || "").replace(/\D/g, "");
    if (n.length === 11 && n.indexOf("216") === 0) n = n.slice(3);
    return n.length === 8 ? n : "";
  }
  // téléphone international : 8 à 15 chiffres (on garde le « + » de l'indicatif)
  function telephoneInternational(v) {
    var brut = String(v || "").trim(), n = brut.replace(/\D/g, "");
    if (n.length < 8 || n.length > 15) return "";
    return (brut.charAt(0) === "+" || n.length > 8 ? "+" : "") + n;
  }
  // choix -> lien Telegram : même calcul que decoder_choix() des robots privés (listes TRIÉES, 5 cases par caractère, « x » = tous)
  function encoder(choix, liste) {
    if (choix.indexOf("tous") >= 0) return "x";
    var s = "";
    for (var k = 0; k < Math.ceil(liste.length / 5); k++) {
      var v = 0;
      for (var j = 0; j < 5; j++) if (5 * k + j < liste.length && choix.indexOf(liste[5 * k + j]) >= 0) v |= 1 << j;
      s += B32[v];
    }
    return s;
  }
  // code de commande : alphabet et longueur DU site (256 est un multiple de 32 : chaque caractère a la même chance)
  function nouveauCode(alphabet, longueur) {
    var t = new Uint8Array(longueur), c = "", k;
    try { crypto.getRandomValues(t); } catch (e) { for (k = 0; k < longueur; k++) t[k] = Math.floor(Math.random() * 256); }
    for (k = 0; k < longueur; k++) c += alphabet[t[k] % alphabet.length];
    return c;
  }
  // « 7 دنانير », « 15 دينارًا », « 100 دينار » (accord du mot avec le nombre ; même calcul que dinars() du service d'e-mail)
  function dinars(n) { var r = Number(n) % 100; return r >= 3 && r <= 10 ? "دنانير" : r >= 11 ? "دينارًا" : "دينار"; }
  function echapperHtml(t) { return String(t).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  // texte commun du parcours dans une langue (fr si la langue manque ; jamais remplacé par un site)
  function texteCommun(cle, langue) { var o = PARCOURS[cle]; return o ? (o[langue] != null ? o[langue] : o.fr) : ""; }
  // message WhatsApp de la preuve, SANS réglage de site (pour un site qui écrit lui-même un lien, ex. Immobilier) :
  // o = { langue, site, prix, formule (déjà dans la langue), code, nom } ; « J'ai payé <prix> DT, je joins la capture du paiement pour <site>
  // — code <CODE> — <formule> — <nom>. » ; sans prix : « Je joins la capture… » ; sans code : pas de « code … »
  function messageWa(o) {
    var L = o.langue || "fr", prix = o.prix;
    var p = [(prix ? texteCommun("waPaye", L) : texteCommun("waSansPrix", L)).replace("{prix}", prix).replace("{dinars}", dinars(prix)).replace("{site}", o.site || "")];
    if (o.code) p.push(texteCommun("waCode", L) + " " + o.code);
    if (o.formule) p.push(o.formule);
    if (o.nom) p.push(o.nom);
    return p.join(" — ") + ".";
  }
  function lienWaMessage(o) { return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(messageWa(o)); }
  // remplit chaque élément [data-pc="<clé>"] avec le texte commun, dans SA langue (data-l de l'élément, sinon lang le plus proche) ;
  // les espaces autour du texte sont gardés ; une langue absente du texte commun = élément laissé tel quel
  function remplirTextes(racine, langueDefaut) {
    var x = (racine || document).querySelectorAll("[data-pc]");
    for (var i = 0; i < x.length; i++) {
      var o = PARCOURS[x[i].getAttribute("data-pc")];
      if (!o) continue;
      var l = x[i].getAttribute("data-l"), p = x[i];
      while (!l && p && p.getAttribute) { l = p.getAttribute("lang"); p = p.parentNode; }
      l = l || langueDefaut || "fr";
      if (o[l] == null) continue;
      var m = /^(\s*)[\s\S]*?(\s*)$/.exec(x[i].textContent);
      x[i].textContent = m[1] + o[l] + m[2];
    }
  }
  // ---- étape de paiement commune (règle § 74) : la page l'écrit à la construction ; ici on la rend vivante ----
  // App Store au lieu de Google Play sur iPhone / iPad ; le « ? » jaune d'une application montre SEULEMENT l'écran de transfert de cette
  // application (image transfert2-<id>.svg à côté de son logo : écrans vérifiés sur les captures d'Ahmed du 30/11/2026), un seul ouvert à la fois. Bloc déjà branché = ignoré (data-paie-vivant).
  function surIphone() {
    try { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); } catch (e) { return false; }
  }
  function echapperAttr(t) { return echapperHtml(t).replace(/"/g, "&quot;"); }
  function brancherPaiement(racine) {
    var blocs = (racine || document).querySelectorAll(".paie[data-paie]"), ios = surIphone();
    for (var i = 0; i < blocs.length; i++) (function (b) {
      if (b.getAttribute("data-paie-vivant")) return;
      b.setAttribute("data-paie-vivant", "1");
      var k, a = b.querySelectorAll("a[data-ios]");
      if (ios) for (k = 0; k < a.length; k++) a[k].setAttribute("href", a[k].getAttribute("data-ios"));
      var zone = b.querySelector(".paie-aide-zone"), aides = b.querySelectorAll("details.aide-une");
      function montrer(d) {
        if (!zone) return;
        if (d.open) {
          for (var j = 0; j < aides.length; j++) if (aides[j] !== d && aides[j].open) aides[j].open = false;
          var id = d.getAttribute("data-aide"), img = d.parentNode && d.parentNode.querySelector("img");
          if (!img || !/^[a-z0-9]+$/.test(id || "")) return;
          var src = String(img.getAttribute("src") || "").replace(/[^\/]*\.webp(\?.*)?$/, "transfert2-" + id + ".svg"), nom = img.getAttribute("alt") || id;
          zone.innerHTML = '<figure class="paie-aide-image"><img src="' + echapperAttr(src) + '" alt="' + echapperAttr(nom) + '" width="240" height="300"><figcaption>' +
            echapperHtml(nom) + "</figcaption></figure>";
        } else {
          var ouvert = false;
          for (var m = 0; m < aides.length; m++) if (aides[m].open) ouvert = true;
          if (!ouvert) zone.innerHTML = "";
        }
      }
      for (k = 0; k < aides.length; k++) aides[k].addEventListener("toggle", function (ev) { montrer(ev.currentTarget || this); });
    })(blocs[i]);
  }
  // prix d'une formule dans la langue : « 19 DT », « 19 دينارًا »
  // espace insécable : le nombre et son unité ne se séparent jamais (règle des sites)
  function prixLu(prix, langue) { return prix + "\u00A0" + (langue === "ar" ? dinars(prix) : "DT"); }

  function aujourdhui() { return new Date().toISOString().slice(0, 10); }
  function echapperRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // ===== COMPTEUR D'APPAREILS (VISA.COMPTEUR puis COMPTEUR.TOUS, 15/12/2026, § 77, oui d'Ahmed) : protections 4 et 6 des Pass à code tapé.
  // Le compteur en ligne GRATUIT https://pass-compteur.clicvia.com (Worker Cloudflare : outils communs/pass-compteur/) dit si CET appareil a
  // sa place : au plus N appareils par code (N par formule, dans SITES de worker.js), code bloqué 7 jours tout seul si trop d'appareils
  // différents en 24 h. Envoyé : site, identifiant du code (32 hexadécimaux : début de son empreinte PBKDF2, déjà publique dans le fichier
  // des codes du site), numéro d'appareil tiré au hasard (gardé ici, « pass-appareil ») et formule. JAMAIS le code, le nom, le téléphone,
  // l'e-mail. -> Promise { etat: "ok" | "refuse" | "bloque" | "panne", limite, jusqua } ; « panne » (pas de réponse en 5 s, erreur,
  // identifiant absent) = le site ouvre le Pass quand même : on ne punit jamais un vrai client pour une panne.
  // La CSP des pages qui l'appellent : connect-src https://pass-compteur.clicvia.com.
  var COMPTEUR = "https://pass-compteur.clicvia.com/compter", CLE_APPAREIL = "pass-appareil", HEX32 = /^[0-9a-f]{32}$/, ATTENTE_COMPTEUR = 5000;
  function appareil() {
    try {
      var a = localStorage.getItem(CLE_APPAREIL);
      if (HEX32.test(a || "")) return a;
      var u = new Uint8Array(16); window.crypto.getRandomValues(u);
      a = ""; for (var i = 0; i < u.length; i++) a += (u[i] < 16 ? "0" : "") + u[i].toString(16);
      localStorage.setItem(CLE_APPAREIL, a);
      return localStorage.getItem(CLE_APPAREIL) === a ? a : "";
    } catch (e) { return ""; }
  }
  function compteur(site, id, formule) {
    id = String(id || "").toLowerCase().slice(0, 32);
    var a = HEX32.test(id) && site ? appareil() : "";
    if (!a || typeof fetch !== "function") return Promise.resolve({ etat: "panne" });
    return new Promise(function (fin) {
      var fait = false, minuterie = null;
      function finir(r) { if (fait) return; fait = true; if (minuterie) clearTimeout(minuterie); fin(r); }
      minuterie = setTimeout(function () { finir({ etat: "panne" }); }, ATTENTE_COMPTEUR);
      try {
        fetch(COMPTEUR, { method: "POST", headers: { "Content-Type": "text/plain" }, credentials: "omit",
          body: JSON.stringify({ site: String(site), id: id, appareil: a, formule: String(formule || "") }) })
          .then(function (r) { return r && r.ok ? r.json() : null; })
          .then(function (j) { finir(j && (j.etat === "ok" || j.etat === "refuse" || j.etat === "bloque") ? j : { etat: "panne" }); },
                function () { finir({ etat: "panne" }); });
      } catch (e) { finir({ etat: "panne" }); }
    });
  }
  // texte du refus (langue : "fr" | "ar" | "en" ; sinon celle de la page) ; "" si le Pass n'est pas refusé
  function messageCompteur(r, langue) {
    if (!r || (r.etat !== "refuse" && r.etat !== "bloque")) return "";
    var o = TEXTES[r.etat === "bloque" ? "appareilBloque" : "appareilRefuse"], l = langue || document.documentElement.lang;
    return (o[l] != null ? o[l] : o.fr).replace("{n}", String(Number(r.limite) > 0 ? Number(r.limite) : 2));
  }

  var PC = window.PassCommun = {
    version: VERSION, textes: TEXTES, parcours: PARCOURS, cle: CLE, jours: JOURS, formspree: FORMSPREE, emailApi: EMAIL_API, whatsapp: WHATSAPP,
    coches: coches, dinars: dinars, telephoneTn: telephoneTn, telephoneInternational: telephoneInternational, encoder: encoder, nouveauCode: nouveauCode,
    texteCommun: texteCommun, messageWa: messageWa, lienWaMessage: lienWaMessage, remplirTextes: remplirTextes, echapperHtml: echapperHtml,
    brancher: brancher, paiement: PAIEMENT, brancherPaiement: brancherPaiement, prixLu: prixLu,
    compteur: compteur, appareil: appareil, messageCompteur: messageCompteur, adresseCompteur: COMPTEUR
  };
  window.ESSAI_ALERTES = { encoder: encoder };   // nom gardé : les tests des sites l'utilisent
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { brancherPaiement(document); });
  else brancherPaiement(document);

  function brancher(R) {
    R = R || {};
    PC.reglage = R;
    var langues = R.langues || ["fr", "ar"];
    var ids = R.ids || {};
    var idForm = ids.form || "pass-form", idStatut = ids.statut || "pass-status", idApres = ids.apres || "apres-pass",
        idAttente = ids.attente || "commande-attente", idNouvelle = ids.nouvelle || "nouvelle-commande";
    var alphabet = (R.code && R.code.alphabet) || "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var longueur = (R.code && R.code.longueur) || 6;
    // format du code gardé dans le téléphone ; code.format (facultatif, Immobilier) : le site donne le sien (codes INV-… / VEN-…)
    var FORMAT = (R.code && R.code.format) || new RegExp("^[" + echapperRe(alphabet).replace(/-/g, "\\-") + "]{" + longueur + "}$");
    var emailAutoOn = R.emailAuto !== false;
    var gratuit = R.type === "alertes-gratuit";
    // § 87 (14/12/2026) : Formspree en panne = on CONTINUE dès que l'e-mail automatique (api-email, Ahmed en copie) porte la commande ;
    // « reessayer » (rester sur le formulaire) seulement pour un site à code tapé SANS e-mail automatique
    var modeEchec = R.echec || (emailAutoOn || R.type !== "pass-code" ? "continuer" : "reessayer");
    var etapes = R.etapes || (gratuit ? ["nom", "telephone", "email", "conditions"] : ["nom", "telephone", "email", "formule", "conditions"]);

    function langue() { var l = document.documentElement.lang; return langues.indexOf(l) >= 0 ? l : langues[0]; }

    // ===== § 87.1 (14/12/2026) : CHAQUE ÉTAPE COMPTÉE dans GoatCounter (événements « <nom>@<site> », rien de personnel ; nos contrôles
    // bloquent le compteur, § 45 : sansCompteur) : formulaire-<sorte>-commence (1er champ touché), envoi-<sorte>-<formule> (demande envoyée ;
    // chaque « envoi-… » compte aussi pour la limite mensuelle de Formspree au tableau de bord), clic-paye (« J'ai payé » touché),
    // pass-provisoire (Pass ouvert 24 h), pass-ouvert (code activé après le paiement). <sorte> = pass (code tapé) ou alertes (Telegram).
    var SORTE = R.type === "pass-code" ? "pass" : "alertes";
    function compter(nom, titre) {
      try { if (R.site && window.goatcounter && typeof window.goatcounter.count === "function") window.goatcounter.count({ path: nom + "@" + R.site, title: titre || nom, event: true }); } catch (x) {}
    }
    function morceau(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
    PC.compter = compter;

    // ===== § 87.2 (14/12/2026) : PASS OUVERT TOUT DE SUITE PENDANT 24 H dès « J'ai payé » (sites à code tapé qui donnent le crochet
    // ouvrirProvisoire). Mémoire « pass-provisoire » = { site, code (affiché), debut, fin } en millisecondes, rien de personnel. Le SITE la lit
    // dans son pass.js : Pass ouvert si site = le sien et 0 < fin - maintenant <= 24 h ; il se ferme donc TOUT SEUL après 24 h. Effacée dès que
    // le vrai code est activé (Ahmed confirme toujours le paiement comme avant : bouton « paye » du dépôt privé). Une seule ouverture par
    // commande ; une autre commande non confirmée n'en reçoit pas avant 30 jours (pas de Pass gratuit à répétition). Aucun secret, aucun code
    // devinable : le contenu de ces Pass est déjà dans la page (limite honnête des sites statiques, déjà écrite dans leur pass.js).
    var CLE_PROV = "pass-provisoire", DUREE_PROV = 864e5, ATTENTE_PROV = 30 * 864e5;
    var provOn = R.type === "pass-code" && typeof R.ouvrirProvisoire === "function";
    function lireProv() {
      try { var p = JSON.parse(localStorage.getItem(CLE_PROV) || "null"); return p && p.site === R.site && typeof p.code === "string" && p.fin > 0 && p.debut > 0 ? p : null; }
      catch (e) { return null; }
    }
    function provActif(code) { var p = lireProv(), r = p ? p.fin - Date.now() : 0; return !!p && (!code || p.code === code) && r > 0 && r <= DUREE_PROV + 6e4; }
    function oublierProv(code) { var p = lireProv(); if (p && (!code || p.code === code)) try { localStorage.removeItem(CLE_PROV); } catch (e) {} }
    function finLue(ms) {
      var d = new Date(ms), z = function (n) { return (n < 10 ? "0" : "") + n; }, t = z(d.getDate()) + "/" + z(d.getMonth() + 1) + " " + z(d.getHours()) + ":" + z(d.getMinutes());
      return langue() === "ar" ? "\u2066" + t + "\u2069" : t;
    }
    function ouvrirProv(code) {             // -> "ouvert" | "deja" (ouverture immédiate refusée : déjà servie)
      var p = lireProv(), t = Date.now();
      if (p && p.code === code) return provActif(code) ? "ouvert" : "deja";
      if (p && t - p.debut < ATTENTE_PROV) return "deja";
      p = { site: R.site, code: code, debut: t, fin: t + DUREE_PROV };
      try { localStorage.setItem(CLE_PROV, JSON.stringify(p)); } catch (e) { return "deja"; }
      try { R.ouvrirProvisoire({ code: code, fin: p.fin }); } catch (e) {}
      compter("pass-provisoire", "Pass ouvert 24 h (en attente du paiement)");
      return "ouvert";
    }
    PC.provisoire = { cle: CLE_PROV, duree: DUREE_PROV, lire: lireProv, actif: provActif, oublier: oublierProv };
    function choisir(o) { if (!o) return ""; var l = langue(); return o[l] != null ? o[l] : (o.fr != null ? o.fr : o.en); }
    function texte(cle) { return choisir((!PARCOURS[cle] && R.textes && R.textes[cle]) || TEXTES[cle]); }   // textes communs : jamais remplacés
    function affiche(brut, formule) { return R.code && R.code.affiche ? R.code.affiche(brut, formule) : brut; }
    function formuleLue(f) { var x = R.formules && R.formules[f]; return x && x[langue()] != null ? x[langue()] : (f || ""); }
    function nomSite() { return choisir(R.nomSite) || ""; }

    // message WhatsApp de la preuve (29/11/2026) : « J'ai payé <prix> DT, je joins la capture du paiement pour <site> — code <CODE>
    // — <formule> — <nom>. » ; prix = `prix` de la formule dans le réglage (sinon « Je joins la capture… ») ; formule courte = `wa`
    // de la formule (sinon la formule lue) ; nom : seulement à l'envoi du formulaire, jamais gardé
    function formuleWa(f) { var x = R.formules && R.formules[f]; return x && x.wa ? choisir(x.wa) : formuleLue(f); }
    function lienWa(code, formule, nom) {
      var x = R.formules && R.formules[formule];
      return lienWaMessage({ langue: langue(), site: nomSite(), prix: x && x.prix, code: code, formule: formule ? formuleWa(formule) : "", nom: nom });
    }
    // lien WhatsApp AVANT toute commande (bouton de l'offre, page revenue à son état de départ) : sans code ; prix et formule seulement
    // si le site n'a qu'UNE formule (sinon on ne sait pas encore laquelle)
    function lienWaSansCommande() {
      var cles = R.formules ? Object.keys(R.formules) : [], f = cles.length === 1 ? cles[0] : "";
      return lienWa("", f, "");
    }
    function liensSansCommande() {
      var x = document.querySelectorAll(R.selecteurWa || "a.btn-wa");
      for (var i = 0; i < x.length; i++) x[i].setAttribute("href", lienWaSansCommande());
    }
    PC.lienWa = lienWa;
    PC.lienWaSansCommande = lienWaSansCommande;                           // pour les sites qui écrivent eux-mêmes un lien (Immobilier, liens sans commande)
    function emailAuto() {
      var x = document.querySelectorAll("[data-email-auto]");
      for (var i = 0; i < x.length; i++) x[i].hidden = !emailAutoOn;
    }
    // remplit toute la page : code (gros + motif), formule, liens WhatsApp, liens Telegram
    function remplir(cmd, nom) {
      var i, code = affiche(cmd.code, cmd.formule), x = document.querySelectorAll("[data-code]");
      for (i = 0; i < x.length; i++) x[i].textContent = code;
      x = document.querySelectorAll("[data-formule]");
      for (i = 0; i < x.length; i++) x[i].textContent = formuleLue(cmd.formule);
      // étape de paiement d'une commande (data-paie="code") : le montant devient celui de la formule choisie (« 19 DT »)
      var fx = R.formules && R.formules[cmd.formule];
      if (fx && fx.prix) {
        x = document.querySelectorAll('.paie[data-paie="code"] [data-paie-slot="montant"]');
        for (i = 0; i < x.length; i++) x[i].textContent = prixLu(fx.prix, langue());
      }
      brancherPaiement(document);
      x = document.querySelectorAll(R.selecteurWa || "a.btn-wa");
      for (i = 0; i < x.length; i++) x[i].setAttribute("href", lienWa(code, cmd.formule, nom));
      emailAuto();
      x = document.querySelectorAll("a[data-tg]");
      for (i = 0; i < x.length; i++) if (cmd.tg) x[i].setAttribute("href", cmd.tg);
      if (R.apresRemplir) R.apresRemplir({ code: code, brut: cmd.code, formule: cmd.formule, tg: cmd.tg || "", nom: nom || "", lienWa: lienWa });
    }
    function memoriser(cmd) {
      var m = { code: cmd.code, formule: cmd.formule, date: aujourdhui() };
      if (R.telegram) m.tg = cmd.tg || "";
      try { localStorage.setItem(CLE, JSON.stringify(m)); } catch (e) {}
    }
    function oublier() { try { localStorage.removeItem(CLE); } catch (e) {} }
    // commande gardée : code au bon format, formule lisible, lien Telegram à nous, moins de 60 jours ; sinon effacée
    function relire() {
      var c = null;
      try { c = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { oublier(); return null; }   // abîmée : effacée
      if (!c) return null;
      var t = Date.parse(String(c.date || "") + "T00:00:00Z");
      if (!FORMAT.test(c.code || "") || typeof c.formule !== "string" || !(t > 0) || Date.now() - t > JOURS * 864e5
          || (c.tg && !/^https:\/\/t\.me\//.test(c.tg))) { oublier(); return null; }
      return c;
    }
    window.PASS_COMMANDE = { cle: CLE, jours: JOURS, relire: relire };

    function envoyerEmail(d) {
      if (!emailAutoOn || !window.fetch) return;
      try {
        fetch(EMAIL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d), keepalive: true })
          .catch(function () {});
      } catch (e) {}
    }

    // CARTES DE PRIX = VRAIS BOUTONS (06/12/2026, Ahmed : « 9 DT / 19 DT / 29 DT ressemblent à des boutons mais ne font rien ») :
    // tout <button data-choisir-formule="<valeur exacte du formulaire>"> coche cette formule dans le formulaire (montant, pour_activer
    // et e-mail restent justes : c'est la même case), se marque choisi (aria-pressed), puis amène au formulaire (la case cochée reçoit
    // le curseur, sans ouvrir le clavier). Une formule changée dans le formulaire met aussi les cartes à jour.
    // bandeau « Comment ça se passe ? » (décision d'Ahmed, 20/12/2026) : juste au-dessus du formulaire d'un site PAYANT, les 3 étapes
    // (inscription · paiement depuis le téléphone, logos D17 / izi / Flouci / Wafacash · alertes ou Pass) ; montant = formule cochée
    function bandeauEtapes(form) {
      if (gratuit || R.bandeau === false || !form.parentNode) return;
      var b = document.querySelector(".pass-3-etapes");
      if (!b) {
        b = document.createElement("div"); b.className = "pass-3-etapes";
        var t = document.createElement("b"); t.setAttribute("data-pc", "etapesTitre"); t.textContent = texteCommun("etapesTitre", langue()); b.appendChild(t);
        var ol = document.createElement("ol"), li = document.createElement("li");
        li.setAttribute("data-pc", "etape1"); li.textContent = texteCommun("etape1", langue()); ol.appendChild(li);
        li = document.createElement("li"); var s = document.createElement("span"); s.className = "pass-3-paie"; li.appendChild(s);
        var lg = document.createElement("span"); lg.className = "pass-3-logos";
        for (var i = 0; i < PAIEMENT.applis.length; i++) {
          var im = document.createElement("img"); im.src = DOSSIER_PAIE + PAIEMENT.applis[i].id + ".webp"; im.alt = PAIEMENT.applis[i].nom;
          im.width = 30; im.height = 30; im.loading = "lazy"; lg.appendChild(im);
        }
        li.appendChild(lg); ol.appendChild(li);
        li = document.createElement("li"); var k3 = R.type === "pass-code" || R.type === "pass" ? "etape3Pass" : "etape3Alertes";
        li.setAttribute("data-pc", k3); li.textContent = texteCommun(k3, langue()); ol.appendChild(li);
        b.appendChild(ol);
        form.parentNode.insertBefore(b, form);
      }
      function prixBandeau() {
        var c = form.querySelector('[name="formule"]:checked'), l = form.querySelector('select[name="formule"]');
        var f = (c && c.value) || (l && l.value) || R.formuleDefaut || "", fx = R.formules && R.formules[f];
        if (!fx && R.formules) for (var k in R.formules) { fx = R.formules[k]; break; }
        var t = texteCommun("etape2", langue());
        // prix du réglage, sinon celui écrit dans la valeur de la formule (Immobilier : « Pass Propriétaire (vente) - 29 DT - 30 jours », 21/12/2026)
        var px = fx && fx.prix ? fx.prix : ((/(\d[\d\u00A0 ]*)\s*DT\b/.exec(f) || [])[1] || "").replace(/[\u00A0 ]/g, "");
        t = px ? t.replace("{prix}", prixLu(px, langue())) : t.replace("{prix} ", "").replace(" {prix}", "");
        var x = b.querySelector(".pass-3-paie"); if (x) x.textContent = t;
      }
      prixBandeau();
      form.addEventListener("change", prixBandeau);
    }
    function cartesFormules(form) {
      var cartes = document.querySelectorAll("[data-choisir-formule]");
      if (!cartes.length) return;
      function cases() { return form.querySelectorAll('input[name="formule"]'); }
      function marquer() {
        var c = cases(), v = "";
        for (var i = 0; i < c.length; i++) if (c[i].checked || (c.length === 1 && c[i].type !== "radio")) v = c[i].value;   // formule unique : champ caché
        for (var j = 0; j < cartes.length; j++) {
          var oui = cartes[j].getAttribute("data-choisir-formule") === v;
          cartes[j].setAttribute("aria-pressed", oui ? "true" : "false");
          if (cartes[j].classList) cartes[j].classList[oui ? "add" : "remove"]("choisie");
        }
      }
      function choisirCarte(e) {
        var v = this.getAttribute("data-choisir-formule"), c = cases(), cible = null;
        for (var i = 0; i < c.length; i++) if (c[i].value === v) cible = c[i];
        if (cible) {
          cible.checked = true;
          try { cible.dispatchEvent(new Event("change", { bubbles: true })); } catch (x) {}
        }
        marquer();
        var zone = !form.hidden ? form : (document.getElementById(idApres) && !document.getElementById(idApres).hidden ? document.getElementById(idApres) : form);
        try { zone.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (x) { try { zone.scrollIntoView(); } catch (y) {} }
        var foc = cible && cible.type === "radio" ? cible : form.querySelector('input:not([type="hidden"]), select');   // formule unique : 1er champ
        if (foc && !form.hidden) try { foc.focus({ preventScroll: true }); } catch (x) { try { foc.focus(); } catch (y) {} }
      }
      for (var k = 0; k < cartes.length; k++) cartes[k].addEventListener("click", choisirCarte);
      form.addEventListener("change", function (e) { if (e.target && e.target.name === "formule") marquer(); });
      marquer();
    }

    function demarrer() {
      var form = document.getElementById(idForm);
      if (!form || form.getAttribute("data-branche")) return;
      form.setAttribute("data-branche", "1");
      remplirTextes(document, langue());         // textes communs du parcours (repli HTML déjà écrit à la construction du site)
      liensSansCommande();                       // boutons WhatsApp avant toute commande (message commun, sans code)
      emailAuto();
      var statut = document.getElementById(idStatut);
      var bouton = form.querySelector("button[type=submit]");
      var apres = document.getElementById(idApres);
      var attente = document.getElementById(idAttente);
      var enCours = null;                         // commande du formulaire (même code si l'envoi est refait)
      var courante = null;                        // commande montrée (« Dernière étape » ou bandeau du retour) : « J'ai payé » s'y rapporte
      // classeStatut (facultatif, Immobilier « achat-statut ») : classe de la zone de message gardée devant « err » / « ok »
      function dire(classe, t) {
        if (!statut) return;
        statut.className = R.classeStatut ? R.classeStatut + (classe ? " " + classe : "") : classe;
        statut.textContent = typeof t === "string" ? t : choisir(t);
      }
      function champ(n) { return form.querySelector('[name="' + n + '"]'); }
      function val(n) { var x = champ(n); return x ? String(x.value || "").trim() : ""; }
      // état de la commande au retour ; classesEtat (facultatif) : classe CSS de la ligne selon l'état (ex. { attenteImpossible: "err" })
      function etatCommande(t, libre) {
        var x = document.querySelectorAll("[data-etat-commande]");
        for (var i = 0; i < x.length; i++) { x[i].textContent = libre != null ? libre : t ? texte(t) : ""; if (R.classesEtat) x[i].className = (t && R.classesEtat[t]) || ""; }
      }
      function fermerAttente() { courante = null; if (attente) attente.hidden = true; if (apres) apres.hidden = true; form.hidden = false; etatCommande(""); liensSansCommande(); }
      if (R.brancher) R.brancher({ form: form, champ: champ, val: val });
      cartesFormules(form);
      bandeauEtapes(form);
      // § 87.1 : formulaire commencé (une fois par page)
      var commence = false;
      function debut() { if (commence) return; commence = true; compter("formulaire-" + SORTE + "-commence", "Formulaire commencé (" + SORTE + ")"); }
      form.addEventListener("input", debut);
      form.addEventListener("change", debut);
      // § 87.1 / 87.2 : « J'ai payé » touché (compté) ; Pass ouvert 24 h si le site l'accepte et qu'une commande est montrée
      var selWa = R.selecteurWa || "a.btn-wa";
      function direProv(b, t) {
        var zone = b.parentNode, x = zone && zone.querySelector("[data-pass-provisoire]");
        if (!x && zone) {
          x = document.createElement("p"); x.setAttribute("data-pass-provisoire", ""); x.setAttribute("role", "status"); x.className = "pass-provisoire";
          zone.insertBefore(x, b.nextSibling);
        }
        if (x) x.textContent = t;
      }
      document.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest(selWa) : null;
        if (!b) return;
        compter("clic-paye", "« J'ai payé » touché");
        if (!provOn || !courante) return;
        var cp = affiche(courante.code, courante.formule), r = ouvrirProv(cp);
        direProv(b, r === "ouvert" ? texte("provisoireOuvert").replace("{fin}", finLue(lireProv().fin)) : texte("provisoireDeja"));
        if (r === "ouvert") appareilProv(cp, b);
      }, true);
      // COMPTEUR.TOUS (15/12/2026) : le Pass de 24 h occupe aussi une place d'appareil (réglage `compteur: { id: code -> Promise(empreinte),
      // formule }`) ; refusé ou bloqué = ouverture de 24 h fermée tout de suite et dite ; panne = reste ouvert
      function appareilProv(code, b) {
        if (!R.compteur || typeof R.compteur.id !== "function") return;
        var p; try { p = R.compteur.id(code); } catch (e) { p = null; }
        Promise.resolve(p).then(function (id) { return compteur(R.site, id, R.compteur.formule); }, function () { return { etat: "panne" }; })
          .then(function (c) {
            if (c.etat !== "refuse" && c.etat !== "bloque") return;
            oublierProv(code);
            try { R.ouvrirProvisoire({ code: code, fin: 0, refus: c.etat }); } catch (e) {}
            compter("pass-appareil-" + c.etat, c.etat === "bloque" ? "Pass bloqué (trop d'appareils)" : "Pass refusé (appareil en trop)");
            direProv(b, messageCompteur(c, langue()));
          });
      }
      // promesse sous chaque bouton « J'ai payé » d'une commande (texte commun, seulement si le site ouvre le Pass 24 h)
      if (provOn) {
        var bw = document.querySelectorAll(selWa);
        for (var q = 0; q < bw.length; q++) {
          var dans = (apres && apres.contains(bw[q])) || (attente && attente.contains(bw[q]));
          if (!dans || (bw[q].parentNode && bw[q].parentNode.querySelector('[data-pc="provisoirePromesse"]'))) continue;
          var pp = document.createElement("p"); pp.className = "pass-provisoire-promesse"; pp.setAttribute("data-pc", "provisoirePromesse");
          pp.textContent = texte("provisoirePromesse");
          bw[q].parentNode.insertBefore(pp, bw[q].nextSibling);
        }
      }

      // retour sur la page : la commande en attente est montrée à la place du formulaire
      // attendreRetour (facultatif) : promesse du site à attendre avant (ex. revérification du Pass déjà gardé) ;
      // si le visiteur a déjà envoyé le formulaire entre-temps, le retour n'est plus montré
      function retour() {
      if (form.hidden || enCours) return;
      var cmd = relire();
      if (cmd && R.dejaActif && R.dejaActif(cmd, affiche(cmd.code, cmd.formule))) { oublier(); cmd = null; }
      if (cmd && attente) {
        courante = cmd;
        remplir(cmd);
        attente.hidden = false; form.hidden = true;
        if (R.apresAuRetour && apres) apres.hidden = false;   // facultatif : la page « Dernière étape » reste montrée sous le bandeau
        if (R.auRetour) R.auRetour({ cmd: cmd, code: affiche(cmd.code, cmd.formule), form: form, attente: attente, apres: apres });
        if (R.essayerCode) {                      // sites à code tapé : même vérification que « J'ai un code »
          etatCommande("verification");
          var essai;
          try { essai = R.essayerCode(affiche(cmd.code, cmd.formule), cmd); } catch (e) { essai = null; }
          if (essai && essai.then) essai.then(function (r) {
            var e = r && r.etat;
            var cc = affiche(cmd.code, cmd.formule);
            if (e === "ok" || e === "expire") {
              if (e === "ok") compter("pass-ouvert", "Pass ouvert (paiement confirmé)");
              oublierProv(cc); oublier(); fermerAttente(); if (R.passOuvert) R.passOuvert(r);
            }
            else if (e === "refuse" || e === "bloque") etatCommande("", messageCompteur(r, langue()));   // COMPTEUR.TOUS : appareil en trop
            else if (provOn && provActif(cc)) etatCommande("", texte("provisoireOuvert").replace("{fin}", finLue(lireProv().fin)));   // § 87.2 : Pass ouvert 24 h
            else etatCommande(e === "inconnu" ? "attentePaiement" : "attenteImpossible");
          }, function () { etatCommande("attenteImpossible"); });
          else etatCommande("attenteImpossible");
        }
      }
      }
      var attendu = null;
      try { attendu = R.attendreRetour ? R.attendreRetour() : null; } catch (e) { attendu = null; }
      if (attendu && attendu.then) attendu.then(retour, retour); else retour();
      var nouvelle = document.getElementById(idNouvelle);
      if (nouvelle) nouvelle.addEventListener("click", function () {
        oublier(); enCours = null;
        fermerAttente();
        if (R.nouvelle) R.nouvelle({ form: form, champ: champ, val: val });
        var n = champ("nom"); if (R.focusNouvelle !== false && n && n.focus) n.focus();   // focusNouvelle: false = pas de curseur
      });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (bouton && bouton.disabled) return;
        var c = { form: form, champ: champ, val: val, langue: langue(), nom: val("nom"), email: val("email"), extra: {} };
        c.tel = R.telephone === "international" ? telephoneInternational(val("telephone")) : telephoneTn(val("telephone"));
        // formule : case cochée (radios), ou liste <select name="formule"> (Immobilier), sinon formule par défaut du site
        var coche = form.querySelector('input[name="formule"]:checked'), liste = form.querySelector('select[name="formule"]');
        c.formule = coche ? coche.value : (liste && String(liste.value || "").trim()) || R.formuleDefaut || "";
        if (R.lire) R.lire(c);
        // vérifications dans l'ordre du site : les 5 communes (noms) et celles du site (fonctions : null = bon, sinon { fr, ar, en, champ })
        for (var i = 0; i < etapes.length; i++) {
          var et = etapes[i], err = null, foc = null;
          if (typeof et === "function") { err = et(c); foc = err && err.champ; }
          else if (et === "nom") { if (!c.nom) { err = "nom"; foc = "nom"; } }
          else if (et === "telephone") { if (!c.tel) { err = R.telephone === "international" ? "telephoneInternational" : "telephone"; foc = "telephone"; } }
          else if (et === "email") {
            if (!c.email) { err = emailAutoOn ? "emailVide" : "emailVideSansAuto"; foc = "email"; }
            else if (!EMAIL_OK.test(c.email)) { err = "emailInvalide"; foc = "email"; }
          }
          else if (et === "formule") { if (!c.formule) { err = "formule"; if (liste) foc = "formule"; } }   // liste : le curseur y va
          else if (et === "conditions") { var cc = champ("conditions"); if (!cc || !cc.checked) err = "conditions"; }
          if (err) {
            dire("err", typeof err === "string" ? texte(err) : err);
            if (foc && champ(foc) && champ(foc).focus) champ(foc).focus();
            return;
          }
        }

        // formulaire valide : le code de commande est créé maintenant (le même si l'envoi doit être refait)
        // code.fournir (facultatif, Immobilier) : le site DONNE le code complet (INV-… / VEN-…, déjà créé ou à créer : il le garde
        // lui-même d'un essai à l'autre) ; un autre code = une autre commande (e-mail redemandé)
        if (R.code && R.code.fournir) {
          var donne = String(R.code.fournir(c) || "");
          if (!enCours || enCours.code !== donne) enCours = { code: donne, formule: c.formule, email: false };
        } else if (!enCours || enCours.formule !== c.formule) enCours = { code: nouveauCode(alphabet, longueur), formule: c.formule, email: false };
        c.brut = enCours.code;
        c.code = affiche(c.brut, c.formule);
        c.tg = R.telegram ? (R.telegram(c) || "") : "";
        var cmdNouvelle = { code: c.brut, formule: c.formule, tg: c.tg };
        var nomWa = R.nomWa ? R.nomWa(c) : c.nom;
        var fini = function (robot) {
          if (!robot) memoriser(cmdNouvelle);     // le téléphone se souvient de la commande (rien de personnel)
          if (!robot) compter("envoi-" + SORTE + "-" + (morceau(c.formule) || (gratuit ? "gratuit" : "sans-formule")), "Demande envoyée (" + SORTE + ")");   // § 87.1
          enCours = null;
          courante = robot ? null : cmdNouvelle;
          // derniereEtape (facultatif, Immobilier) : le SITE écrit lui-même la page « Dernière étape » (et le retour sur la page) ;
          // x = { code (affiché), brut, formule, nom, robot }
          if (R.derniereEtape) { R.derniereEtape({ code: c.code, brut: c.brut, formule: c.formule, nom: c.nom, robot: !!robot }); return; }
          remplir(cmdNouvelle, nomWa);            // code en gros, motif, WhatsApp pré-rempli (code + nom), « Ouvrir Telegram »
          form.hidden = true;
          if (attente) attente.hidden = true;
          if (apres) { apres.hidden = false; if (apres.scrollIntoView) try { apres.scrollIntoView({ block: "start" }); } catch (x) {} }
          if (R.apresEnvoi) R.apresEnvoi(c);
        };
        var piege = champ("_gotcha");
        if (piege && piege.value) { fini(true); return; }   // rempli = robot : rien n'est envoyé ni gardé

        var page = champ("page"); if (page) page.value = location.href.split("#")[0];
        var donnees = new FormData(form);
        donnees.set("telephone", c.tel);
        if (R.formspree) R.formspree(donnees, c);
        donnees.set("code", c.code);              // code de commande (motif du paiement)
        // ligne prête pour le bouton d'activation du dépôt privé : le robot active CE code tel quel
        donnees.set("pour_activer", R.pourActiver ? R.pourActiver(c) : "nom: " + c.nom + " ; telephone: " + c.tel + " ; code: " + c.code);
        // e-mail automatique au client (code, prix, paiement, WhatsApp… ; langue de la page ; Ahmed en copie) : une fois par commande
        if (!enCours.email) {
          enCours.email = true;
          var j = { site: R.site, langue: c.langue, nom: c.nom, email: c.email, telephone: c.tel, code: c.code, formule: c.formule };   // telephone : carnet des commandes (16/12/2026)
          if (R.telegram) j.lien_telegram = c.tg;
          var plus = R.email ? R.email(c) : null;
          if (plus) for (var k in plus) if (Object.prototype.hasOwnProperty.call(plus, k)) j[k] = plus[k];
          envoyerEmail(j);
        }
        if (bouton) bouton.disabled = true;
        dire("", texte("envoi"));
        fetch(R.formspreeAdresse || FORMSPREE, { method: "POST", body: donnees, headers: { "Accept": "application/json" } })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            dire("ok", texte("merci"));
            fini(false);
          })
          .catch(function () {
            // § 87 : l'e-mail automatique porte déjà la commande ; site à code tapé = « Merci » comme si tout était parti
            if (modeEchec === "continuer") { if (R.type === "pass-code") dire("ok", texte("merci")); else dire("", texte("echecContinuer")); fini(false); }
            else dire("err", texte("echecReessayer"));
          })
          .then(function () { if (bouton) bouton.disabled = false; });
      });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
    else demarrer();
    // jsdom / tests : DOMContentLoaded peut être relancé à la main ; le garde « data-branche » évite un double branchement
    document.addEventListener("DOMContentLoaded", demarrer);
  }
})();
