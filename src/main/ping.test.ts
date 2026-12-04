import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Account } from './account'
import { sendPing } from './ping'

describe('start record', () => {
  it('sends the id, app, version and kind of OS, nothing else', async () => {
    let url = ''
    let body: unknown
    await sendPing({ deviceId: 'id', appVersion: '1.2.3', platform: 'darwin' }, (async (u: string, init: RequestInit) => {
      url = u
      body = JSON.parse(init.body as string)
      return new Response('{}')
    }) as typeof fetch)
    expect(url).toMatch(/\/functions\/v1\/app-ping$/)
    expect(body).toEqual({ device_id: 'id', app: 'editor', app_version: '1.2.3', os: 'mac' })
  })

  it('ignores a failure', async () => {
    await expect(sendPing({ deviceId: 'id', appVersion: '1', platform: 'win32' }, (async () => { throw new Error('offline') }) as typeof fetch)).resolves.toBeUndefined()
  })

  it('keeps the same device id across starts, without signing in', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vr-ping-'))
    const open = () => new Account({ dir, appVersion: '1', enabled: true, publicKey: '' })
    const id = open().deviceId()
    expect(open().deviceId()).toBe(id)
  })
})
