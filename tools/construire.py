"""Construit TOUTES les pages de visa.clicvia.com à partir des fiches JSON (une seule source pour les pages, le Pass,
le robot Telegram et le robot de veille) : donnees/site.json, donnees/pays/*.json, donnees/prestataires.json, donnees/journal.json.

Usage : python tools/construire.py             -> écrit les pages
        python tools/construire.py --verifier  -> code 1 si une page écrite ne correspond plus aux fiches (page modifiée à la main)

Règles appliquées (règles communes) : une seule langue par page (français d'abord, décision d'Ahmed du 14/12/2026, § 73) ;
étapes TRÈS courtes (1 icône + 1 phrase de 12 mots au plus + 1 bouton) ; détails repliés (§ 66) ; « vérifié le » partout ;
un chiffre non vérifié sur une page officielle n'est jamais affiché comme sûr ; espaces insécables (§ 30) ; aucune donnée personnelle ;
CSP stricte sans script dans la page (§ 75) ; mention « site indépendant, non officiel » en bas de chaque page (bandeau du haut retiré le 14/12, demande d'Ahmed).
"""
import datetime as dt
import hashlib
import html
import json
import pathlib
import re
import sys

ICI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
from icones import ICONES  # noqa: E402
import pass_commun_textes as PCT  # noqa: E402  (copie du module commun du Pass, écrite par synchroniser.py ; jamais modifiée ici)

RACINE = ICI.parent
D = RACINE / "donnees"
SITE = json.loads((D / "site.json").read_text(encoding="utf-8"))
TOUS = sorted((json.loads(f.read_text(encoding="utf-8")) for f in (D / "pays").glob("*.json")), key=lambda p: p["ordre"])
# VISA.MONDE (15/12/2026) : fiches « légères » (fiche: legere) = régime, durée, frais + DT, lien officiel ; les 7 fiches détaillées restent seules
# dans le Pass, les questions, le menu et le robot Telegram.
PAYS = [p for p in TOUS if p.get("fiche") != "legere"]
LEGERS = [p for p in TOUS if p.get("fiche") == "legere"]
PAR_ID = {p["id"]: p for p in TOUS}
COURS = json.loads((D / "cours.json").read_text(encoding="utf-8")) if (D / "cours.json").exists() else None
CARTE = json.loads((D / "carte-monde.json").read_text(encoding="utf-8")) if (D / "carte-monde.json").exists() else None
CONTINENTS = [("europe-schengen", "Europe : espace Schengen"), ("europe-hors-schengen", "Europe hors Schengen"), ("afrique", "Afrique"),
              ("moyen-orient", "Moyen-Orient"), ("asie", "Asie"), ("amerique-nord", "Amérique du Nord"), ("amerique-sud", "Amérique du Sud")]
NOM_CONTINENT = dict(CONTINENTS)
# régime -> (badge, mot du filtre « type de visa »)
REGIMES = {"sans_visa": ("Sans visa", "Sans visa"), "arrivee": ("Visa à l'arrivée", "Visa à l'arrivée"),
           "evisa": ("e-Visa", "Visa électronique (e-Visa)"), "avant": ("Visa avant le départ", "Visa par dossier, avant le départ")}
SYMBOLES = {"EUR": "€", "TND": "DT"}
PREST = json.loads((D / "prestataires.json").read_text(encoding="utf-8"))
JOURNAL = json.loads((D / "journal.json").read_text(encoding="utf-8")) if (D / "journal.json").exists() else []
URL = SITE["url"].rstrip("/")
GC = "https://prix-eaux-tunisie.goatcounter.com"
CSP = ("default-src 'self'; script-src 'self' https://gc.zgo.at; style-src 'self'; font-src 'self'; img-src 'self' data: " + GC +
       "; connect-src 'self' " + GC + " https://formspree.io https://api-email.clicvia.com https://pass-compteur.clicvia.com; object-src 'none'; base-uri 'self'; form-action 'self' https://formspree.io")
NOMS_COURTS = {"etats-unis": "USA", "royaume-uni": "UK"}
# Module commun du Pass (§ 70.8, § 87) : textes communs (bloc PARCOURS) et étape de paiement (bloc PAIEMENT), lus dans la copie du site
MODULE = RACINE / "assets" / "pass-commun.js"
PARCOURS = PCT.lire(str(MODULE))
PAIEMENT = PCT.lire_paiement(str(MODULE))


def PC(cle, balise="span"):
    """Texte commun du parcours d'achat (data-pc) : réécrit par le module au chargement, écrit ici en repli (sans JavaScript)."""
    return PCT.marque(cle, ["fr"], PARCOURS, balise)


def e(s):
    return html.escape(str(s), quote=True)


def date_fr(iso):
    a, m, j = iso.split("-")
    return f"{j}/{m}/{a}"


MAJ = max(p["verifie_le"] for p in TOUS)


def ico(nom, cls="ic"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONES[nom]}</svg>'


def version(chemin):
    return hashlib.sha1((RACINE / chemin).read_bytes()).hexdigest()[:10]


def insecables(page):
    """§ 30 : nombre + unité et milliers jamais coupés, dans le TEXTE visible seulement (pas dans les attributs ni les scripts)."""
    def texte(m):
        t = m.group(0)
        t = re.sub(r"(\d) (\d{3})(?!\d)", "\\1\u202f\\2", t)
        t = re.sub(r"(\d) (DT|€|CAD|USD|£|%|jours|mois|ans|h|semaines|[A-Z]{3})(?![\w])", "\\1\u00a0\\2", t)
        t = re.sub(r"(\d) h (\d)", "\\1\u00a0h\u00a0\\2", t)
        return t
    morceaux = re.split(r"(<script\b[\s\S]*?</script>|<[^>]+>)", page)
    return "".join(x if x.startswith("<") else texte(re.match(r"[\s\S]*", x)) for x in morceaux)


# ------------------------------------------------------------------ morceaux communs ---------------------------------------
def tete(chemin, titre, description, jsonld=None, noindex=False, og_type="website"):
    url = URL + "/" + chemin
    # clicvia-ds (§ 91, lot 3, 17/12/2026) : le module commun et style.css partagent le même ?v= (empreinte des deux)
    v_css = hashlib.sha1((RACINE / "assets/clicvia-ds/clicvia-ds.css").read_bytes() + (RACINE / "assets/clicvia-ds/theme.js").read_bytes() + (RACINE / "assets/style.css").read_bytes()).hexdigest()[:10]
    v_js = version("assets/page.js")
    return f"""<!doctype html>
<html lang="fr" dir="ltr" translate="no" class="ds">
<head>
<meta charset="utf-8">
<meta name="google" content="notranslate">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="robots" content="{'noindex, ' if noindex else ''}noai, noimageai">
<title>{e(titre)}</title>
<meta name="description" content="{e(description)}">
<meta http-equiv="content-language" content="fr">
<link rel="canonical" href="{url}">
{'<script type="application/ld+json">' + json.dumps(jsonld, ensure_ascii=False, separators=(",", ":")) + '</script>' if jsonld else ''}
<meta property="og:title" content="{e(titre)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:image" content="{URL}/assets/og-image-v1.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:type" content="{og_type}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Visa Tunisie">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Visa TN">
<meta name="theme-color" content="{SITE['couleur']}">
<!-- clicvia-ds (§ 91) : design system commun de tous les sites Clicvia, police Figtree hébergée dans le site -->
<link rel="preload" href="/assets/clicvia-ds/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/clicvia-ds/clicvia-ds.css?v={v_css}">
<link rel="stylesheet" href="/assets/style.css?v={v_css}"><script defer src="/assets/clicvia-ds/theme.js?v={v_css}"></script>
<script src="/assets/page.js?v={v_js}"></script>
</head>
<body>
<header class="entete" id="entete">
  <div class="wrap">
    <a class="logo" href="/"><img class="logo-mark" src="/assets/logo.svg" alt="" width="34" height="34"><span class="logo-nom">Visa Tunisie<small>Aide au visa, pays par pays</small></span></a>
    <div class="entete-boutons">
      <a class="entete-pass" href="/pass/">Pass {SITE['pass']['visa']['prix']} DT</a>
      <button class="partager" type="button" aria-label="Partager cette page" title="Partager"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg></button>
    </div>
  </div>
  <nav class="menu" aria-label="Pays et prestataires"><div class="wrap">{menu(chemin)}</div></nav>
</header>
"""


def menu(chemin):
    liens = [("#pays", "Tous les pays"), ("carte/", "Carte")] + [(p["chemin"], NOMS_COURTS.get(p["id"], p["nom"])) for p in PAYS] + \
            [(PREST[k]["chemin"], PREST[k]["nom"].replace(" International", "")) for k in ("tlscontact", "vfs", "bls")]
    return "".join(f'<a href="/{c}"' + (' aria-current="page"' if c == chemin else "") + f">{e(n)}</a>" for c, n in liens)


def pied():
    v_avis = version("assets/avis.js")
    pays = "".join(f'<a href="/{p["chemin"]}">Visa {e(p["nom"])}</a>' for p in PAYS)
    prest = "".join(f'<a href="/{PREST[k]["chemin"]}">{e(PREST[k]["nom"])} Tunisie</a>' for k in ("tlscontact", "vfs", "bls"))
    return f"""<footer id="pied" class="ds-pied">
  <div class="wrap">
    <a class="ds-signature" href="https://clicvia.com/" rel="noopener">Clicvia</a>
    <div class="pied-logo"><img src="/assets/logo.svg" alt="" width="24" height="24"> Visa Tunisie</div>
    <nav aria-label="Pages du site">{pays}{prest}
      <a href="/#pays">Tous les pays ({len(TOUS)})</a><a href="/carte/">Carte des visas</a>
      <a href="/pass/">Pass Visa</a><a href="/pass/exemple/">Pass d'exemple</a><a href="/questions/">J'ai une question</a>
      <a href="/journal/">Journal des vérifications</a><a href="/arnaques/">Arnaques à éviter</a><a href="/a-propos/">Comment fonctionne le site ?</a>
      <a href="/#avis">Votre avis</a>{'<a href="/video/">Vidéo de présentation</a>' if (RACINE / "tools" / "page_video.json").exists() else ""}
      <a href="https://clicvia.com/" rel="noopener" target="_blank">Tous nos services</a>
      <a href="https://clicvia.com/confidentialite/" rel="noopener" target="_blank">Confidentialité</a>
      <a href="https://clicvia.com/conditions/" rel="noopener" target="_blank">Conditions d'utilisation</a>
    </nav>
    <p class="mention-non-officiel">{e(SITE['non_officiel'])} Nous ne vendons ni rendez-vous ni visa et n'encaissons aucun frais de visa : seul le consulat décide.</p>
    <p>Dernière vérification des fiches : {date_fr(MAJ)}. En cas de doute, la page officielle indiquée fait foi.</p>
    <p>Icônes : Tabler Icons (licence MIT). © 2026 Visa Tunisie (Clicvia) — tous droits réservés.</p>
  </div>
</footer>
<script src="/assets/avis.js?v={v_avis}" defer></script>
<script data-goatcounter="{GC}/count" async src="https://gc.zgo.at/count.js"></script>
</body>
</html>
"""


