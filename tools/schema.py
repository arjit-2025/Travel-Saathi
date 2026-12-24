# -*- coding: utf-8 -*-
"""Write supabase/SCHEMA.md: what the database holds today, worked out from every file in supabase/updates/ in order.
Run it after adding a database update:   tools\\.venv\\Scripts\\python tools\\schema.py
"""
import pathlib, re, sys

import pglast
from pglast import enums

ROOT = pathlib.Path(__file__).resolve().parent.parent
UPDATES = ROOT / "supabase" / "updates"
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

INTRO = """# Travel Saathi database (Supabase project `euffabiywfsfnfcwvjjg`)

The parts below "Tables" are made by `tools/schema.py` from `supabase/updates/` (setup first, then update 1, 2, …).
Don't edit them by hand: after adding an update, run the tool again.

## How it fits together
- **The site talks to Supabase with the public (publishable) key.** Every table in `public` has row security, so a visitor
  or student can only read or change what the rules below allow. Anything sensitive goes through "security definer"
  functions that check who is asking. The `private` schema can't be reached from the site at all.
- **Who sees what** (updates 18 and 19). Women-only pools show only to women. A student sees every pool they're in, and the pools still to come unless someone in it
  blocked them or was blocked by them (`pool_on_my_board`); and the names of hosts on that board, co-riders and people
  they blocked (`can_see_name`). Visitors only get `visitor_pools()`. A new table or function that shows a student's
  pool, name or number must keep to the same rules (`is_student`, `is_suspended`, `blocked_either_way`).
- **Who's waiting for a trip** (update 21). `students_waiting()` tells a signed-in student how many others set an alert
  for such a trip and have no ride that way on that day yet: a number, never who. Only alerts between two common places
  count (`common_place`, the same list as `SPOTS` in the app), and a block makes no difference to the number: otherwise
  it would show where somebody lives, or when they travel.
- **Feature check.** On start the app calls `db_features()` to see which updates are installed (`version` plus one flag
  per feature, read in the app with `featureKnown()` or `hasFeature()`). Each update raises `version` and adds its flag.
- **Settings.** Timings such as `cleanupDays`, `reminderHours` and `chatGraceHours` come from `app_settings()` /
  `setting_int(name)`, so they're changed in one place.
- **Emails and phone notifications.** Things to tell students become rows in `notifications` (and trip reminders come
  from `pool_members`). Timers run every minute and, only when something is waiting, call the Edge Functions
  `send-emails` (Resend) and `send-push` (Web Push) with a secret kept in `private.email_worker`. The functions take
  work with `email_queue_take` / `push_queue_take`, and put failures back with `email_queue_release` / `push_report`
  (tried up to 3 times; if a function stops halfway, unsent ones go back too). Chat messages ring on phones without a
  row in `notifications`: `private.chat_rings` says when each student's phone is due (update 20).
- **A pool's time** changes only through `change_pool_time()` (update 20). `pools.moves` keeps the times before,
  `pool_members.time_ok` the time each rider agreed to.
- **Nightly clean-up** (`cleanup_old_data`, 21:30 UTC = 3:00 am in India): saves ride history for Wrapped
  (`archive_departed_rides`, refreshed every night until the pool is deleted), then deletes pools, chats and
  notifications older than `cleanupDays`, old reports and dates of gender changes, expired alerts, ride history and
  thanks older than 400 days and unfinished sign-ups.
- **Edge Functions** live in `supabase/functions/`. They are pasted into Supabase > Edge Functions with "Verify JWT" off.

## How to add a database update
1. New file `supabase/updates/supabase-update-N.sql`, written like the others: a short plain-words header, a check that
   update N-1 ran, everything between `begin;` and `commit;`, and safe to run twice (`if not exists`, `create or replace`).
2. In it, re-create `db_features()` with `'version', N` and a new flag for the feature; the app checks the flag.
3. Run `tools\\.venv\\Scripts\\python tools\\schema.py` (refreshes this file) and `tools\\.venv\\Scripts\\python tools\\check.py`.
4. Add an "Update N" section to `docs/SETUP.md` (the owner's guide), and pack `tools/build.py --zip updateN` (plus `--functions` if they changed).
5. After the user runs it, check from outside: `db_features()` shows version N, and private data still refuses the public key.
"""

FRIENDLY = {"int4": "integer", "int8": "bigint", "int2": "smallint", "bool": "boolean", "float8": "double precision",
            "float4": "real", "timestamptz": "timestamptz", "timestamp": "timestamp", "varchar": "varchar", "bpchar": "char"}


def label(p):
    if p.name == "supabase-setup.sql":
        return "setup"
    m = re.search(r"update-(\d+)\.sql$", p.name)
    return "update %s" % m.group(1) if m else p.name


def order_key(p):
    if p.name == "supabase-setup.sql":
        return -1
    m = re.search(r"update-(\d+)\.sql$", p.name)
    return int(m.group(1)) if m else 9999


