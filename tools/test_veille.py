"""Tests du robot de veille (sans réseau : pages simulées). Lancé à chaque envoi (tests.yml).
Vérifie : 1er passage = empreintes gardées, date du jour ; page identique = « ok » ; changement CONFIRMÉ = fiche « en cours de
vérification » + journal + DÉFAUT ; changement passager (relecture identique) = rien ; robots.txt qui interdit = page jamais lue ;
page illisible 3 jours = DÉFAUT ; --valider remet la fiche à jour ; aucun site interdit (VFS, TLS, France-Visas, rendez-vous…) n'est
marqué « robot: true » dans les fiches. Puis des SABOTAGES du robot : chacun doit être vu."""
import json
import pathlib
import shutil
import sys
import tempfile

ICI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
import veille  # noqa: E402

erreurs = []


def ok(c, t):
    if not c:
        erreurs.append(t)
    return c


def monde(pages, robots=None, appels=None):
    """lire(url) simulé : pages = {url: html} ; robots = {base: texte robots.txt}."""
    def lire(u):
        if appels is not None:
            appels.append(u)
        if u.endswith("/robots.txt"):
            base = u[: -len("/robots.txt")]
            return (200, (robots or {}).get(base, "User-agent: *\nAllow: /\n"))
        v = pages.get(u)
        if callable(v):
            v = v()
        return (200, v) if v is not None else (0, "")
    return lire


def preparer():
    t = pathlib.Path(tempfile.mkdtemp())
    shutil.copytree(ICI.parent / "donnees", t / "donnees")
    (t / "donnees" / "veille.json").unlink(missing_ok=True)
    # 17/12/2026 : les vraies fiches servent de décor ; une fiche réellement « en cours de vérification » (page officielle changée,
    # ex. Canada, États-Unis, Oman) faussait le scénario (« 1er passage : tout ok ») : dans la COPIE, toutes repartent « à jour »
    for f in (t / "donnees" / "pays").glob("*.json"):
        p = json.loads(f.read_text(encoding="utf-8"))
        if p.get("etat") == "en_verification":
            p["etat"] = "a_jour"; f.write_text(json.dumps(p, ensure_ascii=False, indent=1), encoding="utf-8")
    veille.D, veille.ETAT, veille.SORTIE = t / "donnees", t / "donnees" / "veille.json", t / "veille-etat.txt"
    veille._robots.clear()
    return t


def fiche(t, pid):
    return json.loads((t / "donnees" / "pays" / f"{pid}.json").read_text(encoding="utf-8"))


