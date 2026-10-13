-- Separate tracker project only. Financial writes occur through checked atomic RPCs.
create schema if not exists private;
revoke all on schema private from public;
create type public.item_status as enum ('in_stock','listed','sold','reserved','returned','archived');
create table public.workspaces (
 id uuid primary key default gen_random_uuid(), name text not null check (length(name) between 1 and 100), created_at timestamptz not null default now()
);
create table public.workspace_members (
 workspace_id uuid not null references public.workspaces(id), user_id uuid not null references auth.users(id), role text not null check(role in ('owner','member')), primary key(workspace_id,user_id)
);
create table public.workspace_invitations (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), email text not null check(length(email)<=254), expires_at timestamptz not null default now()+interval '7 days', accepted_at timestamptz, unique(workspace_id,email)
);
create table public.purchase_lots (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), title text not null check(length(title) between 1 and 500), purchased_on date not null, source text not null default '',
 purchase_pence bigint not null check(purchase_pence between 0 and 100000000), additional_pence bigint not null default 0 check(additional_pence between 0 and 100000000), photo_path text, receipt_path text,
 created_at timestamptz not null default now(), unique(workspace_id,id)
);
create table public.inventory_items (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), lot_id uuid not null,
 title text not null check(length(title) between 1 and 500), brand text not null default '', category text not null default '', size text not null default '', sku text not null default '', notes text not null default '',
 status public.item_status not null default 'in_stock', cost_pence bigint not null check(cost_pence between 0 and 200000000), listing_pence bigint check(listing_pence between 0 and 100000000), photo_path text,
 created_at timestamptz not null default now(), unique(workspace_id,id), foreign key(workspace_id,lot_id) references public.purchase_lots(workspace_id,id)
);
create table public.sales (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), channel text not null check(channel in ('Vinted','Whatnot','Depop','eBay','HaloCloset Website','In Person','Other')),
 sold_on date not null, payout_on date check(payout_on>=sold_on), reference text not null default '', notes text not null default '', state text not null default 'completed' check(state in ('completed','refunded','cancelled')),
 reversed_on date check(reversed_on>=sold_on), created_at timestamptz not null default now(), unique(workspace_id,id), check((state='completed' and reversed_on is null) or (state<>'completed' and reversed_on is not null)), check(state<>'refunded' or (payout_on is not null and reversed_on>=payout_on)), check(state<>'cancelled' or payout_on is null)
);
create table public.sale_lines (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), sale_id uuid not null, item_id uuid not null,
 gross_pence bigint not null check(gross_pence between 0 and 100000000), cost_pence bigint not null check(cost_pence between 0 and 200000000),
 shipping_pence bigint not null default 0 check(shipping_pence between 0 and 100000000), fees_pence bigint not null default 0 check(fees_pence between 0 and gross_pence), packaging_pence bigint not null default 0 check(packaging_pence between 0 and 100000000), other_pence bigint not null default 0 check(other_pence between 0 and 100000000),
 foreign key(workspace_id,sale_id) references public.sales(workspace_id,id), foreign key(workspace_id,item_id) references public.inventory_items(workspace_id,id), unique(sale_id,item_id)
);
-- A separate active-sale guard permits reselling returned items without deleting history.
create table public.active_sales (
 workspace_id uuid not null, item_id uuid primary key, sale_id uuid not null,
 foreign key(workspace_id,item_id) references public.inventory_items(workspace_id,id), foreign key(workspace_id,sale_id) references public.sales(workspace_id,id)
);
create table public.expenses (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id), title text not null check(length(title) between 1 and 500), spent_on date not null, amount_pence bigint not null check(amount_pence between 0 and 100000000), notes text not null default '', created_at timestamptz not null default now()
);
create table public.audit_events (
 id bigint generated always as identity primary key, workspace_id uuid not null references public.workspaces(id), actor_id uuid references auth.users(id), table_name text not null, operation text not null, record_id uuid not null, before_data jsonb, after_data jsonb, created_at timestamptz not null default now()
);
create index on public.inventory_items(workspace_id,lot_id);
create index on public.sales(workspace_id,sold_on);
create index on public.sale_lines(workspace_id,item_id);
create index on public.purchase_lots(workspace_id,purchased_on);
create index on public.expenses(workspace_id,spent_on);
create index on public.workspace_members(user_id);

