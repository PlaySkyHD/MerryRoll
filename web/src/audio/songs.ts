/**
 * Background carols as note data. All melodies are traditional and long in the
 * public domain; the arrangements (arrange.ts) are our own. No recordings.
 *
 * Melody: `note:beats`, `-` = rest, bars separated by `|`; `pickup` leads in.
 * Chords: one entry per bar, `C` for the whole bar or `C:2 G7:1` by beats.
 */
export type SongId = 'silent' | 'tannenbaum' | 'kinderlein' | 'morgen' | 'greensleeves' | 'jingle' | 'deck' | 'wish' | 'joy'

export interface Song {
  id: SongId
  title: string
  /** Quarter notes per minute. */
  bpm: number
  beatsPerBar: 3 | 4
  pickup: string
  melody: string
  chords: string
}

export const SONGS: Readonly<Record<SongId, Song>> = {
  silent: {
    id: 'silent',
    title: 'Stille Nacht',
    bpm: 88,
    beatsPerBar: 3,
    pickup: '',
    melody: `G4:1.5 A4:.5 G4:1 | E4:3 | G4:1.5 A4:.5 G4:1 | E4:3 | D5:2 D5:1 | B4:3 | C5:2 C5:1 | G4:3 |
      A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 | A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 |
      D5:2 D5:1 | F5:1.5 D5:.5 B4:1 | C5:3 | E5:3 | C5:1 G4:1 E4:1 | G4:1.5 F4:.5 D4:1 | C4:3 | C4:2 -:1`,
    chords: 'C | C | C | C | G7 | G7 | C | C | F | F | C | C | F | F | C | C | G7 | G7 | C | C | C | G7 | C | C',
  },
  tannenbaum: {
    id: 'tannenbaum',
    title: 'O Tannenbaum',
    bpm: 98,
    beatsPerBar: 3,
    pickup: 'C4:1',
    melody: `F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4:1 E4:1 | G4:1 F4:1 C4:1 |
      F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4:1 E4:1 | G4:1 F4:1 -:.5 C5:.5 |
      C5:.75 A4:.25 D5:1.5 C5:.5 | C5:.75 Bb4:.25 Bb4:1.5 Bb4:.5 | Bb4:.75 G4:.25 C5:1.5 Bb4:.5 | Bb4:.75 A4:.25 A4:1 C4:1 |
      F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4:1 E4:1 | G4:1 F4:1 -:1`,
    chords: 'F | F | C7 | C7:1 F:2 | F | F | C7 | C7:1 F:2 | F:1 Bb:2 | Gm | C7 | F | F | F | C7 | C7:1 F:2',
  },
  kinderlein: {
    id: 'kinderlein',
    title: 'Ihr Kinderlein kommet',
    bpm: 128,
    beatsPerBar: 3,
    pickup: 'G4:1',
    melody: `G4:1 E4:1 G4:1 | G4:1 E4:1 G4:1 | F4:1 D4:1 F4:1 | E4:2 G4:1 | G4:1 E4:1 G4:1 | G4:1 E4:1 G4:1 | F4:1 D4:1 F4:1 | E4:2 E4:1 |
      D4:1 D4:1 D4:1 | F4:1 F4:1 F4:1 | E4:1 E4:1 E4:1 | A4:2 A4:1 | G4:1 G4:1 G4:1 | C5:1 G4:1 E4:1 | G4:1 F4:1 D4:1 | C4:2 -:1`,
    chords: 'C | C | G7 | C | C | C | G7 | C | G7 | G7 | C | F | C | C | G7 | C',
  },
  morgen: {
    id: 'morgen',
    title: 'Morgen kommt der Weihnachtsmann',
    bpm: 112,
    beatsPerBar: 4,
    pickup: '',
    melody: `C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2 |
      G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 | G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 |
      C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2`,
    chords: 'C | F:2 C:2 | G7:2 C:2 | G7:2 C:2 | C:2 G7:2 | C:2 G7:2 | C:2 G7:2 | C:2 G7:2 | C | F:2 C:2 | G7:2 C:2 | G7:2 C:2',
  },
  greensleeves: {
    id: 'greensleeves',
    title: 'Greensleeves',
    bpm: 112,
    beatsPerBar: 3,
    pickup: 'A4:1',
    melody: `C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:2 A4:1 |
      C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3 | A4:3 |
      G5:3 | G5:1.5 F#5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:3 |
      G5:3 | G5:1.5 F#5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3 | A4:2 -:1`,
    chords: `Am | Am | G | G | Am | Am | E | E | Am | Am | G | G | Am | E | Am | Am |
      C | C | G | G | Am | Am | E | E | C | C | G | G | Am | E | Am | Am`,
  },
  jingle: {
    id: 'jingle',
    title: 'Jingle Bells',
    bpm: 184,
    beatsPerBar: 4,
    pickup: '',
    melody: `C4:1 A4:1 G4:1 F4:1 | C4:3 C4:.5 C4:.5 | C4:1 A4:1 G4:1 F4:1 | D4:4 | D4:1 Bb4:1 A4:1 G4:1 | E4:4 | C5:1 C5:1 Bb4:1 G4:1 | A4:4 |
      C4:1 A4:1 G4:1 F4:1 | C4:4 | C4:1 A4:1 G4:1 F4:1 | D4:3 D4:1 | D4:1 Bb4:1 A4:1 G4:1 | C5:1 C5:1 C5:1 C5:1 | D5:1 C5:1 Bb4:1 G4:1 | F4:2 C5:2 |
      A4:1 A4:1 A4:2 | A4:1 A4:1 A4:2 | A4:1 C5:1 F4:1.5 G4:.5 | A4:4 | Bb4:1 Bb4:1 Bb4:1.5 Bb4:.5 | Bb4:1 A4:1 A4:1 A4:.5 A4:.5 | A4:1 G4:1 G4:1 A4:1 | G4:2 C5:2 |
      A4:1 A4:1 A4:2 | A4:1 A4:1 A4:2 | A4:1 C5:1 F4:1.5 G4:.5 | A4:4 | Bb4:1 Bb4:1 Bb4:1.5 Bb4:.5 | Bb4:1 A4:1 A4:1 A4:.5 A4:.5 | C5:1 C5:1 Bb4:1 G4:1 | F4:3 -:1`,
    chords: `F | F | F | Bb | Gm | C7 | C7 | F | F | F | F | Bb | Gm | C7 | C7 | F |
      F | F | F | F | Bb | F | G7 | C7 | F | F | F | F | Bb | F | C7 | F`,
  },
  deck: {
    id: 'deck',
    title: 'Deck the Halls',
    bpm: 152,
    beatsPerBar: 4,
    pickup: '',
    melody: `C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4:1 E4:1 F4:2 |
      C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4:1 E4:1 F4:2 |
      G4:1.5 A4:.5 Bb4:1 G4:1 | A4:1.5 Bb4:.5 C5:1 G4:1 | A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1 | E5:1 D5:1 C5:2 |
      C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5 | A4:1 G4:1 F4:2`,
    chords: `F | F | C7:2 F:2 | F:1 C7:1 F:2 | F | F | C7:2 F:2 | F:1 C7:1 F:2 | C7 | F:3 C7:1 | F:1 C:1 G7:2 | C:1 G7:1 C7:2 |
      F | F | Bb:2 F:2 | F:1 C7:1 F:2`,
  },
  wish: {
    id: 'wish',
    title: 'We Wish You a Merry Christmas',
    bpm: 160,
    beatsPerBar: 3,
    pickup: 'D4:1',
    melody: `G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 | E4:1 E4:1 E4:1 | A4:1 A4:.5 B4:.5 A4:.5 G4:.5 | F#4:1 D4:1 D4:1 | B4:1 B4:.5 C5:.5 B4:.5 A4:.5 | G4:1 E4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2 D4:1 |
      G4:1 G4:1 G4:1 | F#4:2 F#4:1 | G4:1 F#4:1 E4:1 | D4:2 A4:1 | B4:1 A4:1 G4:1 | D5:1 D4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2 D4:1 |
      G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 | E4:1 E4:1 E4:1 | A4:1 A4:.5 B4:.5 A4:.5 G4:.5 | F#4:1 D4:1 D4:1 | B4:1 B4:.5 C5:.5 B4:.5 A4:.5 | G4:1 E4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2 -:1`,
    chords: `G | C | A7 | D | B7 | Em | Am:2 D7:1 | G | G | D | Em:1 A7:2 | D | G | G | Am:2 D7:1 | G |
      G | C | A7 | D | B7 | Em | Am:2 D7:1 | G`,
  },
  joy: {
    id: 'joy',
    title: 'Freue dich, Welt',
    bpm: 126,
    beatsPerBar: 4,
    pickup: '',
    melody: `D5:2 C#5:1.5 B4:.5 | A4:3 G4:1 | F#4:2 E4:2 | D4:3 A4:1 | B4:3 B4:1 | C#5:3 C#5:1 | D5:3 D5:1 | D5:1 C#5:1 B4:1 A4:1 |
      A4:1.5 G4:.5 F#4:1 D5:1 | D5:1 C#5:1 B4:1 A4:1 | A4:1.5 G4:.5 F#4:1 F#4:.5 F#4:.5 | F#4:1 F#4:1 F#4:1 F#4:.5 G4:.5 | A4:3 G4:.5 F#4:.5 |
      E4:1 E4:1 E4:1 E4:.5 F#4:.5 | G4:3 F#4:.5 E4:.5 | D4:1 D5:2 B4:1 | A4:1.5 G4:.5 F#4:1 G4:1 | F#4:2 E4:2 | D4:3 -:1`,
    chords: 'D:2 A7:2 | D | D:2 A7:2 | D | G | A7 | D | D | D | D | D | D | D | A7 | A7 | D:3 G:1 | D | D:2 A7:2 | D',
  },
}
