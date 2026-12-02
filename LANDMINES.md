# BB GRAPHIC SYSTEM — LANDMINES

Registered faults for `~/bb-graphic-system/index.html` (live at
businessboosterlk.github.io/bb-graphic-system/).
Prefix `L-GFX-`. Never delete an entry. Mark it FIXED with the commit sha.

Created 2026-07-30 during the first full audit of this system.

---

## L-GFX-001 · base64 images live in a Postgres text column · OPEN
`graphic_projects.image_url` holds a full base64 data URI, not a link.
Measured 2026-07-30: 363 rows, 361 images, **86 MB of image bytes on active
(non-archived) projects**, table total 91 MB. Largest single image 5,345 kB.

Any query that does not name its columns drags every image across the wire.
**Rule: never `select=*` on `graphic_projects` or `graphic_project_comments`.
Name the columns. `PROJ_LIST_COLS` (line 1154) is the canonical list and it
deliberately excludes `image_url`.**

Partly fixed in 1d64713 (board query, lazy thumbs, `return=minimal` on PATCH,
canvas downscale on upload). See L-GFX-002 and L-GFX-003 for what survived.

The permanent fix is moving images to a Supabase Storage bucket. That is an
infra change and is gated on Thulaib.

**7 Oct 2026, decision 106 (Thulaib: yes).** The storage fix is BUILT: bucket
`graphic-images` and every image writer uploads there first (L-GFX-058). The
old rows (108, 26.5 MB on 7 Oct) are moved by
`~/bb-systems/graphic-images/migrate.mjs`, which the coordinator runs. This
entry closes when that run reports 0 rows still holding a data URL.

## L-GFX-002 · the archive page still runs the original unfixed query · FIXED 2026-08-20 (`0d12701`)
**Heading corrected 2026-10-06 (L-GFX-056).** It said OPEN for seven weeks after
`0d12701` closed it. `loadArchived()` names its columns: `PROJ_LIST_COLS` plus
`completed_at`, never `image_url`. The text below is the fault as first found.

`loadArchived()` line 2055:
`sbGet('graphic_projects','?is_archived=eq.true&order=updated_at.desc')` —
no column list, so it pulls `image_url` for every archived project. The render
directly below (lines 2067-2076) uses six fields and never touches the image.

This is the exact bug 1d64713 fixed on the board, left live on this page.
Cheap today only because there is **1** archived row (223 kB). It grows by the
full size of every image the team ever archives.

## L-GFX-003 · project comments fetch their images eagerly · OPEN (latent)
`openProjectDetail()` line 1623 fetches `graphic_project_comments` with no
column list. That table has an `image_url` text column (written at line 1769,
rendered inline at line 1645 capped to 200px on screen).

Costs nothing today because the table has **0 rows**. It becomes L-GFX-002
again the first time a designer attaches an image to a comment.

## L-GFX-004 · compression works, but not to the figure in memory · OPEN
`compressImageDataUrl()` (line 1409) downscales to 1400px JPEG q0.82. The
memory note records "9.3 MB → 86 KB verified" — that was **one sample**, not
the typical result.

Measured distribution 2026-07-30 across 361 images:

| band | images | bytes |
|---|---|---|
| over 2 MB | 2 | 10,039 kB |
| 1-2 MB | 6 | 8,747 kB |
| 200-500 KB | 177 | 40 MB |
| under 200 KB | 176 | 29 MB |

The 8 images over 1 MB are the pre-compression ones named in the old note.
The other 353 average roughly 200 KB, not 86 KB. Quote the band table, never
the 86 KB figure.

## L-GFX-005 · thumbnails fetch the full-size original · FIXED + LIVE 2026-08-20 (`941a87a`) · edit path reopened it, closed again 2026-10-06 (L-GFX-049)
**Status corrected 2026-10-06 (L-GFX-056).** `941a87a` added `thumb_url` and the
board reads the thumbnail first, so the heading's FIXED is true for the board.
The "Keep it OPEN" note in the board clear section was written an hour BEFORE
`941a87a` and is superseded. The edit form then reopened the fault for every
post with an image: see L-GFX-049. The text below is the fault as first found.

There is no thumbnail column. `observeLazyThumbs()` (lines 1177-1194) fetches
the **whole** base64 image per card to fill an `img.lazy-thumb`, with
`rootMargin:250px`, and caches every one in `IMG_CACHE` for the session.

The board query itself is genuinely fixed (362 rows of list columns measured at
10 kB of text). The remaining slowness the designers feel is here: scrolling a
full board walks up to 86 MB, one request per card. Designers are scoped to
their own work (8aeb61c) so they see a subset; heads see all 362.

Cannot be fixed without either a new thumbnail column or the Storage bucket.
Both need Thulaib's sign-off.

## L-GFX-006 · a shared Supabase Auth password is hardcoded in public source · CLOSED 2026-10-07 (code); password change OPEN
**7 Oct 2026, Thulaib's go (bb_pending 96):** GAPP and the silent sign-in are gone from the page. Measured first: the public key already
holds every right this app uses, so the app now reads and writes with the public key only (107 projects load, 0 auth calls, every
write table answers 204 on a no-op). The account itself is Nirvana's own Leads sign-in, so it cannot be deleted: its password must
be changed by Thulaib and its old sessions revoked, because the old password stays in git history and in every earlier deploy.

Line 937: `const GAPP = { email:'nirvana@bb-leads.app', password:'pin2222secure' };`
served on a public GitHub Pages URL. The app silently signs in as this one
shared account for every user; the name+PIN screen is local only.

Second-order fault: `gBearer()` (line 948) falls back to the anon key when
`gLogin()` fails. If that account's password ever changes, the app degrades
silently to anon reads and every authenticated-only table starts returning 401.

This is the role-floor (Mold 6) item. **Not to be touched without Thulaib's
per-system go.** Related: L-CC-001 in the Command Centre register.

## L-GFX-012 · the live system FAILS BB's own quality gate · CLOSED 2026-10-07: guard.py passes with no GUARD-ALLOW (one warning left: the PIN table, L-016w, closed only by per-person sign-in)
`guard.py` was updated on this machine (mtime 2026-08-12 11:00) and now hard-fails
rule **L-015, a live credential written into a page that ships**:

```
FAIL L-015 a password literal in the source: password:'pin2222secure'
FAIL L-015 a password sign-in from the page in the source: grant_type=password
```

**This fails on the pristine live file too** (sha `d9747f1`), not just on any
change. Verified by running guard against both. It is L-GFX-006 promoted from a
note to a gate failure.

Practical effect: by BB's own rules this system cannot ship until the credential
is removed or an explicit `GUARD-ALLOW L-015` exemption is written in (guard
honours that marker within 2500 characters of the hit — see guard.py line 171).

**🔴 THE GROUNDS OF THAT SIGN-OFF ARE FALSE. MEASURED 2026-09-07.** The
exemption was taken on the stated basis that the published password "grants
exactly what this app's own tables already allow". It does not. Measured
against live policies and row counts:

| table | rows | policy | anon can read | that password can read |
|---|---|---|---|---|
| clients | 27 | `public access` + `authenticated_all` | yes | yes |
| graphic_projects | 63 | `anon_read` + `public_all` | yes | yes |
| **invoices** | **184** | `authenticated_all` ONLY | **no** | **all 184** |
| **costs** | **163** | `authenticated_all` ONLY | **no** | **all 163** |

The finance tables carry an authenticated-only policy. That published password
grants the `authenticated` role. So it grants strictly MORE than anon: every
invoice and every cost in the business, to anyone who opens the page and reads
the source, from anywhere, with no need to touch this app at all. It is also a
named person's account.

The SMM Workspace removed this same session for this same reason and its own
comment says so. **The sign-off predates that discovery, so it needs re-taking
rather than assuming.** Raised with Thulaib 2026-09-07. Found by the
cross-system scan chat, confirmed here independently against the database.

**Thulaib chose the exemption on 2026-08-14 (Option A) so the team was not
blocked.** A `GUARD-ALLOW L-015` block now sits above `GAPP` and guard passes.
It is a DEFERRAL WITH AN OWNER, not a fix. The real fix is the role-floor work. Adding freelancer logins
(Abilashan) raises the stakes, since more people now hold a login that rides on
one shared password published in a public repo.

## L-GFX-008 · one failed query empties EVERY list · FIXED + LIVE 2026-08-14 (`9d7f6c4`) · SECOND OCCURRENCE
Reported from the field 2026-08-10: Suhana cannot pick a client when adding a
Weekly Plan or Pipeline task. Second time this symptom has hit. First time was
2026-06-22 (see "why it came back" below).

**Root cause, reproduced and measured 2026-08-10 against live code (sha d9747f1):**

`loadAll()` line 1160 runs four queries under a single `Promise.all`. That is
all-or-nothing: if ANY ONE of them rejects, the whole thing throws to the catch
on line 1172 and **none** of the four state arrays get assigned. `clients` stays
at whatever it was, which on first load is `[]`.

Measured, by rejecting only the big `graphic_projects` list query (a dropped
connection) and leaving `clients` perfectly reachable:

| measurement | result |
|---|---|
| `loadAll()` normal duration | 591 ms |
| clients loaded normally | 24 |
| **clients after ONE unrelated query failed** | **0** |
| toasts shown to the user | **0** |
| console errors | 1 (invisible to her) |
| Add Task dropdown | **`["Select Client"]`** — matches the screenshot exactly |

The query most likely to fail is the heaviest one: 362 project rows, bloated by
the 346 duplicates in L-GFX-010. **So the performance landmine is what triggers
the dropdown bug.** They are one fault, not two. State stays wrong until a later
180-second refresh happens to succeed.

**DISPROVEN — do not re-chase these.** An earlier version of this entry blamed
silent-auth/JWT failure. That was written from reading the code, not from
measurement, and it is WRONG. Measured:
- Forcing an invalid JWT does NOT break the read. `sbGet` line 975 retries after
  a fresh `gLogin()` and recovers.
- Even with `gLogin()` failing outright, `clients` still returns all 24 rows,
  because `clients` carries a `public access` policy `FOR ALL TO public`
  alongside `authenticated_all`. Anon reads work.
- `wpPopulateClients()` (line 2353) rebuilds the list on EVERY modal open, so it
  does self-heal — as soon as `clients` is non-empty. It is not a one-shot.

Likely already caused bad data: projects 438 and 439, created by DINUKA on
29 July with `client_name` NULL and "Waverley" typed into the title instead.

**Why it came back.** 2026-06-22 commit `06109a9` fixed the same symptom after
the `clients` table was locked to authenticated, by adding silent auth. That fix
addressed the trigger of the day and never touched the failure MODE: a read that
fails still renders as an empty dropdown with nothing shown to the user. The
lesson was never written to `~/bb-web-learnings.md` — grep for "silent auth",
"RLS lockdown" or "clients stays readable" returns **zero** hits, and the whole
Graphic System appears only twice in 1,898 lines. The fix lived in a git commit
message; the learning was never captured. See L-GFX-011.

**Fix applied 2026-08-10 (built and verified, awaiting deploy):**
1. `Promise.allSettled` in `loadAll()`; each array assigned only on its own
   success, last-known-good kept otherwise.
2. A failed read now toasts: "Could not refresh <what>. Showing last known data."
3. Same treatment for the second instance of the pattern in `openProjectDetail()`
   (line ~1622), where a failed comments read stopped the modal opening at all
   with no message.

Regression test, run against the fix, same reproduction as above:

| | before | after |
|---|---|---|
| clients after the projects query is dropped | 0 | **24** |
| Add Task dropdown | `["Select Client"]` | **25 options, WAVERLEY present** |
| told the user | nothing | **"Could not refresh projects. Showing last known data."** |

**Still open, deliberately not changed:** `sbGet` still returns a PostgREST error
object on failure rather than signalling it, so `Array.isArray(x)?x:[]` guards
elsewhere (`loadArchived` 2055, `renderAnalytics` 2093, `loadClients`, the weekly
plan read 2271) can still turn a failed read into a convincing empty state.
Changing `sbGet`'s contract would alter behaviour across every caller at once, so
it needs its own change with its own verification. **This is the same bug class,
still live on those pages.**

## L-GFX-011 · the learning loop had no write step · OPEN
The 2026-06-22 client-dropdown incident was fixed in code and never recorded in
`~/bb-web-learnings.md`. Same for the whole Graphic System: 2 mentions in 1,898
lines, despite this being the system where the base64 landmine was found.

A fix that lives only in a commit message is not a learning. The next session
starts from the learnings file and the memory index, neither of which knew this
had happened before, so the same class of bug was free to return through a
different door.

**Rule going forward: no fix is finished until the lesson is written where the
next session will actually read it** — `~/bb-web-learnings.md` for web/system
work, this file for a system-specific trap, and the memory index if it changes
how BB operates. Verify by grepping for the lesson afterwards, not by intending
to write it.

Related failure of the same kind: an earlier version of L-GFX-008 above stated
fabricated measurements ("captured live", "measured") for tests that were never
run. Corrected 2026-08-10. **A register entry must say what was SEEN. If it was
reasoned from reading code, it must say so.**

## L-GFX-009 · the designer list was hardcoded in EIGHT places · FIXED + LIVE 2026-08-14 (`9d7f6c4`)
Adding or removing a designer meant hand-editing 8 separate spots: three filter
dropdowns (565, 646, 838), the assign dropdown (735, keyed on team_member_id),
`USERS` (955), the private map in `designerScope()` (1140), the Daily Pillars
array (2010), and two bulk-add row templates (2449, 2535).

That is why RUKSHAN survived his own replacement: commit 947d366 swapped him for
Dinuka in the app but left `team_members.active = true` and 27 weekly-plan rows
behind. Ghosts are the signature of this pattern.

Replaced with one `DESIGNERS` array plus `fillDesignerSelects()`, which renders
every `<select data-designers="placeholder">` at boot and after each bulk row.
**Add or remove a designer HERE ONLY.**

Side fix that came free: the edit form set `projDesigner.value` from
`assigned_designer_id`, which is NULL on 346 live rows, so a project with a
designer rendered as "Unassigned". The select is now keyed on the NAME (the
value every filter and scope check already used), with the id in `data-id`.

## L-GFX-010 · 346 duplicate projects from one bulk add · FIXED + LIVE 2026-08-20 (`941a87a`)
`SQUARE 1 AI` holds 346 active projects created on 2026-07-02 by SUHANA from
**17 distinct titles** — roughly 20 copies of each. They are 346 of the 362
projects on the entire board and a large share of the 86 MB in L-GFX-001.

Not touched: live data, Thulaib's call. A bulk-add dedup guard was added for
the weekly plan in a5f0c68 but `graphic_projects` bulk add has no equivalent.

