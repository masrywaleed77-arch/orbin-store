# Orbin to Safka bridge

Cloudflare Worker that turns the storefront checkout into a Safka order without
exposing the Safka API key to the browser.

- Live: https://orbin-safka.appxocial.workers.dev  (/health, /shipping, /order)
- Key: never in this repo. It arrives through Safka's connect flow at
  POST /safka-callback and is stored in the Worker's KV namespace orbin-safka.
- Modes: SAFKA_MODE=dry_run|live (currently dry_run until Walid approves),
  TOTAL_MODE=with_shipping|items_only.
- PRODUCT_MAP_JSON maps store slug to {product, property, price, commission}.
  Orders are only accepted for mapped products; anything else returns
  409 unmapped_products and the storefront falls back to WhatsApp.
- Before creating an order the Worker re-reads the Safka product and refuses if
  the live price differs from the mapped price or the variant is unavailable.
- POST /safka-orders receives Safka order-status webhooks (order.status.updated).
