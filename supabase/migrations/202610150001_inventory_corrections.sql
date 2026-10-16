-- Apply once, after 202610130001_tracker.sql. No existing rows are rewritten.
begin;

alter table public.purchase_lots
 add column voided_at timestamptz,
 add column voided_by uuid references auth.users(id),
 add column void_reason text check (length(void_reason) between 1 and 500),
 add constraint purchase_void_metadata check (
   (voided_at is null and voided_by is null and void_reason is null) or
   (voided_at is not null and voided_by is not null and void_reason is not null));
alter table public.inventory_items
 add column archived_at timestamptz,
 add column archived_by uuid references auth.users(id),
 add column archive_reason text check (length(archive_reason) between 1 and 500);

-- Every correction takes the same lot -> ordered items locks as sales/allocation.
-- Sale lines are permanent history, including cancelled/refunded sales.
create function private.lock_correctable_lot(w uuid, lot uuid)
returns public.purchase_lots language plpgsql security definer set search_path='' as $$
declare result public.purchase_lots; begin
 perform private.require_member(w);
 select * into result from public.purchase_lots where workspace_id=w and id=lot for update;
 if not found then raise exception 'Purchase not found'; end if;
 if result.voided_at is not null then raise exception 'This mistaken entry has already been removed'; end if;
 perform 1 from public.inventory_items where workspace_id=w and lot_id=lot order by id for update;
 if exists(select 1 from public.inventory_items i where i.workspace_id=w and i.lot_id=lot and
   (i.status='sold' or exists(select 1 from public.sale_lines l where l.workspace_id=w and l.item_id=i.id)
    or exists(select 1 from public.active_sales a where a.workspace_id=w and a.item_id=i.id))) then
   raise exception 'Purchase costs and removal are locked because this purchase has sale history. A financial correction workflow is required, including after a return or refund.';
 end if;
 return result;
end $$;
revoke all on function private.lock_correctable_lot(uuid,uuid) from public,anon,authenticated;

create function public.correct_purchase_price(p_workspace uuid,p_item uuid,p_purchase_pence bigint)
returns void language plpgsql security definer set search_path='' as $$
declare lot uuid; purchase public.purchase_lots; begin
 perform private.require_member(p_workspace);
 select lot_id into lot from public.inventory_items where workspace_id=p_workspace and id=p_item;
 purchase=private.lock_correctable_lot(p_workspace,lot);
 if (select count(*) from public.inventory_items where workspace_id=p_workspace and lot_id=lot)<>1 then
   raise exception 'For a bundle, adjust all item allocations together. The total purchase cost stays the same.';
 end if;
 if p_purchase_pence is null or p_purchase_pence<0 or p_purchase_pence>100000000 then raise exception 'Invalid purchase price'; end if;
 update public.purchase_lots set purchase_pence=p_purchase_pence where workspace_id=p_workspace and id=lot;
 update public.inventory_items set cost_pence=p_purchase_pence+purchase.additional_pence where workspace_id=p_workspace and id=p_item;
end $$;

create or replace function public.allocate_lot(p_workspace uuid,p_lot uuid,p_allocations jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare purchase public.purchase_lots; total bigint; n integer; begin
 purchase=private.lock_correctable_lot(p_workspace,p_lot);
 total=purchase.purchase_pence+purchase.additional_pence;
 select count(*) into n from public.inventory_items where workspace_id=p_workspace and lot_id=p_lot;
 if p_allocations is null or jsonb_typeof(p_allocations)<>'array' then raise exception 'Supply every item exactly once'; end if;
 if n=0 or jsonb_array_length(p_allocations)<>n then raise exception 'Supply every item exactly once'; end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_allocations) x)<>n then raise exception 'Duplicate allocation item'; end if;
 if exists(select 1 from jsonb_array_elements(p_allocations) x where
   not exists(select 1 from public.inventory_items i where i.id=(x->>'id')::uuid and i.workspace_id=p_workspace and i.lot_id=p_lot)
   or jsonb_typeof(x->'cost_pence') is distinct from 'number'
   or (x->>'cost_pence') !~ '^[0-9]+$') then raise exception 'Invalid allocation item or whole penny amount'; end if;
 if exists(select 1 from jsonb_array_elements(p_allocations) x where (x->>'cost_pence')::numeric>200000000) then raise exception 'Invalid allocation amount'; end if;
 if (select sum((x->>'cost_pence')::bigint) from jsonb_array_elements(p_allocations) x)<>total then raise exception 'Allocations must equal the total purchase cost'; end if;
 update public.inventory_items i set cost_pence=(x->>'cost_pence')::bigint from jsonb_array_elements(p_allocations) x where i.id=(x->>'id')::uuid and i.workspace_id=p_workspace and i.lot_id=p_lot;
