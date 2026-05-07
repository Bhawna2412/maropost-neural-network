-- Task 1.4 — Verify product_modules seeding integrity and junction alignment
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql
--
-- Assumes schema from db/schema.sql and typical seedFoundation inserts:
--   product_modules.id = product_id || '-' || module_key  (composite primary key).
-- Logical API identifier is module_key (exposed as ProductModule.id).
--
-- Expect: every row has violation_count = 0.

-- 1. Table exists
select
  '1_table_product_modules_exists' as check_name,
  case
    when to_regclass('public.product_modules') is not null then 0
    else 1
  end as violation_count

union all

-- 2. Rows with unknown product_id (FK should prevent; detects bypassed constraints)
select
  '2_orphan_product_id',
  coalesce(
    (
      select count(*)::bigint
      from product_modules pm
      left join products p on p.id = pm.product_id
      where p.id is null
    ),
    0
  )

union all

-- 3. Surrogate PK matches product_id + module_key (stable shell convention)
select
  '3_id_must_equal_product_id_hyphen_module_key',
  coalesce(
    (
      select count(*)::bigint
      from product_modules
      where id is distinct from (product_id || '-' || module_key)
    ),
    0
  )

union all

-- 4. module_key uniqueness per product (belt-and-suspenders beyond unique constraint)
select
  '4_duplicate_module_key_within_product',
  coalesce(
    (
      select count(*)::bigint
      from (
        select product_id, module_key
        from product_modules
        group by product_id, module_key
        having count(*) > 1
      ) t
    ),
    0
  )

union all

-- 5. Non-empty trimmed module_key
select
  '5_blank_or_whitespace_module_key',
  coalesce(
    (
      select count(*)::bigint
      from product_modules
      where module_key is null or trim(module_key) = ''
    ),
    0
  )

union all

-- 6. Duplicate normalized display labels within same product (review if > 0; may be intentional)
select
  '6_duplicate_normalized_label_within_product',
  coalesce(
    (
      select count(*)::bigint
      from (
        select product_id, lower(trim(both from label)) as nl
        from product_modules
        group by product_id, lower(trim(both from label))
        having count(*) > 1
      ) t
    ),
    0
  )

union all

-- 7. Schema must NOT add branch ownership to modules (explicit non-goal)
select
  '7_product_modules_must_not_have_branch_id_column',
  case
    when exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
      and table_name = 'product_modules'
      and column_name = 'branch_id'
    ) then 1
    else 0
  end

union all

-- --- Junction alignment (product_branch_modules present in DB) ---
-- 8. Orphan junction module_id FK
select
  '8_pbm_orphan_module_id',
  case
    when to_regclass('public.product_branch_modules') is null then 0
    else coalesce(
      (
        select count(*)::bigint
        from product_branch_modules pbm
        left join product_modules pm on pm.id = pbm.module_id
        where pm.id is null
      ),
      0
    )
  end

union all

-- 9. Branch/module row pairing must be same product (matches trigger intent)
select
  '9_pbm_cross_product_branch_module',
  case
    when to_regclass('public.product_branch_modules') is null then 0
    else coalesce(
      (
        select count(*)::bigint
        from product_branch_modules pbm
        join product_branches pb on pb.id = pbm.branch_id
        join product_modules pm on pm.id = pbm.module_id
        where pb.product_id is distinct from pm.product_id
      ),
      0
    )
  end;