def page(chemin, titre, description, corps, jsonld=None, noindex=False, scripts=()):
    s = "".join(f'<script src="/assets/{x}?v={version("assets/" + x)}" defer></script>\n' for x in scripts)
    return insecables(tete(chemin, titre, description, jsonld, noindex) + corps + s + pied())


def fil(*morceaux):
    liens = ['<a href="/">Accueil</a>'] + [f'<a href="/{c}">{e(n)}</a>' if c else e(n) for c, n in morceaux]
    return '<p class="fil">' + " › ".join(liens) + "</p>"


def etat(p):
    if p.get("etat") == "en_verification":
        return (f'<p class="etat etat-verif" role="status">{ico("clock", "ic-mini")} En cours de vérification : la page officielle a changé. '
                f'Suivez le lien officiel ci-dessous.</p>')
    return f'<p class="etat etat-ok">{ico("shield-check", "ic-mini")} Vérifié le {date_fr(p["verifie_le"])}</p>'


def valeur(x, avec_quoi=True):
    """Affichage d'une information selon son état : « sur » (lu sur la page officielle), « confirmer » (à confirmer), « verifier » (non vérifié)."""
    quoi = f'<span class="quoi">{e(x["quoi"])}</span> ' if avec_quoi and x.get("quoi") else ""
    src = x.get("source") or ""
    lien = f' <a href="{e(src)}" rel="noopener" target="_blank">site officiel</a>' if src else " site officiel"
    note = f'<span class="note">{e(x["note"])}</span>' if x.get("note") else ""
    if x["statut"] == "sur":
        return f'{quoi}<b>{e(x.get("montant") or x.get("adresse") or x.get("texte"))}</b> <span class="badge ok">vérifié</span>{note}'
    if x["statut"] == "confirmer" and (x.get("montant") or x.get("adresse") or x.get("texte")):
        return f'{quoi}<b>{e(x.get("montant") or x.get("adresse") or x.get("texte"))}</b> <span class="badge doute">à confirmer sur le{lien}</span>{note}'
    return f'{quoi}<span class="badge doute">À vérifier sur le{lien}</span>{note}'


def ecrans(liste, id_):
    """Étapes « une par écran » (1 icône + 1 phrase + 1 bouton) : toutes visibles sans JavaScript ; page.js n'en montre qu'une à la fois."""
    items = []
    for i, x in enumerate(liste, 1):
        bouton = (f'<a class="btn" href="{e(x["lien"])}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">{e(x["bouton"])}</a>'
                  if x.get("lien") else "")
        detail = f'<p class="ecran-detail">{e(x["detail"])}</p>' if x.get("detail") else ""
        items.append(f'<li class="ecran"><span class="ecran-num">Étape {i} / {len(liste)}</span>{ico(x["icone"], "ic-grand")}'
                     f'<p class="ecran-texte">{e(x["texte"])}</p>{detail}{bouton}</li>')
    return f'<ol class="ecrans" id="{id_}" data-ecrans>{"".join(items)}</ol>'


def replie(titre, contenu, nombre=None, ouvert=False, id_=None):
    n = f' <span class="nb">{nombre}</span>' if nombre is not None else ""
    return (f'<details class="carte repli"{" open" if ouvert else ""}{f" id={chr(34)}{id_}{chr(34)}" if id_ else ""}>'
            f'<summary><h2>{e(titre)}{n}</h2></summary><div class="repli-corps">{contenu}</div></details>')


def drapeau(p):
    """Petit drapeau du pays sur ses boutons (demande d'Ahmed 14/12/2026 ; flag-icons MIT, assets/drapeaux/LICENCE.txt)."""
    return f'<img class="drapeau" src="/assets/drapeaux/{p["id"]}.svg" alt="" width="24" height="18" loading="lazy">'


def boutons_achat(pays_id=None, nom=None, exemple=True):
    """Pass + « Voir un Pass d'exemple » sur la MÊME ligne (demande d'Ahmed 14/12/2026), puis « J'ai une question »."""
    cible = f"/pass/?pays={pays_id}" if pays_id else "/pass/"
    quoi = f"Pass {e(nom)}" if nom else "Pass Visa"
    ex = (f'<a class="btn second" href="/pass/exemple/" data-clic="gratuit-exemple">{ico("eye", "ic-mini")} Voir un Pass d\'exemple</a>'
          if exemple else "")
    return (f'<div class="achat-ligne achat-pass"><a class="btn or" href="{cible}" data-clic="pass-vers-achat{("-" + pays_id) if pays_id else ""}">'
            f'{ico("shopping-cart", "ic-mini")} {quoi} : {SITE["pass"]["visa"]["prix"]} DT</a>{ex}</div>'
            f'<div class="achat-ligne"><a class="btn second" href="/questions/{("?pays=" + pays_id) if pays_id else ""}" data-clic="gratuit-question">'
            f'{ico("message-question", "ic-mini")} J\'ai une question</a></div>')


def avis():
    return """<section class="carte avis" id="avis" aria-labelledby="avis-titre">
  <h2 id="avis-titre">Votre avis</h2>
  <p class="avis-intro">Une erreur, une idée, un changement vu sur une page officielle ? Écrivez-nous : chaque message est lu.</p>
  <form id="avis-form" action="https://formspree.io/f/mwlpakqj" method="POST">
    <label class="avis-etiquette" for="avis-message">Votre message</label>
    <textarea id="avis-message" name="message" required maxlength="1000" rows="4" data-ph-fr="Ce qui manque, une erreur à corriger…"></textarea>
    <span class="avis-compte" id="avis-compte" aria-live="off">0 / 1000</span>
    <label class="avis-etiquette" for="avis-email">Votre e-mail (obligatoire, pour vous répondre)</label>
    <input type="email" id="avis-email" name="email" autocomplete="email" required maxlength="200" data-ph-fr="nom@example.com">
    <input type="hidden" name="site" value="Visa Tunisie">
    <input type="hidden" name="page" value="">
    <input type="hidden" name="_subject" value="Avis — Visa Tunisie">
    <input type="text" name="_gotcha" class="avis-piege" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="avis-actions">
      <button type="submit" class="avis-envoyer btn">Envoyer</button>
      <span id="avis-status" role="status" aria-live="polite"></span>
    </div>
    <p class="avis-mention">Votre message est envoyé au créateur du site. Rien n'est envoyé sans clic sur « Envoyer ». N'écrivez jamais votre numéro de passeport.</p>
  </form>
</section>"""


# ------------------------------------------------------------------ VISA.MONDE : régimes, frais en DT, fiches légères, carte --------
def centre_cle(p):
    """Où se dépose le dossier (filtre « Visa par dossier ») : tlscontact, vfs, bls, almaviva, ambassade, autre."""
    if p.get("fiche") != "legere":
        return p.get("prestataire") or "ambassade"
    c = (p.get("centre") or "").lower()
    for cle, mot in (("vfs", "vfs"), ("tlscontact", "tlscontact"), ("bls", "bls"), ("almaviva", "almaviva")):
        if mot in c:
            return cle
    return "ambassade" if re.search(r"ambassade|consulat", c) else "autre"


CENTRES = [("tlscontact", "TLScontact"), ("vfs", "VFS Global"), ("bls", "BLS"), ("almaviva", "Almaviva"), ("ambassade", "ambassade ou consulat"),
           ("autre", "agence ou parrain")]


def badge_regime(p, petit=False):
    r = p["regime"]
    return f'<span class="badge-regime r-{r}{" petit" if petit else ""}">{e(REGIMES[r][0])}</span>'


def sous_titre(p):
    """Petite ligne sous le nom du pays sur son bouton : où déposer (visa avant), sinon la durée."""
    if p.get("fiche") != "legere":
        return prest_nom(p) if p.get("prestataire") else "Ambassade"
    if p["regime"] == "avant":
        return dict(CENTRES)[centre_cle(p)].capitalize() if centre_cle(p) not in ("vfs", "tlscontact", "bls") else dict(CENTRES)[centre_cle(p)]
    return p.get("duree") or ""


def norm(t):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


def bouton_pays(p):
    return (f'<a class="pays-btn" href="/{p["chemin"]}" data-continent="{p["continent"]}" data-type="{p["regime"]}" data-centre="{centre_cle(p)}" '
            f'data-nom="{e(norm(p["nom"]))}"><span class="pays-nom">{drapeau(p)}{e(p["nom"])}</span>{badge_regime(p, True)}'
            f'<span class="pays-prest">{e(sous_titre(p))}</span></a>')


def arrondi_dt(v):
    """Équivalent indicatif : jamais présenté comme exact (moins de 20 DT : à l'unité ; moins de 200 : à 5 DT ; sinon à 10 DT)."""
    if v < 20:
        return max(1, round(v))
    if v < 200:
        return int(5 * round(v / 5))
    return int(10 * round(v / 10))


def nombre(n):
    n = int(n) if float(n).is_integer() else n
    return f"{n:,}".replace(",", " ").replace(".", ",") if isinstance(n, int) else str(n).replace(".", ",")


def montant_txt(x):
    if x["montant"] == 0:
        return "Gratuit"
    return f'{nombre(x["montant"])} {SYMBOLES.get(x["monnaie"], x["monnaie"])}'


def taux_dt(monnaie):
    """(DT pour 1 unité, croisé par la BCE ?) ou (None, False) si la monnaie n'est pas connue."""
    if not COURS:
        return None, False
    if monnaie in COURS["taux"]:
        return COURS["taux"][monnaie], False
    if monnaie in COURS.get("croises", {}):
        return COURS["croises"][monnaie], True
    return None, False


def equivalent_dt(x):
    """« ≈ N DT (cours BCT du JJ/MM/AAAA) » pour un montant en devise ; rien pour un montant en dinars, gratuit ou non vérifié."""
    if not x.get("montant") or x["monnaie"] == "TND" or x["statut"] == "verifier":
        return ""
    t, croise = taux_dt(x["monnaie"])
    if t is None:
        return ""
    return (f' <span class="dt">≈ {arrondi_dt(x["montant"] * t)} DT <small>(cours BCT du {date_fr(COURS["date"])}'
            f'{", croisé avec la BCE" if croise else ""})</small></span>')


def frais_leger(x, officiel):
    quoi = f'<span class="quoi">{e(x["quoi"])}</span> '
    src = x.get("source") or officiel
    note = f'<span class="note">{e(x["note"])}</span>' if x.get("note") else ""
    if x["statut"] == "verifier" or x.get("montant") is None:
        return f'{quoi}<span class="badge doute">Prix à vérifier sur le <a href="{e(src)}" rel="noopener" target="_blank">site officiel</a></span>'
    badge = ('<span class="badge ok">vérifié</span>' if x["statut"] == "sur" else
             f'<span class="badge doute">à confirmer sur le <a href="{e(src)}" rel="noopener" target="_blank">site officiel</a></span>')
    return f'{quoi}<b>{e(montant_txt(x))}</b>{equivalent_dt(x)} {badge}{note}'


