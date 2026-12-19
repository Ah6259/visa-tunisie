"""ROBOT DE VEILLE des pages officielles (décision d'Ahmed du 14/12/2026 : mise à jour automatique, Ahmed ne fait RIEN).

Chaque jour (robot GitHub veille.yml) : relit UNIQUEMENT les pages officielles marquées « robot: true » dans donnees/pays/*.json
(ambassades d'Allemagne et d'Italie, BLS Espagne, gov.uk, ircc.canada.ca, tn.usembassy.gov…), en respectant leur robots.txt, une page à
la fois avec une pause. JAMAIS : VFS Global, TLScontact, France-Visas, bmeia.gv.at, ni aucun système de rendez-vous (liste INTERDITS ci-
dessous, vérifiée aussi par le test) ; jamais de contournement d'une protection (Cloudflare, captcha) : une page refusée reste refusée.

Pour chaque page : empreinte (SHA-256) du TEXTE UTILE (sans scripts, styles, menus, pied de page). Comparée à donnees/veille.json :
  - même empreinte -> rien ne change ; si toutes les pages lues d'un pays sont identiques, sa date « vérifié le » devient aujourd'hui ;
  - empreinte différente -> page RELUE après PAUSE_RELECTURE secondes (règle § 22.1 : un changement passager n'est jamais signalé) ;
    si le changement se confirme : la fiche passe « en cours de vérification » (bandeau sur la page du pays, lien officiel),
    une ligne datée au journal public, et une ligne « DÉFAUT veille-visa-<pays> … » dans veille-etat.txt (lu par le robot
    controle-visibilite de projets-ahmed -> carnet « defauts a reparer.json », § 22) ;
  - page illisible (réseau, 403, robots.txt) -> compteur d'échecs ; DÉFAUT après 3 jours de suite (§ 51), la date n'avance pas.
La Veille IA (tâche Claude programmée) lit la page changée, met la fiche à jour, puis : python tools/veille.py --valider <pays> "<ce qui a changé>"
(nouvelles empreintes acceptées, fiche « à jour », vérifiée aujourd'hui, ligne au journal), puis reconstruit et envoie.
VISA.ALERTE (15/12/2026) : la ligne du journal écrite par --valider porte « alerte »: true, l'id du pays et une référence unique (« ref ») :
  - Mon Pass affiche ce changement (« Nouveautés de votre pays ») aux titulaires qui ont acheté avant ;
  - le robot alerte-pass.yml (dépôt PUBLIC, à l'envoi de journal.json) et la fin de veille.yml préviennent le service e-mail, qui écrit
    UNE fois à chaque titulaire d'un Pass ACTIF du pays (liste privée, jamais ici).
  Changement sans intérêt pour le client (mise en page, faute corrigée) : --sans-alerte (ligne au journal, aucun e-mail, rien dans Mon Pass).

Usage : python tools/veille.py                      (passage du jour ; écrit les fiches, le journal, veille-etat.txt, puis reconstruit)
        python tools/veille.py --valider <pays> "<ce qui a changé>"          (texte court : il part tel quel dans l'e-mail aux clients)
        python tools/veille.py --valider <pays> --sans-alerte "<texte>"
Variables : VEILLE_AUJOURDHUI=AAAA-MM-JJ (tests), PAUSE_RELECTURE (défaut 180 s).
"""
import datetime as dt
import hashlib
import html
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
# § 94 (19/12/2026) : adresse avec accents / arabe / espaces encodée avant la lecture (urllib refuse le non-ASCII).
# Bloc commun : outils communs/envoi-robot/porte94.py ; vérifié par controle_robots.py --local.
import urllib.request as _ur94  # noqa: E402
if not getattr(_ur94.Request, "_ascii94", False):
    from urllib.parse import quote as _q94

    def _req94(self, url, *a, _init=_ur94.Request.__init__, **k):
        _init(self, url if not isinstance(url, str) or url.isascii() else _q94(url, safe=":/?&=%#+,;~()!*@$[]'"), *a, **k)
    _ur94.Request.__init__ = _req94
    _ur94.Request._ascii94 = True

