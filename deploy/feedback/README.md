# MeiteiLon feedback

The MeiteiLon apps (web and phone) let people rate chat answers with 👍/👎 and, after 👎, type what the
answer should have been. Nothing is sent unless the person turns on **Share your questions to help
improve MeiteiLon** (asked once, the first time they rate an answer; changeable in Settings at any time).

Each shared item is one JSON line:

```json
{"question": "...", "answer": "...", "rating": "up" | "down" | null, "correction": "..." | null, "model": "meiteilon-2b-v4", "date": "2026-12-20T10:11:12Z"}
```

- Before anything leaves the device, email addresses, @handles, phone and ID numbers, and a name given
  as "my name is ..." are replaced with `[email]`, `[handle]`, `[number]` and `[name]` (`scrub.py`,
  `deploy/web/scrub.js`, `apps/mobile/src/scrub.ts`, kept in step by `tests/test_feedback_scrub.py`).
  No account, device or location details are sent.
- An answer is sent once it is settled: rated, or followed by another question, a new chat, or leaving
  the app. If the rating changes later it is sent again, and the export keeps the last copy.
- Items wait on the device while it is offline and are sent later. Turning sharing off drops anything
  not yet sent.

## Where it goes

A Google Form with one long-answer question, `item`, receives each JSON line as one response. The form's
`formResponse` address and the question's `entry.` number are `FORM` and `FIELD` in
`deploy/web/feedback.js` and `apps/mobile/src/feedback.ts`. The form must not collect email addresses or
require signing in.

## Export

Download the responses as CSV (in the form: Responses, the three dots, Download responses (.csv)), then

```bash
python deploy/feedback/to_jsonl.py responses.csv -o feedback.jsonl          # add --push to upload
```

`to_jsonl.py` drops rows that are not feedback items, removes personal details again and keeps the last
copy of each answer. `--push` uploads the file to the private dataset `Chingkheinganba/meiteilon-feedback`.
MeiteiLon Assistant's **Report** button uses the same form; its items have the model
`meiteilon-assistant-<gemini model>` and hold Google Gemini answers. `to_jsonl.py` writes them to
`assistant_reports.jsonl` instead and never uploads them: they are for checking reports, not for training
(Gemini's terms don't allow training other models on its answers).
Other personal details typed into a question cannot be removed automatically: check rows before training
on them, and keep the responses and the dataset private.