def titre_leger(p):
    n = p["nom"]
    if p["regime"] == "sans_visa":
        choix = [f"{n} sans visa pour les Tunisiens : durée et règles", f"{n} sans visa pour les Tunisiens", f"{n} : sans visa pour Tunisiens"]
    else:
        mot = {"evisa": "e-visa", "arrivee": "visa à l'arrivée", "avant": "démarches"}[p["regime"]]
        choix = [f"Visa {n} pour Tunisiens : {mot}, prix en DT", f"Visa {n} pour Tunisiens : prix en DT", f"Visa {n} pour Tunisiens"]
    return next(t for t in choix if len(t) <= 60)


def description_legere(p):
    r = {"sans_visa": "sans visa", "evisa": "visa électronique (e-visa)", "arrivee": "visa à l'arrivée", "avant": "visa à demander avant le départ"}[p["regime"]]
    d = (f"{p['nom']} pour un passeport tunisien : {r}" + (f", {p['duree']}" if p.get("duree") and p["duree"] != "selon le visa" else "") +
         ". Frais en dinars, lien officiel, vérifié le " + date_fr(p["verifie_le"]) + ".")
    return d if len(d) <= 155 else d[:150].rsplit(" ", 1)[0] + "…"


def page_legere(p):
    off = p["liens"][0]["url"] if p.get("liens") else ""
    doute = "" if p["regime_statut"] == "sur" else (f' <span class="badge doute">à confirmer sur le <a href="{e(off)}" rel="noopener" target="_blank">site officiel</a></span>'
                                                     if off else ' <span class="badge doute">à confirmer auprès de l\'ambassade</span>')
    lignes = [f'<li>{ico("clock", "ic-mini")}<span><b>Durée</b> : {e(p.get("duree") or "à vérifier")}</span></li>',
              f'<li>{ico("file-text", "ic-mini")}<span><b>Démarche</b> : {e(p["demarche"])}</span></li>']
    k = centre_cle(p)
    if p["regime"] == "avant" and p.get("centre"):
        lien_c = (f' <a href="/{PREST[k]["chemin"]}">Fiche {e(PREST[k]["nom"])} →</a>' if k in PREST and PREST[k].get("chemin") else "")
        lignes.append(f'<li>{ico("map-pin", "ic-mini")}<span><b>Dossier déposé chez</b> : {e(p["centre"])}'
                      f'{"" if p.get("centre_statut") == "sur" else " (à confirmer)"}{lien_c}</span></li>')
    if not p["frais"]:
        lignes.append(f'<li>{ico("coin", "ic-mini")}<span><b>Frais de visa</b> : aucun</span></li>')
    note = f'<p class="note">{e(p["note"])}</p>' if p.get("note") else ""
    bouton = (f'<p><a class="btn" href="{e(off)}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">{ico("world", "ic-mini")} Page officielle</a></p>'
              if off else "")
    schengen = ""
    if p["continent"] == "europe-schengen":
        schengen = ('<p class="petit">Visa Schengen : mêmes règles et mêmes pièces de base que pour la France ou l\'Allemagne. '
                    '<a href="/visa-france/">Voir la fiche détaillée Visa France →</a></p>')
    frais = "<ul class='lignes'>" + "".join(f'<li>{ico("coin", "ic-mini")}<span>{frais_leger(x, off)}</span></li>' for x in p["frais"]) + "</ul>"
    frais += ('<p class="petit">« ≈ » : équivalent indicatif en dinars, arrondi, au cours moyen publié par la Banque centrale de Tunisie '
              '(croisé avec la Banque centrale européenne pour les monnaies que la BCT ne publie pas). Le montant payé le jour même peut différer.</p>'
              if any(equivalent_dt(x) for x in p["frais"]) else "")
    docs = "<ul class='cases'>" + "".join(f"<li>{e(x)}</li>" for x in p["documents"]) + "</ul>"
    liens = "<ul class='lignes'>" + "".join(f'<li>{ico("world", "ic-mini")}<a href="{e(x["url"])}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">{e(x["quoi"])}</a></li>' for x in p["liens"]) + "</ul>"
    sources = "<ul class='lignes'>" + "".join(
        f'<li>{ico("eye" if s["robot"] else "search", "ic-mini")}<span><a href="{e(s["url"])}" rel="noopener" target="_blank">{e(court(s["url"]))}</a> — '
        f'{"relue chaque jour par notre robot" if s["robot"] else e(s.get("raison", "contrôlée par la Veille IA"))}</span></li>' for s in p["veille"]) + "</ul>"
    voisins = [x for x in TOUS if x["continent"] == p["continent"] and x["id"] != p["id"]]
    autres = "<div class='pays-grille'>" + "".join(bouton_pays(x) for x in sorted(voisins, key=lambda x: norm(x["nom"]))) + "</div>"
    reponse = {"sans_visa": f"Non : un Tunisien entre sans visa ({p.get('duree')}).", "evisa": "Oui : un visa électronique (e-visa) à demander en ligne avant le départ.",
               "arrivee": "Un visa est remis à l'arrivée, sans démarche avant le départ.", "avant": "Oui : un visa à demander avant le départ."}[p["regime"]]
    if p["regime_statut"] != "sur":
        reponse += " À confirmer sur le site officiel."
    jsonld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Visa Tunisie", "item": URL + "/"},
            {"@type": "ListItem", "position": 2, "name": "Visa " + p["nom"], "item": f'{URL}/{p["chemin"]}'}]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": f"Faut-il un visa pour aller en {p['nom']} avec un passeport tunisien ?",
                                              "acceptedAnswer": {"@type": "Answer", "text": reponse + " " + p["demarche"]}}]}]}
    corps = f"""<section class="hero"><div class="wrap">
  {fil(("?continent=" + p["continent"] + "#pays", NOM_CONTINENT[p["continent"]]), (None, "Visa " + p["nom"]))}
  <h1>Visa {e(p["nom"])} pour les Tunisiens</h1>
  <p class="intro">Passeport tunisien ordinaire, voyage touristique : ce qu'il faut, combien ça coûte, le lien officiel.</p>
  {etat(p)}
</div></section>
<main class="wrap chevauche">
  <section class="carte" aria-labelledby="bref-titre">
    <h2 id="bref-titre">En bref</h2>
    <p class="regime-ligne">{badge_regime(p)}{doute}</p>
    <ul class="lignes">{"".join(lignes)}</ul>
    {note}
    {bouton}
    {schengen}
  </section>
  {replie("Combien ça coûte", frais, len(p["frais"]), ouvert=True) if p["frais"] else ""}
  {replie("Documents principaux", docs, len(p["documents"])) if p["documents"] else ""}
  {replie("Liens officiels", liens, len(p["liens"]))}
  {replie("Sources et vérification", sources + f'<p class="petit">Dernière vérification : {date_fr(p["verifie_le"])}. <a href="/journal/">Journal des vérifications</a></p>', len(p["veille"]))}
  {replie("Autres pays : " + NOM_CONTINENT[p["continent"]], autres, len(voisins))}
  <p class="centre petit"><a href="/carte/">Carte des visas pour les Tunisiens →</a> · <a href="/#pays">Tous les pays →</a></p>
</main>
"""
    return page(p["chemin"], p.get("titre") or titre_leger(p), p.get("description") or description_legere(p), corps, jsonld)


def choix_pays():
    """Bloc « Choisissez votre pays » de l'accueil : barre de filtres titrée en haut (solution des annuaires, 08/12/2026 :
    [Rechercher] [Continent] [Type de visa] + affichage), groupes par continent repliés (§ 66), liste A à Z faite par assets/filtres.js.
    Sans JavaScript : tous les groupes restent ouvrables, chaque bouton est un lien."""
    groupes = []
    for i, (cle, nom) in enumerate(CONTINENTS):
        liste = sorted((p for p in TOUS if p["continent"] == cle), key=lambda p: norm(p["nom"]))
        if not liste:
            continue
        groupes.append(f'<details class="groupe" data-groupe="{cle}"{" open" if i == 0 else ""}><summary><h3>{e(nom)} <span class="nb">{len(liste)}</span></h3></summary>'
                       f'<div class="pays-grille">{"".join(bouton_pays(p) for p in liste)}</div></details>')
    o_cont = "".join(f'<option value="{k}">{e(n)}</option>' for k, n in CONTINENTS)
    o_type = "".join(f'<option value="{k}">{e(v[1])}</option>' for k, v in REGIMES.items())
    o_type += "".join(f'<option value="avant-{k}">Par dossier, chez {e(n)}</option>' for k, n in CENTRES if any(centre_cle(p) == k and p["regime"] == "avant" for p in TOUS))
    legende = " ".join(f'<span class="badge-regime r-{k} petit">{e(v[0])}</span>' for k, v in REGIMES.items())
    return f"""<section class="carte" aria-labelledby="choix-titre" id="pays">
    <h2 id="choix-titre">Choisissez votre pays <span class="nb">{len(TOUS)}</span></h2>
    <p class="petit">Pour un passeport tunisien : {legende} · <a href="/carte/">Voir la carte du monde →</a></p>
    <form class="filtres" id="filtres" role="search" aria-label="Trouver un pays" novalidate>
      <div class="champ"><label for="f-q">Rechercher</label><input id="f-q" name="q" type="search" placeholder="Nom du pays" autocomplete="off" maxlength="40"></div>
      <div class="champ"><label for="f-continent">Continent</label><select id="f-continent" name="continent"><option value="">Tous les continents</option>{o_cont}</select></div>
      <div class="champ"><label for="f-type">Type de visa</label><select id="f-type" name="type"><option value="">Tous les types</option>{o_type}</select></div>
      <div class="champ"><label for="f-ordre">Affichage</label><select id="f-ordre" name="ordre"><option value="">Par continent</option><option value="az">De A à Z</option></select></div>
    </form>
    <p class="filtres-resultat" id="filtres-resultat" role="status" aria-live="polite"></p>
    <div id="groupes">{"".join(groupes)}</div>
    <div class="pays-grille" id="liste-az" hidden></div>
  </section>"""


def page_carte():
    """Carte du monde (page à part : l'accueil reste léger) : chaque pays de nos fiches colorié selon son régime et relié à sa fiche ;
    fond Natural Earth 1:110m (domaine public) préparé par tools/carte_monde.mjs ; liste équivalente pour les lecteurs d'écran."""
    par_num = {p["iso_num"]: p for p in TOUS}
    formes = []
    for num, d in CARTE["pays"].items():
        p = par_num.get(num)
        if p:
            formes.append(f'<a href="/{p["chemin"]}" aria-label="{e(p["nom"])} : {e(REGIMES[p["regime"]][0])}"><path class="r-{p["regime"]}" d="{d}"><title>{e(p["nom"])} : {e(REGIMES[p["regime"]][0])}</title></path></a>')
        elif num == "788":
            formes.append(f'<path class="tn" d="{d}"><title>Tunisie</title></path>')
        else:
            formes.append(f'<path class="hors" d="{d}"/>')
    for num, (x, y) in CARTE["points"].items():
        p = par_num.get(num)
        if p:
            formes.append(f'<a href="/{p["chemin"]}" aria-label="{e(p["nom"])} : {e(REGIMES[p["regime"]][0])}"><circle class="r-{p["regime"]} point" cx="{x}" cy="{y}" r="5">'
                          f'<title>{e(p["nom"])} : {e(REGIMES[p["regime"]][0])}</title></circle></a>')
    legende = "".join(f'<li><span class="pastille r-{k}"></span>{e(v[0])} <span class="nb">{sum(p["regime"] == k for p in TOUS)}</span></li>' for k, v in REGIMES.items())
    legende += '<li><span class="pastille hors"></span>Pas encore de fiche</li><li><span class="pastille tn"></span>Tunisie</li>'
    listes = "".join(
        replie(f"{v[0]}", "<ul class='lignes'>" + "".join(f'<li>{drapeau(p)}<a href="/{p["chemin"]}">{e(p["nom"])}</a></li>'
                                                          for p in sorted((p for p in TOUS if p["regime"] == k), key=lambda p: norm(p["nom"]))) + "</ul>",
               sum(p["regime"] == k for p in TOUS))
        for k, v in REGIMES.items())
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Carte des visas"))}
  <h1>Carte des visas pour les Tunisiens</h1>
  <p class="intro">Touchez un pays pour ouvrir sa fiche : sans visa, visa à l'arrivée, e-visa ou visa avant le départ.</p>
  <span class="maj">Fiches vérifiées le {date_fr(MAJ)}</span>
