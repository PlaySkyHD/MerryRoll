import type { BoardField, FieldKind } from '../types/views'

/**
 * Fixed field layout from docs/game-design.md ("Brett: 24 Felder").
 * The server sends the authoritative layout in `BoardView.fields`; this copy is
 * used for mocks and as a fallback if a view arrives without fields.
 */
export const BOARD_LAYOUT: readonly FieldKind[] = [
  'Star', 'Question', 'Star', 'Action', 'Elf', 'Star',
  'Question', 'Snow', 'Star', 'Action', 'Question', 'Elf',
  'Star', 'Question', 'Action', 'Star', 'Elf', 'Question',
  'Star', 'Snow', 'Action', 'Star', 'Question', 'Elf',
]

export const BOARD_SIZE = BOARD_LAYOUT.length

export function defaultFields(): BoardField[] {
  return BOARD_LAYOUT.map((kind, index) => ({ index, kind }))
}

/** Presentation metadata per field kind (German labels, palette colors). */
export const FIELD_META: Record<FieldKind, { label: string; color: string }> = {
  Star: { label: 'Stern', color: '#e0a526' },
  Question: { label: 'Frage', color: '#7b3fa8' },
  Action: { label: 'Aktion', color: '#b0283a' },
  Elf: { label: 'Wichtel', color: '#2f8a3c' },
  Snow: { label: 'Schnee', color: '#2f6fb5' },
}
