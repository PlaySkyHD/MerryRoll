/** The game in simple sentences (TU-39), written to be listened to. Rules: docs/game-design.md. */
import type { FieldKind } from '../types/views'

export interface HelpLine {
  text: string
  /** Shows the colour of this board field in front of the line. */
  field?: FieldKind
  /** Shows this word in front of the line. */
  label?: string
}

export interface HelpSection {
  title: string
  lines: HelpLine[]
}

export const HELP: readonly HelpSection[] = [
  {
    title: 'Worum geht es?',
    lines: [
      { text: 'Wir laufen mit unseren Figuren durch das Winterdorf und sammeln Sterne.' },
      { text: 'Zwischendurch packen wir unsere echten Geschenke aus.' },
      { text: 'Wer am Ende die meisten Sterne hat, gewinnt.' },
      { text: 'Keine Sorge: Geschenke kann man nicht verlieren, und niemand muss aussetzen.' },
    ],
  },
  {
    title: 'iPad und Handys',
    lines: [
      { text: 'Das iPad liegt in der Mitte und ist unser Spielbrett.' },
      { text: 'Auf deinem Handy tippst du alles ein, was die anderen nicht sehen sollen.' },
      { text: 'Zum Mitmachen scannst du mit der Kamera den QR-Code auf dem iPad und tippst deinen Namen an.' },
      { text: 'Du hast kein Handy dabei? Kein Problem, dann spielst du direkt am iPad mit.' },
    ],
  },
  {
    title: 'Du bist dran',
    lines: [
      { text: 'Auf dem iPad steht, wer an der Reihe ist.' },
      { text: 'Tippe dort auf Würfeln. Deine Figur läuft dann von allein.' },
      { text: 'Bei einer Sechs bekommst du einen Stern extra.' },
    ],
  },
  {
    title: 'Die Felder',
    lines: [
      { field: 'Star', text: 'Auf dem Sternfeld bekommst du sofort einen Stern.' },
      { field: 'Question', text: 'Auf dem Fragefeld beantwortest du eine Frage oder erzählst uns etwas.' },
      { field: 'Action', text: 'Auf dem Aktionsfeld wartet eine kleine Aufgabe. Geschafft? Dann gibt es einen Stern.' },
      { field: 'Elf', text: 'Auf dem Wichtelfeld verschenkst du einen Stern an jemand anderen.' },
      { field: 'Snow', text: 'Auf dem Schneefeld gibt es eine Überraschung.' },
      { text: 'Magst du eine Frage oder Aufgabe nicht, tippst du einfach auf Überspringen. Das kostet nichts.' },
    ],
  },
  {
    title: 'Die Minispiele',
    lines: [
      { text: 'Waren alle einmal dran, kommt ein Minispiel. Das iPad erklärt jedes Mal, was zu tun ist.' },
      { label: 'Schätzen', text: 'Beim Schätzen gewinnt, wer am nächsten dran ist.' },
      { label: 'Wer würde eher?', text: 'Bei „Wer würde eher?“ stimmen alle geheim ab. Punkte gibt es, wenn du wie die Mehrheit stimmst.' },
      { label: 'Pantomime', text: 'Bei der Pantomime spielt eine Person etwas ohne Worte vor, und die anderen raten.' },
      { label: 'Duelle', text: 'Bei den Duellen treten zwei gegeneinander an. Die anderen tippen vorher, wer gewinnt.' },
      { text: 'Für einen Sieg gibt es zwei Sterne, für einen richtigen Tipp beim Duell einen.' },
    ],
  },
  {
    title: 'Die Bescherung',
    lines: [
      { text: 'Nach jeweils zwei Minispielen leuchtet am Baum eine neue Lichterkette auf.' },
      { text: 'Dann ist Bescherung! Das iPad zeigt, wer jetzt ein Geschenk auspacken darf.' },
      { text: 'Dabei gibt es keinen Zeitdruck. Erst wenn alle fertig sind, geht es weiter.' },
      { text: 'Das machen wir fünfmal, bis alle Lichterketten leuchten.' },
    ],
  },
  {
    title: 'Das große Finale',
    lines: [
      { text: 'Zum Schluss verraten wir unsere geheimen Missionen. Das sind kleine Aufgaben, die nur auf deinem Handy stehen.' },
      { text: 'Danach kommt ein kurzes Quiz mit drei Fragen. Jede richtige Antwort bringt noch einen Stern.' },
      { text: 'Und dann steigen die besten drei auf das Podest, mit Feuerwerk.' },
    ],
  },
  {
    title: 'Gut zu wissen',
    lines: [
      { text: 'Wir können jederzeit eine Pause machen. Nur mitten in einem Duell lieber nicht.' },
      { text: 'Ist dein Handy ausgegangen? Einfach wieder entsperren, dann bist du sofort zurück im Spiel.' },
      { text: 'Der ganze Abend dauert ungefähr zwei Stunden.' },
      { text: 'Das war es schon. Viel Spaß und frohe Weihnachten!' },
    ],
  },
]