</div></section>
<main class="wrap chevauche">
  <section class="carte carte-bloc" aria-labelledby="carte-titre">
    <h2 id="carte-titre">Le monde, vu avec un passeport tunisien</h2>
    <ul class="legende">{legende}</ul>
    <div class="zoom" id="zoom"><button type="button" class="btn second" data-zoom="1" aria-label="Agrandir la carte">+</button><button type="button" class="btn second" data-zoom="-1" aria-label="Réduire la carte">−</button></div>
    <div class="carte-cadre" id="carte-cadre"><svg class="carte-monde" id="carte-monde" viewBox="0 0 {CARTE["largeur"]} {CARTE["hauteur"]}" role="img" aria-labelledby="carte-svg-titre">
<title id="carte-svg-titre">Carte du monde des visas pour les Tunisiens ; la même information est dans la liste sous la carte.</title>
{"".join(formes)}
</svg></div>
    <p class="petit">Fond de carte : Natural Earth (domaine public). Les petits pays sont des points. Frontières simplifiées, sans valeur officielle.</p>
  </section>
  <section aria-labelledby="liste-titre">
    <h2 class="titre-section" id="liste-titre">Les mêmes pays, en liste</h2>
    {listes}
  </section>
  <p class="centre"><a class="btn second" href="/#pays">Chercher un pays (filtres) →</a></p>
</main>
"""
    return page("carte/", "Carte des visas pour les Tunisiens : sans visa, e-visa",
                f"Carte du monde des visas pour un passeport tunisien : {len(TOUS)} pays, sans visa, visa à l'arrivée, e-visa ou visa avant le départ, avec frais en dinars.",
                corps, scripts=("carte.js",))


# ------------------------------------------------------------------ pages -------------------------------------------------
def accueil():
    prest = "".join(
        f'<a class="carte outil" href="/{PREST[k]["chemin"]}">{ico("calendar-event")}<span><h3>{e(PREST[k]["nom"])}</h3>'
        f'<p>{e(", ".join(x["nom"].split(" (")[0] for x in PREST[k]["pays"][:4]))}{"…" if len(PREST[k]["pays"]) > 4 else ""}</p></span><span class="fleche">→</span></a>'
        for k in ("tlscontact", "vfs", "bls"))
    comment = ('<ol class="etapes-courtes"><li>Choisissez votre pays.</li><li>Suivez les 3 étapes et le lien officiel.</li>'
               '<li>Préparez vos documents, puis réservez vous-même.</li></ol>')
    arn = "<ul class='puces'>" + "".join(f"<li>{e(a)}</li>" for a in SITE["arnaques"]) + "</ul><p><a href='/arnaques/'>Toutes les arnaques à éviter →</a></p>"
    jsonld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebSite", "name": "Visa Tunisie", "url": URL + "/", "inLanguage": "fr",
         "isPartOf": {"@type": "WebSite", "name": "Clicvia", "url": "https://clicvia.com/"},
         "publisher": {"@type": "Organization", "name": "Clicvia", "url": "https://clicvia.com/"}},
        {"@type": "ItemList", "name": "Visa depuis la Tunisie, pays par pays", "itemListElement": [
            {"@type": "ListItem", "position": i, "name": "Visa " + p["nom"], "url": f'{URL}/{p["chemin"]}'} for i, p in enumerate(TOUS, 1)]}]}
    corps = f"""<section class="hero"><div class="wrap">
  <h1>{e(SITE['titre'])}</h1>
  <p class="intro">Pour chaque pays : type de visa, lien officiel, frais en dinars et documents.</p>
  <span class="maj">Fiches vérifiées le {date_fr(MAJ)}</span>
</div></section>
<main class="wrap chevauche">
  {choix_pays()}
  <section aria-labelledby="prest-titre">
    <h2 class="titre-section" id="prest-titre">Rendez-vous par prestataire</h2>
    <div class="outils">{prest}</div>
  </section>
  <section class="carte pass-encart">
    <h2>{ico("file-check", "ic-mini")} Le Pass d'exemple, ouvert à tous</h2>
    <p>Visa France, tourisme, salarié : documents, rendez-vous écran par écran, contrôle du dossier, coût, feuille à imprimer.</p>
    <div class="achat-ligne"><a class="btn" href="/pass/exemple/" data-clic="gratuit-exemple">Voir le Pass d'exemple</a>
    <a class="btn or" href="/pass/" data-clic="pass-vers-achat">Pass Visa : {SITE['pass']['visa']['prix']} DT</a></div>
    <p class="petit">Pass disponible pour : {", ".join(e(p["nom"]) for p in PAYS)}.</p>
  </section>
  {replie("Comment ça marche ?", comment, 3)}
  {replie("Arnaques à éviter", arn, len(SITE["arnaques"]))}
  <section class="carte">
    <h2>{ico("history", "ic-mini")} Vérifié, daté, sourcé</h2>
    <p>Chaque fiche montre sa date de vérification et le lien de la page officielle. Une page officielle qui change est signalée tout de suite.</p>
    <p class="liens"><a href="/journal/">Journal des vérifications →</a> · <a href="/a-propos/">Comment fonctionne le site ? →</a></p>
  </section>
  {avis()}
</main>
"""
    return page("", SITE["titre"], SITE["description"], corps, jsonld, scripts=("filtres.js",))


def prest_nom(p):
    k = p.get("prestataire")
    if not k:
        return "Ambassade et rendez-vous en ligne"
    return PREST[k]["nom"]


def court(u):
    return re.sub(r"^https?://(www\.)?", "", u)[:60]


# Modèles gratuits de documents.clicvia.com (15/12/2026, LIENS.SITES : relier les sites). Pages françaises (fr/) ; une fois par page (§ 42) ;
# clic compté « clic/lien-site-documents-<slug> » (page.js). Fiche pays : "modeles": [{"slug", "doc": n° du document (1 = premier) dans la liste du Pass}].
DOCUMENTS_SITE = "https://documents.clicvia.com/fr/"
MODELES = {"attestation-de-prise-en-charge": "Attestation de prise en charge", "attestation-de-travail": "Attestation de travail",
           "demande-de-conge": "Demande de congé", "autorisation-de-voyage-mineur": "Autorisation de voyage d'un mineur",
           "declaration-sur-l-honneur": "Déclaration sur l'honneur"}


def lien_modele(slug, texte=None):
    return (f'<a href="{DOCUMENTS_SITE}{slug}/" rel="noopener" target="_blank" data-clic="lien-site-documents-{slug}">'
            f'{e(texte or MODELES[slug])}</a>')


def ligne_modeles(p):
    """Petite ligne sous « Documents à préparer » : les noms des modèles seulement (jamais la liste du Pass)."""
    m = p.get("modeles") or []
    if not m:
        return ""
    return (f'<p class="petit modeles">{ico("file-text", "ic-mini")} Modèles gratuits à remplir (documents.clicvia.com) : '
            + " · ".join(lien_modele(x["slug"]) for x in m) + "</p>")


def page_pays(p):
    k = p.get("prestataire")
    prest_lien = f'<a href="/{PREST[k]["chemin"]}">{e(PREST[k]["nom"])}</a>' if k and PREST[k].get("chemin") else e(prest_nom(p))
    depots = "<ul class='lignes'>" + "".join(f'<li>{ico("map-pin", "ic-mini")}<span><b>{e(x["ville"])}</b> : {valeur({**x, "quoi": ""}, False)}</span></li>'
                                           for x in p["depots"]) + "</ul>"
    frais = "<ul class='lignes'>" + "".join(f'<li>{ico("coin", "ic-mini")}<span>{valeur(x)}</span></li>' for x in p["frais"]) + "</ul>"
    # Décision d'Ahmed 14/12/2026 : notre liste, pas un bouton vers la liste officielle (sinon le Pass ne sert plus).
    # Gratuit = les 3 premiers documents ; le reste et la liste propre à la situation sont dans le Pass ; source officielle en petit.
    vus, reste = p["documents"][:3], len(p["documents"]) - 3
    source = p.get("documents_source") or p["liens"][0]["url"]
    docs = ("<ul class='cases'>" + "".join(f"<li>{e(x)}</li>" for x in vus) + "</ul>" + ligne_modeles(p) +
            ("<ul class='cases cases-floues' aria-hidden='true'>" + "<li>Document réservé au Pass</li>" * min(reste, 3) + "</ul>" if reste > 0 else "") +
            f'<p class="note">{ico("file-check", "ic-mini")} {"+ " + str(reste) + " autres documents et " if reste > 0 else ""}la liste propre à votre situation '
            f'(salarié, étudiant, retraité…), cochée une par une, dans le Pass {e(p["nom"])}.</p>' +
            boutons_achat(p["id"], p["nom"]) +
            f'<p class="petit source-officielle"><a href="{e(source)}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">Source officielle</a>'
            f' · vérifié le {date_fr(p["verifie_le"])}</p>')
    regles = "<ul class='puces'>" + "".join(f"<li>{e(x)}</li>" for x in p["regles"]) + "</ul>"
    liens = "<ul class='lignes'>" + "".join(f'<li>{ico("world", "ic-mini")}<a href="{e(x["url"])}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">{e(x["quoi"])}</a></li>' for x in p["liens"]) + "</ul>"
    rv = p["rendez_vous"]
    rv_html = f'<p>{valeur({**rv, "quoi": ""}, False)}</p>' + (
        f'<p><a class="btn" href="{e(rv["url"])}" rel="noopener" target="_blank" data-clic="gratuit-lien-rendez-vous">Lien officiel du rendez-vous</a></p>' if rv.get("url") else "")
    sources = "<ul class='lignes'>" + "".join(
        f'<li>{ico("eye" if s["robot"] else "search", "ic-mini")}<span><a href="{e(s["url"])}" rel="noopener" target="_blank">{e(court(s["url"]))}</a> — '
        f'{"relue chaque jour par notre robot" if s["robot"] else e(s.get("raison", "contrôlée par la Veille IA"))}</span></li>' for s in p["veille"]) + "</ul>"
    aussi = f'<p class="petit">{e(p["aussi"])}</p>' if p.get("aussi") else ""
    faq = [("Où déposer la demande de visa " + p["nom"] + " en Tunisie ?",
            " ; ".join(f'{x["ville"]} : {x["adresse"]}' + ("" if x["statut"] == "sur" else " (à confirmer sur le site officiel)") for x in p["depots"])),
           ("Combien coûte le visa " + p["nom"] + " depuis la Tunisie ?",
            " ; ".join(f'{x["quoi"]} : {x["montant"]}' + ("" if x["statut"] == "sur" else " (à confirmer sur le site officiel)") for x in p["frais"] if x.get("montant"))),
           ("Comment prendre rendez-vous pour le visa " + p["nom"] + " ?", " ".join(x["texte"] for x in p["etapes"]))]
    jsonld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Visa Tunisie", "item": URL + "/"},
            {"@type": "ListItem", "position": 2, "name": "Visa " + p["nom"], "item": f'{URL}/{p["chemin"]}'}]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": r}} for q, r in faq if r]}]}
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Visa " + p["nom"]))}
  <h1>Visa {e(p["nom"])} depuis la Tunisie</h1>
  <p class="intro">{e(p["visa"])}. Dossier reçu par {prest_lien}, décision : {e(p["decide"])}.</p>
  {etat(p)}
</div></section>
<main class="wrap chevauche">
  <section class="carte" aria-labelledby="etapes-titre">
    <h2 id="etapes-titre">En 3 étapes</h2>
    {ecrans(p["etapes"], "etapes-" + p["id"])}
    {aussi}
  </section>
  {boutons_achat(p["id"], p["nom"])}
  {replie("Rendez-vous", rv_html, ouvert=True)}
  {replie("Où déposer le dossier", depots, len(p["depots"]))}
  {replie("Combien ça coûte", frais, len(p["frais"]))}
  {replie("Documents à préparer", docs, len(p["documents"]), ouvert=True, id_="documents")}
  {replie("Règles à connaître", regles, len(p["regles"]))}
  {replie("Liens officiels", liens, len(p["liens"]))}
  {replie("Sources et vérification", sources + f'<p class="petit">Dernière vérification : {date_fr(p["verifie_le"])}. <a href="/journal/">Journal des vérifications</a></p>', len(p["veille"]))}
  <section class="carte pass-encart">
    <h2>{ico("file-check", "ic-mini")} Votre dossier {e(p["nom"])}, sans erreur</h2>
    <p>Liste à votre nom, rendez-vous écran par écran, contrôle du dossier avant le dépôt.</p>
    {boutons_achat(p["id"], p["nom"])}
  </section>
</main>
"""
    return page(p["chemin"], p["titre"], p["description"], corps, jsonld)