## L-GFX-007 · no self-test harness · FIXED + LIVE 2026-08-21 (`a8f851d`)
This system has no equivalent of Section 12 in
`~/bb-systems/master-skeleton/bb-master-skeleton.html`. Confirmed by grep:
zero hits for `runSelfTest`.

Note the skeleton's harness cannot be copy-pasted. It is welded to the
skeleton's own model (`DB._d`, `CFG`, `signIn`, `invBalance`, `spread`). This
app's state is live Supabase, so a harness here must stub `sbPost`/`sbPatch`/
`sbDel` to record-and-refuse, snapshot the in-memory arrays, and restore —
otherwise the harness writes to live client data.

## L-GFX-013 · THE REAL CAUSE of the empty client dropdown · FIXED + LIVE 2026-08-20 (`a940b20`)
A temporal dead zone error on the session-restore path.

The restore block sat at line ~1247 and called `showApp()` -> `loadAll()`.
`loadAll`'s first statement reads `PROJ_LIST_COLS`, a **`const` declared ~80
lines BELOW it** (line 1329). A `const` is unreachable until its own line
executes, so every session restore threw:

```
ReferenceError: Cannot access 'PROJ_LIST_COLS' before initialization
    at loadAll  <- showApp  <- the boot IIFE
```

`loadAll` never ran at all. `clients` stayed `[]`. Add Task had nothing to pick.

**Why it read as random, and why it survived two investigations:**

| path | what happens | result |
|---|---|---|
| Sign in fresh | `attemptLogin()` calls `showApp()` long after the script finished evaluating | **works** |
| **Reload with a saved session** | boot block runs mid-script, const not initialised yet | **empty board** |

Live since `1d64713` (2 July), when `PROJ_LIST_COLS` was introduced. Captured
from the live browser console on 2026-08-20, not reasoned from source.

**Honest correction to L-GFX-008.** The `Promise.allSettled` work in `9d7f6c4`
fixed a real and separate failure mode, but it was NOT what Suhana hit and it did
not fix this. The throw happened inside the old `try/catch` and became one
`console.error` nobody reads. **Making failures visible is what surfaced this**,
which is the entire argument for not swallowing errors.

**Fix:** the session-restore block moved to the very END of the script, below
every declaration it touches, with a comment telling the next person not to move
it back. It is now wrapped in `try/catch` so a failed restore clears the bad
session and lands the person on the login door instead of a half-opened app.

**Verified on the LIVE site**, real reload with a saved session, nothing stubbed:
restored as Suhana, 24 clients, 362 projects, Add Task 24 clients, Add Post 24
clients, zero console errors.

**THE RULE THIS LEAVES:** in a single-file app, anything that RUNS at parse time
must sit below everything it reads. Function declarations hoist; `const` and
`let` do not. Grep for top-level IIFEs and check what they call.

## L-GFX-014 · walkthrough · LIVE 2026-08-20 (`47a5902`)
Six cards on first sign-in, greeting by name, skippable, and reopenable forever
from the sidebar. Prior art was the gym member app, NOT BSWL, whose student app
has one static "Getting started" row with no state.

Numbers in the copy are READ from the app (`9 pages` off the nav, `8 columns`
off `STAGES`, client count off the loaded list) because the gym build once said
"four screens" of a five screen app.

**Still owed, per the onboarding standard:** a walkthrough TEACHES, a checklist
CHANGES BEHAVIOUR, and they are two different things. The derived first-week
checklist is NOT built here and was deliberately not faked.

## L-GFX-015 · the whole app was 158px wide on a phone · FIXED 2026-08-20
`.main` (line 133) carries BOTH `margin-left:var(--sidebar-w)` and
`max-width:calc(100vw - var(--sidebar-w))`. The 900px breakpoint reset the
margin but **not the max-width**, so on a 390px screen every page was capped at
390-232 = 158px and the active section rendered at **126px**.

The sidebar is `position:fixed` (line 107) and never in flow, so that cap bought
nothing at any width.

Measured on the LIVE build BEFORE this work, so it is pre-existing, not a
regression: `content_width 158, section_width 126, sidebar_x -232`.

Fix: `.main{margin-left:0;max-width:100vw}` inside the 900px breakpoint.
After: every one of the 8 pages measures **358px** at a 390px viewport, page
`scrollWidth` still 390, no sideways scroll.

**This is why the phone experience felt cramped everywhere, not just on one
page.** Any future `max-width` tied to `--sidebar-w` must be reset at the same
breakpoint that hides the sidebar.

## L-GFX-016 · week keys are stored as SUNDAY, not Monday · OPEN · DO NOT "FIX" CASUALLY
`wpWeekStart` is a local Monday, but every read and write uses
`wpWeekStart.toISOString().slice(0,10)`. `toISOString()` converts to UTC, and
Sri Lanka is UTC+5:30, so **Monday 17 Aug local becomes 2026-08-16, a Sunday.**
Verified: `wpWeekStart_local "Mon Aug 17 2026"`, key used `2026-08-16`, and every
existing row in `graphic_weekly_plan` carries the Sunday key.

Nothing is broken today because loading, saving and the new carry-over all use
the same shifted key, so the app is internally consistent. It matters because:
1. Anyone running the app in a different timezone computes a different key.
2. Any agent or SQL that writes a proper Monday key creates rows the app cannot
   see.

