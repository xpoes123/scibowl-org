# Sample Packet JSON Format

This packet format wraps a list of question objects with minimal metadata.

## Top-level object
- `packet` (string): Packet name, e.g. `"Round 1"`.
- `year` (number): Competition year.
- `questions` (array): List of question objects in tossup/bonus order.

## Question object
- `id` (integer): Unique per question within the packet.
- `pair_id` (integer): Shared between paired tossup/bonus (1 for Q1/Q2, 2 for Q3/Q4, etc.).
- `question_type` (string enum): `TOSSUP` or `BONUS`.
- `question_style` (string enum): `MULTIPLE_CHOICE`, `SHORT_ANSWER`, `IDENTIFY_ALL`, `RANK`.
- `category` (string enum): `BIOLOGY`, `CHEMISTRY`, `EARTH_SPACE`, `ENERGY`, `MATH`, `PHYSICS`.
- `question_text` (string): The prompt.
- `options` (array of strings): The W/X/Y/Z choices for `MULTIPLE_CHOICE`, or the numbered items for `IDENTIFY_ALL` / `RANK`; empty for short answer.
- `correct_answer`:
  - `MULTIPLE_CHOICE`: string one of `W`, `X`, `Y`, `Z`.
  - `IDENTIFY_ALL`: array of **1-based** option numbers for every correct item (`[]` means none).
  - `RANK`: array of **1-based** option numbers in the order the question asks for.
  - `SHORT_ANSWER`: string.
- `source` (string, optional): Packet source label.

## Question styles
Use the style that matches how the question is read, so Moss can lay it out and label the answer:

| Question reads… | `question_style` | `options` | `correct_answer` |
|---|---|---|---|
| "Which of the following…" with W/X/Y/Z | `MULTIPLE_CHOICE` | the four choices, without `W)` labels | `"X"` |
| "Identify all of the following three…" | `IDENTIFY_ALL` | the items, without `1)` labels | `[1, 3]` |
| "Rank / Order the following three…" | `RANK` | the items, without `1)` labels | `[3, 2, 1]` |
| anything else | `SHORT_ANSWER` | `[]` | `"ANSWER TEXT"` |

For `IDENTIFY_ALL` and `RANK`, put the items in `options` rather than typing them into `question_text` (e.g. `"…: 1) Earth; 2) Saturn; 3) Neptune"`). Moss shows each item on its own numbered line, lets you mark buzzes inside an item, and builds the answer line from the options (e.g. `2) Saturn; 3) Neptune; 1) Earth`).

```json
{
  "question_style": "RANK",
  "question_text": "Order the following three solar system planets by increasing mean density",
  "options": ["Earth", "Saturn", "Neptune"],
  "correct_answer": [2, 3, 1]
}
```

A question has one `options` list, so a multi-part bonus (e.g. part 1 multiple choice, part 2 identify all) can't use these styles. Write it as `SHORT_ANSWER` and lay the parts out with line breaks (see [Text formatting](#text-formatting)).

## Text formatting
`question_text`, each entry in `options`, and string `correct_answer` values support a small LaTeX-style subset. Anything else is shown as written.

| What | Write in the JSON string | Notes |
|---|---|---|
| Line break | `"\n"` (JSON newline escape), or `"\\\\"` (LaTeX `\\`) | `\\` is only a line break outside math. A blank line (`"\n\n"`) is kept, but a longer run of breaks shows as one blank line. |
| Inline math | `"$x^2$"` or `"\\(x^2\\)"` | Rendered with KaTeX. Display math (`$$...$$`, `\[...\]`) is not supported. |
| Bold | `"\\textbf{...}"` | Commonly used for pronunciation guides, e.g. `"\\textbf{[TOO-byuh-lin]}"`. |
| Subscript / superscript | `"H_{2}O"`, `"x^{2}"` | Outside math only; converted to Unicode characters. |

Remember that a backslash must itself be escaped in JSON: LaTeX `\\` is `"\\\\"` in the file, and `\(` is `"\\("`.

Example multi-part bonus (the one case where choices and items go in the text; see [Question styles](#question-styles)):
```json
"question_text": "Answer the following two questions:\n\n1) Which of the following is true?\nW) First choice\nX) Second choice\n\n2) What is the name of the anion?"
```

## Example
```json
{
  "packet": "Round 1",
  "year": 2025,
  "questions": [
    {
      "id": 1,
      "pair_id": 1,
      "question_type": "TOSSUP",
      "question_style": "MULTIPLE_CHOICE",
      "category": "EARTH_SPACE",
      "question_text": "The Alps in northern Italy are an example of which of the following types of tectonic boundaries?",
      "options": [
        "Continental-continental convergence",
        "Continental-oceanic convergence",
        "Oceanic-oceanic convergence",
        "Continental-continental divergence"
      ],
      "correct_answer": "W",
      "source": "MIT_2025"
    }
  ]
}
```