def page_prestataire(k):
    x = PREST[k]
    lignes = []
    for y in x["pays"]:
        fiche = f' <a href="/{PAR_ID[y["fiche"]]["chemin"]}">Fiche {e(PAR_ID[y["fiche"]]["nom"])} →</a>' if y.get("fiche") else ""
        lignes.append(f'<li>{ico("world", "ic-mini")}<span><b>{e(y["nom"])}</b> : {e(y["detail"])}. '
                      f'<a href="{e(y["url"])}" rel="noopener" target="_blank" data-clic="gratuit-lien-officiel">Lien officiel</a>.{fiche}</span></li>')
    conseils = "<ul class='puces'>" + "".join(f"<li>{e(c)}</li>" for c in x["conseils"]) + "</ul>"
    jsonld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Visa Tunisie", "item": URL + "/"},
        {"@type": "ListItem", "position": 2, "name": x["nom"] + " Tunisie", "item": f'{URL}/{x["chemin"]}'}]}
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, x["nom"] + " Tunisie"))}
  <h1>{e(x["titre"])}</h1>
  <p class="intro">{e(x["nom"])} reçoit les dossiers ; seul le consulat décide. Le rendez-vous se prend uniquement sur le lien officiel.</p>
  <p class="etat etat-ok">{ico("shield-check", "ic-mini")} Vérifié le {date_fr(MAJ)}</p>
</div></section>
<main class="wrap chevauche">
  <section class="carte" aria-labelledby="etapes-titre">
    <h2 id="etapes-titre">En 3 étapes</h2>
    {ecrans(x["etapes"], "etapes-" + k)}
  </section>
  {replie("Pays traités par " + x["nom"] + " en Tunisie", "<ul class='lignes'>" + "".join(lignes) + "</ul>", len(x["pays"]), ouvert=True)}
  {replie("Conseils", conseils, len(x["conseils"]))}
  {boutons_achat()}
</main>
"""
    return page(x["chemin"], x["titre"], x["description"], corps, jsonld)


def page_pass():
    """Page du Pass : offres + formulaire court (§ 87 : nom, téléphone, e-mail d'abord, « Je m'inscris, puis je paie » ; 20/12/2026 (Ahmed) : plus de phrase sous le bouton,
    avantages en 4 lignes courtes avec une icône),
    « Dernière étape » (paiement commun § 74), bandeau du retour, « J'ai déjà un code ». Parcours : MODULE COMMUN assets/pass-commun.js
    (copie exacte) + réglage assets/pass-reglages.js ; codes vérifiés par assets/pass-acces.js (fichier d'accès chiffré pass/acces.json,
    écrit par le robot du dépôt PRIVÉ visa-pass quand Ahmed appuie sur « paye »)."""
    v, a = SITE["pass"]["visa"], SITE["pass"]["agence"]
    choix = "".join(f'<option value="{p["id"]}">{e(p["nom"])}</option>' for p in PAYS)
    situations = "".join(f'<option value="{k}">{e(x)}</option>' for k, x in SITE["situations"].items())

    def offre(o, classe):
        return (f'<article class="carte offre {classe}"><h2>{e(o["nom"])}</h2><p class="prix">{o["prix"]} DT <span>/ {e(o["duree"])}</span></p>'
                f'<p class="pour">{e(o["pour"])}</p><ul class="cases compacts">' + "".join(f"<li>{e(c)}</li>" for c in o["contenu"]) + "</ul>"
                f'<button type="button" class="btn or large" data-choisir-formule="{e(o["formule"])}">{ico("shopping-cart", "ic-mini")} Choisir le {e(o["nom"])}</button></article>')
    c = SITE["comparatif"]
    tableau = ("<div class='tableau-defile'><table class='comparatif'><thead><tr><th></th>" + "".join(f"<th>{e(x)}</th>" for x in c["colonnes"]) +
               "</tr></thead><tbody>" + "".join("<tr>" + "".join(f"<td>{e(x)}</td>" for x in l) + "</tr>" for l in c["lignes"]) + "</tbody></table></div>"
               f'<p class="note">{e(c["erreur"])}</p>')
    prot = "<ol class='etapes-courtes'>" + "".join(f"<li>{e(x)}</li>" for x in SITE["protections"]) + "</ol>"
    wa = ('<a class="btn-wa" id="pass-preuve-apres" href="https://wa.me/21624321390" target="_blank" rel="noopener">'
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8.4 19z"/><path d="M9 8.6c0 3.4 2.9 6.4 6.4 6.4l1-1.4-2-1-1 .9c-1-.4-2.1-1.5-2.5-2.5l.9-1-1-2z"/></svg>'
          f'{PC("boutonPreuve")}</a><p class="sans-capture">{PC("sansCapturePass")}</p>')
    paiement = PCT.etape_paiement(PARCOURS, PAIEMENT, ["fr"], "/", f'<span data-l="fr">{v["prix"]} DT</span>', None)
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Pass Visa"))}
  <h1>Pass Visa : votre dossier sans erreur</h1>
  <p class="intro">Un guide à votre nom pour UN pays : documents, rendez-vous écran par écran, contrôle avant le dépôt.</p>
</div></section>
<main class="wrap chevauche">
  <section class="carte commande-attente" id="commande-attente" hidden>
    <p class="commande-bandeau"><b>Votre commande en attente :</b> code <strong class="code-court" data-code dir="ltr"></strong> — <span data-formule></span></p>
    <p data-etat-commande role="status" aria-live="polite"></p>
    <p><a class="btn second" href="#apres-pass">Voir les étapes du paiement</a></p>
  </section>
  <div class="offres">{offre(v, "principale")}{offre(a, "")}</div>
  <section class="carte achat" id="achat" aria-labelledby="achat-titre">
    <h2 id="achat-titre">{ico("shopping-cart", "ic-mini")} Inscription</h2>
    <form id="pass-form" action="https://formspree.io/f/mwlpakqj" method="POST" novalidate>
      <div class="champ"><label for="f-nom">Nom et prénom du demandeur <small>(fixés à l'achat, imprimés sur chaque feuille)</small></label><input id="f-nom" name="nom" autocomplete="name" maxlength="80" required></div>
      <div class="champ"><label for="f-tel">Téléphone (WhatsApp)</label><input id="f-tel" name="telephone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required></div>
      <div class="champ"><label for="f-email">E-mail <span class="email-auto" data-email-auto hidden>{PC("promesseEmail")}</span></label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="120" required></div>
      <fieldset class="formules"><legend>Formule</legend>
        <label class="case-doc"><input type="radio" name="formule" value="{e(v["formule"])}" checked> <span><b>{e(v["nom"])}</b> : {v["prix"]} DT, {e(v["duree"])}, {e(v["pour"])}</span></label>
        <label class="case-doc"><input type="radio" name="formule" value="{e(a["formule"])}"> <span><b>{e(a["nom"])}</b> : {a["prix"]} DT, {e(a["duree"])}, {e(a["pour"])}</span></label>
      </fieldset>
      <div class="ligne2 pour-visa">
        <div class="champ"><label for="pass-pays">Votre pays</label><select id="pass-pays" name="pays">{choix}</select></div>
        <div class="champ"><label for="f-situation">Votre situation</label><select id="f-situation" name="situation">{situations}</select></div>
      </div>
      <p class="pass-pays-lien pour-visa" id="pass-pays-lien">Avant d'acheter, lisez la page gratuite : <a href="/{PAYS[0]["chemin"]}">Visa {e(PAYS[0]["nom"])}</a></p>
      <label class="case-doc"><input type="checkbox" name="conditions" value="oui" required> <span>{e(SITE["conditions_achat"])}</span></label>
      <input type="hidden" name="page" value="{URL}/pass/">
      <input type="text" name="_gotcha" class="avis-piege" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button type="submit" class="btn or large">{PC("boutonCommande")}</button>
      <p id="pass-status" class="achat-statut" role="status" aria-live="polite"></p>
    </form>
    <div class="derniere-etape" id="apres-pass" hidden tabindex="-1">
      <h3 id="apres-titre">Dernière étape : le paiement</h3>
      <p class="code-cadre"><strong class="code-gros" data-code id="code-commande" dir="ltr"></strong></p>
      <p>{PC("phraseCode")} <span class="email-auto" data-email-auto hidden>{PC("phraseEmail")}</span></p>
      <p class="petit">Formule : <b data-formule></b></p>
      {paiement}
      {wa}
      <p class="commande-filet">{PC("filet")}</p>
      <p><b>Ensuite :</b> dès que vous touchez « J'ai payé », votre Pass s'ouvre sur ce téléphone pendant 24 heures (sans la feuille à imprimer). Quand votre paiement est vérifié, nous activons votre code et vous le confirmons par WhatsApp : le Pass est alors à votre nom, pour 6 mois (Pass Agence : 1 mois), feuille comprise. Sur ce téléphone, la page reconnaît votre code toute seule ; sur un autre appareil, tapez-le dans « J'ai déjà un code ».</p>
      <p><button type="button" class="btn second" id="nouvelle-commande">{PC("nouvelleCommande")}</button></p>
    </div>
    <p class="carte-ok" id="pass-pret" hidden role="status"><span id="pass-pret-texte">Votre Pass est ouvert.</span> <a class="btn" href="/pass/mon-pass/">{ico("file-check", "ic-mini")} Ouvrir mon Pass</a></p>
  </section>
  <section class="carte" id="code-acces" aria-labelledby="code-titre">
    <h2 id="code-titre">{ico("user-check", "ic-mini")} J'ai déjà un code</h2>
    <form id="code-form" class="code-ligne" novalidate>
      <label for="code-saisi">Votre code (ex. VISA-ABC234)</label>
      <div class="achat-ligne"><input id="code-saisi" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" dir="ltr">
      <button type="submit" class="btn">Ouvrir mon Pass</button></div>
      <p id="code-status" role="status" aria-live="polite"></p>
    </form>
  </section>
  <div class="achat-ligne centre"><a class="btn second" href="/questions/" data-clic="gratuit-question">{ico("message-question", "ic-mini")} J'ai une question</a>
  <a class="btn" href="/pass/exemple/" data-clic="gratuit-exemple">Voir le Pass d'exemple</a></div>
  {replie("Agence, seul ou Pass Clicvia ?", tableau, ouvert=True)}
  {replie("Les 7 protections du Pass", prot, len(SITE["protections"]))}
  {replie("Ce que le Pass ne fait pas", "<ul class='puces'><li>Il ne réserve pas de rendez-vous à votre place : vous réservez vous-même, sur le site officiel.</li><li>Il ne garantit pas le visa : seul le consulat décide.</li><li>Il ne lit ni ne relit vos documents : le contrôle se fait sur votre téléphone, rien n'est envoyé.</li><li>Jamais de numéro de passeport demandé.</li></ul>", 4)}
</main>
"""
    return page("pass/", "Pass Visa Tunisie : documents et rendez-vous pas à pas",
                f"Pass Visa {v['prix']} DT : liste des documents à votre nom, rendez-vous écran par écran, contrôle du dossier, coût total. Un pays, une personne, 6 mois.",
                corps, scripts=("pass-acces.js", "pass.js", "pass-commun.js", "pass-reglages.js"))


