-- Task 2.4 — Read-only verification for controlled feature seed (Postgres).

--------------------------------------------------------------------------------
-- 1) Canonical rows exist (deterministic IDs)
--------------------------------------------------------------------------------
SELECT
  'canonical_ids'::text AS check_name,
  count(*)::bigint AS matched_count
FROM product_features pf
WHERE pf.id IN (
  'retail-express-pos-layby_payments',
  'retail-express-pos-register_refunds',
  'commerce-cloud-orders-order_cancellation',
  'commerce-cloud-orders-return_authorization',
  'commerce-cloud-promotions-coupon_codes',
  'commerce-cloud-promotions-multibuy_discounts',
  'marketing-cloud-campaigns-email_campaign_send',
  'commerce-cloud-catalog-product_variants',
  'neto-by-maropost-inventory-stock_adjustments',
  'neto-by-maropost-shipping-shipping_labels'
);

--------------------------------------------------------------------------------
-- 2) Exactly 10 seeded admin/active features among canonical id set (re-run safe)
--------------------------------------------------------------------------------
WITH expected_ids AS (
  SELECT unnest(array[
    'retail-express-pos-layby_payments'::text,
    'retail-express-pos-register_refunds',
    'commerce-cloud-orders-order_cancellation',
    'commerce-cloud-orders-return_authorization',
    'commerce-cloud-promotions-coupon_codes',
    'commerce-cloud-promotions-multibuy_discounts',
    'marketing-cloud-campaigns-email_campaign_send',
    'commerce-cloud-catalog-product_variants',
    'neto-by-maropost-inventory-stock_adjustments',
    'neto-by-maropost-shipping-shipping_labels'
  ]) AS id
)
SELECT 'seed_row_count'::text AS check_name, count(*)::bigint AS seeded_rows
FROM product_features pf
WHERE pf.id IN (SELECT id FROM expected_ids)
  AND pf.source = 'admin'
  AND pf.status = 'active';

--------------------------------------------------------------------------------
-- 3) feature_key conventions (snake_case, no dots)
--------------------------------------------------------------------------------
WITH seeded AS (
  SELECT unnest(array[
    'retail-express-pos-layby_payments'::text,
    'retail-express-pos-register_refunds',
    'commerce-cloud-orders-order_cancellation',
    'commerce-cloud-orders-return_authorization',
    'commerce-cloud-promotions-coupon_codes',
    'commerce-cloud-promotions-multibuy_discounts',
    'marketing-cloud-campaigns-email_campaign_send',
    'commerce-cloud-catalog-product_variants',
    'neto-by-maropost-inventory-stock_adjustments',
    'neto-by-maropost-shipping-shipping_labels'
  ]) AS id
)
SELECT 'feature_key_format'::text AS check_name, count(*)::bigint AS violations
FROM product_features pf
JOIN seeded s ON s.id = pf.id
WHERE pf.feature_key <> lower(pf.feature_key)
   OR pf.feature_key LIKE '%.%'
   OR pf.feature_key ~ '[[:space:]]';

--------------------------------------------------------------------------------
-- 4) id = module_id || '-' || feature_key for seeded rows
--------------------------------------------------------------------------------
WITH seeded AS (
  SELECT unnest(array[
    'retail-express-pos-layby_payments'::text,
    'retail-express-pos-register_refunds',
    'commerce-cloud-orders-order_cancellation',
    'commerce-cloud-orders-return_authorization',
    'commerce-cloud-promotions-coupon_codes',
    'commerce-cloud-promotions-multibuy_discounts',
    'marketing-cloud-campaigns-email_campaign_send',
    'commerce-cloud-catalog-product_variants',
    'neto-by-maropost-inventory-stock_adjustments',
    'neto-by-maropost-shipping-shipping_labels'
  ]) AS id
)
SELECT 'deterministic_id_shape'::text AS check_name, count(*)::bigint AS mismatches
FROM product_features pf
JOIN seeded s ON s.id = pf.id
WHERE pf.id IS DISTINCT FROM (pf.module_id || '-' || pf.feature_key);

--------------------------------------------------------------------------------
-- 5) UNIQUE (module_id, feature_key): no duplicates globally
--------------------------------------------------------------------------------
SELECT
  'duplicate_module_feature_key'::text AS check_name,
  count(*)::bigint AS dup_groups
FROM (
  SELECT module_id, feature_key
  FROM product_features
  GROUP BY 1, 2
  HAVING count(*) > 1
) d;

--------------------------------------------------------------------------------
-- 6) Trigger: mismatched product_id vs owning module row should fail insert
--------------------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    INSERT INTO product_features (
      id, product_id, module_id, feature_key, name, description, status, source,
      confidence, created_at, updated_at
    ) VALUES (
      '_verify-trigger-mismatch',
      'commerce-cloud',
      'retail-express-pos',
      '_verify_trig',
      'Trigger verification',
      'Ephemeral verification row — must abort',
      'active',
      'admin',
      1.0000,
      now(),
      now()
    );
    RAISE EXCEPTION USING message = '[verify-task-24] expected product/module trigger error — INSERT wrongly succeeded';
  EXCEPTION
    WHEN others THEN
      IF position('[product_features]' in SQLERRM) > 0 THEN
        NULL;
      ELSE
        RAISE;
      END IF;
  END;
END $$;
