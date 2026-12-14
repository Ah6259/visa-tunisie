/* Codes du Pass Visa (pages pass/ et pass/mon-pass/). Modèle : Pass Investisseur de l'Immobilier (règle commune § 75, VRAI chiffrement).
   Le robot du dépôt PRIVÉ visa-pass (bouton « paye » d'Ahmed) écrit pass/acces.json : pour chaque code PAYÉ, un identifiant et une
   fiche chiffrée (AES-256-GCM) dont la clé est tirée du CODE (PBKDF2-SHA256, 150 000 tours). La fiche contient le NOM fixé à l'achat,
   le pays, la situation, la formule et la fin du Pass. Sans le code, rien ne se lit ; deviner un code prendrait des années.
   Mémoire de l'appareil : « visa-pass » = { code } seulement (jamais nom, téléphone ni e-mail ; le nom est relu dans la fiche chiffrée).
   Aucun script en ligne (CSP). Mêmes calculs que tools/pass_visa.py du dépôt privé (vecteur de test commun dans tools/test_site.mjs). */
(function () {
  "use strict";
  var ITER = 150000, SEL = "visa-pass-v1", CONTEXTE = "visa-pass", CLE = "visa-pass", CMD = "visa-commande";
  var ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", ACCES = "/pass/acces.json";
  var TE = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

  function normaliser(c) {           // « visa abc 234 », « ABC234 », « VISA-ABC234 » -> « VISA-ABC234 » (sinon "")
    var x = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^VISA/, "");
    if (x.length !== 6) return "";
    for (var i = 0; i < 6; i++) if (ALPH.indexOf(x.charAt(i)) < 0) return "";
    return "VISA-" + x;
  }
  function hex(u) { var s = ""; for (var i = 0; i < u.length; i++) s += ("0" + u[i].toString(16)).slice(-2); return s; }
  function octets(b64) { var d = atob(b64), u = new Uint8Array(d.length); for (var i = 0; i < d.length; i++) u[i] = d.charCodeAt(i); return u; }
  function deriver(code) {           // -> { id (32 caractères hexadécimaux), cle (32 octets) }
    var S = crypto.subtle;
    return S.importKey("raw", TE.encode(code), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return S.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: TE.encode(SEL), iterations: ITER }, k, 384);
    }).then(function (b) { var u = new Uint8Array(b); return { id: hex(u.slice(0, 16)), cle: u.slice(16) }; });
  }
  function dechiffrer(cle, b64) {
    var u = octets(b64);
    return crypto.subtle.importKey("raw", cle, "AES-GCM", false, ["decrypt"]).then(function (k) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12), additionalData: TE.encode(CONTEXTE) }, k, u.slice(12));
    }).then(function (b) { return JSON.parse(new TextDecoder().decode(new Uint8Array(b))); });
  }
  function aujourdhui() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // -> Promise { etat: "ok" | "inconnu" | "expire" | "reseau" | "format", fiche, fin }
  function charger(code) {
    var c = normaliser(code);
    if (!c) return Promise.resolve({ etat: "format" });
    if (!(window.crypto && crypto.subtle && TE)) return Promise.resolve({ etat: "reseau" });
    var A;
    return fetch(ACCES, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("http");
      return r.json();
    }).then(function (a) { A = a; return deriver(c); }, function () { return null; }).then(function (d) {
      if (!d) return { etat: "reseau" };
      var e = (A && A.codes || {})[d.id];
      if (!e || !e.c) return { etat: "inconnu" };
      if (e.fin < aujourdhui()) return { etat: "expire", fin: e.fin };
      return dechiffrer(d.cle, e.c).then(function (f) {
        if (!f || !f.nom || f.code !== c) return { etat: "inconnu" };
        return { etat: "ok", fiche: f, fin: e.fin };
      }, function () { return { etat: "inconnu" }; });
    }).catch(function () { return { etat: "reseau" }; });
  }
  function lireJson(k) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } }
  function ecrire(k, v) { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { /* navigation privée */ } }
  function garder(code) { var c = normaliser(code); if (c) ecrire(CLE, { code: c }); }
  function garde() { var v = lireJson(CLE); return v && normaliser(v.code) || ""; }
  // § 87.2 : Pass ouvert 24 h dès « J'ai payé » (mémoire « pass-provisoire » écrite par le module commun) + pays / situation de la commande
  function provisoire() {
    var p = lireJson("pass-provisoire"), m = lireJson(CMD), n = Date.now();
    if (!p || p.site !== "visa" || !(p.fin - n > 0 && p.fin - n <= 864e5)) return null;
    if (!m || normaliser(m.code) !== normaliser(p.code)) m = {};
    return { code: normaliser(p.code), fin: p.fin, pays: m.pays || "", situation: m.situation || "", formule: m.formule || "Pass Visa" };
  }
  function commande(x) {             // pays, situation, formule de la commande (rien de personnel), pour l'ouverture de 24 h
    ecrire(CMD, { code: normaliser(x.code), pays: String(x.pays || "").replace(/[^a-z-]/g, ""), situation: String(x.situation || "").replace(/[^a-z-]/g, ""),
                  formule: x.formule === "Pass Agence" ? "Pass Agence" : "Pass Visa" });
  }
  function oublier() { ecrire(CLE, null); }
  window.VisaPass = { normaliser: normaliser, deriver: deriver, dechiffrer: dechiffrer, charger: charger, garder: garder, garde: garde,
                      provisoire: provisoire, commande: commande, oublier: oublier, alphabet: ALPH };
})();