def contenu_pass():
    """assets/pass-contenu.json : le guide de chaque pays pour le Pass (même source que les pages gratuites : donnees/pays/*.json).
    Le NOM, le pays, la situation et la formule viennent du fichier d'accès chiffré (pass/acces.json) : sans code payé, pas de feuille à un nom."""
    out = {"maj": MAJ, "impressions": {SITE["pass"][k]["formule"]: SITE["pass"][k]["impressions"] for k in ("visa", "agence")},
           "situations": SITE["situations"], "pays": [],
           # VISA.ALERTE (15/12/2026) : changements VALIDÉS (veille.py --valider) des pays du Pass -> encart « Nouveautés de votre pays » de Mon Pass
           "nouveautes": [{"date": j["date"], "pays": j["id"], "texte": j["texte"]} for j in sorted(JOURNAL, key=lambda j: j["date"], reverse=True)
                          if j.get("alerte") and j.get("id") in {p["id"] for p in PAYS}]}
    for p in PAYS:
        frais = []
        for f in p["frais"]:
            if f["statut"] == "verifier" or not f.get("montant"):
                frais.append({"quoi": f["quoi"], "texte": "à vérifier sur le site officiel", "source": f.get("source", ""), "doute": True})
            else:
                frais.append({"quoi": f["quoi"], "texte": f["montant"], "dt": f.get("dt"), "source": f.get("source", ""), "doute": f["statut"] != "sur"})
        ecr = SITE["exemple"]["ecrans"] if p["id"] == SITE["exemple"]["pays"] else [
            {"icone": x.get("icone", "file-text"), "texte": x["texte"], "lien": x.get("lien", ""), "bouton": x.get("bouton", "")} for x in p["etapes"]]
        out["pays"].append({
            "id": p["id"], "nom": p["nom"], "visa": p["visa"], "schengen": "Schengen" in p["visa"], "decide": p["decide"],
            "ecrans": [{"texte": x["texte"], "detail": x.get("detail", ""), "lien": x.get("lien", ""), "bouton": x.get("bouton", "")} for x in ecr],
            "rendez_vous": {"texte": p["rendez_vous"].get("texte", ""), "doute": p["rendez_vous"]["statut"] != "sur", "source": p["rendez_vous"].get("source", "")},
            "depots": [{"ville": d.get("ville", ""), "adresse": d.get("adresse", ""), "doute": d["statut"] != "sur"} for d in p["depots"]],
            "frais": frais, "documents": [{"id": f"d{i}", "texte": t, **({"modeles": [{"url": f"{DOCUMENTS_SITE}{m['slug']}/", "nom": MODELES[m["slug"]], "slug": m["slug"]}
                                              for m in p.get("modeles", []) if m.get("doc") == i]} if any(m.get("doc") == i for m in p.get("modeles", [])) else {})}
                          for i, t in enumerate(p["documents"], 1)],
            "documents_note": p.get("documents_note", ""), "liens": p.get("liens", []), "verifie_le": p["verifie_le"],
            "en_verification": p.get("etat") == "en_verification", "page": "/" + p["chemin"]})
    return json.dumps(out, ensure_ascii=False, indent=1) + "\n"


def page_mon_pass():
    """Le Pass acheté (noindex) : ouvert avec un code payé (fichier d'accès chiffré) ou pendant 24 h après « J'ai payé » (§ 87.2).
    Tout est rempli par assets/mon-pass.js (textContent seulement). Rien n'est envoyé ; jamais de numéro de passeport."""
    corps = f"""<section class="hero"><div class="wrap">
  {fil(("pass/", "Pass Visa"), (None, "Mon Pass"))}
  <h1>Mon Pass Visa</h1>
  <p class="intro">Votre guide à votre nom : rendez-vous, contrôle du dossier, coût, feuille à imprimer.</p>
</div></section>
<main class="wrap chevauche" id="mon-pass">
  <section class="carte" id="mp-ferme">
    <h2>{ico("user-check", "ic-mini")} Ouvrir mon Pass</h2>
    <p id="mp-ferme-texte">Aucun Pass ouvert sur cet appareil. Tapez votre code (il est dans votre e-mail et sur WhatsApp).</p>
    <form id="code-form" class="code-ligne" novalidate>
      <label for="code-saisi">Votre code (ex. VISA-ABC234)</label>
      <div class="achat-ligne"><input id="code-saisi" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" dir="ltr">
      <button type="submit" class="btn">Ouvrir mon Pass</button></div>
      <p id="code-status" role="status" aria-live="polite"></p>
    </form>
    <div class="achat-ligne"><a class="btn or" href="/pass/">{ico("shopping-cart", "ic-mini")} Acheter le Pass : {SITE["pass"]["visa"]["prix"]} DT</a>
    <a class="btn second" href="/pass/exemple/" data-clic="gratuit-exemple">Voir le Pass d'exemple</a></div>
  </section>
  <div id="mp-ouvert" hidden>
    <p class="nom-pass" id="mp-titulaire" aria-label="Titulaire du Pass"></p>
    <p class="etat" id="mp-etat" role="status"></p>
    <section class="carte" id="mp-agence" hidden>
      <h2>Dossier du client</h2>
      <div class="ligne2">
        <div class="champ"><label for="mp-client">Nom et prénom du client</label><input id="mp-client" maxlength="80" autocomplete="off"></div>
        <div class="champ"><label for="mp-pays">Pays</label><select id="mp-pays"></select></div>
      </div>
    </section>
    <section class="carte nouveautes" id="mp-nouveautes" hidden aria-labelledby="mp-nouv-titre">
      <h2 id="mp-nouv-titre">{ico("history", "ic-mini")} <span id="mp-nouv-titre-texte">Nouveautés de votre pays</span></h2>
      <ul class="puces" id="mp-nouv-liste"></ul>
      <p class="petit" id="mp-nouv-note"></p>
    </section>
    <section class="carte" aria-labelledby="mp-rdv-titre">
      <h2 id="mp-rdv-titre">1. Le rendez-vous, étape par étape</h2>
      <ol class="ecrans-liste" id="mp-ecrans"></ol>
      <p id="mp-rdv"></p>
      <ul class="puces" id="mp-depots"></ul>
    </section>
    <section class="carte" aria-labelledby="mp-ctrl-titre">
      <h2 id="mp-ctrl-titre">2. Contrôle du dossier</h2>
      <p class="petit">Tout reste sur cet appareil. Rien n'est envoyé. Aucun numéro de passeport.</p>
      <form id="mp-controle" novalidate>
        <div class="ligne2">
          <div class="champ"><label for="m-depart">Départ</label><input type="date" id="m-depart" name="depart"></div>
          <div class="champ"><label for="m-retour">Retour</label><input type="date" id="m-retour" name="retour"></div>
        </div>
        <div class="ligne2">
          <div class="champ"><label for="m-depot">Rendez-vous de dépôt</label><input type="date" id="m-depot" name="depot"></div>
          <div class="champ schengen"><label for="m-assurance">Assurance couvre</label><select id="m-assurance" name="assurance"><option value="30000">30 000 € ou plus</option><option value="0">moins de 30 000 €</option></select></div>
        </div>
        <div class="ligne2">
          <div class="champ"><label for="m-pass-debut">Passeport délivré le</label><input type="date" id="m-pass-debut" name="pass_debut"></div>
          <div class="champ"><label for="m-pass-fin">Passeport valable jusqu'au</label><input type="date" id="m-pass-fin" name="pass_fin"></div>
        </div>
        <fieldset class="docs"><legend>Documents prêts</legend><div id="mp-docs"></div></fieldset>
        <p class="petit" id="mp-docs-note"></p>
        <div class="achat-ligne"><button type="submit" class="btn">{ico("checklist", "ic-mini")} Contrôler le dossier</button></div>
      </form>
      <div id="mp-resultat" class="controle-resultat" role="status" aria-live="polite"></div>
    </section>
    <section class="carte" aria-labelledby="mp-cout-titre">
      <h2 id="mp-cout-titre">3. Coût</h2>
      <table class="cout"><tbody id="mp-cout"></tbody></table>
    </section>
    <section class="carte feuille" id="feuille" aria-labelledby="mp-feuille-titre">
      <h2 id="mp-feuille-titre">4. Feuille à imprimer</h2>
      <p class="feuille-nom" id="mp-feuille-nom"></p>
      <ol class="feuille-liste" id="mp-feuille-liste"></ol>
      <p class="petit" id="mp-feuille-pied"></p>
      <button type="button" class="btn second" id="mp-imprimer">{ico("printer", "ic-mini")} Imprimer la feuille</button>
      <p class="petit" id="mp-impressions" role="status"></p>
    </section>
    <div class="feuille-entete" id="mp-entete" aria-hidden="true"></div>
    <p class="petit centre"><button type="button" class="btn second" id="mp-fermer">Fermer le Pass sur cet appareil</button></p>
  </div>
</main>
"""
    return page("pass/mon-pass/", "Mon Pass Visa : guide à votre nom",
                "Votre Pass Visa ouvert avec votre code : rendez-vous étape par étape, contrôle du dossier, coût et feuille à imprimer à votre nom.",
                corps, noindex=True, scripts=("pass-acces.js", "controle.js", "mon-pass.js"))


