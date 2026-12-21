# -*- coding: utf-8 -*-
"""Textes COMMUNS du parcours d'achat des Pass (30/11/2026, Ahmed : « tous les sites ont la même chose ; on modifie à UN endroit »).
ORIGINAL : projets-ahmed/outils communs/pass-commun/pass_commun_textes.py — dans un site, ce fichier est une COPIE (tools/pass_commun_textes.py,
écrite par synchroniser.py) : NE JAMAIS LA MODIFIER DANS LE SITE. Même logique que pass_commun_textes.mjs (tests des sites, Documents).

Les textes eux-mêmes sont dans assets/pass-commun.js (bloc JSON entre /*PARCOURS-DEBUT*/ et /*PARCOURS-FIN*/), jamais ailleurs.
  lire(module)            -> dict des textes ({clé: {fr, ar, en}})
  marque(cle, langues, parcours, balise="span")  -> '<span data-l="fr" data-pc="clé">…</span><span data-l="ar" data-pc="clé">…</span>'
  remplir(html, parcours) -> la page avec chaque élément data-pc rempli par le texte commun dans SA langue (data-l, sinon <html lang>)
  verifier_page(html, parcours) / verifier_js(source, parcours) / verifier_site(racine) -> liste des problèmes (vide = tout est bon)
ÉTAPE DE PAIEMENT COMMUNE (30/11/2026, règle § 74) : balisage, style et images dans le bloc JSON /*PAIEMENT-DEBUT*/ … /*PAIEMENT-FIN*/ du module.
  lire_paiement(module)   -> dict (modele, appli, aide, motifCode, css, applis, numero, fichiers)
  etape_paiement(parcours, paiement, langues, racine, montant, motif=None, code="")  -> HTML de l'étape (motif None = commande : le code)
  remplir_paiement(html, parcours, paiement)  -> chaque étape <div class="paie" data-paie="…"> refaite d'après le module (montant et
                          motif « avant commande » gardés) : pour les sites dont les pages sont écrites à la main (sources HTML)
  css_paiement(paiement) / installer_css(css_du_site, paiement) -> bloc /*PAIEMENT-COMMUN-DEBUT*/ … /*PAIEMENT-COMMUN-FIN*/ de assets/style.css
"""
import html as H
import json
import os
import re

DEBUT, FIN = "/*PARCOURS-DEBUT*/", "/*PARCOURS-FIN*/"
PDEBUT, PFIN = "/*PAIEMENT-DEBUT*/", "/*PAIEMENT-FIN*/"
CDEBUT, CFIN = "/*PAIEMENT-COMMUN-DEBUT*/", "/*PAIEMENT-COMMUN-FIN*/"
# étape de paiement écrite à la main (hors d'un bloc data-paie fait par etape_paiement) : interdit
MAIN_PAIE = ('class="paie-etapes"', "appli-btn", "btn-appli", "aide-transfert", "aide-une", "data-paie-slot", "paie-applis", "a-taper")
# élément marqué : <balise … data-pc="clé" …>TEXTE</balise> (texte seul, jamais de HTML dedans)
MARQUE = re.compile(r'<([a-zA-Z][a-zA-Z0-9]*)(\s[^<>]*?\bdata-pc="([A-Za-z0-9]+)"[^<>]*)>([^<]*)</\1>')
OUVRE = re.compile(r'<[a-zA-Z][^<>]*\bdata-pc="([A-Za-z0-9]+)"')
ATTR_L = re.compile(r'\bdata-l="([a-z]{2})"')
# bouton de preuve (il contient data-pc="boutonPreuve") avec un message écrit dans la page : interdit (le module l'écrit)
WA_TEXTE = re.compile(r'<a\s[^>]*href="https://wa\.me/21624321390\?text=[^"]*"[^>]*>(?:(?!</a>)[\s\S])*?data-pc="boutonPreuve"')
# message WhatsApp écrit à la main (il doit venir du module : waPaye / waSansPrix)
WA_MAIN = re.compile(r"je joins la capture du paiement|أرفق صورة الوصل|here is the payment screenshot", re.I)


