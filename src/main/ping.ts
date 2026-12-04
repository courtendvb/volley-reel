// The start record (syncscout's app-ping): which installations are in use and on which version, signed
// in or not. It carries a random id, the app, its version and the kind of OS, nothing else. Sent by an
// installed copy at start and every few hours while it runs, unless turned off in 設定. A failure
// (offline, server down) is ignored: the next one will do.
//
// No Electron imports, so the tests can drive it.
import { EDITOR_APP } from '../shared/account'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './account'

export const PING_EVERY_MS = 3 * 3600 * 1000

export const osKind = (platform: string): 'windows' | 'mac' | 'other' =>
  platform === 'win32' ? 'windows' : platform === 'darwin' ? 'mac' : 'other'

export async function sendPing(p: { deviceId: string; appVersion: string; platform: string }, send: typeof fetch = fetch): Promise<void> {
  try {
    await send(`${SUPABASE_URL}/functions/v1/app-ping`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ device_id: p.deviceId, app: EDITOR_APP, app_version: p.appVersion, os: osKind(p.platform) }),
      signal: AbortSignal.timeout(10_000),
    })
  } catch { /* offline */ }
}