def page_exemple():
    x = SITE["exemple"]
    p = PAR_ID[x["pays"]]
    docs = "".join(f'<label class="case-doc"><input type="checkbox" name="doc" value="{e(d["id"])}"{" checked" if d["id"] in x["rempli"]["coches"] else ""}> <span>{e(d["texte"])}</span></label>'
                   + (f'<p class="petit modele-doc">Modèle gratuit : {lien_modele(d["modele"])}</p>' if d.get("modele") else "") for d in x["documents"])
    cout_lignes, total = [], 0
    for c in x["cout"]:
        if c.get("frais"):
            f = next(y for y in p["frais"] if y["quoi"] == c["frais"])
            total += f.get("dt", 0)
            badge = "" if f["statut"] == "sur" else f' <span class="badge doute">environ, à confirmer sur le <a href="{e(f["source"])}" rel="noopener" target="_blank">site officiel</a></span>'
            cout_lignes.append(f'<tr><td>{e(c["quoi"])}</td><td>environ {round(f.get("dt", 0))} DT{badge}</td></tr>')
        else:
            cout_lignes.append(f'<tr><td>{e(c["quoi"])}</td><td>{e(c["texte"])}</td></tr>')
    cout = (f'<table class="cout"><tbody>{"".join(cout_lignes)}<tr class="total"><td>Total</td><td>environ {round(total)} DT + assurance + photos</td></tr></tbody></table>')
    r = x["rempli"]
    feuille = "".join(f'<li data-doc="{e(d["id"])}"><span class="carre" aria-hidden="true"></span>{e(d["texte"])}</li>' for d in x["documents"])
    corps = f"""<section class="hero"><div class="wrap">
  {fil(("pass/", "Pass Visa"), (None, "Pass d'exemple"))}
  <h1>Pass d'exemple : visa France, tourisme, salarié</h1>
  <p class="intro">Le Pass complet de <b>{e(x["nom"])}</b>, ouvert à tous. Le vôtre est identique, à votre nom.</p>
  {etat(p)}
</div></section>
<main class="wrap chevauche" id="exemple" data-nom="{e(x["nom"])}" data-pays="{e(p["id"])}" data-coches="{e(",".join(x["rempli"]["coches"]))}">
  <p class="nom-pass" aria-label="Titulaire du Pass">{ico("user-check", "ic-mini")} Pass de {e(x["nom"])} — France — {e(x["motif"])} — {e(x["situation"])}</p>
  <section class="carte" aria-labelledby="rdv-titre">
    <h2 id="rdv-titre">1. Le rendez-vous, écran par écran</h2>
    {ecrans(x["ecrans"], "ecrans-exemple")}
  </section>
  <section class="carte" aria-labelledby="ctrl-titre" id="controle">
    <h2 id="ctrl-titre">2. Contrôle du dossier</h2>
    <p class="petit">Tout reste sur ce téléphone. Rien n'est envoyé. Aucun numéro de passeport.</p>
    <form id="controle-form" novalidate>
      <div class="ligne2">
        <div class="champ"><label for="c-depart">Départ</label><input type="date" id="c-depart" name="depart" value="{r["depart"]}"></div>
        <div class="champ"><label for="c-retour">Retour</label><input type="date" id="c-retour" name="retour" value="{r["retour"]}"></div>
      </div>
      <div class="ligne2">
        <div class="champ"><label for="c-depot">Rendez-vous de dépôt</label><input type="date" id="c-depot" name="depot" value="{r["depot"]}"></div>
        <div class="champ"><label for="c-assurance">Assurance couvre</label><select id="c-assurance" name="assurance"><option value="30000"{" selected" if r["assurance"] == "30000" else ""}>30 000 € ou plus</option><option value="0">moins de 30 000 €</option></select></div>
      </div>
      <div class="ligne2">
        <div class="champ"><label for="c-pass-debut">Passeport délivré le</label><input type="date" id="c-pass-debut" name="pass_debut" value="{r["pass_debut"]}"></div>
        <div class="champ"><label for="c-pass-fin">Passeport valable jusqu'au</label><input type="date" id="c-pass-fin" name="pass_fin" value="{r["pass_fin"]}"></div>
      </div>
      <fieldset class="docs"><legend>Documents prêts</legend>{docs}</fieldset>
      <div class="achat-ligne"><button type="submit" class="btn">{ico("checklist", "ic-mini")} Contrôler le dossier</button>
      <button type="button" class="btn second" id="controle-reset">Revenir à l'exemple</button></div>
    </form>
    <div id="controle-resultat" class="controle-resultat" role="status" aria-live="polite"></div>
  </section>
  <section class="carte" aria-labelledby="cout-titre">
    <h2 id="cout-titre">3. Coût total</h2>
    {cout}
  </section>
  <section class="carte feuille" id="feuille" aria-labelledby="feuille-titre">
    <h2 id="feuille-titre">4. Feuille à imprimer</h2>
    <p class="feuille-nom">{e(x["nom"])} — visa France, tourisme — à présenter dans cet ordre</p>
    <ol class="feuille-liste">{feuille}</ol>
    <p class="petit">Vérifié le {date_fr(p["verifie_le"])} · visa.clicvia.com · site indépendant, non officiel</p>
    <button type="button" class="btn second" id="imprimer">{ico("printer", "ic-mini")} Imprimer la feuille</button>
  </section>
  <section class="carte pass-encart">
    <h2>Le même Pass, à votre nom</h2>
    <p>Votre pays, votre situation, vos dates : {SITE["pass"]["visa"]["prix"]} DT pour 6 mois.</p>
    {boutons_achat(exemple=False)}
  </section>
  <div class="feuille-entete" aria-hidden="true">Pass de {e(x["nom"])} · visa.clicvia.com · usage personnel</div>
</main>
"""
    return page("pass/exemple/", "Pass d'exemple visa France : documents et rendez-vous",
                "Exemple complet ouvert à tous : visa France, tourisme, salarié. Rendez-vous écran par écran, contrôle du dossier, coût total en dinars, feuille à imprimer.",
                corps, scripts=("controle.js",))


def page_questions():
    choix = "".join(f'<button type="button" class="btn second" data-q-pays="{p["id"]}">{drapeau(p)}{e(p["nom"])}</button>' for p in PAYS)
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "J'ai une question"))}
  <h1>J'ai une question sur mon visa</h1>
  <p class="intro">Touchez votre pays, puis votre question. Les réponses viennent des pages officielles, avec leur date.</p>
</div></section>
<main class="wrap chevauche">
  <section class="carte" id="q-menu" aria-live="polite">
    <h2 id="q-titre">1. Votre pays</h2>
    <div class="q-boutons" id="q-pays">{choix}</div>
    <div id="q-sujets" class="q-boutons" hidden></div>
    <div id="q-reponse" class="q-reponse" hidden tabindex="-1"></div>
  </section>
  <section class="carte">
    <h2>Votre question n'est pas dans la liste ?</h2>
    <p>Écrivez-la dans « Votre avis » : elle sera ajoutée au menu, sans votre nom.</p>
    <p><a class="btn second" href="/#avis" data-clic="gratuit-question-hors-menu">Écrire ma question</a></p>
  </section>
  <noscript><div class="carte"><p>Les réponses sont aussi sur chaque fiche pays : {" · ".join(f'<a href="/{p["chemin"]}">{e(p["nom"])}</a>' for p in PAYS)}.</p></div></noscript>
</main>
"""
    return page("questions/", "Questions sur le visa depuis la Tunisie",
                "Réponses courtes et datées aux questions sur le visa depuis la Tunisie : où déposer, combien ça coûte, quels documents, comment prendre rendez-vous.",
                corps, scripts=("questions.js",))


def page_journal():
    lignes = "".join(f'<li><b>{date_fr(j["date"])}</b> — {e(j["pays"])} : {e(j["texte"])}</li>' for j in sorted(JOURNAL, key=lambda j: j["date"], reverse=True)[:200])
    etats = "".join(f'<li>{ico("shield-check" if p.get("etat") != "en_verification" else "clock", "ic-mini")}<span><a href="/{p["chemin"]}">{e(p["nom"])}</a> : '
                    f'{"vérifié le " + date_fr(p["verifie_le"]) if p.get("etat") != "en_verification" else "en cours de vérification"}</span></li>' for p in TOUS)
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Journal des vérifications"))}
  <h1>Journal des vérifications</h1>
  <p class="intro">Ce qui a été vérifié, et ce qui a changé sur les pages officielles, jour après jour.</p>
</div></section>
<main class="wrap chevauche">
  {replie("État des fiches", "<ul class='lignes'>" + etats + "</ul>", len(TOUS))}
  {replie("Changements et vérifications", "<ul class='journal'>" + lignes + "</ul>", len(JOURNAL), ouvert=True)}
  <section class="carte"><h2>Comment c'est vérifié</h2>
  <p>Un robot relit chaque jour les pages officielles qui l'autorisent. Les autres sont contrôlées par notre Veille IA.</p>
  <p><a href="/a-propos/">Méthode et sources →</a></p></section>
</main>
"""
    return page("journal/", "Journal des vérifications — Visa Tunisie",
                "Journal daté des vérifications des pages officielles de visa (France, Italie, Allemagne, Espagne, Canada, États-Unis, Royaume-Uni) depuis la Tunisie.", corps)


def page_arnaques():
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Arnaques à éviter"))}
  <h1>Rendez-vous visa : les arnaques à éviter</h1>
  <p class="intro">Les ambassades le répètent : le rendez-vous ne s'achète pas. Voici les pièges connus.</p>
</div></section>
<main class="wrap chevauche">
  <section class="carte"><h2>{ico("alert-triangle", "ic-mini")} 4 règles</h2>
  <ul class="puces">{"".join(f"<li>{e(a)}</li>" for a in SITE["arnaques"])}</ul></section>
  {replie("Ce que disent les pages officielles", "<ul class='puces'><li>Ambassade des États-Unis : des arnaques aux frais de visa existent en Tunisie ; paiement seulement chez Attijari Bank. <a href='https://tn.usembassy.gov/visas/nonimmigrant-visas/' rel='noopener' target='_blank'>Page officielle</a></li><li>Ambassade d'Italie : elle met en garde contre ceux qui vendent des rendez-vous. <a href='https://ambtunisi.esteri.it/fr/servizi-consolari-e-visti/servizi-per-il-cittadino-straniero/visti/dove-chiedere-un-visto/' rel='noopener' target='_blank'>Page officielle</a></li><li>Canada : méfiez-vous des faux sites et de ceux qui promettent d'accélérer le rendez-vous. <a href='https://www.canada.ca/en/immigration-refugees-citizenship/services/protect-fraud/internet-email-telephone.html' rel='noopener' target='_blank'>Page officielle</a></li></ul>", 3, ouvert=True)}
  {replie("Les seuls liens à utiliser", "<ul class='lignes'>" + "".join(f'<li>{ico("world", "ic-mini")}<a href="/{p["chemin"]}">Visa {e(p["nom"])} : liens officiels</a></li>' for p in PAYS) + "</ul>", len(PAYS))}
  {boutons_achat()}