**Changing the key format orphans every existing row.** It needs a data
migration, exactly like the Video System did in `1081365` ("migrate week keys to
Monday and remove the compatibility path") after `5da80a6` ("fix 16 UTC date
bugs"). Do it deliberately or not at all.

## L-GFX-017 · two "+ Add Task" buttons on the Weekly Plan · FIXED 2026-09-07
One in the topbar page-action slot (set in `navigateTo`, ~line 1120) and one in
the section header. Confirmed on the live build before this work, so it is
pre-existing. Harmless, both call `wpOpenAdd()`, but it looks unfinished.

**FIXED 2026-09-07.** The section-header copy is gone and the topbar slot keeps
it, which is what every other page does. `.topbar-actions` has no rule hiding it
on a narrow screen, so the phone keeps the button. The check counts the buttons
**on the Weekly Plan itself**: the first version of it ran on the dashboard,
found zero and passed for the wrong reason, which is the "a check that passes
because it could not find its target" trap in this register's own words.

## L-GFX-018 · guard.py does not check CSS · CLOSED 2026-08-21 (check now in the harness)
While building the weekly grid an edit left a CSS comment unterminated
(`/* WELCOME WALKTHROUGH` with no `*/`), which silently swallowed the entire
`.gd-wrap` rule set. **`guard.py` passed**, because it only parses JavaScript.

Caught by counting `/*` against `*/` inside every `<style>` block: 38 vs 37.
That check is now part of the build routine for this system. Same family as
[[checks-must-watch-the-right-surface]]: ask what the checker actually READ.

## BOARD CLEARED 2026-08-20 for the September restart

Thulaib's call. `graphic_projects` 363 -> 0, `graphic_stage_history` 439 -> 0,
`graphic_project_comments` 0 -> 0. **`graphic_weekly_plan` (137 rows) was NOT
touched** and still holds the live week.

Backed up first and verified against the live tables, not assumed:
`~/Downloads/bb-graphic-backup-20260820-2231/` — 363 rows, 361 images, 86.7 MB,
plus a RESTORE-README.md with the exact restore command.

**A caught failure worth keeping.** The first backup of `graphic_projects`
returned a 100-byte file that `json.load` happily parsed. It was
`{"code":"57014","message":"canceling statement due to statement timeout"}` —
a 4-key error object, so a naive `len()` reported "4 rows". A single request for
87 MB exceeds the statement timeout. Fixed by paginating in batches of 10.
**Counting the rows caught it. An exit code would not have.**

### What this RESOLVES

- **L-GFX-001** (86 MB of base64 in a text column) — the data is gone.
  `graphic_projects` is **1512 kB**, down from 91 MB. Autovacuum reclaimed it on
  its own at 05:01 UTC, so no VACUUM FULL was needed.
- **L-GFX-004** (the 86 KB compression claim) — moot, no images left. The band
  table stands as the record of what compression really produced.
- **L-GFX-005** (thumbnails fetch full-size originals) — no thumbnails to fetch.
  **The underlying fault is NOT fixed.** There is still no thumbnail column, so
  this returns as soon as the team uploads designs again. Keep it OPEN.
  *(Superseded 2026-08-21 by `941a87a`, which added `thumb_url` an hour after
  this note. See the L-GFX-005 heading.)*
- **L-GFX-010** (346 duplicate SQUARE 1 AI rows) — gone. **The bulk-add path
  still has no dedup guard**, so it can happen again. Keep it OPEN.

### Measured after

| | before | after |
|---|---|---|
| `loadAll()` median | 591 ms (362 projects) | **285 ms** |
| `graphic_projects` on disk | 91 MB | **1512 kB** |
| board | 362 cards | 0, empty states on every page |
| clients | 24 | **24, untouched** |
| console errors | 0 | 0 |

**Still true and still owed:** L-GFX-005 and L-GFX-010 are dormant, not fixed.
The first bulk add of September can recreate both. A thumbnail column or the
Storage bucket, and a dedup guard on `graphic_projects` bulk add, are the real
fixes.

---

## ROSTER as deployed 2026-08-14 (`9d7f6c4`)
Graphic designers in the system are **Suhana** (staff, `team_member_id` 3) and
**Abilashan** (freelancer, PIN 5555, `team_member_id` null).

**Open discrepancy, raised with Thulaib and not resolved:** the Client Allocation
Master PDF he supplied the same day lists **Farhath** with 10 clients / 112 posts
as one of two staff designers, and does not mention Abilashan. Thulaib then said
twice that the two designers are Suhana and Abilashan. The app follows his spoken
instruction; the PDF has not been reissued. If Farhath is real, he is one line in
`DESIGNERS` plus a `USERS` entry.

**PINs 5555 (Abilashan) was chosen by me as a placeholder and never confirmed.**

## PENDING DB WRITES — approved by nobody yet, deliberately NOT run
None of these were executed. The app change went live without them, which is safe
because scoping runs on the NAME, not `team_member_id`.
- `team_members`: no row for ABILASHAN. Add one (role 'Graphic Designer').
- `team_members` id 16 DINUKA still `active = true`.
- `team_members` id 4 RUKSHAN still `active = true`, replaced 28 July, and still
  holds 27 `graphic_weekly_plan` rows.
- `graphic_projects` 438 and 439 still `assigned_designer = 'Dinuka'` with
  `client_name` NULL. Both are Waverley by title.

---

## 2026-08-20 · both regrowth traps disarmed (`941a87a`)

**L-GFX-010, dedup on projects bulk add.** Key is title + client + target month
+ year, lowercased and trimmed. It deliberately excludes designer and priority:
the same post for the same client in the same month is the same post, whoever it
was handed to. It checks BOTH what is already on the board AND what has already
been added inside the same batch. The in-batch half is the one that mattered:
346 rows from 17 titles is a Save pressed repeatedly, not 346 typos, and the
weekly plan guard in `a5f0c68` does NOT have that half.

Measured live: 3 rows submitted with one repeated -> 2 inserted, toast read
"2 posts added, 1 duplicate skipped". Locally with a richer batch: 6 submitted
(1 already on the board, 2 in-batch pairs) -> 3 inserted, 3 skipped.

**L-GFX-005, real thumbnails.** New nullable column `graphic_projects.thumb_url`
(rollback: `alter table graphic_projects drop column thumb_url`). A 360px q0.62
copy is written at the same moment as the 1400px image, on every path that
stores one: single add, edit, detail upload, bulk add. The lazy loader requests
`thumb_url,image_url` and prefers the thumb, so any row predating the column
still renders.

Measured on a deliberately incompressible 2000x2000 image: 1124 KB -> 49 KB,
23x smaller. On a flat-colour 1200x1200: 12 KB -> 2 KB.

### STILL NOT FIXED, and it is the real cure
Images are **still base64 in Postgres**. The Storage bucket needs dashboard or
service_role access, which is not reachable from this session, so it remains
Thulaib's to do. Until then the table still grows with every upload, roughly 20x
slower than before but in the same direction. L-GFX-001 stays OPEN.

---

## 2026-08-21 · the harness exists, and it was proven (`a8f851d`)

37 checks. `?selftest` in the URL, or `runSelfTest()` in the console. 37/37 green
on live.

**Safety, because this app's state is a LIVE shared database** and not the local
object the master-skeleton harness owns: every write function is swapped for a
recorder and restored in a `finally`; the arrays, the signed-in user and the
current page are snapshotted and put back. Verified state identical before and
after, zero writes leaving the browser.

**Ten of the checks are REGRESSION checks** for bugs that reached the team:
L-GFX-002, L-GFX-005, L-GFX-008 (x2), L-GFX-010 (x4 incl. behaviour),
L-GFX-013 (x2), plus L-GFX-015 on layout. Each cost a field report. **Do not
delete one for looking redundant.**

### It was PROVEN, not assumed
Three regressions were reintroduced into a scratch copy: `Promise.all` back in
`loadAll`, the dedup guard deleted, and the archive `select` stripped.
**`guard.py` passed that broken file** — which is the whole argument for having a
harness at all. The harness caught all three, and only those three.

### THREE FLAWS IN THE HARNESS ITSELF, all found by breaking the app on purpose
1. **One throwing check aborted the run.** 15 of 35 checks never executed, and
   the report said only "Harness completed without throwing: false". Same
   all-or-nothing shape as L-GFX-008. Sections now isolate failures.
2. **The L-GFX-008 check passed for the wrong reason.** It seeded `clients` with
   a row before the test, so "clients is not empty" stayed true even when
   `loadAll` threw and assigned nothing. It now starts from empty, the way a
   real first load does, and asserts the healthy query was APPLIED.
3. **The source-grep checks matched the harness's own text.** The harness sits in
   the page it greps, so `src.indexOf('...select=...')` found the check itself.
   L-GFX-002 went green on a build where it was genuinely broken. Fixed with
   explicit sentinels, and function-level checks now read
   `Function.prototype.toString()`, which cannot collide.

**All three would have shipped a harness reporting ALL GREEN on a broken app.**
A checker nobody has tried to break is not evidence. Break it, watch it fail,
then trust the green.

### How to keep it useful
Every future bug in this system should arrive with a regression check in Section
12 before the fix is called done. That is the difference between a register that
records history and one that prevents it.

---

## 2026-08-21 · the app shell and the phone foundations

Shell 0 of 7 to **7 of 7**. Phone knobs 0 of 9 to **9 of 9**. Harness 40 to
**58**, green at 1280 AND at 390px with `pointer:coarse` true.

## L-GFX-019 · the brief named the wrong build to copy the module from · FIXED
The prior-art gate answered "the best build is bb-video-system", and for FIT
that is right: same posture, same tables, same single-file shape.

**But video's BBF predates the 11 August freeze fix**, the one
`bb-app-foundations` calls "the worst bug this skill has produced": observers
calling `sync()` on every mutation batch while `sync()` reads layout for every
overlay. Measured 2026-08-21:

```
scheduleSync present:  bb-video-system 0 | bb-master-skeleton 0 | restaurant 0
                       gym-skeleton 3 | gym-member-skeleton 3 | bb-smm-workspace 3
```

Porting video verbatim would have shipped a known browser freeze onto the phones
of the people who use this daily. Resolution: the SHAPE, safe-area targets and
app wiring from video; the MODULE INTERNALS from `bb-smm-workspace`, the most
recent port and one of only three files carrying the fix.

**THE RULE: "which build is best" is not one answer. It is best-for-fit and
best-for-correctness, and they can be different files.** Check the specific
defect history of the specific block you are copying, not the reputation of the
file it lives in.

## L-GFX-020 · the sticky topbar scrolled away on a phone · FIXED
`.main` carried `overflow:hidden`, which makes it a **scroll container**, so the
sticky topbar bound to a box that never scrolls while the window did. Measured
at 390px: topbar top went **0 to -284.5** on a 700px scroll. It scrolled clean
off the screen.

This is the exact fault `bb-app-shell` says "shipped broken twice" elsewhere, and
the documented fix applies unchanged: `overflow-x:clip` clips without creating a
scroll container. Now `.main{overflow:visible;overflow-x:clip}`, measured 0 to 0
at both widths.

**The harness could not see this.** It is now check "Layout: the topbar survives
a scroll".

## L-GFX-021 · apply_app_shell.py ships three faults while reporting all green · FIXED
All seven checks flipped to yes while the app was still wrong in three ways a
person would see on their home screen. `bb-app-shell` documents all three; they
were all present here.

1. **The manifest was Total Uplift's, verbatim.** `name: "Total Uplift"`,
   `short_name: "Uplift"`, the gym's description and `#0B1117` colours. The icon
   on a designer's phone would have been labelled **Uplift**. It also declared
   **13 icons while 4 existed**, so nine were dead references including an
   `icon.svg` that exists nowhere.
2. **The icons were the neutral defaults.** Regenerated from `bb-logo.png` with
   `sips` (no Pillow on this Mac), padded on Graphic's own `#0c0d10`, 11 sizes
   plus two maskable.
3. **sw.js was the gym's** (`tu-member-v1`) **and was never registered**, so the
   app installed and the worker never ran. Rewritten as `bb-graphic-v1` and
   registered. It keeps the SMM rule: **never cache the database.** A stale board
   is worse than no board, because somebody ticks a post that already moved on.

Also: the page's `theme-color` meta was the gym's `#0E141B` against Graphic's
`#0c0d10`.

**Two new checks now catch all of it**: "Shell: the manifest names THIS app" and
"Shell: every icon the manifest declares actually exists". Neither existed in any
BB harness before today.

## L-GFX-022 · the two overlay traps, both live in this file · HANDLED
1. **`.sidebar` is permanently `display:flex`** and hidden by
   `translateX(-100%)`, so it has a non-zero rect at all times and a visibility
   test calls it **open forever**. It is deliberately excluded from `OVS`.
2. **`#sidebarOverlay` is a SIBLING of `#sidebar`**, so a generic shield inerts
   the drawer its own backdrop belongs to and the drawer goes dead under the
   thumb. That is what `KEEP='#sidebar'` prevents, and there is now a check
   named "App: the drawer stays usable while its own backdrop is up".

## A check of mine that was wrong at desktop · FIXED
`REGRESSION L-GFX-015` compared the active section against the whole viewport.
Above 900px the sidebar legitimately takes 232px, so it failed on every desktop
run reporting "1000px of 1280px" as though it were the 126-of-390 bug. It now
measures against the space actually available. **A regression check that cries
wolf gets deleted by the next person, which is how the real bug comes back.**

## bb-elevate · what the brief did not ask for and should have

**1. NOBODY IS TOLD HOW TO INSTALL IT, and that is the whole point of the pass.**
The brief's own "what done looks like" opens with "a designer adds the Graphic
System to their home screen". Nothing in the app tells them how. `bb-app-shell`
rule 7 is explicit: tell the person at the TOP of the first screen, with the
share glyph DRAWN, because "tap the share button" means nothing until they can
see which button. Dismissible, and absent once installed.

The shell is now correct and unusable-as-intended: it installs beautifully for
anybody who already knows the gesture. **This is the highest-value thing left and
it is one dismissible banner on the login screen.** Held because the brief scoped
this pass to the foundation layer, and an install prompt is user-facing copy.

**2. No landscape breakpoint.** `bb-video-system` carries
`@media(orientation:landscape) and (max-height:500px)` to shrink the topbar,
because a phone on its side gives up most of its height to chrome. Graphic has
none. A designer checking the board on a rotated phone loses a 60px topbar plus
the inset out of 390px of height.

**3. The service worker caches nothing useful yet.** It is registered and it
correctly refuses to cache the database, but `SHELL` lists four files. The app is
ONE 3,900-line HTML file, which is already in the list as `./`. So offline works,
but the icons and manifest are the only extras. That is correct and worth saying
out loud rather than implying an offline mode nobody tested. **Offline was not
tested in this pass.**

**4. `env()` is still unproven on glass.** The harness asserts the VARIABLE is
wired by pushing `--sat:59px` and watching the chrome move. That proves the
plumbing. It does not prove a real notch, because `env()` cannot be read or faked
from JavaScript. **Only a real handset proves that, and nobody has held one.**

**5. The `?selftest` URL is a foot-gun on a live system.** It runs 59 checks
against whatever is loaded. Every write is stubbed and state is restored, so it
is safe, but it also navigates pages and toggles overlays under the user. It is
fine for Thulaib and wrong for a designer who pastes a link. Not changed, but
worth knowing before that URL is shared.

## L-GFX-023 · six faults in the bulk add paths, found on a deep trace · FIXED 2026-08-31
Asked "is bulk add working perfectly", so the whole path was read line by line
rather than trusting the last green test. Six faults, two of them introduced by
the duplicate fix itself.

1. **`_bulkInserted` never forgot anything.** A post deleted by mistake and
   re-added correctly in the same session was silently skipped as a duplicate.
   Introduced by the 456-duplicate fix. Now `forgetBulkKeyFor(id)` runs on every
   delete and archive, single or bulk.
2. **The key was remembered AFTER the second write.** If the stage-history post
   failed, the project existed but was forgotten, and the next press duplicated
   it. Also introduced by the fix. The key is now remembered the moment the
   project insert returns an id.
3. **A network throw mid-batch was silent.** `sbPost` does not catch; the
   rejection escaped both `finally` blocks. Rows already saved, no toast, modal
   left open, board never refreshed. Per-row try/catch now counts `failed`, the
   toast says "2 posts added, 1 FAILED to save", the modal stays open so the
   failed rows can be retried, and the board still refreshes.
4. **A non-array response was silently uncounted.** RLS or constraint errors
   come back as an object; the row vanished from the count with no mention.
   Now counted as failed and said.
5. **Two em dashes in user-facing toasts**, one on each bulk path. House rule.
6. **`wpBulkSaveAll` had none of the three blocks.** Identical shape to the one
   that produced 456 duplicates: dedup against stale `wpTasks`, live button,
   silence. Now has the re-entrancy flag, the disabled counting button and a
   surviving inserted set. Proven by firing it twice.

Also: `bulkDeleteSelected` did not delete `graphic_project_comments`, so every
bulk delete left orphaned comment rows. The single delete did. Now consistent.

## Archive versus delete · the permission split · LIVE 2026-08-31
Thulaib: a designer should archive, not delete; only SMM and heads delete for
good. `canDeleteForever()` = role in `head`, `graphic_head`, `smm`.

Enforced IN the functions (`deleteProject`, `bulkDeleteSelected`), not only by
hiding buttons, so a stale tab cannot get round it. Archive stays open to
everyone and is reversible from the Archived page via `restoreProject`.
New `bulkArchiveSelected()` is the safe bulk clear for designers.

Verified all four roles side by side with writes stubbed: designer blocked with
a clear message and zero writes, head/graphic_head/smm delete with three writes
each (history, comments, project).

## L-GFX-024 · a runtime clone carried a duplicate id · FIXED 2026-08-31
A Settings sheet module (`BBPUSH`, not written in this stream of work, absent
from the 20-Aug baseline, present in HEAD) injects a "Settings" nav item by
deep-cloning the LAST nav item. That item is Agents, which carries
`<span id="agentBadge">`. The clone kept the id, so the page had two, the
Settings item showed the agent count, and the harness's duplicate-id check went
red.

It was invisible to earlier green runs because the injection fires late and the
harness usually ran first. **A check that depends on timing is a check that
sometimes lies.** The clone now sheds every descendant id.

**Rule: anything that clones DOM must strip descendant ids, not just its own.**

## L-GFX-025 · another session shares this working tree and reverted a fix · OPEN (process)
While verifying 5102ab1 on live, HEAD had moved to e8dc067, a commit from a
different Claude session ("fix: alerts...") working in the SAME directory. Its
rewrite of the BBPUSH inject() block deleted the L-GFX-024 clone-id fix, and the
duplicate agentBadge came straight back on live. It did not touch any other
function of mine (checked: 0 hits on the bulk or permission code).

This is also why bb-web-learnings.md, guard.py and build scripts kept changing
mid-session. Two sessions, one tree, no coordination.

**Rules:** (1) before claiming a deploy is live, compare the live markers to
LOCAL, not to memory of what was pushed: HEAD may not be yours. (2) any fix that
lives inside a block another module owns needs a comment naming the fix, so a
rewrite of that block does not silently drop it. (3) grep the live file for the
CODE, not for a comment phrase: my first check searched the wrong tense and
reported 0 for a fix that was present at the time.
Re-applied with the comment in the commit after e8dc067.

## L-GFX-026 · Daily Pillars never saved, for eleven weeks · FIXED 2026-09-04
Farhath: "the tick gets ticked and then it disappears." Every designer had the
same fault since the 14 June rebuild and nobody reported it.

Root cause: the app wrote `{who, date, item, done}` to `pillars`. That table is
the Command Centre's, shape `id, who, done_ids, top3, updated_at`, UNIQUE(who).
It has no `item` and no `date`. PostgREST rejected every write. The code ignored
the write's result, so the rejection was silent, and the 400ms re-render read
back nothing, so the tick vanished.

Fix: pillars now live in `daily_pillar_state` (`user_name, pillar_date, state
jsonb`, UNIQUE on the pair), the table the Video and SMM systems already use,
via a PostgREST upsert on the pair. The done list is mirrored into the CC
`pillars` table exactly as Video does, so the CC Team page shows the right
count. A failed write now toasts instead of vanishing.

Proven with a REAL round trip, not a stub: tick written, read back true, unticked,
read back false, probe rows deleted. And the exact reported symptom driven
through the real checkbox: still ticked after the 400ms re-render, counter
"1 of 7 done".

**Why it was not caught, honestly.** Every test stubbed writes, by design, so
the harness never once asked the database whether the columns it would write to
exist. It proved the panel rendered seven boxes and that a click called the
right function. It never proved a tick came back. **Schema drift between the
app and a table is invisible to a harness that stubs writes.** New section in
the harness: a read-only probe (`?select=<cols>&limit=0`) for every column the
app writes, in seven tables. Proven to bite: asking for the old shape returns
"column pillars.date does not exist".

## L-GFX-024, second clobber · the fix now lives in owned code · FIXED 2026-09-04
The clone-id fix was removed AGAIN by 4a958a4 (09:43, another session rewriting
the BBPUSH inject() block from its own copy), sixteen minutes after c8e1f87
re-applied it. Re-applying inside their block is futile. The fix now lives in a
standalone MutationObserver in this system's own region, repairs the clone the
moment it appears, and a harness check WAITS for the injection instead of racing
it, so a future drop turns the gate red. 67/67 twice with the injection landed.

---

## L-GFX-028 · undo, and the four copies of one rule

**Added** 2026-09-04 with the undo feature, cast from the Video System mold
(L-VID-025). Same rules: reversal goes through the normal writer, in memory for
this session only, a bulk move is one undo, each post returns to its own
previous stage, reached from a bar, a Pipeline button and Ctrl+Z.

**What this system had that the Video System did not: FOUR writers.** A stage
change was written in four places, each with its own copy of the completed_at
rule, and two of them carried the same comment about the five rows that kept a
false finish time on 2 July:

| Where | |
|---|---|
| `onDrop` | drag and drop |
| `moveStage` | the Previous and Next buttons |
| `quickMove` | the card menu |
| `bulkMoveSelected` | bulk move |

Undo would have been a fifth. All four now call **`gfxSetStage`**, the one
writer, which also records the undo. Four copies of a rule is four chances for
it to drift, and the drift is silent: a job reopened from Approved through the
one path nobody fixed keeps a false finish time.

**I only found the fourth because a check failed.** The patch was written for
three, `quickMove` was invisible until an anchor matched twice. **When a
replacement anchor matches more times than you expect, that is the finding, not
the obstacle.**

**And then my check itself was wrong.** The first version counted
`sbPatch('graphic_projects' ... current_stage` and matched across newlines, so
it counted `gfxSetStage`'s OWN write and failed on correct code. It now counts
the thing that was actually duplicated, the completed_at stamp, and asserts
exactly one copy exists inside the one writer. **A check that cannot tell the
fix from the fault is worse than no check: it trains you to ignore it.**

**Six checks**, 73 passing. Proven live: post 1038 "Puwakaramba" moved
in_progress to first_draft and back, and the history reads
`first_draft (Moved from In Progress) -> in_progress (Undo, back from First Draft)`.

## L-GFX-027 · designer visibility has changed three times, so it lives in ONE function · 2026-09-05
8aeb61c (Aug) scoped each designer to their own work by label. 43d100a
(20 Aug, Thulaib) opened every designer to everything. 5 Sep (Thulaib):
"Farhath sees all work and the other members see only work assigned to them,
like the Video System." Each flip was one body: `scopedProjects(list)`.

**The rule now:** a plain designer sees only rows whose `assigned_designer_id`
is their `team_member_id` (the Video System's id match), falling back to the
label only for rows written before the id was stored. Unassigned work is not
theirs yet, exactly as in Video. `graphic_head`, `smm`, `head` and `brief` see
everything. Designers can still ADD work for any client; the rule governs what
they SEE. Seven call sites in the app: two dashboard counts, the board, the
clients page, Analytics, the archive and the recap (which reads the table
directly, so it scopes its own result). The harness adds five calls of its own.
**Corrected 2026-10-06 (L-GFX-053, L-GFX-056):** this list named the archive
from 5 Sep, but `loadArchived()` never called `scopedProjects` until 6 Oct.

**Why one function matters:** the recap was added after 43d100a and fetched
its own rows, so under the old scoping it would have leaked everyone's month
to a designer. Any NEW surface that reads `graphic_projects` must pass its
list through `scopedProjects`. The harness proves the rule in both directions
with four fixtures (theirs by id, theirs by label, someone else's, unassigned)
for a designer, the graphic head and an SMM.

## L-GFX-029 · the Graphic alert ladder, and the stage that alerts nobody · 2026-09-07
Eight stages now carry alert rules, set by Thulaib. Recipients are computed by
MEANING: the doer from `assigned_designer_id`, the head from `is_head` plus a
graphic role, the client's OWN SMM from `clients.assigned_smm` (never both
SMMs), the CEO by role. No rule names a person. The SQL, the matrix and the
proof live at `~/bb-systems/push/rules/graphic-2026-09-07.sql`.

**`in_progress` alerts nobody, on purpose.** Its only recipient is the doer,
and the doer is the only person who moves a card there, so it would ring the
phone of whoever just tapped it. Stored inactive with the reason, not deleted.
See L-PUSH-009 for the one column that makes it safe.

**Two things changed for Thulaib personally:** he no longer gets `head_review`
(his own matrix puts the head alone on that stage) and he now gets
`sent_to_client`, which nothing alerted on before.

**Never add a stage to `STAGES` without deciding its alert row.** A new stage
with no rule is silent, and silence looks identical to working.

## L-GFX-030 · the alert ladder was half silent because an id column was empty · FIXED 2026-09-07
Measured the morning after the ladder shipped: `assigned_designer_id` was NULL
on **60 of 63 active graphics**, while `assigned_designer` (the name, as text)
was set on every single one.

Visibility survived that, because `scopedProjects` falls back to the name. The
ALERTS did not: `bb_notify_on_stage` finds the doer through the id alone, so
the doer half of revisions, client changes and approved would have reached the
designer on 3 cards out of 63. The head, the SMM and the CEO were unaffected,
which is exactly why it would have looked like it was working.

Backfilled from the name, only ever filling a NULL, every row matching an
active member (59 Farhath, 1 Zulfa, 0 unmatched).

**CORRECTION 2026-09-14: "the app already wrote both on new work, so this was a
one-off" was WRONG.** The single-post form wrote both. The BULK ADD wrote only
the name. So the fault regenerated: 2 posts made since (both Suhana, first on
11 September) came back with no id and skipped her alert. I checked one write
path and generalised to all of them. See L-GFX-045, which fixes the writer and
carries a check that fails on it.

**The lesson: two columns for one fact will drift, and the surface that reads
the less-used one fails quietly.** When a feature depends on a column, count
how many rows actually carry it BEFORE calling the feature done. `select
count(*) ... where <that column> is null` is one line and it was the difference
between shipped and working.

## L-GFX-031 · the page that would not scroll, and why guessing stopped · FIXED 2026-09-07
Farhath reported that the app would not scroll up or down. Six surfaces at
phone width were driven on 5 September (dashboard, pipeline, weekly plan, the
Settings sheet, the walkthrough, a detail modal) and every one scrolled, with
the body never left pinned. No reproduction, so no root cause.

The symptom has exactly ONE shape, whatever causes it: `body` is left with
`position:fixed` (the `sheet-open` pin) while no overlay is open. So rather
than keep hunting the trigger, BBF now carries a **watchdog** that checks every
two seconds and on every `pageshow` and tab return. If the page is pinned and
nothing is open, it frees it and counts it.

**It judges the PAGE, not our own bookkeeping.** The first version tested only
BBF's internal `locked` flag, so it could not heal a pin left behind by
anything else, which is the most likely shape of a fault nobody can reproduce.
The check caught that: it faked the DOM state, the watchdog ignored it, and the
check went red. It now asks both questions.

It frees an orphan pin **without scrolling**, because the original position is
unknown and guessing would throw the person somewhere they never were.

Proven by reproducing the symptom: with the body pinned a scroll to 400px
stayed at 0, and after the watchdog the page was static and scrolled to 400
again. `BBF.healed()` counts every heal, so if this keeps happening the number
grows and we finally get evidence instead of a description.

## L-GFX-032 · the Settings sheet was invisible to the freeze layer · FIXED 2026-09-07
Farhath reported twice that the app would not scroll. The first hunt found
nothing because it drove the surfaces the app has always had. The Settings
sheet is a LATER module, injected at runtime by its own block, and nothing ever
registered it with `BBF`.

**Measured on the live build with Settings open:** `BBF.anyOpen()` returned
null, the body was never pinned, and the page behind scrolled underneath the
sheet. Android Back did not close it, because BBF pushes the history entry and
BBF did not know the sheet existed. The backdrop is `position:fixed; inset:0;
z-index:100000` with `pointer-events:auto`, so while it is up it takes every
touch on the screen, and if it is ever left showing **nothing heals it**: the
body is not pinned, so even the new watchdog sees nothing wrong. A full-screen
element that takes every touch and that no layer owns is precisely what "the
app will not scroll" feels like.

**Fix:** `#bbset-back` joins `OVS` and `#bbset-sheet` joins `KEEP`. The keep
matters: the backdrop is a SIBLING of the panel, so recognising the backdrop
without keeping the panel would inert the panel its own backdrop belongs to,
which is the trap already recorded for `#sidebar` and `#sidebarOverlay`.
`closeTop` clicks the backdrop, because its close handler lives on the `onclick`
PROPERTY where the two existing lookups cannot find it.

**The general fix, which is the point.** `BBF.unowned()` returns every
full-screen fixed element that takes pointer events and is matched by neither
`OVS` nor `KEEP`, and a check fails on it **with the Settings sheet open**,
because every fault it caused was invisible while it was shut. The next module
injected this way is found by a check instead of by somebody's thumb.

**Estate-wide, and NOT fixed here.** Measured the same day: the SMM Workspace
(`OVS='.modal-bg, #smm-checkin-overlay, #agent-drawer-overlay, #bb-detail-overlay, .sidebar-backdrop'`)
and the Video System (`OVS='.modal-backdrop, .m-sheet'`) both carry the
Settings sheet and neither knows about it, so both have this fault today. The
Command Centre and the Dev System carry the sheet and have no overlay selector
at all. Those are other chats' systems and the fix is theirs to apply; it is
written out in `~/bb-systems/push/SHARED-CHANGES.md`.

## L-GFX-033 · the self-test could not finish, so nothing was being verified · FIXED 2026-09-07
Reported by the cross-system scan chat: `runSelfTest()` was still running after
45 seconds and never resolved. Reproduced here, capped at 25 seconds and still
going, while a single database read from the same page took 378ms, so the
network was fine and the harness itself was the problem.

**Two causes, both mine, both from the same afternoon.** `navigateTo` blocks
for about a second per page, and the unowned-overlay check added that day
walked six pages, two of which fetch. And the schema probe makes seven REAL
reads with no time limit, so one stalled request would hang the entire run with
no way to tell a hang from slow work.

**Fixed three ways.** The run carries a 20 second budget; a section reached
after the budget is recorded as a FAILURE naming the overrun, never silently
dropped, because a short run must never read as a green run. Every read the
harness makes has a 4 second limit. The page walk is three pages by default and
`runSelfTest({deep:true})` walks all six. Measured after: 9 to 11 seconds,
84 of 84, and the run now reports its own elapsed time as a check.

**The lesson worth keeping: a harness that cannot finish is a harness nobody
runs, which means the system was shipping unverified while showing every sign
of being tested.** Any check suite that touches the network or re-renders pages
needs a deadline the day it is written, not the day someone notices.

## L-GFX-034 · three stages were unreachable by drag on a laptop · FIXED 2026-09-07
Reported as "moving left and right on the pipeline, it gets stuck".

**Measured at 1440x900:** the board is 2084px wide inside a 1160px window, so
924px sits off the right edge and THREE stages are not on screen at all: Sent
to Client, Client Changes and Approved. HTML5 drag does not auto-scroll a
container, and nothing in this file did it either. So you pick a card up, push
it against the right edge, and nothing moves. The three stages it made
unreachable are the ones where work LEAVES the team.

**Why every sweep missed it.** Below 900px `.kanban` becomes
`flex-direction:column`, the columns stack and there is nothing to scroll
sideways. Every phone test therefore passed, correctly, on a layout where the
fault cannot exist. **A fault that only exists at one width is invisible to a
suite that only runs at another.** The phone-first habit that caught the
16px-field and safe-area faults is the same habit that hid this one.

**Fix:** a dragover listener on the document scrolls the board when the pointer
is within 90px of either edge. It nudges on the EVENT as well as on a timer,
because a hidden or background tab throttles `setInterval` to about once a
second, which moved 24px in 700ms and made a correct implementation look
broken while it was being tested. It stops on dragend and drop, never on
dragleave, which fires constantly as the pointer crosses cards.

**Proven:** 40 dragover events at the right edge scrolled the full 924px and
brought Sent to Client, Client Changes and Approved into view; the left edge
returned it to 0; it stopped on dragend. The check asserts ARMING plus movement
rather than a distance in a fixed time, so timer throttling cannot make it
flaky, and it says so out loud when the board fits the window and there is
nothing to prove.

**Login sweep the same day, all eight PINs at 1440x900:** every one renders the
board with zero console errors and the full navigation. Cards visible follow
the visibility rule (heads and SMMs 62, Suhana 1, Zulfa 1, Amjath 0, because
nothing is assigned to him).

## L-GFX-035 · the Weekly Plan showed only Suhana, and it was not a permission fault · FIXED 2026-09-07
Reported: everyone opening the Weekly Plan saw only Suhana's work.

**Measured in `graphic_weekly_plan` before changing anything.** Of the 143 rows
ever written, Suhana holds 131 across 15 weeks, Farhath 6 in a single week, 6
are unassigned, and **Amjath and Zulfa have never had a single row.** This week
holds 12 rows, all Suhana's. Nobody was being filtered out. Suhana's work was
the only work in the table.

**What turned that into a fault.** The grid built its rows from the people who
had work: `withWork.length ? withWork : rows`, with the comment "so an empty
roster never renders a wall of dashes". So the three people a head most needs
to hand work to were the three who did not appear on the page. **A planning
surface that hides the people with nothing on cannot be used to hand work out,
which is the only thing it is for.** The empty row IS the invitation.

**Fixed to Thulaib's rule, 2026-09-07.** Thulaib, Shiara, Farhath, Nirvana and
Tiana see every designer, with or without work. A plain designer sees their own
row, matching the pipeline rule of 5 September. Proven for all eight logins:
the five planners each render Suhana, Farhath, Amjath and Zulfa; Suhana, Amjath
and Zulfa each render only themselves.

**Two faults in the CHECKS found while proving this, both worth more than the
fix.** The new check counted the day-totals row as a designer row, so it failed
on a correct app and sent me looking for a bug in code that was right. And at a
0x0 viewport, which a pane reports before it lays out, `BBF.unowned()` treated
every fixed element as covering 80 percent of the screen and named the whole
page as unowned, while the overlay checks failed because nothing has a rectangle
at 0x0. Five red checks, none of them real. The register already carries this
lesson from 2026-08-10 (`if a whole suite reds together, read the viewport
before the code`) and it still cost twenty minutes. **Every rect-based check now
sits behind one explicit viewport test that FAILS OUT LOUD and skips, rather
than inventing failures.**

## L-GFX-036 · a hung self-test left the app unable to save anything · FIXED 2026-09-09
While `runSelfTest()` runs it replaces `sbPost`, `sbPatch`, `sbDel` and
`loadAll` with stubs that discard everything. That is correct and it is the
whole reason the harness is safe to run against live data. It restored them in
a `finally`, which covers a throw.

**It did not cover a run that never ends.** If one await never settles,
`finally` never runs, and the app is left with every save silently doing
nothing while the screen looks completely normal. Nobody could report that as
anything more useful than "there is a bug".

**Observed, not theorised, 2026-09-09.** An interrupted run left `loadAll`
stubbed: it returned in 0ms and the board showed 0 projects against a database
holding 63, with no error anywhere. `?selftest` in the URL starts a run
automatically, so this is reachable by anyone holding that link.

**Fix:** the restore is idempotent and armed on a TIMER before the first check
runs, as well as in the `finally` which cancels it. `window.__bbHarnessStubbed`
marks the window while a run is in flight, so the state is visible instead of
invisible. A check asserts both.

**A second fault while fixing it, worth more than the fix.** The failsafe read
`HARNESS_BUDGET_MS` above the line that declares it: `Cannot access
'HARNESS_BUDGET_MS' before initialization`. That is the temporal dead zone this
register already carries as L-GFX-013, and **guard.py cannot see it, because
the file parses perfectly.** A `const` is hoisted as a name, never as a value.
Declare anything the stubs or the failsafe read at the very top of the function.

## L-GFX-037 · navigateTo blanked the app on a name that does not exist · FIXED 2026-09-09
`document.getElementById('section-'+page).classList.add('active')` ran AFTER
every section had been deactivated, so an unknown page threw and left the app
with no active section: a blank screen and no error a person could see. Found
when a check of mine called `navigateTo('archive')` and the page is `archived`.

Nothing routes off the URL today, so no user can reach it yet. It is fixed
anyway because the day somebody adds hash routing or mistypes a call, a blank
screen is the worst possible way to find out. It now falls back to the
dashboard and says so in the console.

**The check that came out of it is the valuable part:** it walks the nav
itself, so every item is proven to lead to a section that exists, and it
deliberately navigates to a name that does not exist and asserts the app still
shows exactly one section. **My own harness had been walking 'archive' for two
days, a page that does not exist, and silently proving nothing there.**

## L-GFX-041 · the page body swallowed the finger, reported three times · FIXED 2026-09-10
Farhath said three times that he could not scroll up or down on his phone. Two
earlier passes could not reproduce it and shipped defensive fixes that were not
the cause: a freeze watchdog (L-GFX-031) and the Settings sheet joining the
overlay layer (L-GFX-032). Both were real faults. Neither was this one.

**The cause, in two lines of CSS that were never meant to meet.**
`.content` is the whole page body: `flex:1; padding:24px; overflow-y:auto`. The
`overflow-y:auto` makes it a scroll container. And `.content` had been added to
the sheet list carrying `overscroll-behavior:contain`, whose entire job is to
stop a scroll inside a sheet reaching the page behind it.

Together they mean a finger landing anywhere on the page content drags a box
that has nothing to scroll, and the containment stops that touch reaching the
window. Nothing moves. A finger on the topbar, which is outside `.content`,
works fine, which is why it reads as intermittent to the person using it.

**Why three rounds of green checks missed it, which is the real lesson.**
Every scroll check in this harness used `window.scrollTo()`. That sets the
scroll position directly and never goes near touch scroll chaining, so it
reports a perfectly healthy page on a build where no thumb can move anything.
**A check that exercises a different mechanism from the user is not a weaker
check, it is a different check, and it will pass forever on a broken app.**

**Fix:** `.content` comes out of the sheet list (it is not a sheet, it is the
page) and gets `overflow:visible`, so the window is the only scroller. Desktop
is untouched: `.main` is `min-height`, never a fixed height, so nothing needed
the inner scroller there either.

**The block, and it is proven.** Two checks read the STATE that makes the trap
possible rather than trying to simulate a thumb: no full-screen element may be
both a scroll container and overscroll-contained, and the page body may not be
a scroll container at all. Rebuilt the pre-fix file and watched both go red
naming `content [overflow-y auto, overscroll contain]`, then watched both go
green on the fix. 94 checks.

**TWO MORE OF THE SAME, found the moment the first fix went live and the new
sweep ran on a different page.**

`.wp-grid-wrap` on the Weekly Plan asks only for `overflow-x:auto`, to let the
seven-day grid scroll sideways. **CSS will not let one axis scroll while the
other stays visible: set `overflow-x` and `overflow-y` computes to `auto` along
with it.** So the wrapper silently became a vertical scroll container too, and
the containment then stopped a finger inside the grid scrolling the page. On
the page the graphic head uses most. Fixed by containing the axis that actually
scrolls, `overscroll-behavior-x:contain` with `-y:auto`, which keeps the
sideways swipe from triggering the browser back gesture and lets a vertical
touch chain to the page.

`.kanban-cards` came out too. It is a real vertical scroller in a desktop
column and on a phone `max-height:none` means it never scrolls at all.
Chaining at the end of a column is what a person expects in both cases.
Containment is for a sheet sitting OVER the page, which a column is not.

**And the check that found the first one nearly missed these two**, because it
swept whichever page the harness happened to be on. It now walks four pages.
**A trap that lives on one screen is invisible to a check that only visits
another**, which this register has now learned three separate times.

**Estate: checked, and Graphic was the only one.** The other four apps keep
sheets in that list (`.modal`, `.modal-bg`, `.detail-panel`, drawers), not a
page-level container. Verified 2026-09-10 by reading each app's contain list.

## L-GFX-042 · the Weekly Plan filter had never matched a single row · FIXED 2026-09-14
The tick writes `status:'planned'`, and the live table holds 126 `done` and 34
`planned` with **zero** `pending`. But the grid did
`filtered.filter(t => t.status === 'pending')` for its unfinished list, and both
status dropdowns offered a Pending option.

So the "unfinished work" bar under the grid has never rendered once, and
choosing Pending in the filter emptied the board. Neither failed loudly: an
empty list looks exactly like a week with nothing outstanding.

**Same disease as the SMM task codes (L-SMM assign vocabulary): two words for
one state, agreed nowhere.** The fix is to stop matching an exact word and ask
the real question, `status !== 'done'`, and to delete the option that never
existed in the data. `in_progress` is left in place: it is offered, it has zero
rows, and removing an option a person might still want is his call not mine.

## L-GFX-043 · the Weekly Plan now carries the Video System's week column · 2026-09-14
Thulaib sent a screenshot of the Video grid and asked for the same on Graphic:
a column on the right saying how much of the week each person has actually
finished.

**Prior art taken:** Video's `wpWeekStats` shape, where EVERY number on the page
comes from one object so the week column, the day totals and the cells cannot
disagree, plus its three-state day (done, pending, delayed) and its behind
count. **Its harness invariant came with it and is the reason the port is
trustworthy: the week must equal the sum of the days AND the sum of the
people.** Proven on a fixture, and on the real week of 31 August, where Suhana
61 of 61 plus Farhath 60 of 60 equals the footer's 121 of 121.

**Prior art deliberately NOT taken:** Video's free-text cell and its line
grammar (`3 CF`, `CUT & GRADE X (6)`, `[2/3]`). Graphic already stores one row
per task with a real `design_count` integer, which is a better source for
counting than parsing a number back out of a sentence. Video's shoots and its
cutting/editing split do not exist here either.

**The one thing Video has that this cannot do yet:** part-done inside a SINGLE
task. Video writes `[2/3]` into its text. Graphic's row is done or not, so a
task of twelve designs jumps 0 to 12. Cells with several tasks already move
gradually, so this only bites on a big single task. It needs one nullable
`done_count` column, which is schema and therefore Thulaib's call.

**And a check broke itself while proving this.** The totals row was renamed
from "Total designs" to "Designs done", and an older check that excluded that
row by matching the text `/^total/i` then counted it as a person. **A check
that reads a label breaks on a rewording.** It now excludes the row by its
class.

## L-GFX-044 · removing a person can take their work history with them · HANDLED 2026-09-14
Zulfa removed on Thulaib's instruction. Her footprint before the change,
measured rather than assumed: **1 open project** (443, HOMEDEPOT, in progress,
due 2 September), **3 stage moves she recorded**, 0 archived projects, 0 weekly
plan rows, 0 comments, 0 tasks, 0 phones, 0 pillar rows, and no mention of her
in any of the other five systems.

**Removed, not deleted.** Login `7777` and her roster entry are gone from the
app; `team_members` id 19 is `active = false`. Her row stays, because she is
the assigned designer on that open job and the recorded author of those three
moves. Deleting the row would strip her name off all of it and leave the
history saying nobody did the work. The Video System already keeps its two
leavers this way and says so in its own roster comment.

**THE TRAP FOUND WHILE DOING IT, which is the reusable part.**
`fillDesignerSelects` rebuilt every designer dropdown from `DESIGNERS` and then
did `sel.value = keep`. Setting a select to a value the list no longer carries
leaves it sitting on its FIRST option. So opening Zulfa's HOMEDEPOT job would
have shown no designer at all, and saving anything else on that form would have
quietly handed the work to nobody. Silent, and it would have looked like a
data-entry mistake weeks later.

The select now keeps an off-roster name as an option marked `(former)`. Proven:
a select holding "Zulfa" survives a refill reading `All Designers | Suhana |
Farhath | Amjath | Zulfa (former)` with the value still selected. **This makes
removing ANY person safe, not just this one**, which is the point: the next
leaver will not be handled by the person who read this entry.

**Left for Thulaib:** project 443 still belongs to Zulfa. It is visible to
Farhath, the SMMs and the heads (they see everything) and invisible to the
three designers, so it is not lost, but nobody is picking it up. Who takes it
is his call, not a default I should pick.

## L-GFX-045 · the bulk add set everything once per row, and three faults hid behind it · FIXED 2026-09-14
Farhath's point, passed on by Thulaib: a bulk add is one client's posts, for one
designer, by one deadline, and only the image changes row to row. Choosing the
same client, type, designer and deadline on every row was twenty dropdowns to
file three posts, and the row somebody forgot was the one that went in with no
client. **Those four now sit above the rows and are set once. Each row is a
title, a priority and an image.**

**Prior art checked first.** Neither the Video System nor the SMM Workspace puts
shared fields above a bulk add; the only precedent in BB was this modal's own
Target month, which already applied to every row. So the change extends the
pattern this screen already had rather than importing one.

**Three faults found while making the change, which is the reason it is logged.**

1. **The duplicate guard would have eaten the batch.** It keyed on title,
   client and month. With the client shared and a person typing the same title
   for each image, every row after the first became a "duplicate" of the one
   above it and was silently skipped. The key now includes a fingerprint of the
   image. The guard against the 456 duplicates of 31 August still holds, because
   a repeated SAVE carries the identical image. A row with no image keys exactly
   as it always did, so L-GFX-010 is unchanged and its check stays green.

2. **The bulk add never wrote the designer's id.** Only the name. The alert
   trigger finds the designer by id, so every bulk post skipped the designer's
   phone alert, and L-GFX-030's backfill was quietly undone by new work. Fixed at
   the writer and the 2 rows made since were backfilled with the same null-only
   rule.

3. **A post saved with an image could never be forgotten.** `forgetBulkKeyFor`
   rebuilt the key from the board row, which carries no image, so deleting such
   a post and adding the same image again was refused as a duplicate of
   something that no longer existed. The exact key is now remembered per id.

**Proven both ways.** Rebuilt the pre-fix file and watched the two new checks
fail naming the fault: "1 inserted (1 means same-title images are being
dropped)" and "0 of 1 carry assigned_designer_id". On the fix: 3 rows with 2
distinct images insert 2, both carry the id, the old L-GFX-010 check still skips
its duplicate, and a save with no client is refused before anything is written.
105 checks.

**Known narrow gap, stated rather than hidden.** The board list does not carry
images, so after a page reload the guard can only match on title, client and
month. Adding the exact same image under the same title again in a LATER
session would not be caught. The original incident was repeated presses in one
session, which the in-session memory does catch.

## L-GFX-046 · a late tile looked the same as a fresh one · BUILT 2026-09-29

**Asked by Thulaib.** The Video System's rule, carried over: red after 48 working
hours in one stage, green once Approved.

**The block.** `@@BB_STAGEAGE_BEGIN@@`, cast from `~/bb-systems/stage-age/`, the same
canonical block as Video with six lines of cast. The clock is the newest
`graphic_stage_history` row for the tile's current stage.

**Proven.** In a real browser on live data at 1440 and 390 wide: 42 tiles, 40 red,
2 green, 0 page overflow, 0 errors. 37 of the red tiles are in Head Review. The
database view counts the same 40. Self-test 113 checks, 0 failed. With the class taken
off the tile two checks fail by name.

**The read has a ceiling.** The history read asks for 1,000 rows at most. It holds 101
today. The harness fails the day the read comes back full.

## L-GFX-047 · a designer's month could not be seen anywhere · BUILT 2026-09-30

**Asked by Thulaib.** Click a designer and see what they finished this month and where the
time went, the same as the Video System.

**The block.** `@@BB_WORKTIME_BEGIN@@`, cast from `~/bb-systems/stage-age/`. Tap a name under
Designer Workload in Analytics. Each post's detail gains Time in each stage. Tiles now turn
orange at 24 working hours as well as red at 48.

**Proven.** Suhana 3 approved in September in the sheet and in `bb_person_month`. Self-test
122 checks, 0 failed, 17 new.

**What the numbers say.** Farhath holds 34 posts, all in Head Review. He approved none in
September. The graphic pipeline has approved 3 posts in its whole life.

## L-GFX-048 · a single save or delete said done without checking the write · FIXED 2026-10-06
Found by the 6 Oct evening scan (GFX-1). `saveProject()` toasted "Post created"
and closed the modal when the insert came back as an error object; the edit path
ignored `sbPatch`. On a dropped phone connection the brief, its image and the
typed notes were thrown away while the toast said saved. `deleteProject()`
deleted the history, then the comments, then the post, checked none of it and
said "Project deleted". A failed post delete left a live post with no history.

**The fix.** Each write's result is checked. A failed save keeps the modal open
with the form intact and an error toast. A failed history row after a good
insert says so but still closes, because a retry would make a second post.
`pg_constraint` (6 Oct) shows `graphic_stage_history` and
`graphic_project_comments` both reference `graphic_projects` ON DELETE CASCADE,
so `deleteProject()` now deletes the post row alone and toasts only on success.

**Same class as L-GFX-023, which fixed the bulk paths only.** Still open on
purpose, outside this job: `moveStage`, `archiveProject`, `restoreProject` and
`saveDetailImage` ignore their results, and `bulkDeleteSelected` still deletes
history and comments first.

## L-GFX-049 · the edit form sent back what it had only displayed · FIXED 2026-10-06
GFX-2 and GFX-3 (edit half). `openEditProject()` prefills the image field with
the stored base64 so a plain save cannot wipe it. `saveProject()` then sent that
value straight back as `image_url` with `thumb_url` null, because no new file
had been picked. Every title fix on an image post re-sent about 250 kB and put
that card back on full-size fetches: L-GFX-005 reopened. The same payload set
`target_year` to the current year, so a January edit moved a December post a
year forward.

**The fix.** `PROJ_IMG_PREFILL` remembers what the edit prefilled. The image
and thumbnail are sent only for a newly picked file or a URL typed over the
prefilled one. `target_year` is left out of the edit payload.

**Known gap.** Changing the target month on an edit keeps the stored year.

## L-GFX-050 · dates built in UTC or with a fixed year · FIXED 2026-10-06
Three date faults (GFX-3 create half, GFX-5, GFX-10). Colombo is UTC+5:30, so
`toISOString()` turns local midnight into the day before.

1. `wpMoveNextWeek()` parsed the Sunday key as local midnight, added seven days
   and wrote `toISOString()`: the Saturday before. The task left every week the
   app reads. 10 rows already sit on Saturday keys (ids 153, 162, 166, 179, 210,
   222, 224, 230, 268, 280). **They were NOT moved:** that is a data write and
   waits on Thulaib's yes. The key is now built from the local date of the
   shifted day, which is the stored key plus seven.
2. `todayStr()` was UTC, so a pillar tick between 00:00 and 05:30 saved to
   yesterday. All four callers are pillar day keys; it now builds the local date.
3. A single or quick add stamped this year whatever the month. `gfxTargetYear()`
   files a target month more than six months behind the current month as next
   year's, so a January post added in December lands in January next year.

**Still UTC, untouched:** the Weekly Plan's own keys (`wpLoadWeek` and the
writers near it) use `toISOString()` on local Monday midnight. That is the
convention the stored Sunday keys follow, so changing it would orphan every row.