def scenario():
    t = preparer()
    urls = [s["url"] for f in (t / "donnees" / "pays").glob("*.json") for s in json.loads(f.read_text(encoding="utf-8"))["veille"] if s["robot"]]
    pages = {u: f"<html><body><nav>menu</nav><main><h1>Visa</h1><p>Frais 90 € {i}</p></main></body></html>" for i, u in enumerate(urls)}
    rien = lambda s: None
    # 1. premier passage
    veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-15"
    l = veille.passage(monde(pages), 0, rien)
    ok(all(x.startswith("ok ") for x in l), "1er passage : tout doit être ok " + str(l))
    ok(fiche(t, "allemagne")["verifie_le"] == "2026-12-15", "1er passage : date du jour non écrite (Allemagne)")
    ok(fiche(t, "france")["verifie_le"] == "2026-12-14", "France (aucune page robot) : la date ne doit PAS avancer")
    # 2. menu changé seulement (hors <main>) = pas un changement
    u0 = next(u for u in urls if "diplo.de" in u)
    pages[u0] = pages[u0].replace("<nav>menu</nav>", "<nav>autre menu</nav>")
    veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-16"
    l = veille.passage(monde(pages), 0, rien)
    ok("ok veille-visa-allemagne" in l, "menu changé = pas un changement de contenu")
    # 3. changement passager : 1re lecture différente, relecture identique
    vrai = pages[u0]; n = {"i": 0}
    def passager():
        n["i"] += 1
        return vrai.replace("90 €", "95 €") if n["i"] == 1 else vrai
    pages[u0] = passager
    veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-17"
    l = veille.passage(monde(pages), 0, rien)
    ok("ok veille-visa-allemagne" in l and fiche(t, "allemagne")["etat"] == "a_jour", "changement passager signalé à tort")
    # 4. changement confirmé
    pages[u0] = vrai.replace("90 €", "95 €")
    veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-18"
    l = veille.passage(monde(pages), 0, rien)
    f = fiche(t, "allemagne")
    ok(f["etat"] == "en_verification", "changement confirmé : fiche pas « en cours de vérification »")
    ok(f["verifie_le"] == "2026-12-17", "changement : la date « vérifié le » ne doit pas avancer")
    ok(any(x.startswith("DÉFAUT veille-visa-allemagne") for x in l), "changement : pas de ligne DÉFAUT pour le carnet")
    j = json.loads((t / "donnees" / "journal.json").read_text(encoding="utf-8"))
    ok(j[-1]["date"] == "2026-12-18" and j[-1]["pays"] == "Allemagne", "changement : pas de ligne au journal")
    ok((t / "veille-etat.txt").read_text(encoding="utf-8").count("DÉFAUT") == 1, "veille-etat.txt : une seule ligne DÉFAUT attendue")
    # 5. validation par la Veille IA
    veille.valider("allemagne", "Frais passés à 95 € (page de l'ambassade).")
    f = fiche(t, "allemagne")
    ok(f["etat"] == "a_jour" and f["verifie_le"] == "2026-12-18", "--valider : fiche pas remise à jour")
    # VISA.ALERTE : la ligne validée porte alerte + id + ref unique (Mon Pass et e-mail aux titulaires) ; --sans-alerte / fiche légère / sans texte = rien
    j = json.loads((t / "donnees" / "journal.json").read_text(encoding="utf-8"))
    ok(j[-1].get("alerte") is True and j[-1].get("id") == "allemagne" and j[-1].get("ref") == "allemagne-2026-12-18-1"
       and j[-1]["texte"] == "Frais passés à 95 € (page de l'ambassade).", "--valider : ligne « alerte » (id, ref) pour Mon Pass et l'e-mail : " + str(j[-1]))
    veille.valider("allemagne", "Rendez-vous : nouveau lien.")
    j = json.loads((t / "donnees" / "journal.json").read_text(encoding="utf-8"))
    ok(j[-1].get("ref") == "allemagne-2026-12-18-2", "--valider 2 fois le même jour : 2 références différentes (un e-mail chacune)")
    veille.valider("allemagne", "Mise en page seulement.", alerte=False)
    veille.valider("allemagne", "")
    leg = next(f.stem for f in (t / "donnees" / "pays").glob("*.json") if json.loads(f.read_text(encoding="utf-8")).get("fiche") == "legere")
    veille.valider(leg, "Changement d'un pays sans Pass.")
    j = json.loads((t / "donnees" / "journal.json").read_text(encoding="utf-8"))
    ok(not any(x.get("alerte") for x in j[-3:]), "--sans-alerte, texte vide ou pays sans Pass : aucune alerte")
    veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-19"
    l = veille.passage(monde(pages), 0, rien)
    ok("ok veille-visa-allemagne" in l, "après validation, la nouvelle page doit être « ok »")
    # 6. robots.txt qui interdit : la page n'est JAMAIS lue
    base = "https://tunisia.blsspainvisa.com"
    appels = []
    veille._robots.clear()
    for jour in ("2026-12-20", "2026-12-21", "2026-12-22"):
        veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = jour
        l = veille.passage(monde(pages, {base: "User-agent: *\nDisallow: /\n"}, appels), 0, rien)
    ok(not any(u.startswith(base) and not u.endswith("robots.txt") for u in appels), "robots.txt interdit : page lue quand même")
    ok(any(x.startswith("DÉFAUT veille-visa-espagne") for x in l), "robots.txt interdit 3 jours : pas de DÉFAUT")
    ok(fiche(t, "espagne")["verifie_le"] == "2026-12-19", "page refusée : la date ne doit pas avancer")
    # 7. page illisible 1 jour = pas encore de défaut
    t = preparer()
    veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-15"
    veille.passage(monde(pages), 0, rien)
    u1 = next(u for u in urls if "gov.uk" in u); garde = pages.pop(u1)
    veille._robots.clear(); veille.os.environ["VEILLE_AUJOURDHUI"] = "2026-12-16"
    l = veille.passage(monde(pages), 0, rien)
    ok("ok veille-visa-royaume-uni" in l and fiche(t, "royaume-uni")["verifie_le"] == "2026-12-15", "1 jour illisible : ni défaut ni date avancée")
    pages[u1] = garde
    shutil.rmtree(t, ignore_errors=True)