def lire(module):
    s = open(module, encoding="utf-8").read() if os.path.exists(str(module)) else str(module)
    if DEBUT not in s or FIN not in s:
        raise SystemExit("ÉCHEC : bloc PARCOURS absent de " + str(module)[:80])
    return json.loads(s.split(DEBUT, 1)[1].split(FIN, 1)[0])


def langue_page(html):
    m = re.search(r'<html[^>]*\blang="([a-z]{2})"', html)
    return m.group(1) if m else "fr"


def marque(cle, langues, parcours, balise="span"):
    o = parcours[cle]
    return "".join(f'<{balise} data-l="{l}" data-pc="{cle}">{H.escape(o.get(l, o["fr"]), quote=False)}</{balise}>' for l in langues)


def remplir(html, parcours):
    defaut = langue_page(html)

    def rem(m):
        o = parcours.get(m.group(3))
        lm = ATTR_L.search(m.group(2))
        L = lm.group(1) if lm else defaut
        if not o or L not in o:
            return m.group(0)
        av = re.match(r"\s*", m.group(4)).group(0)
        ap = re.search(r"\s*$", m.group(4)).group(0) if m.group(4).strip() else ""
        return f"<{m.group(1)}{m.group(2)}>{av}{H.escape(o[L], quote=False)}{ap}</{m.group(1)}>"
    return MARQUE.sub(rem, html)


# ===================== ÉTAPE DE PAIEMENT COMMUNE (30/11/2026, règle § 74) =====================
def lire_paiement(module):
    s = open(module, encoding="utf-8").read() if os.path.exists(str(module)) else str(module)
    if PDEBUT not in s or PFIN not in s:
        raise SystemExit("ÉCHEC : bloc PAIEMENT absent de " + str(module)[:80])
    return json.loads(s.split(PDEBUT, 1)[1].split(PFIN, 1)[0])


def etape_paiement(parcours, paiement, langues, racine, montant, motif=None, code=""):
    """Étape de paiement commune. langues : celles de la page à construire (« fr », « ar », « en »), comme marque() ; racine : chemin vers
    la racine du site (« ../ ») ; montant : HTML du montant (propre au site) ; motif : HTML du motif AVANT la commande (propre au site) ou
    None = page d'une commande (le code, rempli par le module dans [data-code], + « (n° de commande) »)."""
    Y = paiement
    T = lambda m: marque(m.group(1), langues, parcours)
    applis = "".join(Y["appli"].replace("{AIDE}", Y["aide"] if a["aide"] else "").replace("{ID}", a["id"]).replace("{NOM}", a["nom"])
                     .replace("{IOS}", a["ios"]).replace("{ANDROID}", a["android"]).replace("{R}", racine) for a in Y["applis"])
    numero = "".join(f'<span data-l="{l}"><bdi dir="ltr">{Y["numero"].get(l, Y["numero"]["fr"])}</bdi></span>' for l in langues)
    h = ("".join(Y["modele"]).replace("{MODE}", "code" if motif is None else "avant").replace("{APPLIS}", applis).replace("{NUMERO}", numero)
         .replace("{MOTIF_CLASSE}", " motif-avec-code" if motif is None else ""))
    if motif is None:
        h = h.replace("{MOTIF}", Y["motifCode"].replace("{CODE}", H.escape(code, quote=False)))
    h = re.sub(r"\{T:([A-Za-z0-9]+)\}", T, h)
    return h.replace("{MONTANT}", montant).replace("{MOTIF}", motif if motif is not None else "")


def _fin_equilibree(html, debut, balise):
    """Indice juste après la balise fermante qui équilibre la balise ouvrante <balise …> commençant à `debut` (-1 si absente)."""
    rx = re.compile(r"<(/?)" + balise + r"\b[^>]*>")
    n = 0
    for m in rx.finditer(html, debut):
        n += -1 if m.group(1) else 1
        if n == 0:
            return m.end()
    return -1


