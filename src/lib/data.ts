import { browserClient } from './supabase/client';
import type { Snapshot, Workspace } from './types';
export async function loadWorkspaces(): Promise<Workspace[]> {
  const db = browserClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) throw new Error('Sign in to continue.');
  const { data, error: readError } = await db
    .from('workspace_members')
    .select('workspace_id,role,workspaces(id,name)')
    .eq('user_id', user.id);
  if (readError) throw new Error(readError.message);
  return (data ?? []).map((row) => {
    const w = row.workspaces as unknown as { id: string; name: string };
    return { ...w, role: row.role as 'owner' | 'member' };
  });
}
export async function loadSnapshot(workspace: Workspace): Promise<Snapshot> {
  const db = browserClient();
  // Pagination prevents Supabase's default 1,000-row cap from silently truncating accounts.
  async function all(table: string) {
    const rows: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db
        .from(table)
        .select('*')
        .eq('workspace_id', workspace.id)
        .order(table === 'workspace_members' ? 'user_id' : 'id')
        .range(offset, offset + 999);
      if (error) throw new Error(error.message);
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }
  const [lots, items, sales, lines, expenses, members] = await Promise.all(
    [
      'purchase_lots',
      'inventory_items',
      'sales',
      'sale_lines',
      'expenses',
      'workspace_members',
    ].map(all),
  );
  return { workspace, lots, items, sales, lines, expenses, members } as Snapshot;
}
export async function sendCommand(action: string, workspace_id: string, payload: unknown) {
  const response = await fetch('/api/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, workspace_id, payload }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
export async function upload(workspace: string, file: File) {
  if (
    file.size > 10 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)
  )
    throw new Error('Choose a JPG, PNG, WebP or PDF up to 10 MB.');
  const ext = (
    {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'application/pdf': 'pdf',
    } as Record<string, string>
  )[file.type];
  const path = `${workspace}/${crypto.randomUUID()}.${ext}`;
  const { error } = await browserClient()
    .storage.from('tracker-private')
    .upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}
