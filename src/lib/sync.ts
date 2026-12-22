import { useServerStore } from '@/stores/serverStore';
import { exportData, importData } from '@/lib/backup';

/**
 * Optional server backup/sync. The app is local-first; this only does anything
 * when the user points it at their own Hale Hub add-on (serverStore.serverUrl).
 *
 * The model is **snapshot sync** (reusing the tested backup.ts):
 *   - `syncNow()` is **upload-only** — it `exportData()`s the local DB (a pure read)
 *     and POSTs it to the hub. It NEVER writes the phone DB, so it can't wipe progress.
 *   - `restoreFromServer()` is the only write-back path (explicit, confirmation-gated
 *     in Settings); it pulls the hub's snapshot and `importData()`s it.
 * See the `hale-mcp-addon` repo for the hub side.
 */

export interface SyncResult {
  ok: boolean;
  message: string;
}

const normalize = (url: string) => url.trim().replace(/\/+$/, '');

const authHeaders = (token: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

/** Ping the server's health endpoint to validate URL + reachability. */
export async function testServerConnection(url: string): Promise<SyncResult> {
  if (!url.trim()) return { ok: false, message: 'Type the server’s address first.' };
  try {
    const res = await fetch(`${normalize(url)}/health`, { method: 'GET' });
    if (res.ok) return { ok: true, message: 'Your server is reachable.' };
    return { ok: false, message: `The server answered with error ${res.status}.` };
  } catch (e: any) {
    return { ok: false, message: e?.message ? `The server didn’t answer. ${e.message}` : 'The server didn’t answer.' };
  }
}

/**
 * Push the full on-device snapshot to the hub. UPLOAD ONLY — reads the local DB via
 * `exportData()` and POSTs it; nothing here writes the phone's database.
 */
export async function syncNow(): Promise<SyncResult> {
  const { serverUrl, accessToken, setSynced } = useServerStore.getState();
  if (!serverUrl) return { ok: false, message: 'No server is set up.' };
  try {
    const json = exportData(); // pure read of the local DB
    const res = await fetch(`${normalize(serverUrl)}/sync/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
      body: json,
    });
    if (!res.ok) {
      return {
        ok: false,
        message: res.status === 401 ? 'It didn’t accept the access token.' : `The server answered with error ${res.status}.`,
      };
    }
    setSynced(new Date().toISOString());
    return { ok: true, message: 'Your data is on the server.' };
  } catch (e: any) {
    return { ok: false, message: e?.message ? `The backup didn’t go through. ${e.message}` : 'The backup didn’t go through.' };
  }
}

/**
 * Pull the hub's latest snapshot and apply it to this device. This is the ONLY path
 * that writes the local DB, so it's reserved for an explicit, confirmed Settings action.
 * `merge` adds missing records (safe); `replace` overwrites everything (destructive).
 */
export async function restoreFromServer(mode: 'replace' | 'merge'): Promise<SyncResult> {
  const { serverUrl, accessToken } = useServerStore.getState();
  if (!serverUrl) return { ok: false, message: 'No server is set up.' };
  try {
    const res = await fetch(`${normalize(serverUrl)}/sync/snapshot`, { headers: authHeaders(accessToken) });
    if (res.status === 404) return { ok: false, message: 'There’s no backup on the server yet. Back up from this phone first.' };
    if (!res.ok) {
      return {
        ok: false,
        message: res.status === 401 ? 'It didn’t accept the access token.' : `The server answered with error ${res.status}.`,
      };
    }
    const json = await res.json();
    importData(json, mode);
    return { ok: true, message: mode === 'replace' ? 'Your backup is back.' : 'Everything from the backup was added.' };
  } catch (e: any) {
    return { ok: false, message: e?.message ? `The restore didn’t go through. ${e.message}` : 'The restore didn’t go through.' };
  }
}
