"""Read a disposable installation and licensed local bulk inputs. No extraction or downloads."""
import argparse
import json
from pathlib import Path
import sqlite3
import tarfile

ZONES = {"mainBoard": "main", "sideBoard": "sideboard", "commander": "commander",
         "displayCommander": "displayCommander", "planes": "planes", "schemes": "schemes"}


def signature(deck):
    return sorted((zone, row["uuid"], row["count"], row.get("isFoil", False))
                  for field, zone in ZONES.items() for row in deck.get(field, []))


def compare(database, inventory, archive):
    db = sqlite3.connect(Path(database).resolve().as_uri() + "?mode=ro", uri=True)
    with open(inventory, encoding="utf8") as source:
        entries = json.load(source)["data"]
    expected = {row["fileName"]: (row["code"], row["name"]) for row in entries}
    if len(expected) != len(entries):
        raise ValueError("Ambiguous inventory")
    missing = {}
    counts = {"verified": 0, "lines": 0}
    with tarfile.open(archive, "r|gz") as files:
        for member in files:
            if not member.isfile():
                continue
            if member.size > 8 * 1024 * 1024:
                raise ValueError("Oversized entry")
            filename = Path(member.name).stem
            deck = json.load(files.extractfile(member))["data"]
            code, name = expected.pop(filename)
            row = db.execute("SELECT cards, issues, pending_list FROM sealed_decks "
                             "WHERE code=? AND name=? AND file_name=?", (code, name, filename)).fetchone()
            if not row:
                raise ValueError(filename)
            cards, issues, pending = row
            if issues != "[]":
                if not pending or signature(json.loads(pending)) != signature(deck):
                    raise ValueError("Incomplete source mismatch " + filename)
                missing[filename] = json.loads(issues)
                continue
            installed = json.loads(cards)
            actual = sorted((c["zone"], c["uuid"], c["count"], c["foil"]) for c in installed)
            if actual != signature(deck):
                raise ValueError("Deck mismatch " + filename)
            for card in installed:
                result = db.execute("SELECT card_id, finishes, set_code, collector_number FROM "
                                    "(SELECT card_id FROM mtgjson_records WHERE uuid=?) "
                                    "JOIN cards ON id=card_id AND custom=0", (card["uuid"],)).fetchone()
                finish = "etched" if card.get("etched") else "foil" if card["foil"] else "nonfoil"
                if (not result or result[0] != card["scryfallId"] or finish not in result[1].split(",")
                        or result[2:] != (card["setCode"], card["number"])):
                    raise ValueError("Printing mismatch " + card["uuid"])
            counts["verified"] += 1
            counts["lines"] += len(installed)
    if expected:
        raise ValueError("Missing archive members")
    print(json.dumps({"counts": counts, "unresolved": missing}, indent=2, sort_keys=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("database", "inventory", "archive"):
        parser.add_argument(arg)
    compare(**vars(parser.parse_args()))
