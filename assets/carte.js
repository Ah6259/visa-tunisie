/* Visa Tunisie — carte du monde (/carte/) : zoom simple (+ / −) ; la carte s'agrandit dans son cadre, que l'on fait glisser du doigt.
   Les pays sont de vrais liens (SVG) : la carte marche aussi sans JavaScript. */
(function () {
  var cadre = document.getElementById("carte-cadre"), svg = document.getElementById("carte-monde"), zoom = document.getElementById("zoom");
  if (!cadre || !svg || !zoom) return;
  var niveaux = [1, 1.6, 2.5, 4], i = 0;
  zoom.addEventListener("click", function (e) {
    var b = e.target.closest("[data-zoom]");
    if (!b) return;
    var avant = niveaux[i], cx = (cadre.scrollLeft + cadre.clientWidth / 2) / (cadre.scrollWidth || 1), cy = (cadre.scrollTop + cadre.clientHeight / 2) / (cadre.scrollHeight || 1);
    i = Math.max(0, Math.min(niveaux.length - 1, i + Number(b.getAttribute("data-zoom"))));
    if (niveaux[i] === avant) return;
    svg.style.width = niveaux[i] * 100 + "%";
    cadre.classList.toggle("zoome", i > 0);
    cadre.scrollLeft = cx * cadre.scrollWidth - cadre.clientWidth / 2;
    cadre.scrollTop = cy * cadre.scrollHeight - cadre.clientHeight / 2;
    window.VisaCarte.niveau = niveaux[i];
  });
  window.VisaCarte = { niveau: 1 };
})();
