// The voter list on the Results tab shows on /inventor only.
import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { installDom, startVite, mount, waitFor, sleep } from './dom-setup.mjs'

const data = {
  tally: [],
  voters: [{ voter_name: 'Test Voter', voter_phone: '08155500001', completed_at: '2026-11-27T10:00:00Z' }],
}

let vite, win, ResultsTab
before(async () => {
  win = installDom('http://localhost:5173/admin')
  vite = await startVite()
  ResultsTab = (await vite.ssrLoadModule('/src/components/admin/ResultsTab.jsx')).default
})
after(async () => {
  await vite?.close()
  await win?.happyDOM.close()
})

const hasList = () => document.body.textContent.includes('Show voter list')

describe('Results tab voter list', () => {
  it('is hidden by default (the /admin page)', async () => {
    const m = mount(ResultsTab, { data })
    await sleep(50)
    assert.equal(hasList(), false)
    m.unmount?.()
  })

  it('shows when the page passes showVoterList (the /inventor page)', async () => {
    document.body.innerHTML = ''
    const m = mount(ResultsTab, { data, showVoterList: true })
    await waitFor(hasList, 'voter list button')
    assert.ok(document.body.textContent.includes('Show voter list (1)'))
    m.unmount?.()
  })

  it('explains when the server withheld the list (not the inventor key)', async () => {
    document.body.innerHTML = ''
    const m = mount(ResultsTab, { data: { tally: [], voter_list: false }, showVoterList: true })
    await waitFor(() => document.body.textContent.includes('inventor key'), 'inventor-key note')
    assert.equal(hasList(), false)
    m.unmount?.()
  })
})
