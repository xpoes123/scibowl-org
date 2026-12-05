#!/usr/bin/env python3
"""
Generate a passwords CSV for upload_tournament_packets.py.

Each packet gets <prefix>-<word>-<word> (e.g. rice-gecko-swirl), with words from
the EFF Short Wordlist #1, downloaded from eff.org on each run (needs internet
access). --words 3 adds a third word. No word is used twice within one run, and
the prefix keeps passwords from different tournaments apart.

Usage:
    python scripts/generate_packet_passwords.py --prefix rice path/to/packets/ -o rice-passwords.csv [--words 3]

Rows are in natural filename order (round_2 before round_10), which is the
order MoSS will show; reorder the CSV by hand if needed. Keep it out of the repo.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import re
import secrets
import sys
import urllib.request
from pathlib import Path


WORDLIST_URL = "https://www.eff.org/files/2016/09/08/eff_short_wordlist_1.txt"
# sha256 of the list as published; a different file stops the script rather than changing the passwords' words.
WORDLIST_SHA256 = "8f5ca830b8bffb6fe39c9736c024a00a6a6411adb3f83a9be8bfeeb6e067ae69"


def load_words() -> list[str]:
    try:
        with urllib.request.urlopen(WORDLIST_URL, timeout=30) as response:
            data = response.read()
    except OSError as e:
        sys.exit(f"could not download the EFF word list from {WORDLIST_URL}: {e}")
    if hashlib.sha256(data).hexdigest() != WORDLIST_SHA256:
        sys.exit(f"the EFF word list at {WORDLIST_URL} has changed; check it and update WORDLIST_SHA256")
    # Lines are "<dice number>\t<word>". Skip words that aren't plain lowercase letters
    # (the list's only one is "yo-yo"), since hyphens separate the words of a password.
    words = (line.split("\t")[-1].strip() for line in data.decode("utf-8").splitlines())
    return [w for w in words if re.fullmatch(r"[a-z]+", w)]


def natural_key(name: str) -> list:
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", name)]


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a passwords CSV for tournament packets.")
    parser.add_argument("packets_dir", type=Path, help="Folder of packet .json files.")
    parser.add_argument("--prefix", required=True, help="Tournament word that starts every password, e.g. rice.")
    parser.add_argument("-o", "--output", type=Path, required=True, help="CSV to write (refuses to overwrite).")
    parser.add_argument("--words", type=int, default=2, help="Random words after the prefix (default 2).")
    args = parser.parse_args()

    prefix = args.prefix.strip().lower()
    if not re.fullmatch(r"[a-z0-9]+", prefix):
        sys.exit("--prefix must be letters and digits only")
    if args.words < 1:
        sys.exit("--words must be at least 1")
    if args.output.exists():
        sys.exit(f"{args.output} already exists")

    files = sorted((p.name for p in args.packets_dir.glob("*.json")), key=natural_key)
    if not files:
        sys.exit(f"no .json files in {args.packets_dir}")

    words = sorted(set(load_words()) - {prefix})
    needed = len(files) * args.words
    if needed > len(words):
        sys.exit(f"{len(files)} packets need {needed} distinct words; the list has {len(words)}")

    # Draw without replacement so no word repeats across packets.
    pool = list(words)
    picked = []
    for _ in range(needed):
        picked.append(pool.pop(secrets.randbelow(len(pool))))

    with args.output.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["file", "password", "name"])
        for i, filename in enumerate(files):
            chunk = picked[i * args.words:(i + 1) * args.words]
            writer.writerow([filename, "-".join([prefix, *chunk]), ""])

    print(f"Wrote {len(files)} passwords to {args.output}")


if __name__ == "__main__":
    main()
