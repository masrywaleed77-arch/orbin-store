/**
 * Orbin store <-> Safka public API bridge (Cloudflare Worker).
 *
 * The Safka API key never reaches the browser: it lives in this Worker as a
 * secret (env.SAFKA_KEY) and every order goes through POST /order.
 *
 * Bindings / vars:
 *   SAFKA_KEY        (secret)  api-safka-key value from Safka
 *   SAFKA_MODE       "dry_run" | "live"          (default dry_run)
 *   SAFKA_API        default https://api.safka-eg.com
 *   PRODUCT_MAP_JSON JSON: { "<store-slug>": { product, property, price, commission, name } }
 *   TOTAL_MODE       "with_shipping" | "items_only"   (default with_shipping)
 *   ALLOWED_ORIGINS  comma separated, default the two store origins
 *   SAFKA_KV         optional KV namespace (key storage + caches)
 */

const DEFAULTS = {
  SAFKA_API: "https://api.safka-eg.com",
  ALLOWED_ORIGINS:
    "https://masrywaleed77-arch.github.io,https://orbin.pages.dev,https://orbin.is-a.dev,http://localhost:8080,http://127.0.0.1:8080",
  TOTAL_MODE: "with_shipping",
  SAFKA_MODE: "dry_run",
};

const PRICE_LIST_TTL_MS = 6 * 60 * 60 * 1000;
const PRODUCT_TTL_MS = 10 * 60 * 1000;

let priceListCache = { at: 0, data: null };
let productCache = new Map();

/* ---------- helpers ---------- */

function corsHeaders(env, req) {
  const allowed = (env.ALLOWED_ORIGINS || DEFAULTS.ALLOWED_ORIGINS)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = req.headers.get("Origin") || "";
  const allow = allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, extra || {}),
  });
}