def fiches_sans_site_interdit():
    for f in (ICI.parent / "donnees" / "pays").glob("*.json"):
        for s in json.loads(f.read_text(encoding="utf-8"))["veille"]:
            if s["robot"]:
                ok(not veille.interdit(s["url"]), f"{f.name} : {s['url']} est interdit aux robots mais marqué robot: true")


def cours_dt():
    """Robot du cours DT (tools/cours.py) : lit SEULEMENT le tableau interbancaire de la BCT (pas le change manuel), croise avec la BCE,
    refuse un écart EUR/USD > 3 %, garde l'ancien cours en cas d'échec, DÉFAUT si le cours a plus de 7 jours, monnaies croisées par l'euro."""
    import cours
    t = pathlib.Path(tempfile.mkdtemp())
    cours.FICHIER, cours.SORTIE = t / "cours.json", t / "veille-etat.txt"
    bct = ("<td>Cours Moyens des Devises Cotées en dinar tunisien</td><td>sur le Marché des Changes interbancaire</td><td>Journée du 11/12/2026</td>"
           + "".join(f"<tr><td>X</td><td>{s}</td><td>{u}</td><td>{v}</td></tr>" for s, u, v in
                     [("DZD", 10, "0,2207"), ("SAR", 10, "8,2810"), ("CAD", 1, "2,1324"), ("USD", 1, "3,0831"), ("GBP", 1, "3,9648"), ("JPY", 1000, "19,0097"),
                      ("MAD", 10, "3,0063"), ("CHF", 10, "35,5738"), ("AED", 10, "8,3408"), ("EUR", 1, "3,3584"), ("QAR", 10, "8,4026")])
           + "<td>Cours Moyens en dinar tunisien pour le Change Manuel</td><tr><td>EUR</td><td>1</td><td>9,9999</td></tr>")
    bce = ('<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">'
           '<Cube><Cube time="2026-12-14"><Cube currency="USD" rate="1.0950"/><Cube currency="KRW" rate="1500"/><Cube currency="EUR_X" rate="1"/></Cube></Cube></gesmes:Envelope>')
    pages = {cours.BCT: bct, cours.BCE: bce}
    veille._robots.clear()
    l = cours.passage(monde(pages), "2026-12-15")
    c = json.loads(cours.FICHIER.read_text(encoding="utf-8"))
    ok(l.startswith("ok cours-dt-bct") and c["date"] == "2026-12-11" and c["taux"]["EUR"] == 3.3584 and c["taux"]["SAR"] == 0.8281, "cours : tableau interbancaire lu (pas le change manuel) " + l)
    ok(abs(c["croises"]["KRW"] - 3.3584 / 1500) < 1e-7 and abs(c["croises"]["XAF"] - 3.3584 / 655.957) < 1e-7, "cours : monnaies croisées par l'euro (BCE, parité fixe du franc CFA)")
    pages[cours.BCE] = bce.replace("1.0950", "1.30")
    l = cours.passage(monde(pages), "2026-12-16")
    ok(l.startswith("ok cours-dt-bct") and "gardé" in l and json.loads(cours.FICHIER.read_text(encoding="utf-8"))["ecart_eur_usd"] < 0.03, "cours : écart BCT/BCE > 3 % refusé, ancien cours gardé " + l)
    pages[cours.BCT] = None
    l = cours.passage(monde(pages), "2026-12-30")
    ok(l.startswith("DÉFAUT cours-dt-bct") and "trop ancien" in l, "cours : BCT illisible et cours de plus de 7 jours = DÉFAUT " + l)
    veille._robots.clear()
    l = cours.passage(monde({cours.BCT: bct, cours.BCE: bce}, robots={"https://www.bct.gov.tn": "User-agent: *\nDisallow: /\n"}), "2026-12-16")
    ok("robots.txt" in l, "cours : robots.txt de la BCT respecté " + l)
    ok(cours.SORTIE.read_text(encoding="utf-8").count("cours-dt-bct") == 1, "cours : une seule ligne cours-dt-bct dans veille-etat.txt")
    veille._robots.clear()
    shutil.rmtree(t, ignore_errors=True)


