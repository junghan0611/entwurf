# Dialogues

Release-time conversations between GLG and a chat model outside the garden (Claude, then ChatGPT), kept as the narrative behind the CHANGELOG. They are history, not contract: when a dialogue and a source, gate or owning document disagree, the owner wins.

| Period | Surface | Messages (GLG / model) | Span | Kept |
|---|---|---|---|---|
| [2026-04-15 — 2026-11-22](./2026-04-15--2026-11-22-claude-ai.md) ([full](./2026-04-15--2026-11-22-claude-ai.full.md)) | claude.ai (previous workplace account) | 137 / 141 | pi-shell-acp research → v0.60.0 / v0.61.0 notes | GLG in full, replies cut to their opening; the full copy has everything |
| [2026-07-27 — 2026-11-16](./2026-07-27--2026-11-16-chatgpt.md) | ChatGPT | 76 / 74 | v0.12.9 → v0.55.0 notes | GLG in full except marked omissions, long replies cut to opening and closing |
| [2026-11-16 — 2026-12-10](./2026-11-16--2026-12-10-chatgpt.md) | ChatGPT | 19 / 24 | v0.50.0 → v0.77.0 notes | the text of both sides in full; opens with three siblings' memories of 0.80.0 — 0.82.0 |

To continue the narrative, start from the newest file; its header links back to the earlier ones.

## Reading

`[n]` numbers a GLG message and the replies to it. In the Claude reading copy `… (이하 생략)` marks a cut reply; in the ChatGPT one `(중략: …)` lists the section titles left out. Each ChatGPT file states its own omissions in its header.

## Adding a period

One new reading copy, `<from>--<to>-<surface>.md`, without tool output, and one new table row. Do not add a full transcript, and do not rewrite earlier files.

## Conversion

- **claude.ai:** the saved claude.ai page converted to Markdown with pandoc (GFM), timestamps in KST. Tool calls (web search, page reads) are reduced to one `> ⚙` line in the full copy and dropped from the reading copy; their results were not in the page. Eight attachments appear only as "hidden when shared" and have no content here. Identity terms are substituted with the garden's public replacements before commit.
- **ChatGPT:** the ChatGPT Markdown export. Tool output, attachments and citation marks are dropped, chat display tags are flattened to plain Markdown and headings inside replies are lowered. The export carries no per-message timestamps, and a few command examples were already empty in it.
