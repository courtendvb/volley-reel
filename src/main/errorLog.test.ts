import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ErrorLog, scrub } from './errorLog'

describe('scrub', () => {
  it('keeps where in the code, without the folder the app is in', () => {
    const s = scrub('TypeError: Cannot read properties of undefined (reading \'id\')\n    at open (file:///C:/Users/Taro%20Y/AppData/Local/Programs/volley-reel/resources/app.asar/out/main/index.js:10:5)\n    at C:\\Users\\Taro Y\\code\\app\\out\\main\\x.js:3:1')
    expect(s).toContain("(reading 'id')")
    expect(s).toContain('(app.asar/out/main/index.js:10:5)')
    expect(s).toContain('at out/main/x.js:3:1')
    expect(s).not.toMatch(/Taro|Users/)
  })
  it.each([
    ["ENOENT: no such file or directory, open 'C:\\video\\2026 HTH vs SAK\\試合 1.mp4'", /HTH|SAK|試合|video/],
    ['ENOENT: open D:\\My Matches\\HTH SAK.dvw', /HTH|SAK|Matches/],
    ["EPERM, rename '\\\\nas\\team\\HTH.json'", /nas|team|HTH/],
    ["ENOENT, open '/Users/taro/Movies/HTH SAK.mov'", /taro|HTH|SAK/],
    ['cannot read /Volumes/Team Drive/HTH.dvw', /Volumes|Team|HTH/],
    ['HTH-SAK.dvw could not be read', /HTH|SAK/],
    ['sign-in of someone.else+a@example.co.jp failed', /someone|example/],
    ['Unexpected token \'x\', "{"name":"Yamada"" is not valid JSON', /Yamada/],
    ['「山田」が見つかりません', /山田/],
  ])('hides what is the user\'s: %s', (text, secret) => { expect(scrub(text)).not.toMatch(secret) })
})

describe('ErrorLog', () => {
  let dir = '', file = ''
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'vr-errlog-')); file = join(dir, 'logs', 'error.log') })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const text = () => readFileSync(file, 'utf8')

  it('tells a run that never ended from one that did', () => {
    const a = new ErrorLog(file); a.start('1.0.0'); a.end()
    new ErrorLog(file).start('1.0.0')
    expect(text()).not.toContain('did not end')
    new ErrorLog(file).start('1.0.0')
    expect(text().match(/did not end/g)).toHaveLength(1)
  })
  it('is not fooled by an error whose text looks like a mark', () => {
    const a = new ErrorLog(file); a.start('1'); a.write('page', 'x\n2026 [start] y'); a.end()
    new ErrorLog(file).start('1')
    expect(text()).not.toContain('did not end')
  })
  it('writes a repeated error once and stops after many', () => {
    const a = new ErrorLog(file)
    for (let i = 0; i < 5; i++) a.write('page', new Error('same').message)
    expect(text().match(/same/g)).toHaveLength(1)
    for (let i = 0; i < 1000; i++) a.write('page', `n${i}`)
    expect(text().split('\n').length).toBeLessThan(320)
  })
  it('writes every time the screen stops', () => {
    const a = new ErrorLog(file)
    a.write('screen gone', 'crashed 1'); a.write('screen gone', 'crashed 1')
    expect(text().match(/screen gone/g)).toHaveLength(2)
  })
  it('sets a full log aside instead of growing', () => {
    const a = new ErrorLog(file); a.touch()
    writeFileSync(file, 'x'.repeat(600 * 1024))
    a.write('page', 'next')
    expect(text()).toContain('next')
    expect(text().length).toBeLessThan(200)
    expect(existsSync(`${file}.old`)).toBe(true)
  })
  it('never throws when it cannot write', () => {
    writeFileSync(join(dir, 'logs'), 'a file where the folder should be')
    const a = new ErrorLog(file)
    expect(() => { a.start('1'); a.write('main', new Error('x')); a.touch(); a.end() }).not.toThrow()
  })
})
