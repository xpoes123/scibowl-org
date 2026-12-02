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
- `options` (array of strings): Answer choices when applicable; empty for short answer.
- `correct_answer`:
  - `MULTIPLE_CHOICE`: string one of `W`, `X`, `Y`, `Z`.
  - `IDENTIFY_ALL`: array of integers indicating all correct option numbers.
  - `RANK`: array of integers giving the order of options.
  - `SHORT_ANSWER`: string.
- `source` (string, optional): Packet source label.

## Text formatting
`question_text`, each entry in `options`, and string `correct_answer` values support a small LaTeX-style subset. Anything else is shown as written.

| What | Write in the JSON string | Notes |
|---|---|---|
| Line break | `"\n"` (JSON newline escape), or `"\\\\"` (LaTeX `\\`) | `\\` is only a line break outside math. A blank line (`"\n\n"`) is kept, but a longer run of breaks shows as one blank line. |
| Inline math | `"$x^2$"` or `"\\(x^2\\)"` | Rendered with KaTeX. Display math (`$$...$$`, `\[...\]`) is not supported. |
| Bold | `"\\textbf{...}"` | Commonly used for pronunciation guides, e.g. `"\\textbf{[TOO-byuh-lin]}"`. |
| Subscript / superscript | `"H_{2}O"`, `"x^{2}"` | Outside math only; converted to Unicode characters. |

Remember that a backslash must itself be escaped in JSON: LaTeX `\\` is `"\\\\"` in the file, and `\(` is `"\\("`.

Example multi-part bonus:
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