create function private.is_member(w uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.workspace_members where workspace_id=w and user_id=(select auth.uid()));
$$;
create function private.is_owner(w uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.workspace_members where workspace_id=w and user_id=(select auth.uid()) and role='owner');
$$;
create function private.require_member(w uuid) returns void language plpgsql security definer set search_path='' as $$
begin if not private.is_member(w) then raise exception 'Workspace access denied' using errcode='42501'; end if; end $$;
create function private.check_path(w uuid, p text) returns void language plpgsql set search_path='' as $$
begin if p is not null and (length(p)>300 or split_part(p,'/',1)<>w::text or p like '%..%') then raise exception 'Invalid workspace file path'; end if; end $$;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid),private.is_owner(uuid) to authenticated;
revoke execute on function private.require_member(uuid),private.check_path(uuid,text) from public;

alter table public.workspaces enable row level security;
create policy workspace_read on public.workspaces for select to authenticated using(private.is_member(id));
alter table public.workspace_members enable row level security;
create policy members_read on public.workspace_members for select to authenticated using(private.is_member(workspace_id));
alter table public.workspace_invitations enable row level security;
create policy invitations_read on public.workspace_invitations for select to authenticated using(private.is_owner(workspace_id) or (lower(email)=lower(auth.jwt()->>'email') and expires_at>now() and accepted_at is null));
do $$ declare t text; begin
 foreach t in array array['purchase_lots','inventory_items','sales','sale_lines','active_sales','expenses','audit_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy workspace_read on public.%I for select to authenticated using(private.is_member(workspace_id))',t);
 end loop;
end $$;
revoke all on public.workspaces,public.workspace_members,public.workspace_invitations,public.purchase_lots,public.inventory_items,public.sales,public.sale_lines,public.active_sales,public.expenses,public.audit_events from anon,authenticated;
grant select on public.workspaces,public.workspace_members,public.workspace_invitations,public.purchase_lots,public.inventory_items,public.sales,public.sale_lines,public.active_sales,public.expenses,public.audit_events to authenticated;