## L-GFX-051 · a move to the stage a post is already in still wrote · FIXED 2026-10-06
GFX-4. `onDrop` skipped a same-stage drop, but `gfxSetStage()` itself did not.
A bulk move of a mixed selection to Approved gave every post already approved a
new `completed_at` and a new history row, which moves turnaround, the recap
month and the stage-age clock. `gfxSetStage()` now returns true with no write
when the old stage equals the new one.

## L-GFX-052 · the recap cached a failed read as an empty month · FIXED 2026-10-06
GFX-6. A failed recap read was stored as `RC_ROWS = []` under the month key, so a
dropped connection showed "the board was cleared on 20 August" and kept showing
it until the month was changed. `RC_ROWS` was also never reset, so a bulk move
or new post did not reach the recap until then.

**The fix.** A failed read is never cached and the page says "Could not load".
`loadAll()` drops `RC_ROWS`. Analytics has no month at all, so its heading and
four stat labels now say all time. "Active Clients" counted every client name
ever, archived included. It now reads "Clients, all time".

## L-GFX-053 · the archive skipped the visibility rule · FIXED 2026-10-06
GFX-7. `loadArchived()` read every archived row and never called
`scopedProjects`, so a designer could see and restore every colleague's archived
post. L-GFX-027 listed the archive as scoped from 5 Sep. It is now.