# Domaines permis dans le dépôt PUBLIC (exemples, robots, adresses de Clicvia) : toute autre adresse e-mail = adresse d'un client fuitée
PERMIS_EMAIL = ("exemple.tn", "example.com", "x.tn", "users.noreply.github.com", "clicvia.com", "resend.dev", "konnect.network")


def adresses_privees(racine):
    """Adresses e-mail trouvées dans les fichiers du site (hors node_modules / .git) dont le domaine n'est pas permis."""
    import re
    trouve = []
    for f in racine.rglob("*"):
        if not f.is_file() or f.name == "test_veille.py" or any(x in f.parts for x in ("node_modules", ".git", "__pycache__")) or f.suffix in (".png", ".jpg", ".webp", ".ico", ".woff2", ".mp4", ".svg"):
            continue
        try:
            t = f.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for m in re.findall(r"[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})", t):
            if not any(m == d or m.endswith("." + d) for d in PERMIS_EMAIL):
                trouve.append(f"{f.relative_to(racine)} ({m})")
    return trouve


def aucune_adresse_client():
    """VISA.ALERTE : les e-mails des clients restent dans le dépôt PRIVÉ visa-pass et le service e-mail ; jamais ici (journal compris)."""
    pb = adresses_privees(ICI.parent)
    ok(not pb, "adresse e-mail privée dans le dépôt PUBLIC : " + ", ".join(pb[:5]))
    t = pathlib.Path(tempfile.mkdtemp())       # sabotage : une adresse de client glissée dans le journal doit être vue
    (t / "donnees").mkdir()
    (t / "donnees" / "journal.json").write_text('[{"texte": "prévenu sami.client@gmail.com"}]', encoding="utf-8")
    ok(adresses_privees(t) == ["donnees/journal.json (gmail.com)".replace("/", __import__("os").sep)], "sabotage : adresse d'un client dans le journal NON vue")
    shutil.rmtree(t, ignore_errors=True)


ORIG = {k: getattr(veille, k) for k in ("interdit", "permis", "texte_utile")}
sauve_D = (veille.D, veille.ETAT, veille.SORTIE)
scenario()
fiches_sans_site_interdit()
cours_dt()
aucune_adresse_client()
avant = list(erreurs)
# ---- sabotages : chacun doit faire échouer au moins un contrôle ----
SABOTAGES = {
    "robots.txt ignoré": ("permis", lambda u, lire=None: True),
    "liste des interdits vide": ("interdit", lambda u: False),
    "texte utile = page entière (menus compris)": ("texte_utile", lambda h: h),
}
vus = 0
for nom, (k, f) in SABOTAGES.items():
    erreurs.clear()
    setattr(veille, k, f)
    if k == "interdit":
        # une fiche piégée : VFS marqué robot
        veille.D = sauve_D[0]
        ok(veille.interdit("https://visa.vfsglobal.com/tun/en/can/"), "VFS doit être interdit")
    else:
        scenario()
    if erreurs:
        vus += 1
    else:
        print("SABOTAGE NON VU :", nom)
    setattr(veille, k, ORIG[k])
veille.D, veille.ETAT, veille.SORTIE = sauve_D
erreurs[:] = avant
if erreurs:
    print("ÉCHEC test_veille :\n  - " + "\n  - ".join(erreurs))
    sys.exit(1)
print(f"test_veille : tout est bon ; {vus}/{len(SABOTAGES)} sabotages vus")
sys.exit(0 if vus == len(SABOTAGES) else 1)
