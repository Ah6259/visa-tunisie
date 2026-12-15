// Fond de la carte du monde (VISA.MONDE, 15/12/2026) -> donnees/carte-monde.json (chemins SVG déjà projetés, lus par construire.py).
// Données : Natural Earth 1:110m (domaine public) via le paquet world-atlas (ISC). À relancer seulement si la carte doit changer :
//   npm install --no-save --no-package-lock world-atlas@2 d3-geo@3 topojson-client@3 && node tools/carte_monde.mjs
// Les petits pays absents du 1:110m (Singapour, Maldives, Bahreïn, Maurice…) sont des points (POINTS : longitude, latitude).
import { readFileSync, writeFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { feature } = require("topojson-client");
const { geoNaturalEarth1, geoPath } = await import("d3-geo");
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const monde = JSON.parse(readFileSync(require.resolve("world-atlas/countries-110m.json"), "utf8"));
const pays = feature(monde, monde.objects.countries).features.filter(f => f.id !== "010");   // sans l'Antarctique
const L = 1000, H = 520;
const proj = geoNaturalEarth1().fitExtent([[4, 4], [L - 4, H - 4]], { type: "FeatureCollection", features: pays });
const chemin = geoPath(proj).digits(0);
const sortie = { source: "Natural Earth 1:110m (domaine public), paquet world-atlas (ISC)", largeur: L, hauteur: H, pays: {}, points: {} };
for (const f of pays) { if (!f.id) continue; const d = chemin(f); if (d) sortie.pays[f.id] = (sortie.pays[f.id] || "") + d; }
const POINTS = { "702": [103.82, 1.35], "462": [73.5, 4.2], "048": [50.56, 26.07], "480": [57.55, -20.2], "470": [14.4, 35.9], "438": [9.55, 47.16], "442": [6.13, 49.8] };
for (const [id, ll] of Object.entries(POINTS)) if (!sortie.pays[id]) { const [x, y] = proj(ll); sortie.points[id] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10]; }
const nos = readdirSync(join(RACINE, "donnees/pays")).map(f => JSON.parse(readFileSync(join(RACINE, "donnees/pays", f), "utf8")));
const manque = nos.filter(p => !sortie.pays[p.iso_num] && !sortie.points[p.iso_num]).map(p => p.id);
if (manque.length) { console.log("Pays sans forme ni point sur la carte : " + manque.join(", ")); process.exit(1); }
writeFileSync(join(RACINE, "donnees/carte-monde.json"), JSON.stringify(sortie) + "\n");
console.log(`carte-monde.json : ${Object.keys(sortie.pays).length} pays, ${Object.keys(sortie.points).length} points, ${Math.round(JSON.stringify(sortie).length / 1024)} Ko`);
