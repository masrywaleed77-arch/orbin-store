/* Orbin storefront — cart, product page, checkout */
(function () {
  "use strict";

  var CFG = window.ORBIN || { products: [], phone: "201120019903" };
  var KEY = "orbin.cart.v1";
  var BY_SLUG = {};
  CFG.products.forEach(function (p) { BY_SLUG[p.slug] = p; });

  /* ---------- storage ---------- */
  function readCart() {
    try {
      var raw = localStorage.getItem(KEY);
      var obj = raw ? JSON.parse(raw) : {};
      if (!obj || typeof obj !== "object") return {};
      var clean = {};
      Object.keys(obj).forEach(function (slug) {
        var q = parseInt(obj[slug], 10);
        if (BY_SLUG[slug] && q > 0) clean[slug] = Math.min(q, 20);
      });
      return clean;
    } catch (e) { return {}; }
  }
  function writeCart(cart) {
    try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {}
    paintBadges();
    document.dispatchEvent(new CustomEvent("orbin:cart", { detail: cart }));
  }
  function addToCart(slug, qty) {
    var cart = readCart();
    cart[slug] = Math.min((cart[slug] || 0) + (qty || 1), 20);
    writeCart(cart);
  }
  function setQty(slug, qty) {
    var cart = readCart();
    if (qty <= 0) delete cart[slug]; else cart[slug] = Math.min(qty, 20);
    writeCart(cart);
  }
  function cartCount(cart) {
    cart = cart || readCart();
    return Object.keys(cart).reduce(function (n, k) { return n + cart[k]; }, 0);
  }
  function cartTotal(cart) {
    cart = cart || readCart();
    return Object.keys(cart).reduce(function (t, k) { return t + BY_SLUG[k].price * cart[k]; }, 0);
  }

  /* ---------- helpers ---------- */
  function isSafkaSlug(slug) { return !!(BY_SLUG[slug] && BY_SLUG[slug].source === "safka"); }
  function normGov(name) {
    return String(name || "")
      .replace(/[\u0623\u0625\u0622]/g, "\u0627")
      .replace(/\u0649/g, "\u064a")
      .replace(/\u0629/g, "\u0647")
      .replace(/\s+/g, "")
      .trim();
  }
  var MIXED_NOTICE = "منتجات صفقة ومنتجات تاجر بتتوصل من مخازن مختلفة، كمّل أوردرك من نوع واحد: يا تشيل منتجات صفقة يا تشيل منتجات تاجر.";

  function money(n) {
    return n.toLocaleString("en-US");
  }
  function el(sel, root) { return (root || document).querySelector(sel); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- header badge ---------- */
  function paintBadges() {
    var n = cartCount();
    updateBuyLinks();
    all("[data-cart-count]").forEach(function (node) {
      node.textContent = n > 99 ? "99+" : String(n);
      node.setAttribute("data-empty", n === 0 ? "true" : "false");
    });
  }

  function updateBuyLinks() {
    var cart = readCart();
    all("a[data-order-now]").forEach(function (link) {
      var slug = link.getAttribute("data-order-now");
      var buy = link.closest(".p-buy");
      var add = buy && el("[data-add]", buy);
      if (!add) return;
      if (!link.dataset.checkoutHref) link.dataset.checkoutHref = link.getAttribute("href");
      var inCart = !!cart[slug];
      link.textContent = inCart ? "كمّل الطلب" : "اطلب الآن";
      link.href = inCart ? add.getAttribute("data-cart-href") : link.dataset.checkoutHref;
      link.classList.toggle("btn-gold", inCart);
      link.classList.toggle("btn-navy", !inCart);
      add.classList.toggle("btn-gold", !inCart);
      add.classList.toggle("btn-navy", inCart);
      add.textContent = inCart ? "أضف كمية" : "أضف للسلة";
    });
  }
  window.addEventListener("pageshow", paintBadges);
  window.addEventListener("storage", function (ev) { if (!ev.key || ev.key === KEY) paintBadges(); });

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(html) {
    var host = el("#toast");
    if (!host) return;
    host.innerHTML = '<div class="toast-inner"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>' + html + "</span></div>";
    host.setAttribute("data-show", "true");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { host.setAttribute("data-show", "false"); }, 2600);
  }

  /* ---------- add to cart buttons ---------- */
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest("[data-add]");
    if (btn) {
      ev.preventDefault();
      var slug = btn.getAttribute("data-add");
      var qtyNode = btn.getAttribute("data-qty-from") ? document.getElementById(btn.getAttribute("data-qty-from")) : null;
      var qty = qtyNode ? Math.max(1, parseInt(qtyNode.value, 10) || 1) : 1;
      addToCart(slug, qty);
      var name = BY_SLUG[slug] ? BY_SLUG[slug].name : "المنتج";
      toast("اتضاف للسلة: " + (name.length > 34 ? name.slice(0, 34) + "…" : name) + ' — <a href="' + (btn.getAttribute("data-cart-href") || "cart.html") + '">شوف السلة</a>');
      return;
    }

    var stepper = ev.target.closest("[data-step]");
    if (stepper) {
      ev.preventDefault();
      var input = el("#" + stepper.getAttribute("data-target"));
      if (!input) return;
      var delta = parseInt(stepper.getAttribute("data-step"), 10);
      var next = Math.min(20, Math.max(1, (parseInt(input.value, 10) || 1) + delta));
      input.value = next;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    var orderNow = ev.target.closest("[data-order-now]");
    if (orderNow) {
      var slugNow = orderNow.getAttribute("data-order-now");
      if (readCart()[slugNow]) {
        updateBuyLinks();
        return;
      }
      var checkoutHref = orderNow.dataset.checkoutHref || orderNow.href;
      var qtyInput = el("#p-qty");
      ev.preventDefault();
      addToCart(slugNow, qtyInput ? Math.max(1, parseInt(qtyInput.value, 10) || 1) : 1);
      location.assign(checkoutHref);
      return;
    }

    var rm = ev.target.closest("[data-remove]");
    if (rm) {
      ev.preventDefault();
      setQty(rm.getAttribute("data-remove"), 0);
    }
  });

  document.addEventListener("change", function (ev) {
    var input = ev.target.closest("[data-cart-qty]");
    if (input) {
      setQty(input.getAttribute("data-cart-qty"), parseInt(input.value, 10) || 0);
    }
  });

  /* ---------- product gallery ---------- */
  var gallery = el("#gallery");
  if (gallery) {
    var main = el("#gallery-main-img");
    all(".thumb", gallery).forEach(function (thumb) {
      thumb.addEventListener("click", function () {
        all(".thumb", gallery).forEach(function (t) { t.setAttribute("aria-selected", "false"); });
        thumb.setAttribute("aria-selected", "true");
        main.src = thumb.getAttribute("data-src");
        main.alt = thumb.getAttribute("data-alt") || main.alt;
      });
    });
  }

  /* ---------- cart page ---------- */
  var cartRoot = el("#cart-root");
  if (cartRoot) {
    var renderCart = function () {
      var cart = readCart();
      var slugs = Object.keys(cart);
      if (!slugs.length) {
        cartRoot.innerHTML =
          '<div class="empty">' +
          '<div class="e-ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.5 9h-12z"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M6 6 5 3H2"/></svg></div>' +
          "<h2>السلة فاضية</h2>" +
          "<p>لسه مضفتش حاجة. اتفرج على المنتجات واختار اللي يعجبك.</p>" +
          '<a class="btn btn-gold" href="index.html#products">اتفرج على المنتجات</a>' +
          "</div>";
        return;
      }
      var rows = slugs.map(function (slug) {
        var p = BY_SLUG[slug], q = cart[slug];
        return (
          '<div class="cart-item">' +
          '<a class="ci-img" href="' + p.url + '" tabindex="-1" aria-hidden="true"><img src="' + p.image + '" alt="" width="78" height="78" loading="lazy"></a>' +
          '<div class="ci-main">' +
          '<div class="ci-top"><a class="ci-name" href="' + p.url + '">' + p.name + "</a>" +
          '<button class="ci-remove" data-remove="' + slug + '" type="button">شيل</button></div>' +
          '<div class="ci-bottom">' +
          '<div class="qty qty--sm">' +
          '<button type="button" data-step="-1" data-target="qty-' + slug + '" aria-label="قلل الكمية">−</button>' +
          '<input id="qty-' + slug + '" data-cart-qty="' + slug + '" type="number" inputmode="numeric" min="1" max="20" value="' + q + '" aria-label="الكمية">' +
          '<button type="button" data-step="1" data-target="qty-' + slug + '" aria-label="زود الكمية">+</button>' +
          "</div>" +
          '<div class="ci-price">' + money(p.price * q) + ' <span class="cur">ج.م</span>' +
          (q > 1 ? '<small>' + money(p.price) + ' ج.م للقطعة</small>' : '') + "</div>" +
          "</div></div></div>"
        );
      }).join("");

      var total = cartTotal(cart);
      var count = cartCount(cart);
      cartRoot.innerHTML =
        '<div class="cart-layout">' +
        '<div class="cart-list">' + rows + "</div>" +
        '<aside class="summary">' +
        "<h2>ملخص الأوردر</h2>" +
        '<div class="sum-row"><span>عدد القطع</span><b>' + count + "</b></div>" +
        '<div class="sum-row sum-row--total"><span>إجمالي المنتجات (بدون الشحن)</span><b>' + money(total) + " ج.م</b></div>" +
        '<p class="note">الشحن مش محسوب هنا. السعر النهائي شامل الشحن بيتأكد معاك في مكالمة التأكيد قبل ما الأوردر يطلع.</p>' +
        '<a class="btn btn-gold btn-block" href="checkout.html">كمّل الأوردر</a>' +
        '<a class="link-muted" href="index.html#products">أكمل تسوق</a>' +
        "</aside></div>";
    };
    renderCart();
    document.addEventListener("orbin:cart", renderCart);
  }

  /* ---------- checkout ---------- */
  var coRoot = el("#checkout-root");
  if (coRoot) {
    var form = el("#order-form");
    var summaryBox = el("#checkout-summary");
    var waBtn = el("#send-whatsapp");
    var fallback = el("#checkout-message") || el("#wa-fallback");
    var waText = el("#wa-text");
    var copyBtn = el("#copy-order");
    var refBox = el("#order-reference");
    var refValue = el("#order-reference-value");
    var statusBox = el("#order-status");
    var shippingNote = el("#shipping-before-send");
    var govInput = el("#f-gov");
    var areaInput = el("#f-shipping-area");
    var areaField = el("#shipping-area-field");
    var orderRef;
    // Taager Egypt official shipping table, verified December 17, 2026:
    // https://taager.com/eg/info  https://taager.com/media/info/shipping-info-2026.webp
    var shippingRates = new Map([
      ["القاهرة", 95], ["الجيزة", 95], ["الإسكندرية", 95],
      ["البحيرة", 100], ["الدقهلية", 100], ["الشرقية", 100], ["الغربية", 100],
      ["القليوبية", 100], ["الإسماعيلية", 100], ["السويس", 100], ["المنوفية", 100],
      ["بورسعيد", 100], ["كفر الشيخ", 100], ["بني سويف", 100], ["دمياط", 100],
      ["سوهاج", 105], ["أسيوط", 105], ["الفيوم", 105], ["أسوان", 105], ["قنا", 105],
      ["المنيا", 105], ["مطروح", 105], ["الأقصر", 105], ["البحر الأحمر", 105]
    ]);
    var coast = {key: "north-coast", label: "الساحل الشمالي", fee: 105};
    var specialAreas = new Map([
      ["الإسكندرية", [coast]],
      ["البحيرة", [{key: "wadi-natrun", label: "وادي النطرون", fee: 105}, coast]],
      ["السويس", [{key: "ain-sokhna", label: "العين السخنة", fee: 105}]]
    ]);
    var selectedAreaGov;
    function updateShippingArea() {
      if (!areaInput || !areaField || !govInput) return;
      var gov = govInput.value;
      if (gov === selectedAreaGov) return;
      selectedAreaGov = gov;
      var areas = specialAreas.get(gov);
      areaField.hidden = !areas;
      areaInput.required = !!areas;
      areaInput.disabled = !areas;
      areaField.setAttribute("data-invalid", "false");
      areaInput.replaceChildren();
      if (!areas) return;
      areaInput.add(new Option("اختار منطقة الشحن", ""));
      areas.forEach(function (area) { areaInput.add(new Option(area.label, area.key)); });
      areaInput.add(new Option("باقي مناطق المحافظة", "standard"));
      areaInput.add(new Option("مش متأكد", "unknown"));
    }
    function shippingForSelection() {
      var gov = govInput ? govInput.value : "";
      var standard = shippingRates.get(gov);
      var area = areaInput && !areaInput.disabled ? areaInput.value : "standard";
      if (!gov) return {fee: null, detail: "اختار المحافظة عشان يظهر سعر الشحن."};
      var cartNow = readCart();
      var slugsNow = Object.keys(cartNow);
      if (slugsNow.length && slugsNow.every(isSafkaSlug) && safkaShip) {
        var safkaFee = safkaShip[normGov(gov)];
        return typeof safkaFee === "number" ? {fee: safkaFee, safka: true} : {fee: null, detail: "الشحن يتحدد على المكالمة"};
      }
      if (area === "") return {fee: null, detail: "اختار منطقة الشحن عشان يظهر السعر."};
      if (area === "unknown" || typeof standard !== "number") return {fee: null, detail: "الشحن يتحدد على المكالمة"};
      var match = (specialAreas.get(gov) || []).find(function (item) { return item.key === area; });
      return match ? {fee: match.fee, area: match.label} : {fee: standard};
    }

    var cartSignature;

    function setStatus(text) {
      if (statusBox) statusBox.textContent = text;
      else toast(text);
    }

    function referenceFor(cart) {
      var signature = JSON.stringify(Object.keys(cart).sort().map(function(k) { return [k, cart[k]]; }));
      if (!orderRef || signature !== cartSignature) {
        var saved;
        try { saved = JSON.parse(sessionStorage.getItem("orbin.order-ref.v1")); } catch (e) {}
        if (saved && saved.cart === signature && /^ORB-\d{4}-[A-Z0-9]{4}$/.test(saved.ref)) {
          orderRef = saved.ref;
        } else {
          var date = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit" }).format(new Date()).replace(/\D/g, "");
          var random = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 0x100000000);
          orderRef = "ORB-" + date + "-" + (random % 1679616).toString(36).toUpperCase().padStart(4, "0");
          try { sessionStorage.setItem("orbin.order-ref.v1", JSON.stringify({cart: signature, ref: orderRef})); } catch (e) {}
        }
        cartSignature = signature;
      }
      return orderRef;
    }

    var renderSummary = function () {
      var cart = readCart();
      var slugs = Object.keys(cart);
      if (!slugs.length) {
        summaryBox.innerHTML = '<p class="hint">السلة فاضية. ارجع للمنتجات وضيف اللي تحبه الأول.</p><a class="btn btn-line btn-block" href="index.html#products">اتفرج على المنتجات</a>';
        if (waBtn) waBtn.disabled = true;
        if (copyBtn) copyBtn.disabled = true;
        if (refBox) refBox.hidden = true;
        if (fallback) fallback.removeAttribute("data-open");
        if (waText) waText.value = "";
        orderRef = cartSignature = null;
        try { sessionStorage.removeItem("orbin.order-ref.v1"); } catch (e) {}
        return false;
      }
      var hasSafka = slugs.some(isSafkaSlug);
      var hasTaager = slugs.some(function (s) { return !isSafkaSlug(s); });
      var mixed = hasSafka && hasTaager;
      if (waBtn) {
        waBtn.disabled = mixed;
        waBtn.textContent = (safkaEndpoint && hasSafka && !hasTaager) ? "أكد الطلب — الدفع عند الاستلام" : "أكد الطلب على واتساب";
      }
      if (copyBtn) copyBtn.disabled = mixed;
      var ref = referenceFor(cart);
      if (refValue) refValue.textContent = ref;
      if (refBox) refBox.hidden = false;
      var items = slugs.map(function (slug) {
        var p = BY_SLUG[slug], q = cart[slug];
        return (
          '<li><img src="' + p.image + '" alt="" width="46" height="46" loading="lazy">' +
          '<span class="n">' + p.name + "</span>" +
          '<span class="p">' + money(p.price * q) + ' <span class="q">ج.م</span>' +
          (q > 1 ? '<span class="q" dir="ltr">×' + q + "</span>" : "") + "</span></li>"
        );
      }).join("");
      var total = cartTotal(cart);
      var shipping = shippingForSelection();
      var hasShipping = typeof shipping.fee === "number";
      if (shippingNote) shippingNote.textContent = hasShipping ? "ده الإجمالي اللي هتدفعه عند الاستلام." : shipping.detail;
      summaryBox.innerHTML =
        '<ul class="order-mini">' + items + "</ul>" +
        '<div class="sum-row"><span>عدد القطع</span><b>' + cartCount(cart) + "</b></div>" +
        '<div class="sum-row ' + (hasShipping ? '' : 'sum-row--total') + '"><span>إجمالي المنتجات (بدون الشحن)</span><b>' + money(total) + " ج.م</b></div>" +
        '<div class="sum-row" id="checkout-shipping"><span>الشحن</span><b>' + (hasShipping ? money(shipping.fee) + " ج.م" : shipping.detail) + '</b></div>' +
        (hasShipping ? '<div class="sum-row sum-row--total" id="checkout-grand-total"><span>الإجمالي عند الاستلام</span><b>' + money(total + shipping.fee) + ' ج.م</b></div>' : '') +
        '<div class="pay-note"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M2 10h20"/></svg><span>الدفع عند الاستلام: بتدفع للمندوب وقت التسليم.</span></div>' +
        (mixed ? '<p class="pay-note pay-note--warn" role="alert" style="color:#8a1c1c;font-weight:600">' + MIXED_NOTICE + '</p>' : '');
      return true;
    };

    var fields = {
      name: { node: el("#f-name"), test: function (v) { return v.trim().length >= 3; } },
      phone: { node: el("#f-phone"), test: function (v) { return /^01[0125]\d{8}$/.test(v.replace(/[\s\-()]/g, "")); } },
      gov: { node: govInput, test: function (v) { return !!v; } },
      area: { node: areaInput, test: function (v) { return !areaInput.required || !!v; } },
      address: { node: el("#f-address"), test: function (v) { return v.trim().length >= 10; } }
    };

    var validate = function () {
      var ok = true;
      Object.keys(fields).forEach(function (k) {
        var f = fields[k];
        if (!f.node) return;
        var valid = f.test(f.node.value || "");
        f.node.closest(".field").setAttribute("data-invalid", valid ? "false" : "true");
        if (!valid && ok) { f.node.focus(); ok = false; }
      });
      return ok;
    };

    Object.keys(fields).forEach(function (k) {
      var f = fields[k];
      if (!f.node) return;
      f.node.addEventListener("input", function () {
        if (f.node.closest(".field").getAttribute("data-invalid") === "true" && f.test(f.node.value || "")) {
          f.node.closest(".field").setAttribute("data-invalid", "false");
        }
      });
    });

    var buildMessage = function (onlySlugs, extraLines) {
      var cart = readCart();
      var slugs = onlySlugs || Object.keys(cart);
      var lines = ["رقم مرجع الطلب: " + referenceFor(cart), "أوردر جديد من موقع أوربين", ""];
      lines.push("الاسم: " + (el("#f-name").value || "").trim());
      lines.push("الموبايل: " + (el("#f-phone").value || "").trim());
      lines.push("المحافظة: " + (el("#f-gov").value || ""));
      lines.push("العنوان: " + (el("#f-address").value || "").trim());
      var notes = (el("#f-notes").value || "").trim();
      if (notes) lines.push("ملاحظات: " + notes);
      lines.push("", "المنتجات:");
      slugs.forEach(function (slug, i) {
        var p = BY_SLUG[slug], q = cart[slug];
        lines.push((i + 1) + ") " + p.name + " × " + q + " = " + money(p.price * q) + " ج.م");
      });
        var subtotal = slugs.reduce(function (t, k) { return t + BY_SLUG[k].price * cart[k]; }, 0);
      var shipping = shippingForSelection();
      lines.push("", "إجمالي المنتجات (بدون الشحن): " + money(subtotal) + " ج.م");
      if (typeof shipping.fee === "number") {
        lines.push("الشحن" + (shipping.area ? " (" + shipping.area + ")" : "") + ": " + money(shipping.fee) + " ج.م");
        lines.push("الإجمالي عند الاستلام: " + money(subtotal + shipping.fee) + " ج.م");
      } else {
        lines.push("الشحن يتحدد على المكالمة");
      }
      lines.push("الدفع عند الاستلام");
      if (extraLines && extraLines.length) lines.push("", ...extraLines);
      return lines.join("\n");
    };

    function prepareMessage() {
      if (!renderSummary() || !validate()) return null;
      var message = buildMessage();
      waText.value = message;
      return message;
    }

    function clearPreparedMessage() {
      waText.value = "";
      if (fallback) fallback.removeAttribute("data-open");
      setStatus("");
    }

    if (form) {
      form.addEventListener("input", clearPreparedMessage);
      // Safka endpoint (set in data.js as CFG.safka.endpoint). Empty = WhatsApp only.
      var safkaEndpoint = (CFG.safka && CFG.safka.endpoint) || "";
      var safkaShip = null;
      if (safkaEndpoint) {
        fetch(safkaEndpoint.replace(/\/order$/, "/shipping"))
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.ok || !d.governorates) return;
            safkaShip = {};
            d.governorates.forEach(function (g) {
              if (g.active === false) return;
              safkaShip[normGov(g.name_ar)] = g.price;
            });
            if (typeof renderSummary === "function") renderSummary();
          })
          .catch(function () {});
      }

      function openWhatsApp(msg, note) {
        var url = "https://wa.me/" + CFG.phone + "?text=" + encodeURIComponent(msg);
        window.open(url, "_blank", "noopener");
        setStatus(note || "الطلب لسه ما اتبعتش: دوس إرسال في واتساب. لو ما فتحش، استخدم «انسخ الطلب».");
      }

      function payloadFor(slugs) {
        var cart = readCart();
        return {
          ref: referenceFor(cart),
          name: (el("#f-name").value || "").trim(),
          phone: (el("#f-phone").value || "").trim(),
          gov: (el("#f-gov").value || ""),
          city: areaInput && !areaInput.disabled ? areaInput.value : "",
          address: (el("#f-address").value || "").trim(),
          note: (el("#f-notes").value || "").trim(),
          items: slugs.map(function (slug) { return { slug: slug, qty: cart[slug] }; })
        };
      }

      var LOG_URL = "https://formsubmit.co/ajax/9e8ef28175b960694779b22fbfc971ef";

      function logOrder(slugs) {
        try {
          var cart = readCart();
          var sub = slugs.reduce(function (t, k) { return t + BY_SLUG[k].price * cart[k]; }, 0);
          var ship = shippingForSelection();
          var items = slugs.map(function (k) {
            return BY_SLUG[k].name + " × " + cart[k] + " = " + money(BY_SLUG[k].price * cart[k]) + " ج.م";
          }).join(" | ");
          var body = {
            _subject: "أوردر جديد — أوربين — " + referenceFor(cart),
            "رقم المرجع": referenceFor(cart),
            "الاسم": (el("#f-name").value || "").trim(),
            "الموبايل": (el("#f-phone").value || "").trim(),
            "المحافظة": (el("#f-gov").value || ""),
            "المنطقة": areaInput && !areaInput.disabled ? areaInput.value : "",
            "العنوان": (el("#f-address").value || "").trim(),
            "ملاحظات": (el("#f-notes").value || "").trim(),
            "المنتجات": items,
            "إجمالي المنتجات": money(sub) + " ج.م",
            "الشحن": (typeof ship.fee === "number" ? money(ship.fee) + " ج.م" : "يتحدد على المكالمة"),
            "الإجمالي عند الاستلام": (typeof ship.fee === "number" ? money(sub + ship.fee) + " ج.م" : "-"),
            "الصفحة": location.pathname
          };
          return fetch(LOG_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(body)
          }).then(function (r) { return r.json(); })
            .then(function (d) { return !!(d && d.success); })
            .catch(function () { return false; });
        } catch (e) { return Promise.resolve(false); }
      }

      function postOrder(payload) {
        return fetch(safkaEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
          .catch(function () { return { ok: false }; });
      }

      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = prepareMessage();
        if (!msg) return;
        var cart = readCart();
        var slugs = Object.keys(cart);
        var safkaSlugs = slugs.filter(isSafkaSlug);
        var otherSlugs = slugs.filter(function (s) { return !isSafkaSlug(s); });

        if (safkaSlugs.length && otherSlugs.length) { setStatus(MIXED_NOTICE); renderSummary(); return; }
        var logDone = logOrder(slugs);

        if (!safkaEndpoint || !safkaSlugs.length) {
          openWhatsApp(msg, "طلبك اتسجل عندنا — فتحنالك واتساب: دوس إرسال عشان نتأكد معاك.");
          logDone.then(function (ok) {
            if (ok) setStatus("طلبك اتسجل عندنا — كمل الإرسال في واتساب عشان نتأكد معاك.");
          });
          return;
        }

        if (waBtn) { waBtn.disabled = true; waBtn.textContent = "جاري تسجيل الطلب..."; }
        setStatus("بنسجل طلبك...");

        postOrder(payloadFor(safkaSlugs)).then(function (res) {
          var ok = !!(res && res.ok);
          var serial = ok ? (res.serial_number || res.order_id || "") : "";
          if (ok) {
            var remaining = readCart();
            safkaSlugs.forEach(function (s) { delete remaining[s]; });
            writeCart(remaining);
          }
          if (waBtn) { waBtn.disabled = false; waBtn.textContent = "أكد الطلب على واتساب"; }

          if (otherSlugs.length) {
            var extra = ok
              ? ["أوردر صفقة اتسجل برقم: " + serial]
              : ["أوردر صفقة لم يتسجل تلقائيًا — بيتأكد على المكالمة"];
            var restMsg = buildMessage(otherSlugs, extra);
            waText.value = restMsg;
            openWhatsApp(restMsg, ok
              ? "تم تسجيل طلب صفقة رقم " + serial + ". باقي المنتجات فتحنالك واتساب: دوس إرسال."
              : "مقدرناش نسجل طلب صفقة تلقائيًا. فتحنالك واتساب بكل الطلب: دوس إرسال.");
            return;
          }
          if (ok) {
            setStatus(serial
              ? "تم تسجيل طلبك بنجاح. رقم الطلب: " + serial + " — هنكلمك لتأكيد العنوان."
              : "تم تسجيل طلبك بنجاح — هنكلمك لتأكيد العنوان.");
            if (form) form.reset();
            renderSummary();
            return;
          }
          openWhatsApp(msg, "مقدرناش نسجل الطلب تلقائيًا، فتحنالك واتساب: دوس إرسال.");
        });
      });
    }

    function manualCopy() {
      fallback.setAttribute("data-open", "true");
      waText.focus();
      waText.select();
      waText.setSelectionRange(0, waText.value.length);
      try {
        if (document.execCommand("copy")) {
          setStatus("الطلب اتنسخ. افتح واتساب وابعته في محادثة أوربين.");
          return;
        }
      } catch (e) {}
      setStatus("انسخ النص الظاهر وابعته في محادثة أوربين على واتساب.");
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var msg = prepareMessage();
        if (!msg) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msg).then(function () {
            setStatus("الطلب اتنسخ. افتح واتساب وابعته في محادثة أوربين.");
          }, manualCopy);
        } else {
          manualCopy();
        }
      });
    }

    function onShippingChange() {
      updateShippingArea();
      clearPreparedMessage();
      renderSummary();
    }
    if (govInput) govInput.addEventListener("change", onShippingChange);
    if (areaInput) areaInput.addEventListener("change", onShippingChange);
    window.addEventListener("pageshow", function () { updateShippingArea(); renderSummary(); });
    updateShippingArea();
    renderSummary();
    document.addEventListener("orbin:cart", function () {
      clearPreparedMessage();
      renderSummary();
    });
  }

  /* ---------- product page: order form inside the page ---------- */
  (function () {
    var root = el("#pdp-order");
    if (!root) return;
    var slug = root.getAttribute("data-slug");
    var source = root.getAttribute("data-source");
    var price = parseInt(root.getAttribute("data-price"), 10) || 0;
    var product = BY_SLUG[slug] || { name: "", price: price };
    var endpoint = (CFG.safka && CFG.safka.endpoint) || "";
    var form = el("#pdp-form");
    var nameI = el("#o-name"), phoneI = el("#o-phone"), govI = el("#o-gov"),
      areaI = el("#o-area"), areaF = el("#o-area-field"), addrI = el("#o-address"),
      qtyI = el("#p-qty"), lineEl = el("#o-line"), subEl = el("#o-sub"),
      shipEl = el("#o-ship"), totEl = el("#o-total"), statusEl = el("#o-status"),
      submitBtn = el("#o-submit"), okBox = el("#o-success"),
      okTitle = el("#o-success-title"), okText = el("#o-success-text"),
      bbAmount = el("#bb-amount");
    if (!form || !govI) return;

    var usingSafka = source === "safka" && !!endpoint;

    /* صيغة واحدة للشيك أوت في كل صفحات المنتجات */
    if (submitBtn) submitBtn.textContent = usingSafka ? "أكد الطلب — الدفع عند الاستلام" : "أكد الطلب على واتساب";
    var trustEl = document.querySelector(".of-trust");
    if (trustEl) trustEl.textContent = "هنكلمك نأكد الطلب · الدفع عند الاستلام · التوصيل من يومين لـ5 أيام عمل · استبدال أو استرجاع خلال 14 يوم للمنتج المعيب";

    /* Taager official table: https://taager.com/eg/info (shipping-info-2026), checked 19 Dec 2026 */
    var TAAGER_RATES = {
      "القاهرة": 95, "الجيزة": 95, "الإسكندرية": 95,
      "البحيرة": 100, "الدقهلية": 100, "الشرقية": 100, "الغربية": 100, "القليوبية": 100,
      "الإسماعيلية": 100, "السويس": 100, "المنوفية": 100, "بورسعيد": 100,
      "كفر الشيخ": 100, "دمياط": 100, "بني سويف": 100,
      "سوهاج": 105, "أسيوط": 105, "الفيوم": 105, "أسوان": 105, "قنا": 105,
      "المنيا": 105, "مطروح": 105, "الأقصر": 105, "البحر الأحمر": 105
    };
    var TAAGER_AREAS = {
      "الإسكندرية": [{ key: "north-coast", label: "الساحل الشمالي", fee: 105 }],
      "البحيرة": [
        { key: "wadi-natrun", label: "وادي النطرون", fee: 105 },
        { key: "north-coast", label: "الساحل الشمالي", fee: 105 }
      ],
      "السويس": [{ key: "ain-sokhna", label: "العين السخنة", fee: 105 }]
    };
    var TAAGER_GOVS = ["القاهرة", "الجيزة", "الإسكندرية", "الدقهلية", "الشرقية", "القليوبية",
      "المنوفية", "الغربية", "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية",
      "السويس", "شمال سيناء", "جنوب سيناء", "الفيوم", "بني سويف", "المنيا", "أسيوط",
      "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح"];
    var NAME_FIX = { "بور سعيد": "بورسعيد", "الأسكندرية": "الإسكندرية", "مرسى مطروح": "مطروح" };

    var rows = [];        // [{ value, label, fee }]  fee = number or null
    var loaded = false;

    function fillGovs(list) {
      var current = govI.value;
      govI.replaceChildren();
      govI.add(new Option("اختار المحافظة", ""));
      list.forEach(function (r) { govI.add(new Option(r.label, r.value)); });
      if (current) govI.value = current;
    }

    function taagerRows() {
      return TAAGER_GOVS.map(function (g) {
        var fee = typeof TAAGER_RATES[g] === "number" ? TAAGER_RATES[g] : null;
        return { value: g, label: g, fee: fee };
      });
    }

    function setArea(gov) {
      if (!areaI || !areaF) return;
      var areas = usingSafka ? null : TAAGER_AREAS[gov];
      areaF.hidden = !areas;
      areaI.disabled = !areas;
      areaI.required = !!areas;
      areaI.replaceChildren();
      if (!areas) return;
      areaI.add(new Option("اختار منطقة الشحن", ""));
      areas.forEach(function (a) { areaI.add(new Option(a.label, a.key)); });
      areaI.add(new Option("باقي مناطق المحافظة", "standard"));
      areaI.add(new Option("مش متأكد", "unknown"));
    }

    function govRow() {
      var v = govI.value;
      for (var i = 0; i < rows.length; i++) if (rows[i].value === v) return rows[i];
      return null;
    }

    function shippingNow() {
      var row = govRow();
      if (!row) return { fee: null, label: "اختار المحافظة" };
      if (typeof row.fee !== "number") return { fee: null, label: "بيتحدد على المكالمة" };
      if (!usingSafka) {
        var areas = TAAGER_AREAS[row.value];
        if (areas && areaI && !areaI.disabled) {
          var av = areaI.value;
          if (!av) return { fee: null, label: "اختار منطقة الشحن" };
          if (av === "unknown") return { fee: null, label: "بيتحدد على المكالمة" };
          if (av === "standard") return { fee: row.fee, label: null };
          for (var i = 0; i < areas.length; i++) if (areas[i].key === av) return { fee: areas[i].fee, label: null };
        }
      }
      return { fee: row.fee, label: null };
    }

    function paint() {
      var qty = Math.max(1, parseInt(qtyI && qtyI.value, 10) || 1);
      var line = price * qty;
      var ship = shippingNow();
      if (lineEl) lineEl.textContent = money(line) + " ج.م";
      if (subEl) subEl.textContent = money(line) + " ج.م";
      if (shipEl) shipEl.textContent = ship.fee === null ? ship.label : money(ship.fee) + " ج.م";
      if (totEl) totEl.textContent = ship.fee === null ? "—" : money(line + ship.fee) + " ج.م";
      if (bbAmount) bbAmount.textContent = money(line);
    }

    function money(n) { return Number(n).toLocaleString("en-US"); }

    var fields = [
      { node: nameI, ok: function (v) { return v.trim().length >= 3; } },
      { node: phoneI, ok: function (v) { return /^01[0125]\d{8}$/.test(v.replace(/[\s\-()]/g, "")); } },
      { node: govI, ok: function (v) { return !!v; } },
      { node: areaI, ok: function (v) { return !areaI || areaI.disabled || (areaF && areaF.hidden) || !!v; } },
      { node: addrI, ok: function (v) { return v.trim().length >= 10; } }
    ];

    function validate() {
      var first = null;
      fields.forEach(function (f) {
        if (!f.node) return;
        var good = f.ok(f.node.value || "");
        var wrap = f.node.closest(".field");
        if (wrap) wrap.setAttribute("data-invalid", good ? "false" : "true");
        if (!good && !first) first = f.node;
      });
      if (first && first.focus) first.focus();
      return !first;
    }

    function status(text) {
      if (statusEl) statusEl.textContent = text || "";
    }

    function reference() {
      var key = "orbin.ref." + slug;
      var saved = "";
      try { saved = sessionStorage.getItem(key) || ""; } catch (e) {}
      if (/^ORB-\d{4}-[A-Z0-9]{4}$/.test(saved)) return saved;
      var d = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit" })
        .format(new Date()).replace(/\D/g, "");
      var r = window.crypto && window.crypto.getRandomValues
        ? window.crypto.getRandomValues(new Uint32Array(1))[0]
        : Math.floor(Math.random() * 0x100000000);
      var ref = "ORB-" + d + "-" + (r % 1679616).toString(36).toUpperCase().padStart(4, "0");
      try { sessionStorage.setItem(key, ref); } catch (e) {}
      return ref;
    }

    function message() {
      var qty = Math.max(1, parseInt(qtyI && qtyI.value, 10) || 1);
      var line = price * qty;
      var ship = shippingNow();
      var gov = govRow();
      var govLabel = gov ? gov.label : govI.value;
      var lines = [
        "رقم مرجع الطلب: " + reference(),
        "أوردر جديد من موقع أوربين",
        "",
        "المنتج: " + product.name,
        "الكمية: " + qty,
        "سعر المنتج: " + money(line) + " ج.م",
        "",
        "الاسم: " + (nameI.value || "").trim(),
        "الموبايل: " + (phoneI.value || "").trim(),
        "المحافظة: " + govLabel,
        "العنوان: " + (addrI.value || "").trim(),
        ""
      ];
      if (ship.fee === null) lines.push("الشحن: " + ship.label);
      else {
        lines.push("الشحن: " + money(ship.fee) + " ج.م");
        lines.push("الإجمالي عند الاستلام: " + money(line + ship.fee) + " ج.م");
      }
      lines.push("الدفع عند الاستلام");
      return lines.join("\n");
    }

    function openWhatsApp(text, note) {
      window.open("https://wa.me/" + CFG.phone + "?text=" + encodeURIComponent(text), "_blank", "noopener");
      status(note || "فتحنا واتساب — دوس إرسال عشان طلبك يوصلنا، وبعدها هنكلمك نأكد الطلب.");
    }

    function succeed(title, text) {
      if (okTitle) okTitle.textContent = title;
      if (okText) okText.textContent = text;
      if (okBox) okBox.setAttribute("data-open", "true");
    }

    /* load governorates */
    if (usingSafka) {
      rows = [];
      fillGovs([]);
      fetch(endpoint.replace(/\/order$/, "/shipping"))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d || !d.ok || !d.governorates) throw new Error("bad");
          rows = d.governorates
            .filter(function (g) { return g.active !== false && typeof g.price === "number"; })
            .map(function (g) { return { value: g.name_ar, label: NAME_FIX[g.name_ar] || g.name_ar, fee: g.price }; })
            .sort(function (a, b) { return a.label.localeCompare(b.label, "ar"); });
          if (!rows.length) throw new Error("empty");
          loaded = true;
          fillGovs(rows);
          paint();
        })
        .catch(function () {
          rows = taagerRows().map(function (r) { return { value: r.value, label: r.label, fee: null }; });
          loaded = true;
          fillGovs(rows);
          paint();
        });
    } else {
      rows = taagerRows();
      fillGovs(rows);
      loaded = true;
    }

    govI.addEventListener("change", function () {
      if (!usingSafka) setArea(govI.value);
      var wrap = govI.closest(".field");
      if (wrap && govI.value) wrap.setAttribute("data-invalid", "false");
      paint();
    });
    if (areaI) areaI.addEventListener("change", function () {
      var wrap = areaI.closest(".field");
      if (wrap && areaI.value) wrap.setAttribute("data-invalid", "false");
      paint();
    });
    [nameI, phoneI, addrI].forEach(function (node) {
      if (!node) return;
      node.addEventListener("input", function () {
        var wrap = node.closest(".field");
        if (wrap && wrap.getAttribute("data-invalid") === "true") wrap.setAttribute("data-invalid", "false");
      });
    });
    if (qtyI) {
      qtyI.addEventListener("input", paint);
      qtyI.addEventListener("change", paint);
    }

    document.addEventListener("click", function (ev) {
      var step = ev.target.closest("[data-step]");
      if (step && step.getAttribute("data-target") === "p-qty") setTimeout(paint, 0);
      var scroll = ev.target.closest("[data-scroll-order]");
      if (scroll) {
        ev.preventDefault();
        var target = form || root;
        if (target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "center" });
        if (nameI && nameI.focus) setTimeout(function () { nameI.focus({ preventScroll: true }); }, 350);
      }
      var addGo = ev.target.closest("[data-add-go]");
      if (addGo) {
        var q = qtyI ? Math.max(1, parseInt(qtyI.value, 10) || 1) : 1;
        addToCart(addGo.getAttribute("data-add-go"), q);
      }
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      status("");
      if (!loaded) { status("لحظة واحدة، بنحمّل المحافظات…"); return; }
      if (!validate()) { status("راجع الحقول اللي محتاجة تعديل."); return; }
      var text = message();

      if (!usingSafka) { openWhatsApp(text); return; }

      var ship = shippingNow();
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "بنسجل طلبك…"; }
      var payload = {
        ref: reference(),
        name: (nameI.value || "").trim(),
        phone: (phoneI.value || "").trim(),
        gov: govI.value,
        city: "",
        address: (addrI.value || "").trim(),
        note: "",
        items: [{ slug: slug, qty: Math.max(1, parseInt(qtyI && qtyI.value, 10) || 1) }]
      };
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (res) {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "أكد الطلب — الدفع عند الاستلام"; }
          if (res && res.ok) {
            var serial = res.serial_number || res.order_id || "";
            var total = typeof res.total === "number" ? " الإجمالي: " + money(res.total) + " ج.م." : "";
            succeed("تم تسجيل طلبك" + (serial ? " — رقم الطلب: " + serial : ""),
              "هنكلمك على " + payload.phone + " نأكد الطلب والعنوان قبل الشحن." + total);
            form.reset();
            if (qtyI) qtyI.value = 1;
            setArea("");
            paint();
            toast("تم تسجيل طلبك" + (serial ? ": " + serial : ""));
            return;
          }
          openWhatsApp(text, "مقدرناش نسجل الطلب تلقائيًا، فتحنالك واتساب بكل التفاصيل: دوس إرسال.");
        })
        .catch(function () {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "أكد الطلب — الدفع عند الاستلام"; }
          openWhatsApp(text, "في مشكلة في الاتصال، فتحنالك واتساب بكل التفاصيل: دوس إرسال.");
        });
    });

    if (usingSafka) { if (areaF) areaF.hidden = true; if (areaI) { areaI.disabled = true; areaI.required = false; } }
    else { setArea(""); }
    paint();
  })();

  /* ---------- availability gate (products the supplier cannot ship) ---------- */
  var UNAVAILABLE = ["blender-bag", "projector", "carpet-set", "corner-carpet", "mop-corner", "ab-wheel", "ac-cleaner", "acrylic-board", "car-care-kit", "drill-set", "portable-vacuum-car", "callus-gel", "borescope", "game-stick", "water-flosser", "wardrobe-shoes-rack"];
  if (UNAVAILABLE.length) {
    var isUn = function (slug) { return UNAVAILABLE.indexOf(slug) !== -1; };
    all("article.card, .hero-shot").forEach(function (node) {
      var hit = UNAVAILABLE.some(function (s) {
        return !!node.querySelector('a[href*="/products/' + s + '/"]') ||
               !!node.querySelector('[data-add="' + s + '"]');
      });
      if (hit && node.parentNode) node.parentNode.removeChild(node);
    });
    all("[data-add], [data-order-now]").forEach(function (b) {
      var sl = b.getAttribute("data-add") || b.getAttribute("data-order-now");
      if (isUn(sl) && b.parentNode) b.parentNode.removeChild(b);
    });
    all('a[href*="/products/"]').forEach(function (a) {
      UNAVAILABLE.forEach(function (s) {
        if (a.getAttribute("href").indexOf("/products/" + s + "/") !== -1 && a.parentNode) a.parentNode.removeChild(a);
      });
    });
    var m = location.pathname.match(/\/products\/([^\/]+)\//);
    if (m && isUn(m[1])) {
      var buy = el(".p-buy"); if (buy) buy.parentNode.removeChild(buy);
      var pr = el(".p-price"); if (pr) pr.parentNode.removeChild(pr);
      var h1 = el(".p-info h1");
      if (h1 && h1.parentNode) {
        var note = document.createElement("div");
        note.setAttribute("style", "margin:14px 0;padding:14px 16px;border:1px solid #DEAB42;background:#FAF7F1;border-radius:12px;font-weight:700;color:#10203A");
        note.textContent = "المنتج غير متوفر حالياً. شوف باقي المنتجات المتاحة.";
        h1.parentNode.insertBefore(note, h1.nextSibling);
      }
    }
    var cart = readCart(), dirty = false;
    Object.keys(cart).forEach(function (k) { if (isUn(k)) { delete cart[k]; dirty = true; } });
    if (dirty) writeCart(cart);
  }

    if (UNAVAILABLE.length) {
    var shown = all("article.card").length;
    var words = {1: "منتج واحد", 2: "منتجين", 3: "تلات منتجات", 4: "أربع منتجات", 5: "خمس منتجات", 6: "ست منتجات"};
    var word = words[shown] || (shown + " منتجات");
    var cEl = el(".count");
    if (cEl) cEl.textContent = shown + " منتجات";
    all("p").forEach(function (p) {
      if (p.textContent.indexOf("مختارة، بسعر واضح") !== -1) p.textContent = word + " مختارة، بسعر واضح، والدفع عند الاستلام وتوصيل لكل المحافظات.";
    });
  }
    /* ---------- all products grid (one source: data.js + UNAVAILABLE) ---------- */
  (function () {
    var grid = el("#all-grid");
    if (!grid || !window.ORBIN || !window.ORBIN.products) return;
    var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
    var items = window.ORBIN.products.filter(function (p) { return UNAVAILABLE.indexOf(p.slug) === -1; });
    grid.innerHTML = items.map(function (p) {
      var name = String(p.name).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      return '<article class="card" data-cat="' + (p.cat || '') + '">' +
        '<a class="card-media" href="' + p.url + '" aria-label="' + name + '">' +
        '<img src="' + p.image + '" alt="' + name + '" width="600" height="600" loading="lazy" decoding="async">' +
        '</a>' +
        '<div class="card-body">' +
        '<h3><a href="' + p.url + '">' + p.name + '</a></h3>' +
        '<div class="card-price"><span class="amount">' + fmt(p.price) + '</span><span class="cur">ج.م</span></div>' +
        '<div class="card-actions"><button class="btn btn-add add-to-cart" type="button" data-add="' + p.slug + '" data-cart-href="cart.html">أضف للسلة</button></div>' +
        '</div></article>';
    }).join("");
    var cEl = el("[data-all-count]");
    if (cEl) cEl.textContent = items.length + " منتجات";
    var lead = el("[data-all-lead]");
    if (lead) lead.textContent = items.length + " منتج متاح للطلب دلوقتي، بسعر واضح، والدفع عند الاستلام وتوصيل لكل المحافظات.";
  })();

/* ---------- tidy supplier metadata in the product description ---------- */
  (function () {
    var d = el(".p-desc"); if (!d) return;
    var h1 = el(".p-info h1"); var name = h1 ? h1.textContent.trim() : "";
    var raw = d.textContent.replace(/\s+/g, " ").trim();
    var labels = ["اسم المنتج", "اسم الماركة", "الماركة", "الموديل", "النوع", "الكمية", "الخامة", "الجنس", "اللون", "بلد الصنع", "المكونات"];
    var re = new RegExp("(" + labels.join("|") + ")\\s*:?\\s*", "g");
    var parts = [], m, last = null, lastIdx = 0, first = -1;
    while ((m = re.exec(raw))) {
      if (first < 0) first = m.index;
      if (last) parts.push({ label: last, value: raw.slice(lastIdx, m.index).trim() });
      last = m[1]; lastIdx = re.lastIndex;
    }
    if (!parts.length) return;
    parts.push({ label: last, value: raw.slice(lastIdx).trim() });
    var prefix = first > 0 ? raw.slice(0, first).trim() : "";
    var norm = function (s) { return s.replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\w\u0600-\u06FF\s]/g, " ").replace(/\s+/g, " ").trim(); };
    var nameWords = norm(name).split(" ").filter(function (w) { return w.length > 2; });
    var repeatsName = function (val) {
      var ws = norm(val).split(" ").filter(function (w) { return w.length > 2; });
      if (!ws.length) return true;
      var hit = ws.filter(function (w) { return nameWords.indexOf(w) !== -1; }).length;
      return hit / ws.length >= 0.6;
    };
    var keep = [];
    parts.forEach(function (p) {
      var val = p.value;
      if (p.label === "اسم الماركة" || p.label === "الماركة") {
        if (!val || /^generic$/i.test(val) || /^(غير محدد|فارغ|-)$/.test(val)) return;
      }
      if (p.label === "اسم المنتج" && repeatsName(val)) return;
      if (p.label === "النوع" && repeatsName(val)) return;
      if (!val) return;
      keep.push(p.label + ": " + val);
    });
    var out = (prefix ? [prefix] : []).concat(keep).join(" · ").replace(/#[^\s·]+/g, "").replace(/\s+/g, " ").replace(/[·\s]+$/, "").trim();
    if (out) d.textContent = out;
    else if (d.parentNode) d.parentNode.removeChild(d);
  })();
paintBadges();
})();
