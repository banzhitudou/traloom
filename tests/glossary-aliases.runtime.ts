import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeDatabase, initSchema, openDatabase } from '../src/main/db'
import { registerGlossaryHandlers } from '../src/main/ipc/glossary'
import { ipcMain } from '../src/main/ipc/secure-ipc'
import { filterTermsForSegment } from '../src/main/services/glossary-service'

async function main() {
  const root = mkdtempSync(join(tmpdir(), 'traloom-glossary-aliases-'))
  const originalHandle = ipcMain.handle
  try {
    const file = join(root, 'test.twproj')
    writeFileSync(file, '')
    const db = openDatabase(file, { create: true })
    db.exec(readFileSync('src/main/db/schema.sql', 'utf8').replace(",\n  aliases   TEXT NOT NULL DEFAULT ''", ''))
    db.exec(`INSERT INTO glossary (id,en,zh) VALUES (1,'edam','埃丹奶酪');
      INSERT INTO paragraph (id,page_idx,type,en_text,zh_text,status,sort_order)
        VALUES (1,0,'paragraph','edam','埃丹奶酪','done',1),
               (2,0,'paragraph','eidam','伊丹奶酪','doing',2);`)
    initSchema()
    initSchema()
    const before = db.prepare('SELECT * FROM paragraph ORDER BY id').all()
    const handlers = new Map<string, (...args: any[]) => any>()
    ipcMain.handle = (channel, listener) => { handlers.set(channel, (...args) => listener({} as never, ...args)) }
    registerGlossaryHandlers()
    const call = (name: string, ...args: any[]) => handlers.get(`glossary:${name}`)!(...args)
    assert.equal((await call('list'))[0].aliases, '')
    const updated = await call('update', { id: 1, input: { en: 'edam', zh: '埃丹奶酪', category: '奶酪', note: '', aliases: ' eidam\nEIDAM \n edam' } })
    assert.equal(updated.ok, true, updated.error)
    assert.equal(updated.entry.aliases, 'eidam')
    assert.equal(updated.impactCount, 1)
    assert.equal((await call('search', 'EIDAM'))[0].id, 1)
    assert.equal((await call('list', { query: 'eidam' }))[0].id, 1)
    assert.equal((await call('audit')).termOccurrences[1], 2)
    assert.equal((await call('impacts', updated.changeId))[0].aliases, 'eidam')
    assert.equal(filterTermsForSegment('eidam')[0].zh, '埃丹奶酪')
    assert.deepEqual(db.prepare('SELECT * FROM paragraph ORDER BY id').all(), before)
    console.log('Glossary aliases: legacy schema migration, search, impact, audit and unchanged paragraphs verified.')
  } finally {
    ipcMain.handle = originalHandle
    closeDatabase()
    rmSync(root, { recursive: true, force: true })
  }
}
void main().catch(error => { console.error(error); process.exitCode = 1 })