create function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_events(workspace_id,actor_id,table_name,operation,record_id,before_data,after_data)
 values(new.workspace_id,auth.uid(),tg_table_name,tg_op,new.id,case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end $$;
revoke execute on function private.audit_change() from public;
do $$ declare t text; begin foreach t in array array['purchase_lots','inventory_items','sales','sale_lines','expenses'] loop
 execute format('create trigger audit after insert or update on public.%I for each row execute function private.audit_change()',t); end loop; end $$;

create function public.create_workspace(p_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid; begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 insert into public.workspaces(name) values(trim(p_name)) returning id into w;
 insert into public.workspace_members values(w,auth.uid(),'owner'); return w;
end $$;
create function public.invite_member(p_workspace uuid,p_email text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_owner(p_workspace) then raise exception 'Only owners can invite members'; end if;
 if p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email'; end if;
 insert into public.workspace_invitations(workspace_id,email) values(p_workspace,lower(trim(p_email)))
 on conflict(workspace_id,email) do update set expires_at=now()+interval '7 days',accepted_at=null;
end $$;
create function public.accept_invitation(p_invitation uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare inv public.workspace_invitations; begin
 select * into inv from public.workspace_invitations where id=p_invitation and lower(email)=lower(auth.jwt()->>'email') and expires_at>now() and accepted_at is null for update;
 if not found or auth.uid() is null then raise exception 'Invitation unavailable'; end if;
 insert into public.workspace_members values(inv.workspace_id,auth.uid(),'member') on conflict do nothing;
 update public.workspace_invitations set accepted_at=now() where id=inv.id; return inv.workspace_id;
end $$;

create function public.create_purchase(p_workspace uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare lot uuid; n integer; total bigint; idx integer; details jsonb; begin
 perform private.require_member(p_workspace);
 n=(p_data->>'count')::integer;
 if n is null or n<1 or n>500 then raise exception 'Item count must be 1 to 500'; end if;
 perform private.check_path(p_workspace,p_data->>'photo_path'); perform private.check_path(p_workspace,p_data->>'receipt_path');
 insert into public.purchase_lots(workspace_id,title,purchased_on,source,purchase_pence,additional_pence,photo_path,receipt_path)
 values(p_workspace,p_data->>'title',(p_data->>'purchased_on')::date,coalesce(p_data->>'source',''),(p_data->>'purchase_pence')::bigint,(p_data->>'additional_pence')::bigint,p_data->>'photo_path',p_data->>'receipt_path') returning id into lot;
 total=(p_data->>'purchase_pence')::bigint+(p_data->>'additional_pence')::bigint; details=coalesce(p_data->'item','{}'::jsonb);
 if coalesce(details->>'status','in_stock')='sold' then raise exception 'Use record sale'; end if;
 for idx in 1..n loop
 insert into public.inventory_items(workspace_id,lot_id,title,cost_pence,photo_path,brand,category,size,sku,notes,listing_pence,status)
 values(p_workspace,lot,case when n=1 then p_data->>'title' else (p_data->>'title')||' · Item '||idx end,total/n+case when idx<=total%n then 1 else 0 end,
 case when n=1 then p_data->>'photo_path' else null end,coalesce(details->>'brand',''),coalesce(details->>'category',''),coalesce(details->>'size',''),coalesce(details->>'sku',''),coalesce(details->>'notes',''),(details->>'listing_pence')::bigint,coalesce(details->>'status','in_stock')::public.item_status);
 end loop; return lot;
end $$;

create function public.edit_item(p_workspace uuid,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare current_status public.item_status; begin
 perform private.require_member(p_workspace); perform private.check_path(p_workspace,p_data->>'photo_path');
 select status into current_status from public.inventory_items where workspace_id=p_workspace and id=(p_data->>'id')::uuid for update;
 if not found then raise exception 'Item not found'; end if;
 if (p_data->>'status')::public.item_status<>current_status and (current_status='sold' or p_data->>'status'='sold') then raise exception 'Use sale or return workflow to change sold status'; end if;
 update public.inventory_items set title=p_data->>'title',brand=coalesce(p_data->>'brand',''),category=coalesce(p_data->>'category',''),size=coalesce(p_data->>'size',''),sku=coalesce(p_data->>'sku',''),notes=coalesce(p_data->>'notes',''),listing_pence=(p_data->>'listing_pence')::bigint,status=(p_data->>'status')::public.item_status,photo_path=p_data->>'photo_path' where workspace_id=p_workspace and id=(p_data->>'id')::uuid;
end $$;

create function public.allocate_lot(p_workspace uuid,p_lot uuid,p_allocations jsonb) returns void language plpgsql security definer set search_path='' as $$
declare total bigint; n integer; begin
 perform private.require_member(p_workspace);
 select purchase_pence+additional_pence into total from public.purchase_lots where workspace_id=p_workspace and id=p_lot for update;
 if not found then raise exception 'Lot not found'; end if;
 perform 1 from public.inventory_items where workspace_id=p_workspace and lot_id=p_lot order by id for update;
 -- Once ANY sale exists, its cost basis is frozen, including later returned stock.
 if exists(select 1 from public.sale_lines l join public.inventory_items i on i.id=l.item_id where i.lot_id=p_lot) then raise exception 'Cost allocations are locked once any item in this lot has sale history'; end if;
 select count(*) into n from public.inventory_items where workspace_id=p_workspace and lot_id=p_lot;
 if jsonb_typeof(p_allocations)<>'array' or jsonb_array_length(p_allocations)<>n then raise exception 'Supply every item exactly once'; end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_allocations) x)<>n then raise exception 'Duplicate allocation item'; end if;
 if exists(select 1 from jsonb_array_elements(p_allocations) x where not exists(select 1 from public.inventory_items i where i.id=(x->>'id')::uuid and i.workspace_id=p_workspace and i.lot_id=p_lot) or x->>'cost_pence' is null) then raise exception 'Invalid allocation item'; end if;
 if (select sum((x->>'cost_pence')::bigint) from jsonb_array_elements(p_allocations) x)<>total then raise exception 'Allocations must equal original lot cost'; end if;
 update public.inventory_items i set cost_pence=(x->>'cost_pence')::bigint from jsonb_array_elements(p_allocations) x where i.id=(x->>'id')::uuid and i.workspace_id=p_workspace and i.lot_id=p_lot;
end $$;

create function public.record_sale(p_workspace uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare item public.inventory_items; sale uuid; lot uuid; begin
 perform private.require_member(p_workspace);
 select lot_id into lot from public.inventory_items where workspace_id=p_workspace and id=(p_data->>'item_id')::uuid;
 perform 1 from public.purchase_lots where id=lot for update;
 select * into item from public.inventory_items where workspace_id=p_workspace and id=(p_data->>'item_id')::uuid for update;
 if not found then raise exception 'Item not found'; end if;
 if item.status not in ('in_stock','listed','reserved','returned') then raise exception 'Item is already sold or archived'; end if;
 if (p_data->>'sold_on')::date < (select purchased_on from public.purchase_lots where id=lot) then raise exception 'Sale date cannot precede purchase date'; end if;
 if exists(select 1 from public.sale_lines l join public.sales s on s.id=l.sale_id where l.item_id=item.id and s.reversed_on>(p_data->>'sold_on')::date) then raise exception 'Resale cannot precede previous return'; end if;
 insert into public.sales(workspace_id,channel,sold_on,payout_on,reference,notes) values(p_workspace,p_data->>'channel',(p_data->>'sold_on')::date,(p_data->>'payout_on')::date,coalesce(p_data->>'reference',''),coalesce(p_data->>'notes','')) returning id into sale;
 insert into public.sale_lines(workspace_id,sale_id,item_id,gross_pence,cost_pence,shipping_pence,fees_pence,packaging_pence,other_pence)
 values(p_workspace,sale,item.id,(p_data->>'gross_pence')::bigint,item.cost_pence,(p_data->>'shipping_pence')::bigint,(p_data->>'fees_pence')::bigint,(p_data->>'packaging_pence')::bigint,(p_data->>'other_pence')::bigint);
 insert into public.active_sales values(p_workspace,item.id,sale);
 update public.inventory_items set status='sold' where id=item.id; return sale;
end $$;

create function public.reverse_sale(p_workspace uuid,p_sale uuid,p_date date,p_kind text) returns void language plpgsql security definer set search_path='' as $$
declare s public.sales; begin
 perform private.require_member(p_workspace);
 select * into s from public.sales where workspace_id=p_workspace and id=p_sale for update;
 if not found or s.state<>'completed' then raise exception 'Sale unavailable or already reversed'; end if;
 if p_kind not in ('refunded','cancelled') or p_kind is null then raise exception 'Invalid reversal'; end if;
 if p_kind='refunded' and s.payout_on is null then raise exception 'Record payout before refunding'; end if;
 if p_kind='cancelled' and s.payout_on is not null then raise exception 'Paid sales require a full refund'; end if;
 if p_kind='cancelled' and exists(select 1 from public.sale_lines where sale_id=p_sale and fees_pence>0) then raise exception 'Unpaid cancellations with marketplace fees require a fee-adjustment workflow, which is not available in this beta'; end if;
 update public.sales set state=p_kind,reversed_on=p_date where id=p_sale;
 update public.inventory_items set status='returned' where workspace_id=p_workspace and id in(select item_id from public.sale_lines where sale_id=p_sale);
 delete from public.active_sales where sale_id=p_sale;
end $$;
create function public.record_payout(p_workspace uuid,p_sale uuid,p_date date) returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.require_member(p_workspace);
 update public.sales set payout_on=p_date where workspace_id=p_workspace and id=p_sale and state='completed' and payout_on is null;
 if not found then raise exception 'Sale unavailable or payout already recorded'; end if;
end $$;
create function public.record_expense(p_workspace uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid; begin
 perform private.require_member(p_workspace);
 insert into public.expenses(workspace_id,title,spent_on,amount_pence,notes) values(p_workspace,p_data->>'title',(p_data->>'spent_on')::date,(p_data->>'amount_pence')::bigint,coalesce(p_data->>'notes','')) returning id into e; return e;
end $$;
-- Postgres grants EXECUTE to PUBLIC by default; explicitly narrow all RPCs.
revoke execute on function public.create_workspace(text),public.invite_member(uuid,text),public.accept_invitation(uuid),public.create_purchase(uuid,jsonb),public.edit_item(uuid,jsonb),public.allocate_lot(uuid,uuid,jsonb),public.record_sale(uuid,jsonb),public.reverse_sale(uuid,uuid,date,text),public.record_payout(uuid,uuid,date),public.record_expense(uuid,jsonb) from public,anon;
grant execute on function public.create_workspace(text),public.invite_member(uuid,text),public.accept_invitation(uuid),public.create_purchase(uuid,jsonb),public.edit_item(uuid,jsonb),public.allocate_lot(uuid,uuid,jsonb),public.record_sale(uuid,jsonb),public.reverse_sale(uuid,uuid,date,text),public.record_payout(uuid,uuid,date),public.record_expense(uuid,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('tracker-private','tracker-private',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy tracker_file_read on storage.objects for select to authenticated using(bucket_id='tracker-private' and exists(select 1 from public.workspace_members where workspace_id::text=(storage.foldername(name))[1] and user_id=auth.uid()));
create policy tracker_file_insert on storage.objects for insert to authenticated with check(bucket_id='tracker-private' and exists(select 1 from public.workspace_members where workspace_id::text=(storage.foldername(name))[1] and user_id=auth.uid()));
-- No overwrite/delete policies: attachments and receipts are retained.