function norm(s) {
  return String(s || "")
    .replace(/[\u0623\u0625\u0622]/g, "\u0627") // أ إ آ -> ا
    .replace(/\u0649/g, "\u064a") // ى -> ي
    .replace(/\u0629/g, "\u0647") // ة -> ه
    .replace(/[\u064b-\u0652\u0640]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/* ---------- Safka API ---------- */

async function safkaKey(env) {
  if (env.SAFKA_KEY) return env.SAFKA_KEY;
  if (env.SAFKA_KV) return (await env.SAFKA_KV.get("safka_key")) || "";
  return "";
}

async function safkaGet(env, path) {
  const base = env.SAFKA_API || DEFAULTS.SAFKA_API;
  const res = await fetch(base + path, {
    headers: { "api-safka-key": await safkaKey(env), Accept: "application/json" },
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = { raw: text.slice(0, 400) };
  }
  return { ok: res.ok, status: res.status, data };
}

async function priceList(env) {
  const now = Date.now();
  if (priceListCache.data && now - priceListCache.at < PRICE_LIST_TTL_MS) return priceListCache.data;

  const rows = [];
  for (let page = 1; page <= 10; page++) {
    const r = await safkaGet(env, `/api/v1/public/price-list?page=${page}&size=50`);
    if (!r.ok) throw new Error(`price-list ${r.status}: ${JSON.stringify(r.data).slice(0, 200)}`);
    const data = (r.data && r.data.data) || [];
    rows.push(...data);
    const pages = num(r.data && r.data.pages) || 1;
    if (page >= pages || !data.length) break;
  }
  priceListCache = { at: now, data: rows };
  return rows;
}

async function productsList(env, page, size, query) {
  const qs = `?page=${page || 1}&size=${size || 50}${query ? "&query=" + encodeURIComponent(query) : ""}`;
  const r = await safkaGet(env, `/api/v1/public/products${qs}`);
  if (!r.ok) throw new Error(`products ${r.status}: ${JSON.stringify(r.data).slice(0, 200)}`);
  return r.data;
}

async function safkaProduct(env, id) {
  const hit = productCache.get(id);
  if (hit && Date.now() - hit.at < PRODUCT_TTL_MS) return hit.data;
  const r = await safkaGet(env, `/api/v1/public/product/${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(`product ${id} ${r.status}`);
  const data = (r.data && (r.data.data || r.data)) || null;
  productCache.set(id, { at: Date.now(), data });
  return data;
}

/* ---------- order building ---------- */

function readMap(env) {
  if (!env.PRODUCT_MAP_JSON) return {};
  try {
    return JSON.parse(env.PRODUCT_MAP_JSON);
  } catch (e) {
    return {};
  }
}

function validateOrder(body) {
  const errors = [];
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").replace(/[\s\-()]/g, "");
  const gov = String(body.gov || "").trim();
  const address = String(body.address || "").trim();
  const items = Array.isArray(body.items) ? body.items : [];

  if (name.length < 3) errors.push("name");
  if (!/^01[0125]\d{8}$/.test(phone)) errors.push("phone");
  if (!gov) errors.push("gov");
  if (address.length < 10) errors.push("address");
  if (!items.length) errors.push("items");
  items.forEach((it) => {
    if (!it || typeof it.slug !== "string") errors.push("item.slug");
    const q = parseInt(it && it.qty, 10);
    if (!(q > 0 && q <= 20)) errors.push("item.qty");
  });
  return { errors, clean: { name, phone, gov, address, items } };
}

async function buildOrder(env, clean, map) {
  const missing = clean.items.filter((it) => !map[it.slug] || !map[it.slug].product || !map[it.slug].property).map((it) => it.slug);
  if (missing.length) return { status: 409, body: { ok: false, error: "unmapped_products", slugs: missing } };

  const pl = await priceList(env);
  const govNorm = norm(clean.gov);
  const govRow = pl.find((row) => norm(row.governorateNameAr) === govNorm || norm(row.governorateName) === govNorm);
  if (!govRow) return { status: 422, body: { ok: false, error: "governorate_not_in_price_list", gov: clean.gov } };

  // Verify the live Safka price still matches the mapped price before ordering.
  const priceIssues = [];
  for (const it of clean.items) {
    const m = map[it.slug];
    try {
      const p = await safkaProduct(env, m.product);
      const prop = ((p && p.properties) || []).find((x) => String(x._id) === String(m.property));
      const live = num(prop && prop.sale_price) ?? num(p && p.sale_price);
      if (live !== null && num(m.price) !== null && live !== num(m.price)) {
        priceIssues.push({ slug: it.slug, mapped: m.price, live });
      }
      if (prop && prop.is_available === false) priceIssues.push({ slug: it.slug, unavailable: true });
    } catch (e) {
      priceIssues.push({ slug: it.slug, error: "product_lookup_failed" });
    }
  }
  if (priceIssues.length) return { status: 409, body: { ok: false, error: "price_or_stock_changed", issues: priceIssues } };

  const itemsTotal = clean.items.reduce((t, it) => t + num(map[it.slug].price) * parseInt(it.qty, 10), 0);
  const commission = clean.items.reduce((t, it) => t + num(map[it.slug].commission || 0) * parseInt(it.qty, 10), 0);
  const shipping = num(govRow.price) || 0;
  const totalMode = env.TOTAL_MODE || DEFAULTS.TOTAL_MODE;
  const total = totalMode === "items_only" ? itemsTotal : itemsTotal + shipping;

  const noteParts = [];
  if (clean.note) noteParts.push(clean.note);
  if (clean.ref) noteParts.push("Orbin " + clean.ref);

  const payload = {
    client_name: clean.name,
    client_phone1: clean.phone,
    client_phone2: "",
    client_address: clean.address,
    city: clean.city ? String(clean.city) : "",
    shipping_governorate: govRow._id,
    commission,
    total,
    note: noteParts.join(" | "),
    items: clean.items.map((it) => ({
      product: map[it.slug].product,
      property: map[it.slug].property,
      qty: String(parseInt(it.qty, 10)),
    })),
  };
  return { status: 200, body: { ok: true, payload, shipping, itemsTotal, total } };
}

/* ---------- handlers ---------- */

async function handleOrder(env, req, cors) {
  let body;
  try {
    body = await req.json();
  } catch (e) {
    return json({ ok: false, error: "bad_json" }, 400, cors);
  }
  const { errors, clean } = validateOrder(body || {});
  if (errors.length) return json({ ok: false, error: "validation", fields: errors }, 422, cors);
  clean.ref = String(body.ref || "").slice(0, 40);
  clean.city = String(body.city || "").slice(0, 40);
  clean.note = String(body.note || "").slice(0, 500);

  const map = readMap(env);
  let built;
  try {
    built = await buildOrder(env, clean, map);
  } catch (e) {
    return json({ ok: false, error: "safka_unreachable", detail: String(e.message || e) }, 502, cors);
  }
  if (built.status !== 200) return json(built.body, built.status, cors);

  const mode = env.SAFKA_MODE || DEFAULTS.SAFKA_MODE;
  if (mode !== "live") return json({ ok: true, dry_run: true, payload: built.body.payload, shipping: built.body.shipping, total: built.body.total }, 200, cors);

  const base = env.SAFKA_API || DEFAULTS.SAFKA_API;
  let res;
  try {
    res = await fetch(base + "/api/v1/public/orders", {
      method: "POST",
      headers: { "api-safka-key": await safkaKey(env), "Content-Type": "application/json" },
      body: JSON.stringify(built.body.payload),
    });
  } catch (e) {
    return json({ ok: false, error: "safka_unreachable", detail: String(e.message || e) }, 502, cors);
  }
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = { raw: text.slice(0, 400) };
  }
  if (!res.ok || !(data && data.success)) {
    return json({ ok: false, error: "safka_rejected", status: res.status, detail: data }, 502, cors);
  }
  const d = (data && data.data) || {};
  return json(
    { ok: true, order_id: d._id, serial_number: d.serial_number, status: d.status, total: built.body.total },
    200,
    cors
  );
}

async function handleShipping(env, cors) {
  try {
    const rows = await priceList(env);
    return json(
      {
        ok: true,
        governorates: rows.map((r) => ({
          id: r._id,
          name_ar: r.governorateNameAr,
          name_en: r.governorateName,
          price: r.price,
          active: r.is_active !== false,
          cities: (r.cities || []).map((c) => ({ id: c.id, name_ar: c.city_name_ar })),
        })),
      },
      200,
      cors
    );
  } catch (e) {
    return json({ ok: false, error: "price_list_failed", detail: String(e.message || e) }, 502, cors);
  }
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(env, req);
    const url = new URL(req.url);

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname === "/health") {
      const map = readMap(env);
      return json(
        {
          ok: true,
          mode: env.SAFKA_MODE || DEFAULTS.SAFKA_MODE,
          key_present: Boolean(await safkaKey(env)),
          mapped_products: Object.values(map).filter((v) => v && v.product && v.property).length,
          total_mode: env.TOTAL_MODE || DEFAULTS.TOTAL_MODE,
        },
        200,
        cors
      );
    }

    if (url.pathname === "/shipping" && req.method === "GET") return handleShipping(env, cors);

    if (url.pathname === "/products" && req.method === "GET") {
      try {
        const data = await productsList(env, url.searchParams.get("page"), url.searchParams.get("size"), url.searchParams.get("query"));
        return json({ ok: true, data }, 200, cors);
      } catch (e) {
        return json({ ok: false, error: "products_failed", detail: String(e.message || e) }, 502, cors);
      }
    }

    if (url.pathname === "/order" && req.method === "POST") return handleOrder(env, req, cors);

    // Safka connect flow: the key is POSTed here once and kept in KV, never in code.
    if (url.pathname === "/safka-callback" && req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.api_safka_key) return json({ ok: false }, 400, cors);
      if (env.SAFKA_KV) {
        await env.SAFKA_KV.put("safka_key", body.api_safka_key);
        await env.SAFKA_KV.put("safka_key_meta", JSON.stringify({ name: body.name, id: body._id, at: new Date().toISOString() }));
      }
      return json({ ok: true, stored: Boolean(env.SAFKA_KV) }, 200, cors);
    }

    // Safka order status webhook.
    if (url.pathname === "/safka-orders" && req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (env.SAFKA_KV && body && body.order) {
        await env.SAFKA_KV.put("last_order_event", JSON.stringify({ at: new Date().toISOString(), order: body.order }));
        const history = JSON.parse((await env.SAFKA_KV.get("order_events")) || "[]");
        history.unshift({ at: new Date().toISOString(), id: body.order._id, status: body.order.status, serial: body.order.serial_number });
        await env.SAFKA_KV.put("order_events", JSON.stringify(history.slice(0, 50)));
      }
      return json({ ok: true }, 200, cors);
    }

    return json({ ok: false, error: "not_found" }, 404, cors);
  },
};
