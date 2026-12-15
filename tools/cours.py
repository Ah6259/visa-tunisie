"""Cours du dinar pour les équivalents « ≈ N DT » des frais de visa (VISA.MONDE, 15/12/2026). Sans Claude, chaque jour (veille.yml).

1. Banque centrale de Tunisie (BCT) : « Cours moyens des devises cotées en dinar tunisien sur le marché des changes interbancaire »
   (https://www.bct.gov.tn/bct/siteprod/cours.jsp), avec sa date « Journée du JJ/MM/AAAA ». robots.txt de la BCT : absent (le serveur
   répond 503 pour tout fichier absent, testé le 15/12/2026 avec un nom inventé) = aucune interdiction ; une seule lecture par jour.
2. Banque centrale européenne (BCE, eurofxref-daily.xml, fait pour être lu par programme ; robots.txt ne l'interdit pas) :
   CROISEMENT de contrôle (EUR/USD de la BCT comparé à celui de la BCE, écart > 3 % = cours refusé) et monnaies absentes de la BCT
   (won, roupie, roupie indonésienne…) calculées par l'euro : DT par unité = (DT par euro, BCT) / (unités par euro, BCE).
   Franc CFA (XAF, XOF) : parité fixe officielle 655,957 pour 1 euro.
Écrit donnees/cours.json ; ligne « ok / DÉFAUT cours-dt-bct » dans veille-etat.txt (carnet § 22) ; garde l'ancien cours en cas d'échec ;
DÉFAUT si le cours a plus de 7 jours. Montants affichés arrondis, jamais présentés comme exacts (construire.py).

Usage : python tools/cours.py            (lit, écrit, reconstruit les pages)
        python tools/cours.py --sans-pages
"""
import datetime as dt
import json
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ICI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
import veille  # noqa: E402  (même lecteur : robots.txt respecté, même nom de robot, liste des sites interdits)

RACINE = ICI.parent
FICHIER = RACINE / "donnees" / "cours.json"
SORTIE = RACINE / "veille-etat.txt"
BCT = "https://www.bct.gov.tn/bct/siteprod/cours.jsp"
BCE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
PARITES_EURO = {"XAF": 655.957, "XOF": 655.957}
ECART_MAX = 0.03
JOURS_MAX = 7


def lire_bct(h):
    """{date: AAAA-MM-JJ, taux: {SIGLE: DT pour 1 unité}} depuis le PREMIER tableau (interbancaire), jamais celui du change manuel."""
    t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " | ", h)).replace("&nbsp;", " ")
    t = re.sub(r"(\|\s*)+", "| ", t)
    debut = t.find("interbancaire")
    fin = t.find("Change Manuel", debut)
    if debut < 0 or fin < 0:
        raise ValueError("tableau interbancaire introuvable")
    bloc = t[debut:fin]
    m = re.search(r"Journ\S* du\s*\|?\s*(\d{2})/(\d{2})/(\d{4})", bloc)
    if not m:
        raise ValueError("date du cours introuvable")
    taux = {}
    for sigle, unite, valeur in re.findall(r"\|\s*([A-Z]{3})\s*\|\s*(\d+)\s*\|\s*(\d+,\d+)\s*\|", bloc):
        taux[sigle] = round(float(valeur.replace(",", ".")) / int(unite), 6)
    if "EUR" not in taux or "USD" not in taux or len(taux) < 10:
        raise ValueError(f"tableau incomplet ({len(taux)} monnaies)")
    if not all(0.0001 < v < 50 for v in taux.values()):
        raise ValueError("valeur hors limites")
    return {"date": f"{m.group(3)}-{m.group(2)}-{m.group(1)}", "taux": taux}


def lire_bce(x):
    r = ET.fromstring(x)
    ns = {"e": "http://www.ecb.int/vocabulary/2002-08-01/eurofxref"}
    jour = r.find(".//e:Cube[@time]", ns)
    return {"date": jour.get("time"), "taux": {c.get("currency"): float(c.get("rate")) for c in jour.findall("e:Cube", ns)}}


def calculer(bct, bce):
    eur = bct["taux"]["EUR"]
    ecart = abs(eur / bct["taux"]["USD"] - bce["taux"]["USD"]) / bce["taux"]["USD"]
    if ecart > ECART_MAX:
        raise ValueError(f"croisement BCT/BCE : EUR/USD diffère de {ecart:.1%}")
    croises = {k: round(eur / v, 8) for k, v in bce["taux"].items() if k not in bct["taux"]}
    croises.update({k: round(eur / v, 8) for k, v in PARITES_EURO.items()})
    return {"date": bct["date"], "source": "Banque centrale de Tunisie (cours moyens interbancaires)", "url": BCT,
            "taux": dict(sorted(bct["taux"].items())), "bce_date": bce["date"], "bce_url": BCE,
            "croises": dict(sorted(croises.items())), "ecart_eur_usd": round(ecart, 4)}


def ligne_etat(ligne):
    ancien = SORTIE.read_text(encoding="utf-8").splitlines() if SORTIE.exists() else []
    garde = [l for l in ancien if "cours-dt-bct" not in l]
    SORTIE.write_text("\n".join(garde + [ligne]) + "\n", encoding="utf-8", newline="\n")


def passage(lire=None, aujourdhui=None):
    lire = lire or veille.telecharger
    jour = aujourdhui or veille.aujourdhui()
    ancien = json.loads(FICHIER.read_text(encoding="utf-8")) if FICHIER.exists() else None
    try:
        for u in (BCT, BCE):
            if veille.interdit(u) or not veille.permis(u, lire):
                raise ValueError(f"{u} refusée par robots.txt")
        c1, h = lire(BCT)
        if c1 != 200:
            raise ValueError(f"BCT illisible (code {c1})")
        c2, x = lire(BCE)
        if c2 != 200:
            raise ValueError(f"BCE illisible (code {c2})")
        nouveau = calculer(lire_bct(h), lire_bce(x))
        if not ancien or nouveau["date"] >= ancien["date"]:
            nouveau["lu_le"] = jour
            FICHIER.write_text(json.dumps(nouveau, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
            ancien = nouveau
        erreur = ""
    except Exception as e:  # noqa: BLE001  (toute panne : on garde l'ancien cours et on le dit)
        erreur = str(e)
    if not ancien:
        ligne = f"DÉFAUT cours-dt-bct aucun cours disponible : {erreur}"
    else:
        age = (dt.date.fromisoformat(jour) - dt.date.fromisoformat(ancien["date"])).days
        if age > JOURS_MAX:
            ligne = f"DÉFAUT cours-dt-bct cours du {ancien['date']} trop ancien ({age} jours)" + (f" : {erreur}" if erreur else "")
        elif erreur:
            ligne = f"ok cours-dt-bct (cours du {ancien['date']} gardé ; lecture du jour ratée : {erreur})"
        else:
            ligne = f"ok cours-dt-bct (cours BCT du {ancien['date']})"
    ligne_etat(ligne)
    return ligne


if __name__ == "__main__":
    print(passage())
    if "--sans-pages" not in sys.argv:
        veille.reconstruire()
