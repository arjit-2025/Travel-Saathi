# Travel Saathi

**Share a cab with UPES students.** Travel Saathi helps students of UPES Dehradun find others going the same way (home, to ISBT, the railway station, the airport or anywhere on the map), pool one cab and split the fare.

Live at **https://travelsaathi.site**

- Find a pool for your route and time, or start one and share it on WhatsApp or as an Instagram story with a QR code.
- Every pool has a private chat, a fare plan everyone agrees to, and phone-number sharing between co-riders when both say yes.
- Women-only pools that only women see, blocking and reporting, an SOS contact, and sign-in only with a UPES student email.
- News by email and phone notification: a pool that fits your alert, someone joining yours, a ride that's off or moved to another time, and a reminder about two hours before you leave. The phone also rings when a co-rider writes in the pool chat.
- Whoever starts a pool sees how many students are waiting for that trip: a number, never who.
- The host can move a pool to another time. Everyone in it is told at once, and says yes or leaves.
- On the day of the ride, Home and the chat show who's at the pickup and who's running late, from what people tap there. One tap on "I'm here" tells the others.
- After the ride, whoever paid for the cab adds the fare and their UPI ID. The others see their share with a QR code, and say when they've paid. The money goes straight from student to student; the site never touches it.
- It works without signal, too: the next ride, its chat and the co-riders' numbers stay on the phone, and what you write goes out later by itself.
- The mascot ARIS, and Saathi Wrapped: each student's year in shared rides.
- One link puts it on the Home Screen of every phone, without an app store: [travelsaathi.site/install](https://travelsaathi.site/install).
- Everyone can download what's kept about them, and delete their account, right in the app.
- Light and dark mode, and a softer look for women, who can switch to the classic one.

## How it's built

- **Plain HTML, CSS and JavaScript.** No framework and no npm. Each page is written as small files that a short Python script joins into one file.
- **Supabase** for sign-in, the database (Postgres with row-level security), live updates and two Edge Functions: emails through Resend and phone notifications through Web Push.
- **Vercel** serves the `site/` folder of this repository.
- **Free OpenStreetMap services** for address search and maps.

How the pieces work together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Where things are

| folder | what's inside |
| --- | --- |
| `src/app/` | The app in small pieces: `shell.html` (the page and its markup), `css/` and `js/`. [`src/app/MAP.md`](src/app/MAP.md) lists every piece and what it defines. |
| `src/landing/` | The home page, the same way. |
| `site/` | The website as it is served. `app.html` and `index.html` are built from `src/app/` and `src/landing/`: never edit them by hand. |
| `supabase/` | [`SCHEMA.md`](supabase/SCHEMA.md) (the database today, in plain words), `updates/` (every database change, in order) and `functions/` (the Edge Functions). |
| `tools/` | `build.py`, `check.py`, `test.py`, `serve.py`, `schema.py`, `preview_image.py` (the link preview picture), `install_images.py` (what the install box shows), and the browser checks in `tests/`. |
| `docs/` | How the app works, and the owner's setup guide. |
| `.github/` | The [contributor guide](.github/CONTRIBUTING.md) and [security policy](.github/SECURITY.md), automatic checks for every pull request, and forms for issues and pull requests. |

## Try it on your computer

You need Python 3.10 or newer, and Chrome or Edge for the tests.

Windows:

```powershell
python -m venv tools\.venv
tools\.venv\Scripts\python -m pip install -r tools\requirements.txt
tools\.venv\Scripts\python tools\serve.py
```

macOS or Linux:

```bash
python3 -m venv tools/.venv
tools/.venv/bin/python -m pip install -r tools/requirements.txt
tools/.venv/bin/python tools/serve.py
```

Then open http://localhost:8000. It runs with sample data, so you can try every page without signing in, and nothing touches real students' data.

## Contributing

Ideas, bug reports and pull requests are welcome. Start with [CONTRIBUTING.md](.github/CONTRIBUTING.md). If you find a security problem, please report it privately as described in [SECURITY.md](.github/SECURITY.md).

## License

All rights reserved. The code is public so people can see how it works and help improve it, but it may not be copied or reused elsewhere without permission. By sending a pull request, you agree that your change may be used in Travel Saathi.
