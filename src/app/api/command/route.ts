import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { commandSchema } from '@/lib/validation';
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin)
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  try {
    const parsed = commandSchema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(' ') },
        { status: 400 },
      );
    const db = await serverClient();
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser();
    if (authError || !user)
      return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
    const { action, workspace_id: workspace, payload } = parsed.data;
    let result;
    switch (action) {
      case 'purchase':
        result = await db.rpc('create_purchase', { p_workspace: workspace, p_data: payload });
        break;
      case 'item':
        result = await db.rpc('edit_item', { p_workspace: workspace, p_data: payload });
        break;
      case 'purchase_price':
        result = await db.rpc('correct_purchase_price', {
          p_workspace: workspace,
          p_item: payload.item_id,
          p_purchase_pence: payload.purchase_pence,
        });
        break;
      case 'void_purchase':
        result = await db.rpc('void_purchase', {
          p_workspace: workspace,
          p_lot: payload.lot_id,
          p_reason: payload.reason,
        });
        break;
      case 'archive':
        result = await db.rpc('archive_item', {
          p_workspace: workspace,
          p_item: payload.item_id,
          p_reason: payload.reason,
        });
        break;
      case 'sale':
        result = await db.rpc('record_sale', { p_workspace: workspace, p_data: payload });
        break;
      case 'sale_price':
        result = await db.rpc('correct_sale_price', {
          p_workspace: workspace,
          p_sale: payload.sale_id,
          p_expected_gross_pence: payload.expected_gross_pence,
          p_gross_pence: payload.gross_pence,
        });
        break;
      case 'expense':
        result = await db.rpc('record_expense', { p_workspace: workspace, p_data: payload });
        break;
      case 'allocate':
        result = await db.rpc('allocate_lot', {
          p_workspace: workspace,
          p_lot: payload.lot_id,
          p_allocations: payload.allocations,
        });
        break;
      case 'reverse':
        result = await db.rpc('reverse_sale', {
          p_workspace: workspace,
          p_sale: payload.sale_id,
          p_date: payload.date,
          p_kind: payload.kind,
        });
        break;
      case 'payout':
        result = await db.rpc('record_payout', {
          p_workspace: workspace,
          p_sale: payload.sale_id,
          p_date: payload.date,
        });
        break;
      case 'invite':
        result = await db.rpc('invite_member', { p_workspace: workspace, p_email: payload.email });
        break;
    }
    if (result.error) return NextResponse.json({ error: result.error.message }, { status: 400 });
    return NextResponse.json(
      { ok: true, id: result.data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not save. Check your connection and try again.' },
      { status: 500 },
    );
  }
}
