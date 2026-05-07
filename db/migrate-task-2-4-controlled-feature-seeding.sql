-- Task 2.4 — Controlled admin feature seeding (≤10 rows).
-- Convention: feature_key is module-local snake_case (no module prefix, no dots).
-- id = {module_id}-{feature_key}; source = admin; status = active.
--
-- Prerequisites: Task 2.1 product_features table; seedFoundation / product_modules for listed products.
-- Apply: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrate-task-2-4-controlled-feature-seeding.sql

insert into product_features (
  id,
  product_id,
  module_id,
  feature_key,
  name,
  description,
  status,
  source,
  confidence,
  created_at,
  updated_at
)
values
  (
    'retail-express-pos-layby_payments',
    'retail-express',
    'retail-express-pos',
    'layby_payments',
    'Layby payments',
    'Layby reservations and payments taken at Retail Express POS registers.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'retail-express-pos-register_refunds',
    'retail-express',
    'retail-express-pos',
    'register_refunds',
    'Register refunds',
    'Refund transactions processed from the POS register during a sale session.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'commerce-cloud-orders-order_cancellation',
    'commerce-cloud',
    'commerce-cloud-orders',
    'order_cancellation',
    'Order cancellation',
    'Cancelling an order in Commerce Cloud before or during fulfillment eligibility.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'commerce-cloud-orders-return_authorization',
    'commerce-cloud',
    'commerce-cloud-orders',
    'return_authorization',
    'Return authorization',
    'Authorizing customer returns linked to eligible orders.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'commerce-cloud-promotions-coupon_codes',
    'commerce-cloud',
    'commerce-cloud-promotions',
    'coupon_codes',
    'Coupon codes',
    'Applying and validating promotional coupon codes on qualifying baskets.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'commerce-cloud-promotions-multibuy_discounts',
    'commerce-cloud',
    'commerce-cloud-promotions',
    'multibuy_discounts',
    'Multibuy discounts',
    'Buy-X-get-Y style rules that enforce quantity-qualified discounting.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'marketing-cloud-campaigns-email_campaign_send',
    'marketing-cloud',
    'marketing-cloud-campaigns',
    'email_campaign_send',
    'Email campaign send',
    'Dispatching scheduled or triggered email campaign deliveries to subscribed audiences.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'commerce-cloud-catalog-product_variants',
    'commerce-cloud',
    'commerce-cloud-catalog',
    'product_variants',
    'Product variants',
    'SKU-level variants and option combinations attached to configurable products.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'neto-by-maropost-inventory-stock_adjustments',
    'neto-by-maropost',
    'neto-by-maropost-inventory',
    'stock_adjustments',
    'Stock adjustments',
    'Manual or approved inventory quantity corrections tied to SKU stock levels.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  ),
  (
    'neto-by-maropost-shipping-shipping_labels',
    'neto-by-maropost',
    'neto-by-maropost-shipping',
    'shipping_labels',
    'Shipping labels',
    'Generating and printing carrier-aligned shipping labels for outbound orders.',
    'active',
    'admin',
    1.0000,
    now(),
    now()
  )
on conflict (module_id, feature_key)
  do update set
    product_id = excluded.product_id,
    name = excluded.name,
    description = excluded.description,
    status = excluded.status,
    source = excluded.source,
    confidence = excluded.confidence,
    updated_at = now();
