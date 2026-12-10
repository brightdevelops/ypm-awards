// Migration 010: only the inventor key receives the voter list.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb, call, sql, login, LEADER_KEY, INVENTOR_KEY } from './helpers.mjs'

const file = (p) => readFileSync(new URL(`../../migrations/${p}`, import.meta.url), 'utf8')
const IP_SQL = file('009_voter_ip.sql')
const IP_DOWN_SQL = file('009_voter_ip.down.sql')
const LOCK_SQL = file('010_inventor_voter_list.sql')
const LOCK_DOWN_SQL = file('010_inventor_voter_list.down.sql')

const dashboard = async (db, key) => call(db, 'admin_dashboard', { p_session: await login(db, key) })
const snapshot = (db) => sql(db, `
  select (select json_agg(b order by b.id) from ballots b) ballots,
         (select json_agg(v order by v.id) from votes v) votes,
         (select json_agg(c order by c.id) from voting_codes c) codes`)

for (const [label, setup] of [
  ['001 + 002', async () => freshDb({ migrate: '002' })],
  ['with 009', async () => { const db = await freshDb({ migrate: '002' }); await db.exec(IP_SQL); return db }],
  ['with voter accounts (development)', async () => freshDb({ migrate: true })],
]) {
  describe(`010 (${label})`, () => {
    it('keeps all data, can be run twice, and sends the voter list to the inventor key only', async () => {
      const db = await setup()
      await call(db, 'begin_ballot', { p_name: 'Ada One', p_phone: '08031110001' }, { ip: '198.51.100.20' })
      const before = await snapshot(db)
      const full = await dashboard(db, INVENTOR_KEY)
      assert.ok(full.voters.length >= 3)

      await db.exec(LOCK_SQL)
      await db.exec(LOCK_SQL)
      assert.deepEqual(await snapshot(db), before)

      const inv = await dashboard(db, INVENTOR_KEY)
      assert.equal(inv.voter_list, true)
      assert.deepEqual(inv.voters, full.voters)

      const lead = await dashboard(db, LEADER_KEY)
      assert.equal(lead.voter_list, false)
      assert.equal('voters' in lead, false)
      assert.doesNotMatch(JSON.stringify(lead), /08031110001|Ada One/)
      // Everything else is unchanged.
      const { voters, voter_list, key_label, ...rest } = inv
      const { voter_list: _v, key_label: _k, ...leadRest } = lead
      assert.deepEqual(leadRest, rest)

      // The older key-based entry point is covered too.
      const oldLead = await call(db, 'get_tally', { p_key: LEADER_KEY })
      assert.equal('voters' in oldLead, false)
      assert.ok((await call(db, 'get_tally', { p_key: INVENTOR_KEY })).voters.length >= 3)

      // Not callable from the browser.
      await assert.rejects(call(db, 'dashboard_json', { p_label: 'inventor' }))
      await assert.rejects(call(db, 'dashboard_json_all', { p_label: 'leader' }))
    })

    it('undo restores the list for every key, and can be run twice', async () => {
      const db = await setup()
      await db.exec(LOCK_SQL)
      await db.exec(LOCK_DOWN_SQL)
      await db.exec(LOCK_DOWN_SQL)
      const lead = await dashboard(db, LEADER_KEY)
      assert.ok(Array.isArray(lead.voters))
      assert.equal('voter_list' in lead, false)
      await db.exec(LOCK_SQL)
      assert.equal('voters' in (await dashboard(db, LEADER_KEY)), false)
    })
  })
}

describe('010 with 009', () => {
  it('keeps IP data in the inventor list', async () => {
    const db = await freshDb({ migrate: '002' })
    await db.exec(IP_SQL)
    await db.exec(LOCK_SQL)
    await call(db, 'begin_ballot', { p_name: 'Ada One', p_phone: '08031110001' }, { ip: '198.51.100.20' })
    const v = (await dashboard(db, INVENTOR_KEY)).voters.find((x) => x.voter_name === 'Ada One')
    assert.equal(v.voter_ip, '198.51.100.20')
  })

  it('009 and its undo refuse while 010 is installed, and leave the lock in place', async () => {
    const db = await freshDb({ migrate: '002' })
    await db.exec(IP_SQL)
    await db.exec(LOCK_SQL)
    await assert.rejects(db.exec(IP_SQL), /Migration 010 is installed/)
    await db.exec('rollback')
    await assert.rejects(db.exec(IP_DOWN_SQL), /Migration 010 is installed/)
    await db.exec('rollback')
    assert.equal('voters' in (await dashboard(db, LEADER_KEY)), false)
    // The documented order works: undo 010, undo 009, then 010 again.
    await db.exec(LOCK_DOWN_SQL)
    await db.exec(IP_DOWN_SQL)
    await db.exec(LOCK_SQL)
    assert.equal('voters' in (await dashboard(db, LEADER_KEY)), false)
  })

  it('refuses a database without 001', async () => {
    await assert.rejects((await freshDb({ migrate: false })).exec(LOCK_SQL), /Migration 001 is not installed/)
  })
})
