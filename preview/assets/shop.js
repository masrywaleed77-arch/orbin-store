/* Orbin storefront — category filters (progressive enhancement, no dependencies) */
(function () {
  "use strict";
  var grid = document.getElementById("all-grid");
  if (!grid) return;

  var chips = Array.prototype.slice.call(document.querySelectorAll(".fchip"));
  var empty = document.getElementById("empty-filter");

  function apply(cat) {
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
    var shown = 0;
    cards.forEach(function (card) {
      var ok = cat === "all" || card.getAttribute("data-cat") === cat;
      card.hidden = !ok;
      if (ok) shown++;
    });
    chips.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-filter") === cat));
    });
    if (empty) empty.hidden = shown > 0;
  }

  chips.forEach(function (b) {
    b.addEventListener("click", function () { apply(b.getAttribute("data-filter")); });
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-cat-link]"), function (a) {
    a.addEventListener("click", function () { apply(a.getAttribute("data-cat-link")); });
  });
})();