end $$;

create function public.void_purchase(p_workspace uuid,p_lot uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.lock_correctable_lot(p_workspace,p_lot);
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Explain why this was a mistaken entry'; end if;
 -- Preserve items, amounts, dates, attachment paths and audit history. Never delete files.
 update public.purchase_lots set voided_at=now(),voided_by=auth.uid(),void_reason=trim(p_reason)
 where workspace_id=p_workspace and id=p_lot;
end $$;

create function public.archive_item(p_workspace uuid,p_item uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare lot uuid; item public.inventory_items; begin
 perform private.require_member(p_workspace);
 select lot_id into lot from public.inventory_items where workspace_id=p_workspace and id=p_item;
 perform 1 from public.purchase_lots where workspace_id=p_workspace and id=lot and voided_at is null for update;
 if not found then raise exception 'Purchase unavailable'; end if;
 select * into item from public.inventory_items where workspace_id=p_workspace and id=p_item for update;
 if not found then raise exception 'Item not found'; end if;
 if item.status in ('sold','archived') or exists(select 1 from public.active_sales where workspace_id=p_workspace and item_id=p_item) then raise exception 'Only available stock can be archived. Return a sold item through the sale workflow first.'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Explain why this item is no longer available'; end if;
 update public.inventory_items set status='archived',archived_at=now(),archived_by=auth.uid(),archive_reason=trim(p_reason)
 where workspace_id=p_workspace and id=p_item;
end $$;

-- Also guard legacy RPCs: a voided item can never be edited, allocated or sold.
create function private.reject_voided_inventory() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.purchase_lots where workspace_id=new.workspace_id and id=new.lot_id and voided_at is not null) then
   raise exception 'This mistaken entry has been removed and cannot be changed or sold';
 end if;
 return new;
end $$;
revoke all on function private.reject_voided_inventory() from public,anon,authenticated;
create trigger reject_voided_inventory before insert or update on public.inventory_items
for each row execute function private.reject_voided_inventory();

create or replace function public.edit_item(p_workspace uuid,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare current_status public.item_status; lot uuid; begin
 perform private.require_member(p_workspace); perform private.check_path(p_workspace,p_data->>'photo_path');
 select lot_id into lot from public.inventory_items where workspace_id=p_workspace and id=(p_data->>'id')::uuid;
 perform 1 from public.purchase_lots where workspace_id=p_workspace and id=lot and voided_at is null for update;
 if not found then raise exception 'Purchase unavailable'; end if;
 select status into current_status from public.inventory_items where workspace_id=p_workspace and id=(p_data->>'id')::uuid for update;
 if not found then raise exception 'Item not found'; end if;
 if (p_data->>'status')::public.item_status<>current_status and (current_status='sold' or p_data->>'status'='sold') then raise exception 'Use sale or return workflow to change sold status'; end if;
 if p_data->>'status'='archived' and current_status<>'archived' then raise exception 'Use Archive item and confirm why it is no longer available'; end if;
 update public.inventory_items set title=p_data->>'title',brand=coalesce(p_data->>'brand',''),category=coalesce(p_data->>'category',''),size=coalesce(p_data->>'size',''),sku=coalesce(p_data->>'sku',''),notes=coalesce(p_data->>'notes',''),listing_pence=(p_data->>'listing_pence')::bigint,status=(p_data->>'status')::public.item_status,photo_path=p_data->>'photo_path' where workspace_id=p_workspace and id=(p_data->>'id')::uuid;
end $$;

revoke all on function public.correct_purchase_price(uuid,uuid,bigint),public.void_purchase(uuid,uuid,text),public.archive_item(uuid,uuid,text) from public,anon;
grant execute on function public.correct_purchase_price(uuid,uuid,bigint),public.void_purchase(uuid,uuid,text),public.archive_item(uuid,uuid,text) to authenticated;
-- Existing RLS, grants, attachment policies and audit triggers remain in force.
commit;
