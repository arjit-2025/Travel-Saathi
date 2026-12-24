# Contributing to Travel Saathi

Thanks for helping. This guide takes you from a fresh copy to a pull request.

## 1. Set up once

```bash
git clone https://github.com/arjit-2025/Travel-Saathi.git
cd Travel-Saathi
```

Then make the tools' own Python (Python 3.10 or newer):

| | Windows | macOS or Linux |
| --- | --- | --- |
| create | `python -m venv tools\.venv` | `python3 -m venv tools/.venv` |
| install | `tools\.venv\Scripts\python -m pip install -r tools\requirements.txt` | `tools/.venv/bin/python -m pip install -r tools/requirements.txt` |

Below, **`py`** means `tools\.venv\Scripts\python` on Windows or `tools/.venv/bin/python` on macOS and Linux.

## 2. Find your way around

- [`CLAUDE.md`](../CLAUDE.md) is a one-page map of where everything is and the rules. It's written for AI coding assistants, but it works for people too.
- [`src/app/MAP.md`](../src/app/MAP.md) lists every piece of the app with the functions and variables it defines.
- [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) explains how the app works.
- [`supabase/SCHEMA.md`](../supabase/SCHEMA.md) describes the database.

## 3. Make a change

1. **Run it:** `py tools/serve.py`, then open http://localhost:8000. It uses sample data and rebuilds the pages on every reload, so your edits show straight away.
2. **Edit the pieces** in `src/app/` or `src/landing/`. Never edit `site/app.html` or `site/index.html`, which are built.
   - A new feature goes in its own new file with a free number, for example `src/app/js/185-badges.js` and `src/app/css/155-badges.css`. Pieces are joined in file-name order.
   - All app pieces share one scope, so they can use each other's functions. Code that runs straight away must come after the code it uses.
   - Pass anything a student typed through `esc()` before it goes into HTML.
   - Draw with `paint()` or `paintList()` (`035-paint`), which change only what is different: the page refreshes itself while people read and type.
   - Every page has to fit a phone 320 px wide, with everything you tap at least 40 px high (the sizes for touch screens are in `172-touch.css`).
   - Use `addEventListener`, never `onclick="…"` in the HTML: the browser refuses it on the live site. A file from another site needs its full address in `site/vercel.json`.
   - Use the one shared pop-up box (`openDialog()`, `closeDialog()`), and don't open anything while `dialogBusy()` is true.
   - Keep the words plain and friendly, and keep everything usable with a keyboard and a screen reader.
3. **Build, check and test:**
   - `py tools/build.py` joins the pieces into `site/` and writes the fingerprints of the pages' scripts into `site/vercel.json`. Commit both together: browsers refuse a script whose fingerprint isn't there.
   - `py tools/check.py` finds syntax errors in the pages, the functions and the SQL, and notices hand edits to built files.
   - `py tools/test.py` runs the browser checks in headless Chrome or Edge.
   - For new behaviour, add a check to [`tools/tests/app-scenarios.js`](../tools/tests/app-scenarios.js) and run it alone with `py tools/test.py <name>`. What happens on a slow or lost connection goes in [`tools/tests/live-scenarios.js`](../tools/tests/live-scenarios.js) instead, where a pretend database answers when your check says so. Checks run on a phone-sized screen; one whose name ends in `Laptop` runs at 1280 px, and in `Narrow` at 320 and 360 px. Name each result so that `true` means "works". `py tools/test.py --shots` saves screenshots.
4. **Open a pull request** with the pieces and the rebuilt `site/` files. GitHub runs the same build, check and test steps, and a green tick means they passed. Fill in the checklist in the pull request form.

## Database changes

Never edit an old file in `supabase/updates/`. Add a new `supabase-update-N.sql` (the steps are at the top of [`supabase/SCHEMA.md`](../supabase/SCHEMA.md)) and explain it in your pull request. The owner reviews it and runs it on the live database. Until then the app must keep working, so check the update's flag with `featureKnown("flag")` before using it.

## Rules

- **No secrets.** The Supabase key in `src/app/js/000-config.js` is the public key and is meant to be there. Never commit a service-role key, API key or password.
- **No real student data** in examples, tests or screenshots.
- **Keep it free:** no paid services, and no libraries that need an account.
- **Ask first** before big changes: open an issue so we can agree on the idea.

Looking for a place to start? Try an issue labelled **good first issue**.
