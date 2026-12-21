## MODIFIED Requirements

### Requirement: MG-11 Duell-Wertung
Der Sieger eines Duells MUST 2 Sterne erhalten und jede zuschauende Person mit richtigem Tipp 1 Stern. Bei Unentschieden MUST jeder Duellant 1 Stern erhalten und kein Tipp gilt als richtig. Ein Schneesturm verdoppelt alle Sterne dieses Duells. Duellsiege zählen in der Siegerehrung als „Duellsiege“ (nicht als „Minispielsiege“), richtige Tipps als „Tipps richtig“.

#### Scenario: Sieg mit Tipps
- **GIVEN** zwei Zuschauende tippen auf Papa, eine auf Mama
- **WHEN** Papa das Duell gewinnt und der Host bestätigt
- **THEN** erhält Papa 2 Sterne, die zwei richtig Tippenden je 1 Stern, sonst niemand

#### Scenario: Unentschieden
- **WHEN** ein Duell unentschieden endet
- **THEN** erhalten beide Duellanten je 1 Stern und niemand für Tipps

#### Scenario: Schneesturm
- **GIVEN** ein Schneesturm ist angekündigt
- **WHEN** das nächste Minispiel ein Duell ist und Papa gewinnt
- **THEN** erhält Papa 4 Sterne und jede richtig tippende Person 2 Sterne