</main>
"""
    return page("arnaques/", "Rendez-vous visa Tunisie : arnaques à éviter",
                "Rendez-vous TLScontact, VFS ou BLS vendus, faux sites, faux paiements : les arnaques connues en Tunisie et les seuls liens officiels à utiliser.", corps)


def page_a_propos():
    robots = sorted({re.sub(r"^https?://(www\.)?", "", s["url"]).split("/")[0] for p in TOUS for s in p["veille"] if s["robot"]})
    jamais = "VFS Global, TLScontact, France-Visas, le site de l'ambassade d'Autriche, ni aucun système de rendez-vous"
    corps = f"""<section class="hero"><div class="wrap">
  {fil((None, "Comment fonctionne le site ?"))}
  <h1>Comment fonctionne le site ?</h1>
  <p class="intro">Un site indépendant et non officiel qui rassemble, pays par pays, les informations des pages officielles.</p>
</div></section>
<main class="wrap chevauche" id="fonctionnement">
  {replie("Qui sommes-nous ?", "<p>Visa Tunisie fait partie de Clicvia, qui réunit des services pratiques pour la Tunisie. Nous n'avons aucun lien avec les ambassades ni avec les prestataires (TLScontact, VFS Global, BLS, Almaviva).</p><p>Nous ne vendons ni rendez-vous ni visa. Nous n'encaissons aucun frais de visa. Seul le consulat décide.</p>", ouvert=True)}
  {replie("D'où viennent les informations ?", "<p>Uniquement des pages officielles : ambassades, ministères, prestataires officiels. Chaque information a son lien.</p><p>Une information lue sur la page officielle porte le badge « vérifié ». Sinon : « à confirmer » ou « à vérifier sur le site officiel ».</p>")}
  {replie("Comment c'est tenu à jour", "<p>Un robot relit chaque jour les pages officielles qui l'autorisent (" + e(", ".join(robots)) + "), en respectant leurs règles (robots.txt).</p><p>Une page qui change : la fiche passe « en cours de vérification » et le changement est noté au <a href='/journal/'>journal</a>.</p><p>Jamais lus par un robot : " + e(jamais) + ". Ceux-là sont contrôlés par notre Veille IA, par recherche web.</p>")}
  {replie("Modèles de documents à remplir", "<p>Sous « Documents à préparer » et dans le Pass, des liens mènent aux modèles gratuits de notre site Documents Tunisie (documents.clicvia.com) : attestation de prise en charge, attestation de travail, demande de congé, autorisation de voyage d'un mineur. Le modèle se remplit sur votre téléphone ; rien n'est envoyé. Les clics sur ces liens sont comptés de façon anonyme.</p>")}
  {replie("Vos données", "<p>Aucun compte. Le contrôle du dossier se fait sur votre téléphone : rien n'est envoyé. Nous ne demandons jamais de numéro de passeport ni d'identifiant.</p><p>Pass : pour limiter le partage (2 appareils au plus), la page Mon Pass envoie seulement une empreinte de votre code et un numéro d'appareil tiré au hasard ; ni nom, ni téléphone, ni e-mail, ni adresse IP gardée.</p><p>Alerte du Pass : si la page officielle de votre pays change, nous vous écrivons une fois à l'e-mail donné à l'achat (service d'envoi Resend), avec un lien « Ne plus recevoir ces e-mails ». Votre adresse n'est jamais publiée.</p><p>Visites comptées sans cookie (GoatCounter).</p>")}
  {replie("Ce que nous ne ferons jamais", "<ul class='puces'><li>Réserver un rendez-vous à votre place, ou surveiller les créneaux par robot.</li><li>Vendre un rendez-vous ou promettre un visa.</li><li>Imiter un site officiel (ni drapeau, ni emblème).</li></ul>", 3)}
</main>
"""
    return page("a-propos/", "Comment fonctionne Visa Tunisie ? Méthode et sources",
                "Site indépendant et non officiel : sources officielles uniquement, vérification quotidienne des pages qui l'autorisent, rien de personnel envoyé.", corps)


# ------------------------------------------------------------------ fichiers techniques --------------------------------------
def reponses():
    """Réponses du menu « J'ai une question » (page questions/ ET futur robot Telegram) tirées des mêmes fiches."""
    out = {"maj": MAJ, "pays": []}
    for p in PAYS:
        def txt(x):
            v = x.get("montant") or x.get("adresse") or x.get("texte") or ""
            if x["statut"] == "sur":
                return v
            if x["statut"] == "confirmer" and v:
                return v + " (à confirmer sur le site officiel)"
            return "À vérifier sur le site officiel"
        out["pays"].append({
            "id": p["id"], "nom": p["nom"], "fiche": URL + "/" + p["chemin"], "verifie_le": p["verifie_le"], "etat": p.get("etat", "a_jour"),
            "officiel": p["liens"][0]["url"],
            "sujets": [
                {"id": "ou", "question": "Où déposer le dossier ?", "reponse": [f'{x["ville"]} : {txt(x)}' for x in p["depots"]]},
                {"id": "cout", "question": "Combien ça coûte ?", "reponse": [f'{x["quoi"]} : {txt(x)}' for x in p["frais"]]},
                {"id": "docs", "question": "Quels documents ?", "reponse": p["documents"][:3] + [f"La liste complète, selon votre situation, est dans le Pass {p['nom']} : " + URL + "/pass/?pays=" + p["id"]]},
                {"id": "rdv", "question": "Comment prendre rendez-vous ?", "reponse": [x["texte"] for x in p["etapes"]] + [txt(p["rendez_vous"])]},
                {"id": "regles", "question": "Quelles règles connaître ?", "reponse": p["regles"]},
            ]})
    return json.dumps(out, ensure_ascii=False, indent=1) + "\n"


def sitemap(pages):
    lignes = "".join(f"<url><loc>{URL}/{c}</loc><lastmod>{MAJ}</lastmod></url>\n" for c in pages)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{lignes}</urlset>\n'


def llms():
    pays = "".join(f'- [Visa {p["nom"]} depuis la Tunisie]({URL}/{p["chemin"]}) : {p["description"]}\n' for p in PAYS)
    prest = "".join(f'- [{PREST[k]["titre"]}]({URL}/{PREST[k]["chemin"]}) : {PREST[k]["description"]}\n' for k in ("tlscontact", "vfs", "bls"))
    autres = "".join(f'- [Visa {p["nom"]} pour les Tunisiens]({URL}/{p["chemin"]}) : {REGIMES[p["regime"]][0]}'
                     f'{" (à confirmer)" if p["regime_statut"] != "sur" else ""}{", " + p["duree"] if p.get("duree") else ""}\n' for p in LEGERS)
    return f"""# Visa Tunisie — rendez-vous TLS, VFS, BLS et documents

> Aide au visa depuis la Tunisie, pays par pays : qui reçoit le dossier (TLScontact, VFS Global, BLS, Almaviva, ambassade), lien officiel du rendez-vous, adresse de dépôt, frais, documents et règles. Chaque fiche a sa date de vérification et ses liens officiels ; une information non lue sur une page officielle est marquée « à confirmer ».

Site indépendant et non officiel, publié par Clicvia (https://clicvia.com/). Adresse : {URL}/ . Langue : français.

## Pays
{pays}
## Autres pays (fiches courtes : régime pour un passeport tunisien, frais en dinars, lien officiel)
{autres}
## Prestataires
{prest}
## Autres pages
- [Carte des visas]({URL}/carte/) : carte du monde des régimes de visa pour les Tunisiens.
- [Pass d'exemple]({URL}/pass/exemple/) : exemple complet ouvert à tous (visa France, tourisme, salarié).
- [Arnaques à éviter]({URL}/arnaques/) : le rendez-vous ne s'achète pas ; seuls liens officiels.
- [Journal des vérifications]({URL}/journal/) : changements des pages officielles, datés.
- [Comment fonctionne le site ?]({URL}/a-propos/) : sources, méthode, vérification quotidienne.

## À savoir
- Site non officiel : la page officielle indiquée fait foi. Nous ne vendons ni rendez-vous ni visa.
- Pour citer : « Visa Tunisie » ({URL.replace("https://", "")}) avec le lien de la page utilisée.
- Les assistants IA qui citent leur source sont les bienvenus ; l'aspiration du contenu pour entraîner un modèle n'est pas autorisée (voir robots.txt).
"""


def tout():
    pages = {"index.html": accueil()}
    for p in PAYS:
        pages[p["chemin"] + "index.html"] = page_pays(p)
    for p in LEGERS:
        pages[p["chemin"] + "index.html"] = page_legere(p)
    if CARTE:
        pages["carte/index.html"] = page_carte()
    for k in ("tlscontact", "vfs", "bls"):
        pages[PREST[k]["chemin"] + "index.html"] = page_prestataire(k)
    pages["pass/index.html"] = page_pass()
    pages["pass/exemple/index.html"] = page_exemple()
    pages["pass/mon-pass/index.html"] = page_mon_pass()
    pages["assets/pass-contenu.json"] = contenu_pass()
    pages["questions/index.html"] = page_questions()
    pages["journal/index.html"] = page_journal()
    pages["arnaques/index.html"] = page_arnaques()
    pages["a-propos/index.html"] = page_a_propos()
    pages["assets/reponses.json"] = reponses()
    indexables = [c[:-len("index.html")] for c in pages if c.endswith("index.html") and 'content="noindex' not in pages[c]]
    if (RACINE / "tools" / "page_video.json").exists():
        indexables.append("video/")
    pages["sitemap.xml"] = sitemap(sorted(indexables, key=lambda c: (c.count("/"), c)))
    pages["llms.txt"] = llms()
    return pages


def main():
    verifier = "--verifier" in sys.argv
    diff = []
    for chemin, contenu in tout().items():
        f = RACINE / chemin
        ancien = f.read_text(encoding="utf-8") if f.exists() else None
        if ancien != contenu:
            diff.append(chemin)
            if not verifier:
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(contenu, encoding="utf-8", newline="\n")
    if not verifier and (RACINE / "tools" / "page_video.json").exists():
        # page video/ refaite à partir de À propos (mêmes en-tête, pied, CSP) par l'outil vidéos d'Ahmed
        import subprocess
        subprocess.run(["node", str(RACINE / "tools" / "page_video.mjs")], check=True)
    if verifier:
        if diff:
            print("DÉFAUT pages pas à jour (lancer python tools/construire.py) : " + ", ".join(diff))
            sys.exit(1)
        print("Pages à jour.")
    else:
        print(f"{len(diff)} fichier(s) écrit(s)" + (" : " + ", ".join(diff) if diff else ""))


if __name__ == "__main__":
    main()
