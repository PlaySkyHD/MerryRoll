import { beforeEach, describe, expect, it } from 'vitest'
import { clearPaperDrafts, loadPaperDraft, paperKey, savePaperDraft } from './paperVotes'

describe('paper vote drafts (would rather on paper)', () => {
  beforeEach(clearPaperDrafts)

  it('starts empty', () => {
    expect(loadPaperDraft(paperKey('s', 'mg2'))).toEqual({ open: false, totals: {}, winners: [] })
  })

  it('keeps totals and winners across an unmount (reveal → „Zurück zur Eingabe“)', () => {
    const key = paperKey('s', 'mg5')
    savePaperDraft(key, { open: true, totals: { 3: 3, 0: 2 }, winners: [1, 4] })
    expect(loadPaperDraft(key)).toEqual({ open: true, totals: { 3: 3, 0: 2 }, winners: [1, 4] })
  })

  it('is separate per session and task, and returns copies', () => {
    savePaperDraft(paperKey('s', 'mg5'), { open: true, totals: { 1: 1 }, winners: [2] })
    expect(loadPaperDraft(paperKey('s', 'mg8')).winners).toEqual([])
    expect(loadPaperDraft(paperKey('other', 'mg5')).winners).toEqual([])
    const copy = loadPaperDraft(paperKey('s', 'mg5'))
    copy.winners.push(3)
    copy.totals[1] = 9
    expect(loadPaperDraft(paperKey('s', 'mg5'))).toEqual({ open: true, totals: { 1: 1 }, winners: [2] })
  })
})
