-- Task 1.1 — product_branch_modules junction (Product → Branch → Module).
-- Does not alter source_artifacts, product_modules, product_features, or product_tasks.

create table if not exists product_branch_modules (
  id text primary key,
  branch_id text not null references product_branches(id) on delete cascade,
  module_id text not null references product_modules(id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (branch_id, module_id)
);

create index if not exists product_branch_modules_branch_id_idx on product_branch_modules(branch_id);
create index if not exists product_branch_modules_module_id_idx on product_branch_modules(module_id);

create or replace function product_branch_modules_same_product_chk()
returns trigger
language plpgsql
as $$
declare
  branch_product text;
  module_product text;
begin
  select product_id into strict branch_product
  from product_branches
  where id = new.branch_id;

  select product_id into strict module_product
  from product_modules
  where id = new.module_id;

  if branch_product is distinct from module_product then
    raise exception
      '[product_branch_modules] branch_id % (product %) and module_id % (product %) must belong to the same product',
      new.branch_id,
      branch_product,
      new.module_id,
      module_product;
  end if;

  return new;
end;
$$;

drop trigger if exists product_branch_modules_same_product_bi on product_branch_modules;
drop trigger if exists product_branch_modules_same_product_bu on product_branch_modules;

create trigger product_branch_modules_same_product_bi
  before insert on product_branch_modules
  for each row
  execute procedure product_branch_modules_same_product_chk();

create trigger product_branch_modules_same_product_bu
  before update on product_branch_modules
  for each row
  execute procedure product_branch_modules_same_product_chk();
