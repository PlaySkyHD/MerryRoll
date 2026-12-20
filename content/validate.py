#!/usr/bin/env python3
"""Validiert die MerryRoll-Inhalte gegen content/README.md (Schema Version 1).

Nur Python-Standardbibliothek. Aufruf: python3 content/validate.py [--root PFAD]
Exitcode 0 = keine Fehler (Warnungen möglich), 1 = Fehler gefunden.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

GAME_DECKS = ["questions", "actions", "snow", "estimate", "wouldRather", "pantomime", "finalQuiz", "missions", "tableDuels"]
ALL_DECKS = GAME_DECKS + ["fallback"]

PREFIX = {
    "questions": "q",
    "actions": "act",
    "snow": "snow",
    "estimate": "est",
    "wouldRather": "wr",
    "pantomime": "pan",
    "finalQuiz": "fq",
    "missions": "mis",
    "tableDuels": "td",
}

MIN_COUNT = {
    "questions": 40,
    "actions": 30,
    "snow": 10,
    "estimate": 8,
    "wouldRather": 8,
    "pantomime": 8,
    "finalQuiz": 6,
    "missions": 8,
    "tableDuels": 4,
}

PHOTO_DECKS = {"questions", "actions", "estimate", "wouldRather", "finalQuiz"}
PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
READ_ALOUD_FIELDS = {"text", "question", "term", "title"}
# Tischduell-Texte werden am iPad gelesen, nicht vorgelesen; etwas mehr Platz.
READ_ALOUD_MAX_BY_DECK = {"tableDuels": 200}
READ_ALOUD_MAX = 160
STAR_EFFECTS = {"starsAll", "starsSelf", "starsLowest", "stealFromLeader"}
NO_AMOUNT_EFFECTS = {"blizzard", "none"}

# Feld -> (Pflicht?, Prüfart). Bedingte Pflichten werden im Code geprüft.
FIELDS = {
    "questions": {"kind": "kind", "text": "text", "answer": "text?", "explanation": "text?"},
    "actions": {"text": "text", "alternative": "text?"},
    "snow": {"title": "text", "text": "text", "effect": "effect"},
    "estimate": {"question": "text", "answer": "int", "unit": "text?", "explanation": "text?"},
    "wouldRather": {"text": "text"},
    "pantomime": {"term": "text"},
    "finalQuiz": {"question": "text", "options": "options", "correctIndex": "int", "explanation": "text?"},
    "missions": {"text": "text"},
    "tableDuels": {"title": "text", "text": "text", "material": "text?"},
    "fallback": {"forDeck": "forDeck", "text": "text"},
}

FILE_KEYS = {"deck", "version", "cards"}


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def error(self, where: str, msg: str) -> None:
        self.errors.append(f"FEHLER   {where}: {msg}")

    def warn(self, where: str, msg: str) -> None:
        self.warnings.append(f"WARNUNG  {where}: {msg}")


def is_text(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


def is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def id_pattern(deck: str) -> re.Pattern[str]:
    return re.compile(rf"^{PREFIX[deck]}-[a-z0-9]+(-[a-z0-9]+)*$")


def check_photo(value: object, where: str, photos_dir: Path, rep: Report) -> bool:
    if not is_text(value):
        rep.error(where, "'photo' muss ein nicht-leerer String sein")
        return False
    path = value.strip()
    parts = path.split("/")
    if path.startswith("/") or "\\" in path or re.match(r"^[A-Za-z]:", path) or ".." in parts or "" in parts:
        rep.error(where, f"'photo' muss ein relativer Pfad unter content/photos/ sein: {path!r}")
        return False
    if Path(path).suffix.lower() not in PHOTO_EXTENSIONS:
        rep.error(where, f"'photo' hat keine erlaubte Endung ({', '.join(sorted(PHOTO_EXTENSIONS))}): {path!r}")
        return False
    if not (photos_dir / path).is_file():
        rep.warn(where, f"Fotodatei fehlt: content/photos/{path} (Karte wird ohne Foto gezeigt)")
    return True


def check_card(deck: str, card: object, where: str, photos_dir: Path, rep: Report) -> str | None:
    """Prüft eine Karte. Gibt die ID zurück, wenn die Karte gültig ist, sonst None."""
    if not isinstance(card, dict):
        rep.error(where, "Karte ist kein Objekt")
        return None
    card_id = card.get("id")
    if not isinstance(card_id, str):
        rep.error(where, "'id' fehlt oder ist kein String")
        return None
    where = f"{where} [{card_id}]"
    if deck == "fallback":
        valid_id = re.fullmatch(r"fb-(\w+)", card_id) is not None and card_id[3:] in GAME_DECKS
        if not valid_id:
            rep.error(where, "'id' muss 'fb-<Spieldeck>' sein, z. B. 'fb-questions'")
            return None
    elif not id_pattern(deck).fullmatch(card_id):
        rep.error(where, f"'id' passt nicht zum Muster '{PREFIX[deck]}-…' (Kleinbuchstaben, Ziffern, Bindestriche)")
        return None

    enabled = card.get("enabled", True)
    if not isinstance(enabled, bool):
        rep.error(where, "'enabled' muss true oder false sein")
        return None
    if enabled is False:
        return card_id  # abgeschaltet: nur die ID zählt

    ok = True
    spec = FIELDS[deck]
    allowed = set(spec) | {"id", "enabled"}
    if deck in PHOTO_DECKS:
        allowed.add("photo")
    for key in card:
        if key not in allowed:
            rep.warn(where, f"unbekanntes Feld '{key}' wird ignoriert")

    for field, kind in spec.items():
        optional = kind.endswith("?")
        kind = kind.rstrip("?")
        if field not in card:
            if not optional:
                rep.error(where, f"Pflichtfeld '{field}' fehlt")
                ok = False
            continue
        value = card[field]
        if kind == "text":
            if not is_text(value):
                rep.error(where, f"'{field}' muss ein nicht-leerer String sein")
                ok = False
            elif field in READ_ALOUD_FIELDS and len(value.strip()) > READ_ALOUD_MAX_BY_DECK.get(deck, READ_ALOUD_MAX):
                limit = READ_ALOUD_MAX_BY_DECK.get(deck, READ_ALOUD_MAX)
                rep.warn(where, f"'{field}' hat {len(value.strip())} Zeichen (> {limit}), zu lang zum Vorlesen")
        elif kind == "int":
            if not is_int(value):
                rep.error(where, f"'{field}' muss eine ganze Zahl sein")
                ok = False
        elif kind == "kind":
            if value not in ("trivia", "prompt"):
                rep.error(where, "'kind' muss 'trivia' oder 'prompt' sein")
                ok = False
        elif kind == "forDeck":
            if value not in GAME_DECKS:
                rep.error(where, f"'forDeck' muss eines von {GAME_DECKS} sein")
                ok = False
            elif card_id != f"fb-{value}":
                rep.error(where, f"'id' muss 'fb-{value}' lauten")
                ok = False
        elif kind == "effect":
            ok = check_effect(value, where, rep) and ok
        elif kind == "options":
            if not isinstance(value, list) or not 3 <= len(value) <= 4 or not all(is_text(o) for o in value):
                rep.error(where, "'options' muss 3 oder 4 nicht-leere Strings enthalten")
                ok = False
            elif len({o.strip() for o in value}) != len(value):
                rep.error(where, "'options' enthält doppelte Einträge")
                ok = False

    if deck == "questions" and card.get("kind") in ("trivia", "prompt"):
        if card["kind"] == "trivia" and "answer" not in card:
            rep.error(where, "'answer' ist bei kind 'trivia' Pflicht")
            ok = False
        if card["kind"] == "prompt" and "answer" in card:
            rep.error(where, "'answer' ist bei kind 'prompt' verboten")
            ok = False
    if deck == "estimate" and is_int(card.get("answer")) and card["answer"] < 0:
        rep.error(where, "'answer' muss ≥ 0 sein")
        ok = False
    if deck == "finalQuiz" and ok:
        if not 0 <= card["correctIndex"] < len(card["options"]):
            rep.error(where, "'correctIndex' liegt außerhalb von 'options'")
            ok = False
    if "photo" in card and deck in PHOTO_DECKS:
        ok = check_photo(card["photo"], where, photos_dir, rep) and ok

    return card_id if ok else None


def check_effect(effect: object, where: str, rep: Report) -> bool:
    if not isinstance(effect, dict):
        rep.error(where, "'effect' muss ein Objekt sein")
        return False
    extra = set(effect) - {"type", "amount"}
    if extra:
        rep.error(where, f"'effect' hat unerlaubte Felder: {sorted(extra)}")
        return False
    etype = effect.get("type")
    if etype in STAR_EFFECTS:
        amount = effect.get("amount")
        if not is_int(amount) or not 1 <= amount <= 3:
            rep.error(where, f"'effect.amount' muss bei '{etype}' eine ganze Zahl von 1 bis 3 sein")
            return False
        return True
    if etype in NO_AMOUNT_EFFECTS:
        if "amount" in effect:
            rep.error(where, f"'effect.amount' ist bei '{etype}' verboten")
            return False
        return True
    rep.error(where, f"'effect.type' unbekannt: {etype!r}")
    return False


def load_file(path: Path, root: Path, rep: Report) -> dict | None:
    rel = path.relative_to(root.parent) if root.parent in path.parents else path
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        rep.error(str(rel), f"kein gültiges JSON ({exc}); Datei wird übersprungen")
        return None
    if not isinstance(data, dict):
        rep.error(str(rel), "oberste Ebene muss ein Objekt sein; Datei wird übersprungen")
        return None
    if data.get("deck") not in ALL_DECKS:
        rep.error(str(rel), f"'deck' muss eines von {ALL_DECKS} sein; Datei wird übersprungen")
        return None
    if data.get("version") != 1 or not is_int(data.get("version")):
        rep.error(str(rel), "'version' muss 1 sein; Datei wird übersprungen")
        return None
    if not isinstance(data.get("cards"), list):
        rep.error(str(rel), "'cards' muss ein Array sein; Datei wird übersprungen")
        return None
    for key in set(data) - FILE_KEYS:
        rep.warn(str(rel), f"unbekanntes Feld '{key}' auf Dateiebene wird ignoriert")
    data["_rel"] = str(rel)
    return data


def collect(files: list[dict], photos_dir: Path, rep: Report) -> dict[str, dict[str, dict]]:
    """Prüft Karten einer Quelle (default oder local). Ergebnis: deck -> id -> Karte."""
    result: dict[str, dict[str, dict]] = {deck: {} for deck in ALL_DECKS}
    seen: dict[str, str] = {}
    for data in files:
        deck = data["deck"]
        for index, card in enumerate(data["cards"]):
            where = f"{data['_rel']} #{index}"
            card_id = check_card(deck, card, where, photos_dir, rep)
            if card_id is None:
                continue
            if card_id in seen:
                rep.error(f"{where} [{card_id}]", f"doppelte ID (bereits in {seen[card_id]}); wird übersprungen")
                continue
            seen[card_id] = data["_rel"]
            result[deck][card_id] = card
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Prüft MerryRoll-Inhalte (content/README.md).")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent, help="content-Verzeichnis")
    args = parser.parse_args()
    root: Path = args.root.resolve()
    rep = Report()

    default_files = []
    for deck in ALL_DECKS:
        path = root / "default" / f"{deck}.json"
        if not path.is_file():
            rep.error(f"default/{deck}.json", "Datei fehlt")
            continue
        data = load_file(path, root, rep)
        if data is None:
            continue
        if data["deck"] != deck:
            rep.error(data["_rel"], f"'deck' ist '{data['deck']}', erwartet '{deck}'; Datei wird übersprungen")
            continue
        default_files.append(data)
    for path in sorted((root / "default").glob("*.json")):
        if path.stem not in ALL_DECKS:
            rep.warn(str(path.relative_to(root.parent)), "unbekannte Datei in default/ wird ignoriert")

    local_dir = root / "local"
    local_files = []
    if local_dir.is_dir():
        for path in sorted(local_dir.glob("*.json"), key=lambda p: p.name):
            data = load_file(path, root, rep)
            if data is not None:
                local_files.append(data)

    photos_dir = root / "photos"
    defaults = collect(default_files, photos_dir, rep)
    locals_ = collect(local_files, photos_dir, rep)

    merged: dict[str, list[dict]] = {}
    overridden = added = 0
    for deck in ALL_DECKS:
        cards = dict(defaults[deck])
        for card_id, card in locals_[deck].items():
            if card_id in cards:
                overridden += 1
            else:
                added += 1
            cards[card_id] = card
        merged[deck] = [c for c in cards.values() if c.get("enabled", True) is not False]

    for deck, minimum in MIN_COUNT.items():
        if len(merged[deck]) < minimum:
            rep.error(deck, f"nur {len(merged[deck])} aktive Karten, mindestens {minimum} nötig")
    blizzards = [c["id"] for c in merged["snow"] if c["effect"]["type"] == "blizzard"]
    if len(blizzards) != 1:
        rep.error("snow", f"genau eine aktive 'blizzard'-Karte nötig, gefunden: {len(blizzards)} {blizzards}")
    if not any(c["id"] == "est-001" for c in merged["estimate"]):
        rep.error("estimate", "Karte 'est-001' fehlt oder ist abgeschaltet")
    covered = {c["forDeck"] for c in merged["fallback"]}
    for deck in GAME_DECKS:
        if deck not in covered:
            rep.error("fallback", f"keine Fallback-Karte für '{deck}'")

    for line in rep.warnings + rep.errors:
        print(line)
    print()
    print(f"Dateien: {len(default_files)} default, {len(local_files)} local "
          f"({added} Karten ergänzt, {overridden} ersetzt)")
    for deck in ALL_DECKS:
        extra = ""
        if deck == "questions":
            trivia = sum(1 for c in merged[deck] if c["kind"] == "trivia")
            extra = f"  ({trivia} trivia, {len(merged[deck]) - trivia} prompt)"
        if deck == "actions":
            alt = sum(1 for c in merged[deck] if "alternative" in c)
            extra = f"  ({alt} mit alternative)"
        print(f"  {deck:<12} {len(merged[deck]):>3}{extra}")
    print()
    if rep.errors:
        print(f"UNGÜLTIG: {len(rep.errors)} Fehler, {len(rep.warnings)} Warnungen")
        return 1
    print(f"OK: 0 Fehler, {len(rep.warnings)} Warnungen")
    return 0


if __name__ == "__main__":
    sys.exit(main())