BLOC_PAIE = re.compile(r'<div class="paie" data-paie="(code|avant)">')


def blocs_paiement(html):
    """[(début, fin, mode)] des étapes de paiement communes de la page."""
    r, i = [], 0
    while True:
        m = BLOC_PAIE.search(html, i)
        if not m:
            return r
        f = _fin_equilibree(html, m.start(), "div")
        if f < 0:
            r.append((m.start(), len(html), m.group(1)))
            return r
        r.append((m.start(), f, m.group(1)))
        i = f


def _slot(b, nom):
    """(début du contenu, fin du contenu) du créneau <span data-paie-slot="nom"> du bloc b, ou None."""
    m = re.search(r'<span[^>]*\bdata-paie-slot="' + nom + r'"[^>]*>', b)
    if not m:
        return None
    f = _fin_equilibree(b, m.start(), "span")
    return (m.end(), f - len("</span>")) if f > 0 else None


def _sans_slot(b, nom):
    s = _slot(b, nom)
    return b if not s else b[:s[0]] + b[s[1]:]


def forme_paiement(b, mode):
    """Squelette d'une étape (sans textes, sans langue, sans chemin, créneaux du site vides) : deux étapes faites par le module ont le même."""
    b = _sans_slot(b, "montant")
    if mode == "avant":
        b = _sans_slot(b, "motif")
    b = re.sub(r'src="[^"]*?assets/paiement/', 'src="assets/paiement/', b)
    b = re.sub(r'\sdata-l="[a-z]{2}"', "", b)
    b = re.sub(r"\sdata-paie-vivant=\"1\"", "", b)
    b = re.sub(r">[^<]*<", "><", b)
    b = re.sub(r'(<span data-pc="([A-Za-z0-9]+)"></span>)(?:<span data-pc="\2"></span>)+', r"\1", b)
    b = re.sub(r'(<span><bdi dir="ltr"></bdi></span>)+', r"\1", b)
    return b


def remplir_paiement(html, parcours, paiement):
    """Refait chaque étape de paiement de la page d'après le module (montant et motif « avant commande » du site gardés)."""
    out, i = [], 0
    defaut = langue_page(html)
    for d, f, mode in blocs_paiement(html):
        b = html[d:f]
        langues = []
        for l in re.findall(r'\bdata-l="([a-z]{2})"', b):
            if l not in langues:
                langues.append(l)
        sm = _slot(b, "montant")
        montant = b[sm[0]:sm[1]] if sm else ""
        so = _slot(b, "motif") if mode == "avant" else None
        motif = (b[so[0]:so[1]] if so else "") if mode == "avant" else None
        mr = re.search(r'src="([^"]*?)assets/paiement/', b)
        out.append(html[i:d])
        out.append(etape_paiement(parcours, paiement, langues or [defaut], mr.group(1) if mr else "", montant, motif))
        i = f
    out.append(html[i:])
    return "".join(out)


def css_paiement(paiement):
    return "\n".join(paiement["css"])


def installer_css(css, paiement):
    """CSS du site avec le bloc commun de l'étape de paiement (remplacé s'il existe, sinon ajouté à la fin)."""
    bloc = css_paiement(paiement)
    if CDEBUT in css and CFIN in css:
        a, reste = css.split(CDEBUT, 1)
        return a + bloc + reste.split(CFIN, 1)[1]
    return css.rstrip("\n") + "\n" + bloc + "\n"


def verifier_paiement(html, parcours, paiement, nom="page"):
    pb = []
    blocs = blocs_paiement(html)
    reste, i = [], 0
    for d, f, mode in blocs:
        reste.append(html[i:d])
        i = f
        attendu = etape_paiement(parcours, paiement, ["fr"], "", "", None if mode == "code" else "")
        if forme_paiement(html[d:f], mode) != forme_paiement(attendu, mode):
            pb.append(f"{nom} : étape de paiement ({mode}) différente du modèle du module (reconstruire le site ; jamais écrite à la main)")
    reste.append(html[i:])
    r = "".join(reste)
    for x in MAIN_PAIE:
        if x in r:
            pb.append(f"{nom} : étape de paiement écrite à la main (« {x} » hors d'une étape faite par etape_paiement du module)")
            break
    return pb