ICI = pathlib.Path(__file__).resolve().parent
RACINE = ICI.parent
D = RACINE / "donnees"
ETAT = D / "veille.json"
SORTIE = RACINE / "veille-etat.txt"
UA = "Mozilla/5.0 (compatible; clicvia-veille-visa/1.0; +https://visa.clicvia.com/a-propos/)"
AGENT = "clicvia-veille-visa"
INTERDITS = ("vfsglobal.com", "tlscontact.com", "france-visas.gouv.fr", "bmeia.gv.at", "ustraveldocs.com", "usvisascheduling.com",
             "blsspainglobal.com", "e-konsulat.gov.pl", "konzinfobooking.mfa.gov.hu", "avs.com.tn", "ceac.state.gov")
JOURS_AVANT_DEFAUT = 3
PAUSE = 2.0


def aujourdhui():
    return os.environ.get("VEILLE_AUJOURDHUI") or dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date().isoformat()


def lire_json(f, defaut):
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return defaut


def ecrire_json(f, d):
    f.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


def interdit(url):
    hote = urllib.parse.urlsplit(url).hostname or ""
    return any(hote == x or hote.endswith("." + x) for x in INTERDITS)


def telecharger(url):
    """(code, texte). Remplaçable par les tests."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "fr,en;q=0.8"}), timeout=40) as r:
            return r.status, r.read(3_000_000).decode(r.headers.get_content_charset() or "utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except Exception:
        return 0, ""


_robots = {}


def permis(url, lire=None):
    """robots.txt de l'hôte respecté (lu une fois par passage) ; robots.txt illisible (404) = tout permis, refusé (401/403) = rien."""
    lire = lire or telecharger
    p = urllib.parse.urlsplit(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots:
        code, txt = lire(base + "/robots.txt")
        rp = urllib.robotparser.RobotFileParser()
        if code in (401, 403):
            rp.disallow_all = True
        elif code == 200:
            rp.parse(txt.splitlines())
        else:
            rp.allow_all = True
        _robots[base] = rp
    return _robots[base].can_fetch(AGENT, url)


def texte_utile(h):
    m = re.search(r"<main\b[\s\S]*?</main>", h, re.I) or re.search(r"<article\b[\s\S]*?</article>", h, re.I)
    h = m.group(0) if m else h
    h = re.sub(r"<(script|style|noscript|nav|header|footer|svg|form|template)\b[\s\S]*?</\1>", " ", h, flags=re.I)
    h = re.sub(r"<!--[\s\S]*?-->", " ", h)
    t = html.unescape(re.sub(r"<[^>]+>", " ", h))
    return re.sub(r"\s+", " ", t).strip()


def empreinte(h):
    return hashlib.sha256(texte_utile(h).encode("utf-8")).hexdigest()


def passage(lire=None, pause_relecture=None, dormir=time.sleep):
    lire = lire or telecharger
    pause_relecture = float(os.environ.get("PAUSE_RELECTURE", "180")) if pause_relecture is None else pause_relecture
    jour = aujourdhui()
    etat = lire_json(ETAT, {})
    journal = lire_json(D / "journal.json", [])
    lignes = []
    for f in sorted((D / "pays").glob("*.json")):
        p = json.loads(f.read_text(encoding="utf-8"))
        sources = [s for s in p["veille"] if s.get("robot")]
        if not sources:
            lignes.append(f"ok veille-visa-{p['id']} (aucune page lisible par robot : Veille IA)")
            continue
        tout_ok, changes, echecs = True, [], []
        for s in sources:
            u = s["url"]
            e = etat.setdefault(u, {"empreinte": "", "vu_le": "", "echecs": 0})
            if interdit(u):
                echecs.append(f"{u} interdit aux robots (liste INTERDITS)"); tout_ok = False; continue
            if not permis(u, lire):
                e["echecs"] += 1; tout_ok = False
                if e["echecs"] >= JOURS_AVANT_DEFAUT:
                    echecs.append(f"{u} refusée par robots.txt depuis {e['echecs']} jours")
                continue
            code, h = lire(u)
            dormir(PAUSE)
            if code != 200 or not texte_utile(h):
                e["echecs"] += 1; tout_ok = False
                if e["echecs"] >= JOURS_AVANT_DEFAUT:
                    echecs.append(f"{u} illisible depuis {e['echecs']} jours (code {code})")
                continue
            emp = empreinte(h)
            if e["empreinte"] and emp != e["empreinte"]:
                dormir(pause_relecture)                      # § 22.1 : revoir avant de signaler
                code2, h2 = lire(u)
                if code2 == 200 and empreinte(h2) == e["empreinte"]:
                    e["echecs"] = 0; e["vu_le"] = jour; continue   # changement passager
                if code2 == 200:
                    e["nouvelle"] = empreinte(h2)
                    changes.append(u); tout_ok = False
                    continue
            if not e["empreinte"]:
                e["empreinte"] = emp
            e["echecs"] = 0; e["vu_le"] = jour
        modifie = False
        if changes and p.get("etat") != "en_verification":
            p["etat"] = "en_verification"; modifie = True
            journal.append({"date": jour, "pays": p["nom"], "texte": "Page officielle modifiée (" + ", ".join(changes) + ") : fiche en cours de vérification."})
        if tout_ok and p.get("etat", "a_jour") == "a_jour" and p["verifie_le"] != jour:
            p["verifie_le"] = jour; modifie = True
        if modifie:
            ecrire_json(f, p)
        if p.get("etat") == "en_verification":
            lignes.append(f"DÉFAUT veille-visa-{p['id']} page officielle changée, fiche en cours de vérification : " + ", ".join(changes or ["voir journal"]))
        elif echecs:
            lignes.append(f"DÉFAUT veille-visa-{p['id']} " + " ; ".join(echecs))
        else:
            lignes.append(f"ok veille-visa-{p['id']}")
    ecrire_json(ETAT, etat)
    ecrire_json(D / "journal.json", journal)
    SORTIE.write_text("\n".join(lignes) + "\n", encoding="utf-8", newline="\n")
    return lignes


def valider(pays_id, texte, alerte=True):
    jour = aujourdhui()
    f = D / "pays" / f"{pays_id}.json"
    p = json.loads(f.read_text(encoding="utf-8"))
    etat = lire_json(ETAT, {})
    for s in p["veille"]:
        e = etat.get(s["url"])
        if e and e.get("nouvelle"):
            e["empreinte"] = e.pop("nouvelle"); e["vu_le"] = jour; e["echecs"] = 0
    p["etat"] = "a_jour"; p["verifie_le"] = jour
    ecrire_json(f, p); ecrire_json(ETAT, etat)
    journal = lire_json(D / "journal.json", [])
    ligne = {"date": jour, "pays": p["nom"], "texte": texte or "Fiche vérifiée par la Veille IA."}
    if alerte and texte and p.get("fiche") != "legere":          # VISA.ALERTE : seulement les pays du Pass, seulement un vrai changement décrit
        n = 1 + sum(1 for j in journal if j.get("id") == pays_id and j.get("date") == jour and j.get("ref"))
        ligne.update(id=pays_id, alerte=True, ref=f"{pays_id}-{jour}-{n}")
    journal.append(ligne)
    ecrire_json(D / "journal.json", journal)


def reconstruire():
    import importlib
    sys.path.insert(0, str(ICI))
    c = importlib.import_module("construire")
    sys.argv = [sys.argv[0]]
    c.main()


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--valider":
        reste = sys.argv[3:]
        valider(sys.argv[2], " ".join(x for x in reste if x != "--sans-alerte"), alerte="--sans-alerte" not in reste)
    else:
        for l in passage():
            print(l)
    reconstruire()
