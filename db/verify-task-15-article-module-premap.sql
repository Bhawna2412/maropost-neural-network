-- Task 1.5 — Article → Module pre-mapping validation (read-only probes)
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-15-article-module-premap.sql
--
-- This task does NOT assign modules or change ingestion behavior. It reports whether articles,
-- sections, chunks, and existing optional article.module_id pointers are consistent enough to
-- introduce Article → Module mapping safely (product-scoped product_modules.id; branch ↔ module
-- consistency via product_branch_modules).
--
-- articles.branch_id is typically the logical BranchId (matches product_branches.branch_key),
-- copied from source_artifacts; product_branches.id is surrogate {product}-{branch_key}. Branch
-- checks accept EITHER encoding when product_id aligns.
--
-- Output columns:
--   check_kind: 'violation' (prefer value = 0) | 'metric' (informational count)
--   check_name  short label
--   value       bigint (violation tally or measured count)

with
  has_articles as (select to_regclass('public.articles') is not null as ok),
  has_sections as (select to_regclass('public.article_sections') is not null as ok),
  has_chunks as (select to_regclass('public.artifact_chunks') is not null as ok),
  has_pbm as (select to_regclass('public.product_branch_modules') is not null as ok),
  col_article_module as (
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
      and table_name = 'articles'
      and column_name = 'module_id'
    ) as ok
  ),
  col_article_product as (
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
      and table_name = 'articles'
      and column_name = 'product_id'
    ) as ok
  ),
  col_article_branch as (
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
      and table_name = 'articles'
      and column_name = 'branch_id'
    ) as ok
  )
select *
from (
          select 'violation'::text as check_kind,
                 'articles_table_missing'::text as check_name,
                 case when (select ok from has_articles) then 0::bigint else 1::bigint end as value

  union all select 'violation',
                 'article_sections_table_missing',
                 case when (select ok from has_sections) then 0::bigint else 1::bigint end

  union all select 'violation',
                 'artifact_chunks_table_missing',
                 case when (select ok from has_chunks) then 0::bigint else 1::bigint end

  union all select 'violation',
                 'articles_column_module_id_missing',
                 case when (select ok from col_article_module) then 0::bigint else 1::bigint end

  union all select 'violation',
                 'articles_column_product_id_missing',
                 case when (select ok from col_article_product) then 0::bigint else 1::bigint end

  union all select 'violation',
                 'articles_column_branch_id_missing',
                 case when (select ok from col_article_branch) then 0::bigint else 1::bigint end

  union all select 'violation',
                 'article_module_id_unknown_product_modules_pk',
                 case when (select ok from has_articles) and (select ok from col_article_module)
                   then (
                     select count(*)::bigint from articles a
                     where a.module_id is not null
                     and not exists (select 1 from product_modules pm where pm.id = a.module_id)
                   )
                   else 0::bigint end

  union all select 'violation',
                 'article_module_not_under_same_product',
                 case when (select ok from has_articles)
                   and (select ok from col_article_module)
                   and (select ok from col_article_product)
                   then (
                     select count(*)::bigint from articles a
                     join product_modules pm on pm.id = a.module_id
                     where a.module_id is not null
                     and a.product_id is not null
                     and pm.product_id is distinct from a.product_id
                   )
                   else 0::bigint end

  union all select 'violation',
                 'article_branch_does_not_resolve_to_product_branch',
                 case when (select ok from has_articles) and (select ok from col_article_branch)
                     and (select ok from col_article_product)
                   then (
                     select count(*)::bigint from articles a
                     where a.branch_id is not null
                     and (
                       (a.product_id is not null
                         and not exists (
                           select 1 from product_branches pb
                           where pb.product_id = a.product_id
                             and (
                               pb.id = a.branch_id
                               or pb.branch_key = a.branch_id
                             )
                         ))
                       or
                       (a.product_id is null
                         and not exists (
                           select 1 from product_branches pb where pb.id = a.branch_id
                         ))
                     )
                   )
                   else 0::bigint end

  union all select 'violation',
                 'article_branch_under_wrong_product',
                 -- Surrogate pk encodes product: if branch_id equals pb.id but article.product_id disagrees.
                 case when (select ok from has_articles) and (select ok from col_article_branch)
                     and (select ok from col_article_product)
                   then (
                     select count(*)::bigint from articles a
                     join product_branches pb on pb.id = a.branch_id
                     where a.branch_id is not null
                       and a.product_id is not null
                       and pb.product_id is distinct from a.product_id
                   )
                   else 0::bigint end

  union all select 'violation',
                 'article_missing_product_branch_module_link_when_branch_and_module_set',
                 case when (select ok from has_articles)
                   and (select ok from col_article_module)
                   and (select ok from col_article_branch)
                   and (select ok from col_article_product)
                   and (select ok from has_pbm)
                   then (
                     select count(*)::bigint
                     from articles a
                     where a.product_id is not null
                       and a.module_id is not null
                       and a.branch_id is not null
                       and not exists (
                         select 1
                         from product_branch_modules pbm
                         join product_branches pb on pb.id = pbm.branch_id and pb.product_id = a.product_id
                         join product_modules pm on pm.id = pbm.module_id and pm.product_id = a.product_id
                         where pbm.module_id = a.module_id
                           and (pb.id = a.branch_id or pb.branch_key = a.branch_id)
                       )
                   )
                   else 0::bigint end

  union all select 'violation',
                 'article_backed_chunk_missing_section_or_bad_section_article',
                 case when (select ok from has_chunks) and (select ok from has_sections)
                   then (
                     select count(*)::bigint
                     from artifact_chunks c
                     left join article_sections s on s.id = c.section_id
                     where c.article_id is not null
                       and (
                         c.section_id is null
                         or s.id is null
                         or s.article_id is distinct from c.article_id
                       )
                   )
                   else 0::bigint end

  union all select 'metric',
                 'unmapped_articles_module_id_null'::text,
                 case when (select ok from has_articles) and (select ok from col_article_module)
                   then (select count(*)::bigint from articles where module_id is null)
                   else 0::bigint end

  union all select 'metric',
                 'unmapped_chunks_article_or_section_null'::text,
                 case when (select ok from has_chunks)
                   then (
                     select count(*)::bigint
                     from artifact_chunks
                     where article_id is null
                        or section_id is null
                   )
                   else 0::bigint end
) probes
order by check_kind desc, check_name;