def sval(n):
    return getattr(n, "sval", None) or str(n)


def qual(names):
    parts = [sval(x) for x in names]
    return ".".join(parts if len(parts) > 1 else ["public"] + parts)


def rv(r):
    return "%s.%s" % (r.schemaname or "public", r.relname)


def typename(t):
    if t is None:
        return ""
    names = [sval(x) for x in t.names]
    if names and names[0] == "pg_catalog":
        names = names[1:]
    n = FRIENDLY.get(names[-1], names[-1]) if names else "?"
    if getattr(t, "setof", False):
        n = "setof " + n
    if getattr(t, "arrayBounds", None):
        n += "[]"
    return n


def comment_before(src, loc):
    """The plain-words comment block right above a statement, as one sentence (numbered section titles lose the number)."""
    loc = src.rfind("\n", 0, loc) + 1          # from the start of the statement's line
    lines = src[:loc].rstrip("\n").split("\n")
    got = []
    for line in reversed(lines):
        s = line.strip()
        if not s.startswith("--"):
            break
        text = s[2:].strip()
        if text and not re.fullmatch(r"[-=\s]*", text):
            got.append(text)
    text = " ".join(reversed(got))
    text = re.sub(r"^\d+\.\s+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= 220 else text[:217].rsplit(" ", 1)[0] + "…"


def role_names(grantees):
    out = []
    for g in grantees or ():
        if getattr(g, "rolename", None):
            out.append(g.rolename)
        elif getattr(g, "roletype", None) == enums.RoleSpecType.ROLESPEC_PUBLIC:
            out.append("public")
    return out


def main():
    tables, functions, triggers, cron, policies = {}, {}, {}, {}, {}
    for f in sorted(UPDATES.glob("*.sql"), key=order_key):
        src = f.read_bytes().decode("utf-8")
        where = label(f)
        for m in re.finditer(r"cron\.schedule\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']*)'", src):
            cron[m.group(1)] = {"when": m.group(2), "where": where, "what": "runs `%s`" % m.group(3)}
        for m in re.finditer(r"cron\.unschedule\(\s*'([^']+)'", src):
            if cron.get(m.group(1), {}).get("where") != where:
                cron.pop(m.group(1), None)
        # triggers by text too, so ones made inside a do $$ … $$ block (only if a table exists) are found
        for m in re.finditer(r"create trigger (\w+)\s+(before|after|instead of)\s+(.+?)\s+on\s+([\w.]+)\s+for each (?:row|statement)\s+execute (?:function|procedure)\s+([\w.]+)",
                             src, re.I | re.S):
            tbl = m.group(4) if "." in m.group(4) else "public." + m.group(4)
            fn = m.group(5) if "." in m.group(5) else "public." + m.group(5)
            triggers[m.group(1)] = {"on": tbl, "when": "%s %s" % (m.group(2).lower(), re.sub(r"\s+", " ", m.group(3).lower())), "runs": fn, "where": where}
        for s in pglast.parse_sql(src):
            n = s.stmt
            kind = type(n).__name__
            try:
                if kind == "CreateStmt":
                    name = rv(n.relation)
                    t = tables.setdefault(name, {"cols": [], "made": where, "changed": [], "rls": False})
                    for e in n.tableElts or ():
                        if type(e).__name__ == "ColumnDef" and e.colname not in [c[0] for c in t["cols"]]:
                            t["cols"].append((e.colname, typename(e.typeName)))
                elif kind == "AlterTableStmt" and n.objtype == enums.ObjectType.OBJECT_TABLE:
                    name = rv(n.relation)
                    t = tables.setdefault(name, {"cols": [], "made": "?", "changed": [], "rls": False})
                    for c in n.cmds or ():
                        st = c.subtype
                        if st == enums.AlterTableType.AT_AddColumn and type(c.def_).__name__ == "ColumnDef":
                            if c.def_.colname not in [x[0] for x in t["cols"]]:
                                t["cols"].append((c.def_.colname, typename(c.def_.typeName)))
                                if where not in t["changed"] and where != t["made"]:
                                    t["changed"].append(where)
                        elif st == enums.AlterTableType.AT_DropColumn:
                            t["cols"] = [x for x in t["cols"] if x[0] != c.name]
                        elif st == enums.AlterTableType.AT_EnableRowSecurity:
                            t["rls"] = True
                elif kind == "CreatePolicyStmt":
                    roles = role_names(n.roles) or ["public"]
                    policies.setdefault(rv(n.table), {})[n.policy_name] = (n.cmd_name or "all", roles, where)
                elif kind == "DropStmt" and n.removeType == enums.ObjectType.OBJECT_POLICY:
                    for obj in n.objects or ():
                        parts = [sval(x) for x in obj]
                        tname = "%s.%s" % (("public",) + tuple(parts[:-1]))[-2:] if len(parts) == 2 else ".".join(parts[:-1])
                        policies.get(tname if "." in tname else "public." + tname, {}).pop(parts[-1], None)
                elif kind == "CreateFunctionStmt":
                    name = qual(n.funcname)
                    args = []
                    for prm in n.parameters or ():
                        if prm.mode in (enums.FunctionParameterMode.FUNC_PARAM_OUT, enums.FunctionParameterMode.FUNC_PARAM_TABLE):
                            continue
                        args.append(((prm.name + " ") if prm.name else "") + typename(prm.argType))
                    opts = {o.defname: o.arg for o in (n.options or ())}
                    lang = sval(opts["language"]) if "language" in opts else "?"
                    definer = bool(getattr(opts.get("security"), "boolval", False))
                    prev = functions.get(name)
                    functions[name] = {"args": ", ".join(args), "returns": typename(n.returnType) or "trigger",
                                       "lang": lang, "definer": definer, "where": where,
                                       "made": prev["made"] if prev else where,
                                       "what": comment_before(src, s.stmt_location) or (prev["what"] if prev else ""),
                                       "who": prev["who"] if prev else {"public", "anon", "authenticated"}}
                elif kind == "GrantStmt" and n.objtype in (enums.ObjectType.OBJECT_FUNCTION, enums.ObjectType.OBJECT_ROUTINE):
                    roles = role_names(n.grantees)
                    for obj in n.objects or ():
                        name = qual(obj.objname)
                        if name in functions:
                            who = functions[name]["who"]
                            for r in roles:
                                (who.add if n.is_grant else who.discard)(r)
                elif kind == "CreateTrigStmt":
                    timing = "before" if n.timing & 2 else ("instead of" if n.timing & 64 else "after")
                    ev = [e for bit, e in ((4, "insert"), (16, "update"), (8, "delete"), (32, "truncate")) if n.events & bit]
                    triggers[n.trigname] = {"on": rv(n.relation), "when": "%s %s" % (timing, " or ".join(ev)), "runs": qual(n.funcname), "where": where}
                elif kind == "DropStmt" and n.removeType == enums.ObjectType.OBJECT_FUNCTION:
                    for obj in n.objects or ():
                        functions.pop(qual(obj.objname), None)
            except Exception as e:  # one odd statement shouldn't stop the summary
                print("schema: skipped a %s in %s (%s)" % (kind, f.name, e))

    def who_text(fn):
        w = fn["who"]
        if fn["returns"] == "trigger":
            return "trigger only"
        if "public" in w or "anon" in w:
            return "anyone"
        if "authenticated" in w:
            return "signed-in students"
        return "server only"

    out = [INTRO, "## Tables", ""]
    for name in sorted(tables, key=lambda x: (not x.startswith("public."), x)):
        t = tables[name]
        changed = (" · changed in " + ", ".join(t["changed"])) if t["changed"] else ""
        out.append("### `%s` (made in %s%s)" % (name, t["made"], changed))
        out.append("Columns: " + ", ".join("`%s` %s" % c for c in t["cols"]))
        if name.startswith("public."):
            ps = policies.get(name, {})
            rules = "; ".join('"%s" (%s, %s)' % (pn, cmd, "/".join(r)) for pn, (cmd, r, _) in sorted(ps.items()))
            out.append("Row security: %s.%s" % ("on" if t["rls"] else "OFF", (" Rules: " + rules) if rules else " No rules: only functions reach it."))
        out.append("")
    out += ["## Functions", "", "Who can call (with the site's public key): **anyone** (also signed-out visitors), **signed-in students**, "
            "**server only** (timers, Edge Functions, other database code) or **trigger only**. "
            "Functions that run as owner still check inside who is asking (for example `auth.uid()`).", "",
            "| function | who can call | runs as owner | what it does | last changed |", "| --- | --- | --- | --- | --- |"]
    for name in sorted(functions):
        fn = functions[name]
        out.append("| `%s(%s)` → %s | %s | %s | %s | %s |" % (name, fn["args"], fn["returns"], who_text(fn), "yes" if fn["definer"] else "no",
                                                         (fn["what"] or "").replace("|", "/"), fn["where"]))
    out += ["", "## Triggers", "", "| trigger | on | when | runs | added |", "| --- | --- | --- | --- | --- |"]
    for name in sorted(triggers):
        t = triggers[name]
        out.append("| `%s` | `%s` | %s | `%s` | %s |" % (name, t["on"], t["when"], t["runs"], t["where"]))
    out += ["", "## Timers (pg_cron, times in UTC)", "", "| job | when | what | last set in |", "| --- | --- | --- | --- |"]
    for name in sorted(cron):
        c = cron[name]
        out.append("| `%s` | `%s` | %s | %s |" % (name, c["when"], c["what"].replace("|", "/"), c["where"]))
    out.append("")
    (ROOT / "supabase" / "SCHEMA.md").write_bytes("\n".join(out).encode("utf-8"))
    print("supabase/SCHEMA.md: %d tables, %d functions, %d triggers, %d timers" % (len(tables), len(functions), len(triggers), len(cron)))


if __name__ == "__main__":
    main()
