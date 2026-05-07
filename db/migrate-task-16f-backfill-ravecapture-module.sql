-- Task 16F — Single-row guarded backfill: RaveCapture → neto-by-maropost-marketing-add-ons
--
-- Preconditions are enforced inside a DO block; exactly one UPDATE is allowed.

do $$
declare
  v_article constant text := 'article_connector-galaxy-help-article-b7010598126b9f440993871c'::text;
  v_artifact constant text := 'connector-galaxy-help-article-b7010598126b9f440993871c'::text;
  v_product constant text := 'neto-by-maropost'::text;
  v_branch_logical constant text := 'help-articles'::text;
  v_branch_surrogate constant text := 'neto-by-maropost-help-articles'::text;
  v_module constant text := 'neto-by-maropost-marketing-add-ons'::text;
  art_count int := 0;
  updated_rows int := 0;
begin
  /* 1-2 Article exists AND module_id IS NULL */
  select count(*)::int into art_count from articles where id = v_article;

  if art_count <> 1 then
    raise exception '[16f] expected exactly one articles row id %, got %', v_article, art_count;
  end if;

  if exists (select 1 from articles a where id = v_article and a.module_id is not null) then
    raise exception '[16f] refusing rerun: article % already has module_id % (migration is single-shot; clear module_id only via governed rollback)',
      v_article,
      (select coalesce(module_id::text, '(unset)') from articles where id = v_article);
  end if;

  if exists (
      select 1 from articles a
      where id = v_article and (
           a.product_id is distinct from v_product::text or a.branch_id is distinct from v_branch_logical::text
           or a.source_artifact_id is distinct from v_artifact::text
      )) then
    raise exception '[16f] article % must match neto/help-articles and source artifact %', v_article, v_artifact;
  end if;

  /* 3 Target module exists for Neto */
  if not exists (
      select 1 from product_modules pm
      where pm.id = v_module and pm.product_id = v_product and pm.module_key = 'marketing-add-ons'::text
  ) then
    raise exception '[16f] product_modules row missing for id % product % key marketing-add-ons', v_module, v_product;
  end if;

  /* 4 Branch resolves to Neto help-articles (logical branch_key aligned with surrogate row) */
  if not exists (
      select 1 from product_branches pb
      where pb.id = v_branch_surrogate and pb.product_id = v_product and pb.branch_key = v_branch_logical
  ) then
    raise exception '[16f] product_branches row missing surrogate % branch_key help-articles', v_branch_surrogate;
  end if;

  /* 5 Junction authorizes branch ↔ module */
  if not exists (
      select 1 from product_branch_modules pbm
      where pbm.branch_id = v_branch_surrogate and pbm.module_id = v_module
  ) then
    raise exception '[16f] product_branch_modules missing link % -> %', v_branch_surrogate, v_module;
  end if;

  update articles set
    module_id = v_module,
    updated_at = now()
  where id = v_article
    and module_id is null
    and product_id = v_product
    and branch_id = v_branch_logical
    and source_artifact_id = v_artifact;

  get diagnostics updated_rows = row_count;

  if updated_rows <> 1 then
    raise exception '[16f] expected UPDATE of exactly one row for %, row_count=%', v_article, updated_rows;
  end if;
end
$$;

-- 7 Updated row projection (explicit columns)
select
  id,
  source_artifact_id,
  product_id,
  branch_id,
  module_id,
  title::text AS title,
  canonical_url::text AS canonical_url,
  updated_at
from articles
where id = 'article_connector-galaxy-help-article-b7010598126b9f440993871c';
