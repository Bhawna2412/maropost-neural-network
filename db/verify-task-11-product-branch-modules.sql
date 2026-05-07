-- Task 1.1A — Verify Product Branch Module Junction
-- Expect: all violation_count = 0

-- 1. Table exists
select
  '1_table_exists' as check_name,
  case
    when to_regclass('public.product_branch_modules') is not null then 0
    else 1
  end as violation_count

union all

-- 2. Duplicate branch-module pairs
select
  '2_duplicate_branch_module_pairs',
  coalesce((
    select count(*) from (
      select branch_id, module_id
      from product_branch_modules
      group by branch_id, module_id
      having count(*) > 1
    ) t
  ), 0)

union all

-- 3. Orphan branch_id
select
  '3_orphan_branch_id',
  coalesce((
    select count(*)
    from product_branch_modules pbm
    left join product_branches pb on pb.id = pbm.branch_id
    where pb.id is null
  ), 0)

union all

-- 4. Orphan module_id
select
  '4_orphan_module_id',
  coalesce((
    select count(*)
    from product_branch_modules pbm
    left join product_modules pm on pm.id = pbm.module_id
    where pm.id is null
  ), 0)

union all

-- 5. Cross-product mismatch
select
  '5_cross_product_branch_module',
  coalesce((
    select count(*)
    from product_branch_modules pbm
    join product_branches pb on pb.id = pbm.branch_id
    join product_modules pm on pm.id = pbm.module_id
    where pb.product_id is distinct from pm.product_id
  ), 0)

union all

-- 6. branch_id index exists
select
  '6_branch_id_index_missing',
  case
    when exists (
      select 1 from pg_indexes
      where tablename = 'product_branch_modules'
      and indexname = 'product_branch_modules_branch_id_idx'
    ) then 0 else 1
  end

union all

-- 7. module_id index exists
select
  '7_module_id_index_missing',
  case
    when exists (
      select 1 from pg_indexes
      where tablename = 'product_branch_modules'
      and indexname = 'product_branch_modules_module_id_idx'
    ) then 0 else 1
  end

union all

-- 8. trigger function exists
select
  '8_trigger_function_missing',
  case
    when exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
      and p.proname = 'product_branch_modules_same_product_chk'
    ) then 0 else 1
  end

union all

-- 9. insert trigger exists
select
  '9_insert_trigger_missing',
  case
    when exists (
      select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
      and t.tgname = 'product_branch_modules_same_product_bi'
    ) then 0 else 1
  end

union all

-- 10. update trigger exists
select
  '10_update_trigger_missing',
  case
    when exists (
      select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
      and t.tgname = 'product_branch_modules_same_product_bu'
    ) then 0 else 1
  end;