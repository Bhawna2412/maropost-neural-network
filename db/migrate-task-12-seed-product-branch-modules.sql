-- Task 1.2 — Seed product_branch_modules (intraproduct branch × module).
-- Does not alter products, product_branches, product_modules, or source_artifacts.

insert into product_branch_modules (id, branch_id, module_id, created_at, updated_at)
select
  'pbm-' || pb.id || '-' || pm.id,
  pb.id,
  pm.id,
  now(),
  now()
from product_branches pb
inner join product_modules pm on pm.product_id = pb.product_id
on conflict (branch_id, module_id) do nothing;