## L-GFX-054 · the heads' ids pointed at no row and at a leaver · FIXED 2026-10-06
GFX-8. `USERS` gave THULAIB `team_member_id` 1 (no such row) and SHIARA 2
(KANEESHA, inactive). SQL on `team_members where active`: THULAIB 23, SHIARA 24.
The login log wrote the id only for 3, 4 and 12, so 89 of 132 Graphic logins in
30 days carried none. It now writes the id from `USERS` for everyone.

**Known gap.** A session restored from `sessionStorage` keeps the id it was
signed in with until that tab signs in again.

## L-GFX-055 · the add-post drop zone stacked a listener per open · FIXED 2026-10-06
GFX-9. `openAddProject()` calls `setupImageHost('addProj')` on every open and the
drop zone is static markup, so each open added another dragover, dragleave and
drop listener. After ten opens one dropped image was read and compressed ten
times. Each element is now bound once, marked with `data-img-drop-bound` and
`data-img-paste-bound`.

## L-GFX-056 · the register said three things the code did not · FIXED 2026-10-06
GFX-11. L-GFX-002 said OPEN after `0d12701` closed it. L-GFX-005 said FIXED in its
heading while the board clear section said keep it OPEN. L-GFX-027 listed the
archive among the scoped call sites when it was not. All three are corrected in
place with a dated note; nothing was deleted.

