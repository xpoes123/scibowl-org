# Typography

How text is sized and weighted on the website and in MoSS. On the website it applies to the tournament page (`/tournaments/:slug`) and all of its tabs; the tournament list, home and packets pages have not moved to it yet. In MoSS it applies everywhere, with the differences listed under [MoSS](#moss).

## Scale

Five sizes and two weights. The sizes are variables in each app's `src/index.css`. The classes below are the website's.

| Role | Size / line | Weight | Variable | Use it for | Class |
|---|---|---|---|---|---|
| Page title | 24 / 28 (21px on phones) | 600 | `--sb-type-title` | The tournament name, once per page | `sbHeroTitle` |
| Section title | 18 / 24 | 600 | `--sb-type-section` | The heading of a tab or of a table: Logistics, Field, Team Standings, Round 1 | `sbSectionTitle` |
| Subheading | 16 / 24 | 600 | `--sb-type-sub` | A group inside a section: one game, one team's players | `sbSubTitle` |
| Reading text | 16 / 24 | 400 | `--sb-type-reading` | Running text: the Overview tab and question text | `sbReading` |
| Body | 14 / 20 | 400 | `--sb-type-body` | Everything else: tables, lists, tabs, labels, fields, buttons | page default |
| Group label | 14 / 20 | 600 | `--sb-type-body` | The name above a table inside a subheading, such as a team within a game | `sbGroupLabel` |
| Caption | 12 / 16 | 400 or 600 | `--sb-type-caption` | Table column headers, badges, pills, chips and legends | built into those classes |

## Rules

1. **A heading is never smaller than the text it introduces.** Go down one step at a time: section title, subheading, group label.
2. **Use only 400 and 600.** 500, 650, 700, 750 and 800 look different on each device, because the site uses the device's own font.
3. **The name is the strongest thing in a row.** Team and player names that open something are 600. The numbers beside them are 400 at the same size.
4. **Links keep the size of the text around them.** They are blue (`#134a9c`) and 600.
5. **Main tabs are 600, sub-tabs are 400.** The selected tab is marked by dark text and an underline, never by extra weight, so tabs do not shift when you switch.
6. **Two text colors:** `--sb-text` for content, `--sb-muted` for labels and details. Green, red and the category colors carry meaning and are not decoration.
7. **Capitals only for table column headers and status badges.** No italics. Question text is the exception: see [MoSS](#moss).
8. **Numbers in tables use `tabular-nums`,** so digits line up.

## Exceptions

- The head-to-head score is 40px, because it is the one result on that screen.
- Question text and answers use a serif, to match MoSS.
- Buzz markers inside question text and sort arrows are 10px, so they fit between the words.

## MoSS

MoSS uses the same sizes, weights and variable names. What each role is there:

| Role | In MoSS |
|---|---|
| Page title | The page name, and the title of a window such as New Game |
| Section title | Rosters and Packet in New Game, the packet name and Scoresheet during a game, a packet on the live status page |
| Subheading | The name of an option you can pick, the title of a small popup, a team on the live status page |
| Reading text | Question text and answers |
| Body | Buttons, fields and their labels (labels are 600), the scoresheet |
| Caption | Badges, keyboard hints, details on the live status page |

Differences:

- TOSSUP, BONUS and ANSWER are in capitals, and the question format is in italics, because they are part of the question text. On the website, "Tossup" and "Bonus" are headings for a card, so they are not.
- Bold inside a question is 700, because it comes from the packet and the serif has only that bold.
- Correct and Incorrect, and the two timers, are 16px, because they are used in a hurry.
- Scoresheet column headers are 14px and not in capitals.
- The projector and the large scoreboard have their own sizes (18 to 96px) and 700, because they are read from across a room.

## Adding something new

Pick a role from the table and use its class or variable. Do not write a pixel size, `text-sm` or `font-semibold` in a component. If no role fits, change this guide first.