def _variantes(t):
    return {t, H.escape(t, quote=False), t.replace("'", "&#39;"), t.replace("'", "&#x27;"), H.escape(t)}


def verifier_page(html, parcours, nom="page", paiement=None):
    pb = verifier_paiement(html, parcours, paiement, nom) if paiement else []
    defaut = langue_page(html)
    if len(OUVRE.findall(html)) != len(MARQUE.findall(html)):
        pb.append(f"{nom} : un élément data-pc contient du HTML (seulement du texte)")
    for m in MARQUE.finditer(html):
        o = parcours.get(m.group(3))
        lm = ATTR_L.search(m.group(2))
        L = lm.group(1) if lm else defaut
        if not o:
            pb.append(f'{nom} : clé inconnue data-pc="{m.group(3)}"')
        elif L in o and H.unescape(m.group(4)).strip() != o[L]:
            pb.append(f'{nom} : repli de data-pc="{m.group(3)}" ({L}) différent du module : « {H.unescape(m.group(4)).strip()[:60]} »')
    reste = MARQUE.sub("", html)
    serre = re.sub(r">\s+|\s+<", lambda x: x.group(0).strip(), reste)
    for cle, o in parcours.items():
        if cle.startswith("wa"):
            continue
        for L, t in o.items():
            if len(t) < 8:
                continue
            # texte court : seulement s'il forme tout un élément (« Nouvelle commande » cité dans une phrase est permis)
            vs = _variantes(t) if len(t) >= 25 else {">" + v + "<" for v in _variantes(t)}
            if any(v in (reste if len(t) >= 25 else serre) for v in vs):
                pb.append(f"{nom} : texte commun « {t[:50]} » écrit hors d'un élément data-pc=\"{cle}\"")
    if WA_TEXTE.search(html):
        pb.append(f"{nom} : lien WhatsApp avec un message écrit dans la page (le module l'écrit : href=\"https://wa.me/21624321390\")")
    pb += verifier_formulaire(html, nom)
    return pb


# § 87 (14/12/2026) : formulaire d'achat COURT et sans nom technique (même contrôle que verifierFormulaire de pass_commun_textes.mjs)
TECHNIQUES = re.compile(r"\b(formspree|resend)\b", re.I)


def texte_visible(html):
    html = re.sub(r"<!--[\s\S]*?-->", " ", html)
    html = re.sub(r"<(script|style|noscript)\b[\s\S]*?</\1>", " ", html, flags=re.I)
    return re.sub(r"<[^>]*>", " ", html)


def verifier_formulaire(html, nom="page"):
    pb = []
    m = TECHNIQUES.search(texte_visible(html))
    if m:
        pb.append(f"{nom} : nom technique « {m.group(1)} » dans le texte visible (§ 87 : le retirer ; texte commun data-pc=\"donneesForm\")")
    for f in re.findall(r"<form\b[\s\S]*?</form>", html, flags=re.I):
        if not re.search(r'\bname="nom"', f):
            continue
        cases = [x for x in re.findall(r"<(?:input|select|textarea)\b[^>]*>", f, flags=re.I)
                 if not re.search(r'\btype="(hidden|checkbox|radio|submit|button)"', x, flags=re.I) and not re.search(r'\bname="_gotcha"', x)]
        noms = [(re.search(r'\bname="([^"]*)"', x) or [None, ""])[1] for x in cases]
        if ",".join(noms[:3]) != "nom,telephone,email":
            pb.append(f"{nom} : formulaire d'achat : les 3 premières cases doivent être nom, telephone, email (§ 87), trouvé « {', '.join(noms[:3])} »")
        bt = re.search(r'<button\b[^>]*type="submit"[^>]*>[\s\S]*?</button>', f, flags=re.I)
        # site GRATUIT (Conférences) : data-pc="boutonGratuit" (« Je m'inscris gratuitement », sans « puis je paie », 21/12/2026)
        if not bt or not re.search(r'data-pc="bouton(Commande|Gratuit)"', bt.group(0)):
            pb.append(f"{nom} : formulaire d'achat : bouton d'envoi sans le texte commun data-pc=\"boutonCommande\" (« Je m'inscris, puis je paie », § 87 ; site gratuit : boutonGratuit)")
    return pb


