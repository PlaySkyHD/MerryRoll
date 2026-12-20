/**
 * Paper votes for „Wer würde eher …?“ entered at the iPad (vote totals per person, manually
 * chosen winners). The input panel is unmounted during the reveal, so „Zurück zur Eingabe“
 * would otherwise lose what the host typed. Kept per session + task for the lifetime of the page.
 */
export interface PaperDraft {
  /** The host switched to paper mode (totals editor / totals shown next to the winners). */
  open: boolean
  totals: Record<number, number>
  winners: number[]
}

const drafts = new Map<string, PaperDraft>()

export const paperKey = (sessionId: string, taskId: string) => `${sessionId}:${taskId}`

/** Stored draft (copy) or an empty one. */
export function loadPaperDraft(key: string): PaperDraft {
  const d = drafts.get(key)
  return d ? { open: d.open, totals: { ...d.totals }, winners: [...d.winners] } : { open: false, totals: {}, winners: [] }
}

export function savePaperDraft(key: string, d: PaperDraft): void {
  drafts.set(key, { open: d.open, totals: { ...d.totals }, winners: [...d.winners] })
}

export function clearPaperDrafts(): void {
  drafts.clear()
}