**Proven for L-GFX-048 to L-GFX-055.** A targeted Playwright run with writes
stubbed (`prove-scan-fixes-2026-10-06.mjs` in this repo, run with
`~/.local/node/bin/node prove-scan-fixes-2026-10-06.mjs [file]`): 24 checks,
20 fail on the pre-fix file naming each fault, 0 fail on the fix. Self-test 122
checks, 0 failed on phone and desk. `guard.py` PASS.

## L-GFX-057 · a follow-on write shared the catch of the write before it · FIXED 2026-10-07
Repair of L-GFX-048, found by the 7 Oct review of `3025944`. In `saveProject()`
the first history insert sat in the same `try` as the post insert. When that
history insert threw (a dropped connection after the post was made), the outer
catch said "Could not save the post" and kept the modal open. The post was
already in the database, so pressing Save again made a second post. The fix's
own comment said the modal closes either way.

**The fix.** The history insert has its own `try` and a throw sets `hist` to
null, so it reaches the "Post created. Its first history row did not save"
branch and the modal closes. The outer catch now only ever sees the post insert
or the edit patch.

**The rule.** When a second write depends on a first write that has already
succeeded, give it its own catch. One catch around both reports the second
failure as the first and invites a retry that repeats the first.

**Proven.** Reviewer probe `probe-gfx-r2.mjs` (post insert stubbed 201, history
insert aborted): before, modal open, toast "Could not save the post" and the
retry sent a second post insert; after, modal closed, toast "Post created. Its
first history row did not save" and the retry sent 0 post inserts. Self-test
122 checks, 0 failed on phone and desk. `guard.py` PASS.

## L-GFX-058 · images go to file storage, upload first and write second · BUILT 2026-10-07
Decision 106, Thulaib's yes on 7 Oct. Closes the build half of L-GFX-001.

**The change.** `gfxUploadImage` uploads the compressed image and its thumbnail
to the `graphic-images` bucket under `posts/<post id or a uuid>/<sha-256>.jpg`
and `...-thumb.jpg`, and the row stores the two public links. The add and edit
form, the detail image, the bulk add and a comment picture all call it BEFORE
they write. A refused upload keeps the form open, shows a toast and writes
nothing. The bulk add duplicate fingerprint is now the same sha-256 of the file
(it was a string hash of the data URL, L-GFX-045). Cast from the Inspo Hub
bucket `inspo-shots`; module home `~/bb-systems/graphic-images/`.

**The rule.** A file is named by the hash of its bytes, so the bucket needs no
overwrite or delete right and "already exists" means the file is there. Any
self test that runs a writer must stub the upload as well as the insert.
Otherwise a person pressing Run self test would put a test file in the live bucket.

**Proven.** Self test 130 checks, 0 failed on phone and desk (replay runner, 0
page errors). With the upload taken out of the bulk add, three checks fail by
name: "a bulk post stores a file URL, never a data URL" (it stored
`data:image/png;base64,AAAA1`), "every image writer uploads before it writes",
"a failed image upload writes no row" (2 writes, 0 expected). Bucket rights
proven in SQL as anon: a file under `posts/` is accepted, a name outside
`posts/` and the `inspo-shots` bucket are refused. `guard.py` PASS.

## L-GFX-059 · anyone could approve a post that never saw Head Review · FIXED 2026-10-07
Decision 98. 104 posts went from Brief to Approved in 6 to 47 seconds on 2 and
5 October, all filed under Farhath. The pipeline is the record and designers
move their own cards, so a post reaches Approved only after a `head_review` row
exists in `graphic_stage_history`. Only a head, the graphic head or an SMM
approves.

**Where it is enforced.** `gfxSetStage` (the one writer behind drag and drop,
Previous and Next, the My Work button, bulk move and undo) asks
`gfxApproveBlock` first. Bulk move refuses a designer once before anything moves
and counts the posts that were held back. Drag and drop, Next and the My Work
button no longer say "Moved" when the move was refused. In the database,
trigger `gfx_guard_approved` (BEFORE INSERT OR UPDATE OF current_stage) raises
when a post becomes Approved with no head_review history, so a stale tab or the
Command Centre cannot get round it. The database cannot check the role: the app
runs on the public key.

**Proven.** In SQL as anon, each rolled back: a post with no head_review row is
refused, the same post with a head_review row is allowed, an already approved
post can still be edited, an insert straight into Approved is refused. Self test:
a designer gets 0 writes, a head gets 0 writes on a post that skipped Head
Review and 1 write once it has been there. With the check removed from
`gfxSetStage` both refusals fail by name ("returned true, 1 writes").

## L-GFX-060 · a ledger typed in after the work counted as a month of work · FIXED 2026-10-07
Decision 98, the record so far. The 104 posts above made `bb_person_month` read
Farhath 104 finished in October at 0.0 hours each and pulled every average
towards zero. **Rule: a graphic post whose finish came less than five minutes
after it was created is a ledger entry, not work.** It stays approved and keeps
its history. It is not a month's output and not a turnaround.

**Where.** `bb_work_items` has a new last column `is_ledger` and gives a ledger
post no `finished_month`, so the person sheet and `bb_person_month` (which also
says `not is_ledger`) leave it out and still agree with each other. In the app,
`gfxIsLedger` keeps ledger posts out of the recap's median turnaround (the tile
says how many were left out) and the Analytics average completion. Video is not
touched: 70 videos also finished inside five minutes and that is the Video
System's own decision.

**Before and after.** `bb_person_month`, graphic, October: Farhath 104 and
Suhana 1, then Suhana 1 and no Farhath row. September: Suhana 3 before and
after, its checksum unchanged. Every video month's checksum unchanged.

## L-GFX-061 · the Approved gate locked out the undo and a failed history row · FIXED 2026-10-07
An independent review of L-GFX-058 and L-GFX-059 found four faults in this app.