def _sans_commentaires(js):
    js = re.sub(r"/\*[\s\S]*?\*/", "", js)
    return re.sub(r"(^|[^:\\])//[^\n]*", r"\1", js)


def verifier_js(source, parcours, nom="script"):
    pb = []
    code = _sans_commentaires(source)
    lits = re.findall(r'"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'|`(?:[^`\\]|\\.)*`', code)
    for lit in lits:
        if any(x in lit for x in MAIN_PAIE if x != "a-taper"):
            pb.append(f"{nom} : étape de paiement écrite dans le script ({lit[:60]}…) : elle est écrite à la construction par etape_paiement du module")
        if WA_MAIN.search(lit):
            pb.append(f"{nom} : message WhatsApp écrit à la main ({lit[:60]}…) : utiliser PassCommun.lienWaSansCommande / lienWa / messageWa")
        for cle, o in parcours.items():
            for L, t in o.items():
                if len(t) >= 14 and not cle.startswith("wa") and t in lit:
                    pb.append(f"{nom} : texte commun « {t[:50]} » écrit dans le script : utiliser PassCommun.texteCommun(\"{cle}\", langue)")
    return pb


IGNORES = {".git", "node_modules", "tools", "donnees", "donnees-internes", "robot", "__pycache__"}


def verifier_site(racine):
    """Toutes les pages qui chargent pass-commun.js + tous les scripts du site (sauf la copie du module)."""
    module = os.path.join(racine, "assets", "pass-commun.js")
    if not os.path.exists(module):
        return [f"{racine} : assets/pass-commun.js absent"]
    P = lire(module)
    Y = lire_paiement(module)
    pb, n = [], 0
    css = os.path.join(racine, "assets", "style.css")
    cs = open(css, encoding="utf-8").read() if os.path.exists(css) else ""
    if CDEBUT not in cs or CFIN not in cs or CDEBUT + cs.split(CDEBUT, 1)[1].split(CFIN, 1)[0] + CFIN != css_paiement(Y):
        pb.append(f"{racine} : assets/style.css sans le style commun de l'étape de paiement, ou différent du module (lancer synchroniser.py)")
    import hashlib
    for f, h in Y["fichiers"].items():
        c = os.path.join(racine, "assets", "paiement", f)
        if not os.path.exists(c) or hashlib.sha256(open(c, "rb").read()).hexdigest() != h:
            pb.append(f"{racine} : assets/paiement/{f} absent ou différent du module (lancer synchroniser.py)")
    for d, sous, fichiers in os.walk(racine):
        sous[:] = [x for x in sous if x not in IGNORES]
        for f in fichiers:
            chemin = os.path.join(d, f)
            rel = os.path.relpath(chemin, racine)
            if f.endswith(".html"):
                h = open(chemin, encoding="utf-8", errors="replace").read()
                if "pass-commun.js" in h:
                    n += 1
                    pb += verifier_page(h, P, rel, Y)
            elif f.endswith(".js") and rel.startswith("assets") and f != "pass-commun.js":
                pb += verifier_js(open(chemin, encoding="utf-8", errors="replace").read(), P, rel)
    if n == 0:
        pb.append(f"{racine} : aucune page ne charge pass-commun.js (pages pas construites ?)")
    return pb


if __name__ == "__main__":
    import sys
    r = sys.argv[1] if len(sys.argv) > 1 else "."
    p = verifier_site(r)
    for x in p:
        print("ÉCHEC : " + x)
    print("textes communs du parcours : " + ("tout est bon" if not p else f"{len(p)} problème(s)"))
    sys.exit(1 if p else 0)
