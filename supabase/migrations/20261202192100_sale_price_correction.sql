-- Financial tables remain read-only to callers. Expose a checked command through the Data API.
begin;

create function private.correct_sale_price(
  p_workspace uuid,
  p_sale uuid,
  p_expected_gross_pence numeric,
  p_gross_pence numeric
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text;
  v_payout_on date;
  v_line public.sale_lines;
begin
  perform private.require_member(p_workspace);
  if p_gross_pence is null or p_gross_pence not between 0 and 100000000
     or p_gross_pence <> trunc(p_gross_pence)
     or p_expected_gross_pence is null or p_expected_gross_pence not between 0 and 100000000
     or p_expected_gross_pence <> trunc(p_expected_gross_pence) then
    raise exception 'Enter a valid selling price in whole pennies.';
  end if;

  -- Payout and reversal also lock this parent row. Check eligibility after acquiring the lock.
  select state, payout_on into v_state, v_payout_on
  from public.sales
  where workspace_id = p_workspace and id = p_sale
  for update;
  if not found or v_state <> 'completed' or v_payout_on is not null then
    raise exception 'Only completed sales awaiting payout can be edited.';
  end if;

  begin
    select * into strict v_line
    from public.sale_lines
    where workspace_id = p_workspace and sale_id = p_sale;
  exception when no_data_found or too_many_rows then
    raise exception 'Sale price editing requires a single item.';
  end;

  if p_expected_gross_pence <> v_line.gross_pence then
    raise exception 'This sale price has changed. Refresh the sales list and try again.';
  end if;
  if p_gross_pence < v_line.fees_pence then
    raise exception 'The selling price cannot be lower than the marketplace fees.';
  end if;

  -- The existing audit trigger stores both versions and the actor in this transaction.
  update public.sale_lines
  set gross_pence = p_gross_pence::bigint
  where workspace_id = p_workspace and id = v_line.id and gross_pence <> p_gross_pence;
end;
$$;

create function public.correct_sale_price(
  p_workspace uuid,
  p_sale uuid,
  p_expected_gross_pence numeric,
  p_gross_pence numeric
) returns void
language sql
security invoker
set search_path = ''
as $$
  select private.correct_sale_price(p_workspace, p_sale, p_expected_gross_pence, p_gross_pence);
$$;

revoke execute on function private.correct_sale_price(uuid, uuid, numeric, numeric) from public, anon;
revoke execute on function public.correct_sale_price(uuid, uuid, numeric, numeric) from public, anon;
grant execute on function private.correct_sale_price(uuid, uuid, numeric, numeric) to authenticated;
grant execute on function public.correct_sale_price(uuid, uuid, numeric, numeric) to authenticated;

commit;