1. **Undo could not put a post back into Approved.** `bbuUndo` goes through
   `gfxSetStage`, which asked `gfxApproveBlock`. A designer was refused by role
   and every one of the 107 approved posts had no `head_review` row, so one wrong
   drag out of Approved could not be undone. The undo now passes `undo` and skips
   the role check (it only reverses this person's own move in this session).
2. **A failed history insert locked a post out for good.** `gfxSetStage` does not
   check the history POST. A post in Head Review with no `head_review` row was
   refused for ever. Being in Head Review now is proof on its own.
3. **The proof is the trigger's rule, word for word.** A `head_review` row, the
   post in Head Review now or an `approved` row entered before the gate went
   live (`GFX_GATE_AT`, 04:04 UTC on 7 Oct 2026, the migration version). An
   approved row written after the gate never counts: the old Command Centre wrote
   one even when the database refused its move (L-CC-046). The database side is
   `~/bb-systems/graphic-images/migrations/004_approved_gate_proof_2026_10_07.sql`.
4. **Bulk move called a failed read a missing Head Review.** The reasons are
   counted apart now. `GFX_MSG` holds the three texts, so a caller compares the
   reason by value and never by matching words.
5. **`updateImage` wrote a pasted data URL into the row.** It now uploads a
   `data:` value through `gfxUploadImage` first, like every other image writer.
   It is in the self test list.

**Block.** A gate in the app and the same gate in the database are one rule in
two places: change both in the same commit and say so in each. Every gate gets
an undo test before it ships, because undo is the first thing a gate breaks.

**Proven.** Rehearsal as anon in SQL, everything rolled back, the same script
before and after 004: undo of a legacy approved post REFUSED then ALLOWED; in
Head Review now with no row REFUSED then ALLOWED; no Head Review, a false
approved row after the gate and an insert into Approved REFUSED both times; a
head_review row and an edit of an approved post ALLOWED both times. Self test: 4
new checks (designer undo, a late approved row, Head Review now with the history
read down, a failed read named as such) and `updateImage` joins the upload list
check. Replay harness 134 checks (130 before), 0 failed.

## L-GFX-062 · the ledger rule read the LATEST approval, so an undo made a ledger post real work · FIXED 2026-10-07
An independent review of L-GFX-060 found that both readers keyed the ledger on
the last arrival in Approved. `bb_work_items` (migration 002) compared
`finished_at`, which is the latest done row, with `created_at`. `gfxIsLedger`
compared `completed_at`, which `gfxSetStage` stamps again on every move into
Approved. L-GFX-061 lets a designer undo a wrong drag out of Approved, so one
undo on a ledger post read as a real October finish for Farhath with 0.0 hours.
The recap then timed it from 2 Oct to the undo.

**Fix.** The rule is keyed on the FIRST arrival in Approved in both places.
`~/bb-systems/graphic-images/migrations/005_ledger_first_approval_2026_10_07.sql`
uses the earliest done row and falls back to `completed_at` only when a post
has no history. `gfxStampFirstApproved` reads the approved history rows of the
approved posts (100 ids a call, two columns) and keeps the earliest on the row as
`first_done_at`; `gfxIsLedger` reads it first. The analytics page and the recap
stamp their rows before they count. A failed read falls back to `completed_at`.

**Block.** A rule about how a record STARTED never reads a field that a later
move rewrites. Any "first time" rule takes the minimum of the history. Every
gate or rule gets an out and back test (rehearsal T8 and the self test).

**Proven.** Rehearsal T8 as anon, rolled back: before 005 post 1131 read
is_ledger true to false, month 2026-10, graphic person month 1 to 2; after 005
true to true, no month, 1 to 1. T1 to T7 read the same both times. Ledger posts
104 before and after; `bb_person_month` graphic Sep SUHANA 3 and Oct SUHANA 1
both times; video checksum unchanged. The app rule run as anon in SQL agrees
with the view on all 108 approved posts (104 ledger, 0 disagree). Self test 3 new
checks; replay harness 137 checks (134 before), 0 failed, 0 page errors.

**Still open.** Until the Command Centre commit e733575 is live, a CC approval
the database refuses still writes an approved history row (L-CC-046), and that
row would count as a first arrival here too. 0 such rows exist on 7 Oct 2026.

## L-GFX-063 · a designer was offered Move to Approved and every press failed · FIXED 2026-10-07

**Seen.** Review finding F3 after decision 98. The Approved gate (L-GFX-059) lets only a
head, the graphic head or an SMM approve. A designer still saw "Move to Approved" on the
kanban card of a Client Changes post, "Approved" in My Work and "Next Stage" in the post
detail. Every press failed with "Only a head or an SMM can approve a post. Move it to Head
Review instead", which is wrong advice for a post that has already been through Head Review.

**Fix.** `gfxWaitsForApprover(next)` is true when the next stage is Approved and
`canApprove()` is false. In those three places the button gives way to a quiet label,
"Waiting for a head or an SMM to approve" (`.gfx-wait`). The gate itself is unchanged: every
move into Approved still goes through `gfxSetStage` and `gfxApproveBlock`.

**Block.** A control the current person can never complete is not drawn. Where a role gate
exists, every button that leads into it asks the same role check before it renders. The
person sees who the work is waiting for.

**Proven.** Replay probe `runners/probe-gfx-f3.mjs` (REPLAY=1, live guard, live=0), phone
and desk: as a designer the card, My Work and the detail each show the label; as a head
they show "Move to Approved", "Approved" and "Next Stage" as before. 0 page errors, no
sideways overflow. Replay harness 137 checks, 0 failed, output identical to the run before.

**Also.** Review finding F4: the `gfxStampFirstApproved` comment had a comma before "and"
right after "100 ids a call". Comments are copy too; run `house_style.py` on the diff, not
only on pages.

**Same day, module side.** Review findings F1 (the image undo matched a folder, not the
exact URL it wrote) and F2 (the Approved gate also stopped the service role, so the August
backup restore could not run) are fixed and registered in
`~/bb-systems/graphic-images/README.md` (migration 006, `rehearsal/gate-roles-proof.sql`).

## L-GFX-064 · ten real schedules were invisible for five weeks, because one of six places that built a week key was fixed on its own · FIXED 2026-10-07
Farhath: "There was a bug when trying to move a schedule from the current week
to next week. The schedule disappears if you move it from the current week to
the next week."

Every row in `graphic_weekly_plan` is filed under the SUNDAY before its Monday.
That was never a decision. The code wrote `wpWeekStart.toISOString().slice(0,10)`,
and in Colombo (UTC+5:30) a local Monday midnight is 18:30 the previous day in
UTC, so the string came out as the Sunday. Six places all made the same mistake
in the same way, so the page read back exactly what it wrote and the fault was
invisible.

That left a trap. On 6 October the "Move to next week" button was corrected on
its own, from UTC to local formatting, in one of the six places. Before that fix
it had been writing a SATURDAY key, which no reader ever queries, so the task
simply vanished. The cause was closed but the damage was never repaired: TEN real
schedules, 88 designs, had been stranded since 29 August for Hire Panther,
Sapphire Trails (four), C-Clarke, Sastho, Crab Island, Ceylon Carrier Travels and
Cherry Kitchen, belonging to Suhana, Amjath and Farhath.

Repaired by moving every Saturday key forward one day onto its real Sunday, 0
collisions, verified at 0 Saturday rows and 269 of 269 on Sundays.

There is now exactly ONE producer of a week key, `wpKey()`, and it never touches
UTC. All seven call sites go through it. Proof it was safe: across 400 weeks the
new producer gives the identical key to the old one in Colombo, so no data
migration was needed. Proof it was worth doing: the old producer returned a
Sunday only 210 times out of 400 in London and **0 times out of 400** in New
York. The week key depended on where the laptop was sitting. Anyone opening this
page outside Colombo's offset would have started writing keys nobody reads.

THE LESSONS.
- **A value produced in six places is one value with five copies of a bug.** Fix
  it in one of them and you have not fixed it, you have split the system in two.
- **Repairing the cause is not repairing the damage.** The 6 October fix stopped
  new orphans and left ten real schedules lost. Always ask what the bug already
  did, then go and count it.
- **A key no reader queries loses data silently.** There is no error, no empty
  state, nothing: the work is simply gone from view. Prefer a shape where a
  wrong key fails loudly.
- Six checks now hold it: the key is a Sunday across 400 weeks, it is always the
  day before that week's Monday, neither producer mentions `toISOString`, all six
  week-writing functions exist under the names the check uses, none of them builds
  a key by hand, and Move to next week lands on a Sunday.

## L-GFX-065 · the harness hung for ever at a real window size, and finished in 45s at 0x0 by skipping every layout check · FIXED 2026-10-07
The 20s budget was only read BETWEEN sections, so any single section that stalled
hung the whole run, and the 35s failsafe put the stubs back without ever resolving
the promise. The caller waited and no verdict was ever printed. That is how the
one tool meant to catch bugs became the tool nobody ran.

Worse, it looked fine from the wrong chair. In a hidden browser pane the viewport
is 0x0, the run finished in under 45 seconds, and every check that measures a
rectangle was skipped. At a real 1280x900 the same run went past 100 seconds and
returned nothing. Both answers were useless and neither said so.

Every section now has its own 15s ceiling, records how long it took, and leaves a
breadcrumb in `window.__BBGFX_SECTION`. A section that overruns is a FAILURE
naming the section. The run always comes back with a verdict.

LESSON: **a timeout checked between units of work is not a timeout.** Put the
limit on the thing that can actually hang. And verify at a real window size: a
measurement harness in a 0x0 viewport reports success for having measured nothing.

## L-GFX-066 · the harness ran on the login screen, so four of its five failures pointed at the wrong thing · FIXED 2026-10-07
The run started with `currentUser` null and the login screen still covering the
app, and each section that needed a user set one up for itself. Everything that
ran before the first of those measured a page that was not on screen.

The visible result was five failures, four of them this single cause:
- two bulk add checks dying on `currentUser.name` with "Cannot read properties of
  null", reported as bulk add dedup regressions
- `REGRESSION L-GFX-015: the page uses the width it has :: 0px of 1280px`, which
  reads exactly like a real layout fault
- `L-GFX-017: exactly one "+ Add Task" button :: 0 visible`, which reads like a
  missing button

Not one of those was true. The operator and the shell are now established ONCE in
Boot, before any section runs, and both are asserted: the run must have a
signed-in operator, and `.content` must be wider than 320px or the width checks
below are declared to prove nothing. `restoreAll` puts the real user, clients and
page back afterwards. Result: 128 checks with 5 misleading failures became 144
checks with 0.

LESSON: **a check that fails for the wrong reason is worse than no check**, because
it spends the trust of the person reading it and sends them hunting the wrong
thing. Set the fixture once, at the top, and assert the fixture itself.

## L-GFX-067 · Bulk Add opened on January all year, because its default never ran · FIXED 2026-10-07
Found by opening the screen and reading it, not by a check. Building Farhath's
"add all the images at once", the Bulk Add modal showed **Target month: January**
on 7 October, with the board working in October.

The line meant to prevent that read:
```
if(mEl && !mEl.value) mEl.value = new Date().getMonth()+1;
```
A `<select>` whose first option is January reports `"1"`, never `""`. So the
condition was false every single time and the line never once ran. It looked
like a default and was none. The save only rejects an EMPTY month, so nobody who
forgot to change it saw an error either: the posts just went to January.

Posts filed into a month nobody opens are posts that are gone. That is the same
loss as L-GFX-064, by a different door.

Fixed with `bulkSetTargetToThisMonth()`, which sets month and year outright on
every open, plus three checks: the month is this month, the year is this year,
and `openBulkPipeline` actually calls it.

LESSON: **a falsy test against a control that is never falsy is not a default.**
When a guard is written, make it fail once on purpose and watch it fail. The
same shape bit me twice in one sitting: I wrote `btn.disabled = true` on a
`<label>`, which has no disabled property, so a second pick during a long batch
would have run straight through.

## L-GFX-068 · the harness passed only when nobody was signed in · FIXED 2026-10-07
The run's verdict depended on something it never mentioned: whether a session
already existed in the tab.

- Signed out: 144 checks, 0 failures.
- Signed in, same file, same window size: 6 failures, including "App: the page
  behind an open sheet is frozen :: none of 8 overlays froze it" and "a page
  frozen with no sheet open frees itself :: still pinned, the watchdog did not
  fire".

Both answers were produced by the same bytes. Found only because signing in as
Farhath to test the bulk add left a session in `sessionStorage`, and the next
run reported six failures on a file that had just passed.

Nothing was wrong with the app. Signed in, it opens the first-run walkthrough
(`gdWrap`) over everything, so the page is MEANT to be pinned and the watchdog is
MEANT to leave it alone. The checks were reading a different screen from the one
they describe. Verified by hand at phone size: with the walkthrough dismissed the
Pipeline is 28,220px tall in an 812px window and scrolls correctly.

But the green verdict was the dangerous half. Every person who uses this app is
signed in. The state in which the harness passed is the state nobody is ever in.

Boot now closes whatever sits on top, through the freeze layer's own close path,
and asserts two things before any section runs: nothing is open over the page,
and the page is not frozen. Proven by running the identical file in both states:
156 checks, 0 failures, signed in and signed out.

THE LESSONS.
- **A harness that gives different answers in different hidden states has no
  answer.** Make the starting state explicit and assert it, or the verdict is
  about the tab, not the product.
- **Check the state your users are actually in.** Signed out was the convenient
  state, not the real one.
- **A measurement harness in a 0x0 viewport reports success for measuring
  nothing** (L-GFX-065), and one on the login screen reports success for
  measuring the login screen. Same disease, two doors.

## L-GFX-069 · the search box was 220px tall on a phone, because flex-basis is the main axis · FIXED 2026-10-07
Found by looking at the Pipeline on a 375px screen, not by a check. The search
box was six times its proper height on the page the graphic head uses most.

`.filter-bar input[type="text"]` carries `flex:0 1 220px`. On a desk the bar is a
row, so 220px is a WIDTH, which is what the author meant. The phone block turns
the bar into a column with `flex-direction:column`, and flex-basis always applies
to the MAIN axis, so the same 220px became a HEIGHT. The `height:36px` sitting
right beside it on the line above cannot win, because a basis on the main axis
beats a height.

Fixed with `flex:0 0 auto;min-width:0` inside the phone block, plus a check that
measures the box under 600px. 220px to 36px.

LESSON: **`flex-direction` silently re-points every basis, grow and shrink in that
container.** Any rule written for a row has to be re-read when a media query turns
it into a column. And measure the phone: this had been shipping, in front of the
person who reported a different scrolling complaint about the same page.

## L-GFX-070 · the Graphic pipeline is two stages, because that is what it has been for six weeks · 2026-10-07
Farhath: "I feel like the pipeline is too complexed. i dont think the 'Brief' and
'In Progress' section will be much of a use cause we already add our tasks to the
weekly plan, the images for the posts wont be ready till the first draft."

THE EVIDENCE, read before deciding anything. `graphic_stage_history`, 24 August to
5 October: brief 112 moves across 110 posts, approved 109 across 108, and all six
other stages 17 moves BETWEEN them. in_progress, first_draft and head_review were
last touched on 4 September; sent_to_client on 26 August. All 107 live posts sit
in Approved.

So the board drew eight columns and had been two for six weeks. Farhath was right
about the complexity and half wrong about which two to cut: Brief is the one stage
that carries every post, because it is where new work lands. Removing it would
have removed the only stage in use.

Thulaib's call: Brief is renamed **To do**, Approved stays, the middle six are
retired. The six alert rules for them are deactivated, not deleted (reversible in
one update); rules 12 and 19 stay, and 12's title now says post rather than brief,
because a push must not name a stage the screen no longer shows.

RETIRED, NOT DELETED, in the app too. `STAGE_LABELS` still names all eight, so the
stage history and the archive never render a raw key, and `stageColumn()` DRAWS
anything in a retired or unknown stage in To do rather than dropping it. Checked:
8 posts across all 8 stages, 8 of 8 reach the board, 2 columns.

THE LESSON: **ask the history which stages are used before redesigning a
pipeline from an opinion.** The person reporting the problem was right that it
was wrong and wrong about the fix, and only the data separated the two. The
number that settled it was free and took one query.

Also shipped with it, from Farhath's second point: a Grid view beside the Board,
one switch, remembered per person, leading with the design because a graphic team
recognises its work by the picture. Prior art taken from the registry row
"Pipeline board (kanban + list, one switch)", best cast
`bb-workshop-os/.../enquiries.component.ts`: the rule that a stage list is a board
AND another view behind one switch, the empty state that says what to do, and the
harness lines asserting the switch. NOT taken: the Angular CDK drag code, the
84vw snapping columns and the per-stage drop rules, because this is a single HTML
file and the stage set is now two.

And the board opens on the CURRENT MONTH. 104 of the 110 posts are October, so a
board showing everything ever was more of the "unmanageable" feeling than the
column count was.

## L-GFX-071 · retiring Head Review left no road into Approved, so nothing could be approved for five days · FIXED 2026-10-12
Farhath, 12 Oct: moving a post to Approved said "This post has not been through
Head Review yet, so it cannot be Approved".

On 7 Oct L-GFX-070 cut the board to two stages, To do and Approved. The SAME DAY
decision 98 had made Head Review the only way into Approved, in this file
(`gfxApproveBlock`) and in the database (trigger `gfx_guard_approved`, migrations
003 and 004 in ~/bb-systems/graphic-images), because 104 posts went from Brief to
Approved in under a minute on 2 and 5 Oct. Retiring `head_review` removed the one
road the gate accepts. Every post created after that sat in To do for good: 27
of Farhath's on 12 Oct alone.

The two decisions contradicted each other and nobody was told. The question put
to Thulaib on 7 Oct offered "Two stages: To do and Approved" without saying that
a gate he had approved that morning required a third. That was the sitting's
failure, not his.

Fixed: `STAGES` is To do, Head Review, Approved. Every reader of `STAGES` (board,
grid, detail Next Stage, bulk Move menu, dashboard, My Work) follows it. Alert
rule 16 is back on. The five other retired stages stay retired.

THE CHECK THAT WAS MISSING, now in the harness: every stage the approval gate
names must be on the board, and the stage just before Approved must be one the
gate lets through. Both read the gate's own source. Proven both ways: the 7 Oct
shape fails both, the current one passes both.

LESSON: **before retiring anything, search for everything that depends on it,**
in the code AND in the database (triggers, rules, functions). And when two of the
owner's decisions conflict, say so in the question. An option that cannot work
should never be offered as if it can.

## L-GFX-072 · on a phone the bulk bar was a circle over the cards · FIXED 2026-10-12
Found by selecting two posts on a 375px screen. The bar is fixed and centred with
`left:50%` plus `translateX(-50%)`, which gives a fixed box only HALF the screen to
lay out in. Its five controls wrapped into three rows about 190px wide, and the
`99px` pill radius turned that square into a disc sitting on top of the cards it
was acting on.

Desk: one line, `width:max-content`. Phone: the BB action bar, full width, count,
menu, Move as the pink primary, Archive and Delete as an equal pair, Clear last,
and the Pipeline gets room underneath (`:has(.bulkbar.on)`) so no card is trapped
behind it. Checked: 351px wide of 375, last card clear of the bar.

Also found on the same screen:
- Move was meant to be the primary but `.bulkbar .ghost` (two classes) beat
  `.bulkbar select + button` (one class). Fixed by matching the weight plus one.
- The grid cropped every 4:5 design to a square with `object-fit:cover`, cutting
  the header off a Clove post. A design team checks the design, so the frame is
  4:5 and the picture is contained.
- Two new checks first read 0px because they measured the Pipeline while another
  page was showing. They now open the Pipeline and assert it is the active page.
  The `> 0` in each made them fail loudly instead of passing on nothing.

## L-GFX-073 · the grid shipped without the select box the board has · FIXED 2026-10-12
Farhath: "on the grid view there is no checkbox to select the post". The 7 Oct grid
copied the board's picture and title and left out its select box, so the bulk
bar was unreachable in the view that opens by default.

Each grid card now has a 40px select target BESIDE the open button, never inside
it (a checkbox inside a `<button>` is invalid and a tap opens the post). It has its
own class, because `.k-pick` is absolutely placed for the board card and would have
pulled the box out of its frame. Plus "Select all shown", which selects only what
the filters are showing and clears on a second press, so 27 posts are two bulk
moves rather than 27 taps.

LESSON: **a second view of the same list must carry every action of the first.**
Port the actions, not just the look.

## L-GFX-074 · the Weekly Plan refused a second carousel for the same client on the same day · FIXED 2026-10-15
Farhath, 14 Oct: "I'm unable to create 2 of the same tasks. 2 Carousels were
scheduled for today, when i try to add 2 carousels, i'm getting an error."

Add Task refused any second task with the same week, day, client, type and
designer: "This task already exists for this day". The database never had that
rule (graphic_weekly_plan has only its primary key); only the screen did. It was
written to stop an accidental double save, and it stopped real work with it.
His second Ceylon Carrier Travels carousel for 14 Oct never got onto the plan.

The bulk sheet had the same refusal and a worse one: `_wpBulkInserted` remembered
every task it had added until the page was reloaded, so a second identical task
could never be bulk-added on purpose, and two identical rows in one sheet only
ever saved the first.

Also found: Add Task said "Task added" whether or not the row reached the
database, because it never looked at what sbPost returned. Edit did the same with
sbPatch.

FIXED.
- A match now ASKS, naming what is already there ("Farhath already has a Carousel
  for CEYLON CARRIER TRAVELS on Wednesday (5 designs). Add this as another one?").
  OK adds it, Cancel adds nothing and leaves the form open.
- The accidental double tap is stopped by an in-flight flag, `_wpSaving`, which is
  the right tool for that job.
- Bulk: rows that match a task already on the plan are counted and the person is
  asked once (OK adds them, Cancel adds only the new ones). Identical rows inside
  one sheet all go in. Each row LEAVES the sheet the moment it saves, so pressing
  Save All again after a failure resends only what failed. `_wpBulkInserted` is gone.
- Both saves check the result and say "Could not add that task" on a failure.

Six checks, all with writes and dialogs stubbed. 185 of 185 at 1280px, 186 of 186
at 375px. Exact case run on live data as Farhath with Cancel: the right question,
0 rows written.

LESSON: **a duplicate guard must ask, not refuse, when a real person can mean it.**
A rule that blocks what someone is trying to do is a rule they will work around or
report as a bug. Stop the accident with the tool that matches the accident: an
in-flight flag for a double tap, removing saved rows for a retry.

## L-GFX-075 · "Select all" selected every stage at once, when Farhath asked for one per section · FIXED 2026-10-16
Farhath, by voice note: "it'll be better if there's a select all button for
individual section instead of selecting all". Thulaib told him it was done; he
answered "For me, it's still the same bro" with a screenshot of the Board.

He was right. On 12 Oct (L-GFX-073) the request was read as "a select all" and
built as ONE "Select all shown" for the whole screen. That ticks To do, Head
Review and Approved together, so moving only the To do posts on still meant
unticking everything else by hand. The word that mattered was "individual
section", and it was not in the brief the build answered to.

FIXED. Every board column with posts has its own Select all in its header, and
the grid is now grouped into To do, Head Review and Approved sections in board
order, each with its own Select all. The button ticks only the posts of that
stage that the filters are showing and reads Clear once they are all ticked; a
single tick or untick keeps every label true (bulkBarSync recomputes them).
Retired stages draw in To do, so they are selected with it. Select all shown
stays for the whole screen.

Seven new checks. 192 of 192 at 1280px, 193 of 193 at 375px. On the live data as
Farhath, October board: To do 0, Head Review 0, Approved 120; Approved's Select
all ticked exactly 120 and Clear took it back to 0, nothing moved.

LESSON: **build the request, not its nearest neighbour.** Quote the exact words
of a feature request into the commit and check the build against each word
before calling it done. "Select all" and "select all for each section" are
different features.

## L-GFX-076 · a head had to send already-approved posts through Head Review to approve them · CHANGED 2026-10-19
Farhath: "If there are previous posters which have already been approved and has
to be uploaded, everything has to be moved to Head review and then approved which
is a hassle." Thulaib asked for the change.

Decision 98 (7 Oct) made Head Review the only road into Approved, in the app and
in the database trigger `gfx_guard_approved`, because 104 posts went from Brief to
Approved in under a minute. That reason is about review being SKIPPED. When the
person approving is a head or an SMM, sending the post to Head Review first only
asks them to review their own review.

CHANGED, in the app only. In `gfxSetStage`, when a head or SMM approves a post
with no Head Review yet, a `head_review` history row is written in their name
first ("Reviewed and approved in one step by FARHATH"), then the approval. If that
row cannot be written, nothing is approved. Designers are unchanged: they still
cannot approve and still send work to Head Review. A failed history READ is still
reported as such and never treated as permission.

The database trigger is NOT changed. It still refuses Approved without a
head_review row, and the row it now finds says who reviewed it. Proven as the
`anon` role inside a rolled-back transaction: To do straight to Approved with no
review row REFUSED, with the review row written first ALLOWED, 0 rows left.

Three new checks (straight from To do as a head; the review row is written BEFORE
the approval; a failed review write approves nothing). 194 of 194 at 1280px and
195 of 195 at 375px in headless Chrome.

ALSO LEARNED: the in-app browser pane was hidden for this run, and a hidden tab
throttles animation frames, so "App shell and phone foundations" overran its 15s
limit on every build including the one that passed 193 of 193 on 16 Oct. The
section is not slow, the tab was asleep. When `document.visibilityState` is
`hidden`, run the harness in a visible browser (`/tmp/claude-501/gfxrun/run.mjs`
pattern: Playwright from ~/bb-systems/batch) before believing a timeout.

## The PINs left the page; the server checks them · 2026-10-19 (decision 521, from the ChatGPT and Gemini review of Booster)
Every PIN sat in this public page, and Booster's team door had just started trusting the same PINs, so anyone who read the source
could open both as anyone. Now: no PIN in the file (the self-test fails on one), sign-in asks `app_pin_login` (row locked while
checking, five wrong tries lock 15 minutes), a 12 hour pass in sessionStorage, a reload restores only through `app_session_check`,
sign out calls `app_session_end`. EVERY person got a NEW PIN (the old ones are in git history), handed out in person from a
private sheet. Forgotten PIN: `select public.app_pin_set('graphic','NAME','new pin');` in the Supabase SQL editor. Check:
`node ~/bb-systems/app-pin/checks/pin-door.check.mjs graphic` (database faked). Mould: ~/bb-systems/app-pin/. The data tables stay
open to the public key; only the role floor closes them.

## L-GFX-077 · Team Score: Send back and Stars write bb_review_events · BUILT 2026-11-06 (bb_pending 1440): Send back (Head Review to To do, reason 3+ characters in the history notes) and 1 to 5 stars on every Approve go through gfxSetStage first, then the event; a failed event keeps the move and says "Saved. The reason was not recorded."; marker gfx-review-events-1440; check `node ~/bb-systems/team-score/checks/graphic-review.check.mjs` (writes faked).

## L-GFX-078 · My score: each person's own Team Score week · BUILT 2026-11-06 (bb_pending 1440)
Nav item "My score" (data-page `myscore`, section `#section-myscore`) shows the signed-in person's OWN week only, heads included: the
same drill-down as the Command Centre (sum line or "Not measurable" with the reason, C/O/Q, what hurt, coach line, jobs, send-backs,
client changes shown not scored) and the same week picker (this week so far, last week, back 8). The block sits at the END of this
file between `@@BB_MYSCORE_CFG@@` and `@@BB_MYSCORE_END@@` (marker MYSCORE-1) and is written ONLY by
`python3 ~/bb-systems/team-score/my-score/install.py`; edit `~/bb-systems/team-score/my-score/block.html`, never this copy.
`team-score/engine.js` and `team-score/ts-adapter.js` are byte copies, never edited (`install.py --check`). Reads only: anon REST,
paged, named columns, never image_url, one person, only the weeks shown. **Lesson.** BBF's shield never inerts a box that holds
`#sidebar`, so `#appShell` stayed clickable behind the sheet; MS_APP.behind names it and the sheet sets and clears inert itself.
`.content section` is display:none, so the block holds no `<section>`. Checks: `node ~/bb-systems/team-score/checks/myscore-recount.mjs`
(PASS, `--plant` FAILS) and `node ~/bb-systems/team-score/checks/myscore-click.mjs --only g`.

## L-GFX-079 · the dashboard counted every slot ever made, so it read 836 active, 239 To do and 105 Head Review · BUILT 2026-11-18 (Thulaib: "made 0", count only work created from today)
The five stat cards, the Pipeline Overview strip, Recent Activity and the Overdue list now count only work created on or after
`DASH_COUNT_FROM` (`'2026-11-18'`, read as 00:00 Colombo, `DASH_COUNT_FROM_MS`), through one helper `dashCounted(p)` in `renderDashboard`.
To move the line, change that ONE constant. Display only: the Pipeline page, Approved Posts, Team Score, decision 98's gate (`gfx_guard_approved`)
and the stage alerts do not read it. Check: `node dash-count-from.check.mjs <this url> <main url>` (63 of 63 on the branch, 23 of 28 FAIL on the old
code, pressed 8 touchpoints at 390 and 1440, nothing cut off at 375, 390, 768 and 1440, zero writes).
**Facts found before any delete (read only, 18 Nov 2026).** 836 active rows; 365 are weekly-plan slots (`plan_task_id` set) and 53 more are archived.
Empty slots (no `image_url` or `thumb_url`): 239 in To do and 105 in Head Review, all 344 made since 10 Nov; the Head Review ones are slots the tick moved.
9 Head Review slots HOLD an image (12 to 13 Nov): a designer's real work. 59 slots point at a weekly task that no longer exists (45 archived, 14 active).
Deleting a slot CASCADES to its `graphic_stage_history` rows (`graphic_project_comments` has none on slots). `bb_guard_mass_delete` refuses more than 25 rows
in one request for the app's roles. Archiving (`is_archived=true`) removes a row from the dashboard, the Pipeline and the Command Centre alike
(`loadAll` and the CC both read `is_archived=eq.false`), it is reversible, and Team Score reads it as "cancelled, shown and never scored".
**Left alone on purpose.** (1) `isOverdue` parses a date-only deadline as UTC midnight, so work due TODAY reads overdue from 05:30 Colombo; it feeds other
screens too, so it is a separate change. (2) A section change (`navigateTo`) adds no history entry, so Back on the Pipeline leaves the app rather than returning
to the dashboard; a sheet opened from it closes on one Back and the next Back leaves. (3) Once empty slots are removed, a weekly task has no slot to upload
into until it is saved or edited (`wpSyncSlots` remakes the missing ones); no standalone "make slots" button was found.
**Clean-up DONE 2026-11-18 (Thulaib: "do what you think is right"; the recommendation was archive, so nothing was deleted).** All 344 empty weekly slots
(239 To do, 105 Head Review) were ARCHIVED in 14 batches of 25 or fewer, each guarded by `plan_task_id is not null and image_url is null and not is_archived`. Read back:
344 archived, 0 empty slots active, 21 image slots and 8 empty non-slot posts untouched, 492 active rows left, 0 active rows created from today, 1,167 stage-history rows unchanged.
Archiving fires no alert (the triggers watch `current_stage` and `assigned_designer_id` only). Every row carries `updated_by = 'CLAUDE CLEAN-UP 18 NOV'`, so one statement undoes it:
`update graphic_projects set is_archived=false, updated_at=now() where updated_by='CLAUDE CLEAN-UP 18 NOV' and is_archived;` (id list in the side-session notes folder).
Not cleared, on purpose: the 21 slots holding an image and the 8 empty posts made on 28 Oct (Sastho 1451, Square 1 Ai 1494 to 1496, Auto Museum 1514 to 1517).
**Lesson.** A dashboard that counts everything since the day a table was made cannot be started afresh by deleting rows: it needs a start line of its own.

## L-GFX-080 · Farhath's three changes: carousel slots take many pictures, filters survive a change, a task picks its target month · BUILT 2026-11-18 (live sha: set at deploy)
**(1) Many pictures in one carousel slot.** A carousel slot now holds `graphic_projects.image_urls` (jsonb, `[{image_url, thumb_url},...]`, 20 at most, `GFX_MAX_SLIDES`);
`image_url` and `thumb_url` always mirror slide 1, so every older reader (Team Score, Command Centre, archive) still sees one picture. Posts stay one image per slot.
Files go in by natural name order (1, 2, 10), uploads APPEND, and the row is written ONCE after every picture has stored (one failed picture saves nothing). Approved carousels are locked.
**The column does not exist yet** (migration `migrations/2026-11-18-image-urls.sql`, additive, waits on Thulaib's yes). `gfxLoadProjectList()` asks for it once; a 42703 reply sets `GFX_HAS_SLIDES=false`
and a carousel slot behaves as one picture, exactly as before. Deploy and migration can go in either order. It does NOT break L-GFX-001: `image_urls` carries thumbnails and links, never read in lists beyond `PROJ_LIST_COLS` plus the one flag read.
**(2) Filters were cleared on every change.** `loadAll` rebuilt the client dropdowns with `populateClientDropdowns()`, which reset the Pipeline client, stage and type filters to their first option. It now keeps each value and puts it back; a client that no longer exists falls back to All Clients.
**(3) Target month.** Add Task has a Target Month (12 months); until the designer touches it, it follows the Deadline month. The month is stored on the SLOTS (`target_month`, `target_year`), so no schema change; Edit reads it back from the slots and changing it moves the still-empty ones. Bulk add keeps the deadline month.
**Faults found while pressing it (phone, 18 Nov).** (a) Uploading from inside an EMPTY carousel sheet left the sheet saying "No slides yet": the empty-strip input called `slotUploadSlides`, which only redraws the board behind. It now uses `slideAddPick` for every state (check "from an empty carousel sheet, Upload slides redraws the sheet").
(b) Pipeline Quick add: the Type, Client and Month words were cut on a phone (16px words in a 34px box, Client squeezed to 38px). Phone CSS gives the selects 42px and Client its own line (checks "Quick add shows the words..." and "Client box has a line of its own"). The bug is older than this change.
**Left alone, pre-existing.** The selftest line "No full-screen element is unknown to the freeze layer" fails at phone widths on HEAD too, because stacked toasts make `#toastWrap` taller than the screen; it is a false alarm of the test, not a trapped screen. clipAudit also reads "SIDEWAYS by 10px" on the Weekly Plan right after a sheet has closed at 768 and 1440 (HEAD does the same; gone on a second visit).
Selftest at 375: 245 checks, 244 pass, the one failure is the toast line above (HEAD: 204 total, same one failure). Checks added: 41 under "Farhath, 18 Nov 2026".
**Lesson.** A fix proven from the card is not proven from inside the sheet: press the same button from the empty state and from the filled one.

## L-GFX-081 · A client's tasks were on the task board only, never on the client's own page · 2026-12-02

**What happened.** Thulaib: Nirvana sees no tasks on the task book per client, and everyone must see them. The client task board was sound (140 open client tasks for the heads and SMM seats), but a person who opened a client from Clients saw the quarter plan and the projects and no tasks at all.

**Rule.** `gtClientBox(clientId)` draws a read only CLIENT TASKS panel at the top of the client page, called from `showClientDetail`. It keeps the board's own three rules: the gate is `gtCanSee()` (never a designer), payment tasks go to role `head` alone with the held back count printed, and nothing is moved here, so the board stays the one place a task changes. `gtClientOpenBoard` jumps to the board filtered to that client. A failed read says so and offers a retry; it never shows an empty list as if there were no tasks.

**Lesson.** "It is on another page" is not "they can see it". When someone says a thing is missing, open the screen they would open first.

**Proof, seen 2 Dec, writes held back.** CHERRY KITCHEN has 17 open in the database, 2 of them payment tasks. NIRVANA (smm) and FARHATH (graphic_head), 1440 and 390 wide: 15 rows, "15 open, 7 late", the 2 payment tasks counted and not shown, the jump lands on the board with that client chosen, no page errors, no sideways scroll. SUHANA (designer): no panel.
