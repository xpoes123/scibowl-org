# MoSS live status

A per-tournament page of the games open today: each team's score, the current tossup, when the game started,
and how long since its last update. It shows no question text, so it has no password.

- Page: `https://moss.scibowl.live/?status=<tournament slug>` (`apps/moss/frontend/src/status/`)
- Endpoint: `apps/moss/frontend/api/moss-status.ts`
- Producer: `apps/moss/frontend/api/moss-snapshots/upload.ts`, from the `status` MoSS sends with each snapshot

## `status.json`

Each snapshot upload that carries a `status` also writes `status.json` next to the game's `latest.json` in the
snapshots bucket (`scibowl-live-moss-export-backups`, us-east-2; set as `MOSS_SNAPSHOTS_BUCKET`):
`<tournament>/<year_packet>/<teamA__teamB>/<game_instance_id>/status.json`. The upload
function builds it field by field, so it holds only numbers, booleans, timestamps and names, never packet text.
A malformed `status` is skipped (the response says why in `status_error`); the snapshot is still saved.

```json
{
  "format": "moss_game_status",
  "version": 1,
  "tournament_slug": "berkeley-science-bowl-2026",
  "packet_year": 2026,
  "packet_name": "Round 3",
  "game_instance_id": "20261205T183045Z_0a1b2c3",
  "started_at": "2026-12-05T18:30:45.000Z",
  "updated_at": "2026-12-05T19:00:00.000Z",
  "teams": [{ "name": "Albany", "score": 112 }, { "name": "Amador Valley", "score": 86 }],
  "current_tossup": 17,
  "total_tossups": 25,
  "ended_early": false,
  "finished": false,
  "closed": false
}
```

- `started_at`: from the UTC timestamp at the start of `game_instance_id`.
- `updated_at`: when the upload function wrote the file.
- `current_tossup`: the pair the moderator is on (1-based), capped at the last pair heard.
- `finished`: the moderator has done the end-of-game export.
- `closed`: MoSS was closed without the end-of-game export. Files written before this field existed omit it
  (read as `false`).

MoSS uploads 3s after a scoring change and 15s after moving between tossups.

When the moderator closes the tab (on `pagehide`, after the export warning) without the end-of-game export, MoSS
sends a beacon to the same upload endpoint with no `export_obj` and a `status` with `closed: true`. An upload
without `export_obj` updates only `status.json`; a bad status there is a 400 and writes nothing. Crashes, sleep
and lost connections send nothing, so those games show as idle instead.

## Endpoint: `GET /api/moss-status?slug=<slug>&since=<ISO time>`

Lists the tournament's folder in the snapshots bucket and reads only the `status.json` of games created at or
after `since` (clamped to the last 36 hours), never `latest.json`. Returns
`{ "format": "moss_live_status", "version": 1, "tournament_slug", "since", "generated_at", "games": [...] }`,
each game with the fields above minus `format`, `version` and `tournament_slug`. Cached at the edge for 10s.

Needs `s3:ListBucket` and `s3:GetObject` on the snapshots bucket (same env vars as the upload function).

## Page behavior

- Only on the tournament's dates, in its time zone (`tournaments.json`); otherwise it links to the tournament
  page on scibowl.live. Shows games started since local midnight.
- Only games between two teams on the tournament's roster (`stats/<slug>/field.json`) are shown, since anyone
  can upload a snapshot. Without a roster, every game is shown.
- One section per packet name, in name order. Each game shows LIVE, CLOSED, IDLE (no update for 5 minutes) or
  FINISHED (end-of-game export done, or ended early), sorted in that order. Several moderators on the same match
  are flagged and shown side by side; a closed tracker is dropped once a newer tracker of the match exists.

## Local testing

`npm run dev` in `apps/moss/frontend` runs the `api/` functions with S3 replaced by the gitignored folder
`apps/moss/frontend/.moss-dev-s3/`. Add `&anyday` to the page URL to skip the tournament-date check (also works on Vercel preview deploys, not production).
