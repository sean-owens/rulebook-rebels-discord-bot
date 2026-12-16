# Rulebook Rebels Bot — Testing Guide

This document describes every feature in the bot and provides a checklist of test cases to verify correct behavior. All tests are performed in Discord using slash commands unless otherwise noted.

The guide has two top-level groups, so you know at a glance whether you can run a test alone or need to wait until a second person is around:

- **🧍 Single-Tester Tests** — every one of these can be completed solo by one person with the right role. Sub-grouped by permission tier (Member → Host → Admin), plus system/automated behavior and role-agnostic edge cases.
- **👥 Multi-Person Tests** — these genuinely cannot be completed alone, even with several test accounts on hand, because they involve live back-and-forth between two distinct Discord identities (marketplace DM negotiation) or a real join event (new member welcome). All of them live together in one place so you can knock them all out in a single sitting whenever a second tester is available. Also sub-grouped by which tier's flow needed the second person (Member-tier marketplace flows, then a System/Automated flow).

**A note on the numbering:** each test still carries its original **Part N** label (Part 1 = Member, Part 2 = Host, Part 3 = Admin, Part 4 = System & Automated, Part 5 = Multi-Person, Part 6 = General Edge Cases) — that numbering is also used throughout the doc for cross-references (e.g. `(2.8a)`, `(4.7)`, `5.1a`). Those numbers reflect *what* a test is, not the order it appears in — Part 5 (multi-person) is physically placed at the very end of the document, after Part 6, so all solo-testable parts (1–4, 6) come first and stay together.

Within **🧍 Single-Tester Tests**:
- **Part 1 — Regular Member Tests**: no elevated role required.
- **Part 2 — Host Tests**: requires the Host role (or Manage Events permission). Fully repeats Part 1 plus Host-only commands, since Hosts must retain full member-level access.
- **Part 3 — Admin Tests**: requires the Admin role (or Manage Guild permission). Fully repeats Parts 1 and 2 plus Admin-only commands, since Admins must retain full member- and Host-level access.
- **Part 4 — System & Automated Behavior**: features triggered by Discord events/timers rather than a slash command permission check (bot join/leave, scheduled event completion, new member join). Requires server ownership or Admin-level Discord permissions to exercise (adding/removing the bot, editing scheduled events), even though it isn't part of the slash-command tier model.
- **Part 6 — General Edge Cases**: role-agnostic sanity checks. Run once, regardless of which tier you're testing.

Because Parts 2 and 3 repeat the tests from the tier(s) below them, the same test case appears more than once in this document — that's intentional, not a copy/paste error. It lets a tester assigned to a single tier work from one self-contained part. Where a test case needed a second person instead, the original spot (in Parts 1–4) has a one-line pointer into **👥 Multi-Person Tests** rather than the checklist itself.

Within **👥 Multi-Person Tests**:
- **Part 5 — Multi-Person Tests**: pulled out of Parts 1–4 so they're not scattered through solo-testable checklists. Grouped first by tier (5.1 is a Member-tier flow — marketplace negotiation only ever needs two regular members, no elevated role on either side; 5.2 is a System/Automated flow — a new member joining), then by which pairing you need to recruit within that.

---

## Prerequisites

- At least one game tag must exist for `/myroles` to be testable — run `/admin tags sync` first.
- Three test accounts are recommended: one with no elevated role, one with the Host role, and one with the Admin role.
- At least one upcoming, non-cancelled event should exist before testing `/event`, `/game`, or the event-scoped `/library` commands (`request`, `unrequest`, `bring`) — create one first with `/host event create` (2.8a).
- A marketplace channel should be configured via `/admin marketplace config` (3.9m) before testing `/marketplace post sell`/`post trade` end-to-end — listings are still created without one (that's its own test case), but you won't see the resulting forum post.
- A BGG account should be linked via `/bgg link` before testing `/library import bgg`.
- **For Part 5:** you'll need a second, distinct Discord account you can act as concurrently with your primary tester account — reusing one of the three test accounts above is fine. Discord does not allow an account to DM itself, so marketplace negotiation genuinely cannot be exercised with only one identity. For the "new member joins" case, you don't need a never-before-seen account — kicking an existing test account from the server and re-inviting it fires the same join event the welcome flow listens for.
- 👑 marks a check that will behave differently — usually silently pass when it should fail — if run from the Discord **server owner's** account. This bot enforces its Host/Admin tiers entirely through Discord's native `Manage Events`/`Manage Server` permission bits (no custom role lookup), and Discord grants the server owner every permission implicitly and permanently, regardless of what role (if any) they're assigned. An owner account can never be used to validate a "this should be denied to non-hosts/non-admins" case — use a genuinely separate, non-owner account for anything marked 👑.

---

# 🧍 Single-Tester Tests

Everything in this group (Parts 1–4, 6) can be completed solo by one tester holding the appropriate role — no second Discord identity needed.

---

# Part 1 — Regular Member Tests (no elevated role required)

## 1.1 `/help`

**What it does:** Displays an ephemeral embed listing all available commands. Shows a Host section to members with Manage Events permission. Members with Manage Guild permission also get the Admin commands in a second ephemeral message, because Discord caps the text of all embeds in one message at 6000 characters.

- [ ] 👑 Run `/help` as a regular member — confirm only user-facing command sections appear (`/event`, `/game`, `/library`, `/myroles`, `/bgg`, `/marketplace`, `/room`) with **no Host or Admin section**
- [ ] Confirm `/game cancel` description says "Remove your own game suggestion"
- [ ] Confirm `/library clear` description says "Remove all your own games at once"
- [ ] Confirm the `/library` field lists `random` and `search`, both noting they default to `/myroles` preferences
- [ ] Confirm the top description points new members to `/getting-started` for a shorter walkthrough
- [ ] Confirm the response is ephemeral
- [ ] 👑 Confirm `/host` and `/admin` commands are **not visible** in the Discord slash command picker

## 1.1a `/getting-started`

**What it does:** Displays a short, ephemeral, ordered walkthrough for new members — RSVPing to a game night, setting preferences (`/myroles`), suggesting a game (`/game suggest`), and browsing the library (`/library list`) — plus a rules-channel step if one is configured. Deliberately omits `/library add` from the numbered steps' emphasis and BGG linking, marketplace, and rooms entirely, so a brand-new member isn't asked to commit to anything on day one. The footer points to `/help` for the rest, and to a host/moderator if they get stuck.

- [ ] Run `/getting-started` with no rules channel configured (`/admin welcome config`, 3.9j) — confirm the walkthrough starts at "RSVP to a game night" with no rules-channel step
- [ ] Configure a rules channel (3.9j), run `/getting-started` again — confirm "Read the rules" is now step 1 and links to that channel, and the remaining steps renumber accordingly
- [ ] Confirm the walkthrough mentions `/myroles`, `/game suggest`, and `/library list`
- [ ] Confirm the response is ephemeral
- [ ] Confirm the embed's footer mentions both `/help` and asking a host or moderator for help

## 1.2 `/event` — Event Viewing

### 1.2a `/event list`

**What it does:** Lists all upcoming (non-cancelled, non-archived) game nights with IDs, dates, times, and RSVP counts.

- [ ] With at least one active event — confirm it shows the event with its ID and details
- [ ] With no active events — confirm it shows "No upcoming game nights scheduled"
- [ ] Confirm the response is ephemeral

### 1.2b RSVP Buttons

**What it does:** Members click Going / Maybe / Can't Go on the RSVP embed to update their RSVP status. In RSVP-only mode, Going/Maybe grants access to the event channel.

**Prerequisites:** an event must already exist with its RSVP embed posted (created via `/host event create`, 2.8a) — see the global Prerequisites section above.

- [ ] Click **Going** — confirm:
  - RSVP count updates in the embed
  - Member gains access to the event channel (if RSVP-only mode)
- [ ] Click **Maybe** — confirm similar behavior to Going
- [ ] Click **Can't Go** — confirm:
  - RSVP count updates
  - Member loses access to the event channel (if RSVP-only mode)
- [ ] Toggle between statuses (Going → Maybe → Can't Go → Going) — confirm counts stay accurate
- [ ] Remove "Interested" from the Discord scheduled event directly — confirm bot marks user as Can't Go

## 1.3 `/game` — Game Suggestions

All `/game` commands should be used inside an active event channel unless otherwise noted.

### 1.3a `/game suggest`

**What it does:** Suggests a game for the event (or, from inside a private room, for that room — see below). Checks the group library first (exact match → partial match → BGG search). Every path (library match, BGG result, manual entry) ends with a required "how well do you know it?" teaching prompt before the card is posted (see 1.3a), then prompts to add tags if not already tagged.

#### Teaching prompt (all suggest paths)
- [ ] Suggest a game by any path (library exact match, partial-match dropdown, BGG result, manual entry) — confirm a private "Last step" prompt with **🎓 I can teach it / 🙋 I can answer questions / 🌱 I'm new to it** appears *before* the card is posted, and nothing is posted yet
- [ ] Pick **I can teach it** — confirm the card posts with "🎓 Can teach: @you" in its Teaching field
- [ ] Pick **I can answer questions** — confirm the card shows "🙋 Can answer questions: @you" and the "⚠️ Nobody has said they can teach this yet" warning
- [ ] Pick **I'm new to it** — confirm the card shows only the "⚠️ Nobody has said they can teach this yet" warning
- [ ] Have someone else tap a button on *your* prompt — confirm they get "This isn't your suggestion." and the prompt keeps waiting
- [ ] Leave the prompt unanswered for 5 minutes — confirm it changes to "Timed out — ... was not added" and no card is posted
- [ ] Trigger a duplicate-game, greeter-restriction, or owner-not-attending error — confirm it shows *before* the teaching prompt (you're never asked about a game that can't be added)

#### From a private room
- [ ] Run `/game suggest title:Wingspan` from inside a `/room`-created private room channel (1.8a) — confirm it posts the game card directly in the room, with no event picker
- [ ] Suggest a library game whose owner is a member of the room but not attending any event — confirm it's allowed (attendance is checked against room membership, not event RSVPs)
- [ ] Suggest a library game whose owner is **not** a member of the room — confirm "None of the owners are attending" error, same wording as the event case
- [ ] Confirm Join/Leave buttons on a room-suggested game card work the same as in an event channel
- [ ] Confirm suggesting in a room does **not** create a request-pin or lineup-pin entry — "bring to a future event" tracking doesn't apply to an ad-hoc room

#### From a library game (exact match)
- [ ] Add a game to your library first (`/library add game:Wingspan`)
- [ ] RSVP Going to the event
- [ ] Run `/game suggest title:Wingspan` — confirm game card appears in the event channel with owner listed
- [ ] Confirm the suggester is automatically shown as a seated player on the game card
- [ ] Confirm the tag picker appears if the game has no tags set
- [ ] Try suggesting the same game again — confirm "already in the lineup" duplicate error

#### From a library game (partial match)
- [ ] Run `/game suggest title:Wing` (partial) — confirm a dropdown appears with library matches and a "Search BGG instead" option
- [ ] Select a match from the dropdown — confirm the game is added

#### Game owner not attending
- [ ] Attempt to suggest a game where the owner has not RSVP'd — confirm "None of the owners are attending" error

#### From BGG search
- [ ] Run `/game suggest title:Ticket to Ride` — confirm BGG results dropdown appears
- [ ] Confirm results are sorted newest publish year first
- [ ] Select a result — confirm game card is posted with BGG-sourced data
- [ ] If the BGG game has no tags — confirm tag picker appears
- [ ] Select tags, click Save — confirm tags appear on the game card and prompt to confirm bringing the game
- [ ] Click Skip on tag picker — confirm bring prompt appears
- [ ] Search a generic term with more than 24 BGG matches — confirm **← Previous** / **Page X of Y** / **Next →** buttons appear below the dropdown, with Previous disabled on page 1
- [ ] Click **Next →** — confirm the dropdown updates to the next page of results (newest-first order continues across pages) and **Previous** becomes enabled
- [ ] Navigate to the last page — confirm **Next →** is disabled
- [ ] Search a term with 24 or fewer matches — confirm no pagination buttons appear (dropdown only)

#### With expansions
- [ ] Run `/game suggest title:Wingspan with_expansions:True`
- [ ] Select the game from BGG results — confirm expansion selection dropdown appears
- [ ] Select expansions and confirm — confirm game card shows expansions
- [ ] If a game has no expansions — confirm it posts directly without the expansion step
- [ ] Run `/game suggest title:<a game in the library that has expansions> with_expansions:True` — confirm the expansion dropdown says "an owner who has them will be asked to bring it", and expansions someone in the group owns show "In the group library" beside them
- [ ] Pick an expansion that exactly one attending owner has (and at least one other attending owner has the base game only) — confirm the suggestion posts normally and the "Games to Bring" pin lists the game as "<game> *(+ <expansion>)*"
- [ ] Lock the lineup — confirm only the owner who has that expansion is DMed (not every base-game owner), the DM reads "…bring **<game>** (with <expansion>)…", and the other base-game owner gets nothing
- [ ] Have that owner tap **❌ Can't bring it** — confirm the next attending base-game owner is DMed next, and that DM includes "⚠️ you don't have the requested <expansion>"
- [ ] Pick an expansion that no attending owner has — confirm the "added to the lineup" reply ends with "⚠️ No attending owner has all of: <expansion>. An owner will still be asked to bring the base game.", and at lock one base-game owner is still DMed with the missing-expansion heads-up
- [ ] Pick two expansions owned by different attending owners (neither owns both) — confirm the no-owner-has-all warning appears, since a single owner is asked to bring them together
- [ ] Suggest with `with_expansions:True` but select no expansions — confirm behaviour is identical to a normal suggest (no warning, pin shows no "(+ …)", lock-time ask is by the usual fairness/suggester rules)
- [ ] Run `/library bring` as the owner who has the picked expansion — confirm the game shows "(with <expansion>)"; as another base-game owner, confirm it shows the "⚠️ you don't have…" note instead. Confirm bringing as either — confirm the "you're confirmed" message uses the same wording

#### Manual entry
- [ ] Select "None of these — enter details manually" from the BGG dropdown
- [ ] Fill in the modal (title, players, duration) and submit — confirm game card is posted
- [ ] Leave optional fields blank — confirm it posts without them

#### From outside an event channel
- [ ] Run `/game suggest title:Catan` from a non-event channel — confirm an event picker dropdown appears
- [ ] Select an event — confirm the suggest flow continues normally
- [ ] With multiple upcoming events, run `/game suggest` for a title that has no library match, select an event from the picker — confirm the BGG search dropdown appears next (regression: the event picker used to lose track of the typed title if it wasn't resolved as part of the same interaction, making it look like nothing happened after picking an event)
- [ ] Same as above but with a title that **is** an exact library match — confirm the game card posts directly (with the owner listed) right after picking the event, no extra step
- [ ] Restart/redeploy the bot between running `/game suggest` (before picking an event) and selecting an event from the picker — confirm the picker still resolves the original title correctly afterward (the title/expansion choice now travels with the dropdown itself rather than living in the bot process's memory)
- [ ] Select an event from the picker for a lineup that has already locked (4.7) — confirm the same "lineup is locked" message you'd get from suggesting directly in that event's channel

### 1.3b `/game list`

**What it does:** Lists all games suggested for the current event channel with player count, duration, and seats. Must be used inside an event channel.

- [ ] Run `/game list` in an event channel with games — confirm all games appear with stats and jump links
- [ ] Run `/game list` in a channel with no games — confirm "No games have been added yet"
- [ ] Run `/game list` in a non-event channel (e.g. general) — confirm helpful error: "Use `/game list` inside an event channel…"

### 1.3c `/game cancel`

**What it does:** Removes a game suggestion from the lineup. The person who suggested the game, that event's host, or an admin can remove it via this command. If the given title isn't an exact match, falls back to a fuzzy match against the current lineup (e.g. `catan` matches "Settlers of Catan").

- [ ] Remove your own game suggestion: `/game cancel title:Wingspan` — confirm card is deleted
- [ ] Remove your own game suggestion using a partial/fuzzy title, e.g. `/game cancel title:catan` when "Settlers of Catan" is in the lineup — confirm it's found and removed
- [ ] With two similarly-named games in the lineup (e.g. "Wingspan" and "Wingspan: Asia"), run `/game cancel title:wing` — confirm the bot asks you to be more specific instead of guessing, and neither game is removed
- [ ] Attempt to remove another user's suggestion as a regular member who is not that event's host — confirm "Only the person who suggested..., the event host, or an admin can remove it." error
- [ ] Attempt to cancel a game not in the lineup (no exact or fuzzy match) — confirm "No game called X found" error

### 1.3d Game Card Buttons — Join / Leave

**What it does:** Players click Join to take a seat in a game, Leave to vacate it.

- [ ] Click **Join** on a game card — confirm name appears in the seats list and count updates
- [ ] Click **Join** again on the same game — confirm "You're already in this game" error
- [ ] Click **Leave** — confirm name is removed and count updates
- [ ] Click **Leave** without being in the game — confirm "You're not in this game" error
- [ ] Fill all seats to the max player count — confirm the Join button becomes the Waitlist button

### 1.3e Game Card Buttons — Waitlist

**What it does:** When a game is full, players join a waitlist. If the waitlist reaches the minimum player count, the request pin is updated to reflect 2 copies needed — and if that game has a `/library request` (1.4h) outstanding, the bot automatically asks one more attending owner (load-balanced, excluding anyone already asked/confirmed/declined) to bring a second copy, the same "🎲 ... ✅ Confirm bringing / ❌ Can't bring it" DM as the initial request. If the waitlist later drops back below the threshold, that extra ask is retracted — its DM is edited to say it's no longer needed and its buttons removed — rather than left outstanding. When a seated player leaves and the game is full, the first waitlisted player is automatically promoted into the freed seat and removed from the waitlist (they get a DM if their DMs are open).

- [ ] Fill a game to max players, then click **Join Waitlist** — confirm added to waitlist section
- [ ] Click **Join Waitlist** when already on waitlist — confirm "You're already on the waitlist" error
- [ ] Click **Join Waitlist** when a seat is still available — confirm "There's still an open seat" error
- [ ] Add enough players to the waitlist to reach the minimum player count, with a `/library request` (1.4h) already outstanding for that game and 2+ attending owners — confirm the request pin updates to show "X/2 copies confirmed" and a second attending owner receives a "please bring a copy" DM
- [ ] Do the same with only 1 owner attending — confirm the pin still shows the updated copy count, but no second DM is sent (no eligible second owner to ask)
- [ ] Click **Leave Waitlist** — confirm removed from waitlist
- [ ] Dropping below min players on waitlist, with a second owner's ask still outstanding (unconfirmed) — confirm the pin reverts to 1 copy needed and that owner's DM is edited to say it's no longer needed, with its buttons removed
- [ ] Dropping below min players after the second owner already confirmed — confirm the pin reverts to 1 copy needed but the existing confirmation is left alone (a harmless extra confirmed copy), not retracted
- [ ] With a full game and at least one person on the waitlist, have a seated player click **Leave** — confirm the first waitlisted person is moved into the freed seat, removed from the waitlist list, and (if their DMs are open) receives a DM saying a seat opened up
- [ ] Do the same when promoting the waitlist below the minimum player count drops it back below 2 groups — confirm the request pin reverts to 1 copy needed

### 1.3e1 Game Card Buttons — I Can Teach

**What it does:** Lets a seated player mark themselves as able to teach the game. Tapping **🎓 I Can Teach** toggles you on the card's Teaching field (tap again to remove yourself); it also moves you off the "can answer questions" list so you aren't listed twice. You must be seated in the game. Leaving the game removes you from the teacher/question lists. Games suggested before this feature show no Teaching field at all. When the lineup locks (4.7), the event host is DMed a list of games that have players seated but nobody who can teach them.

- [ ] As a seated player, tap **🎓 I Can Teach** — confirm you appear under "🎓 Can teach" and the "⚠️ Nobody has said they can teach this yet" warning disappears (if you were the first)
- [ ] Tap it again — confirm you're removed and the warning returns if you were the only teacher
- [ ] As a player who is **not** seated in the game, tap it — confirm "Join the game first..." and nothing changes
- [ ] As a teacher, tap **Leave** — confirm you're no longer listed under "Can teach"
- [ ] As someone who chose "I can answer questions" at suggestion time, tap **I Can Teach** — confirm you move to "Can teach" and no longer appear under "Can answer questions"
- [ ] Confirm the button row shows Join / Leave / Bring a Guest / I Can Teach, and (when full) the waitlist row still appears beneath

### 1.3e2 Game Card Buttons — Bring a Guest

**What it does:** Lets a player reserve a seat for someone without Discord (e.g. a family member) alongside their own. Tap **➕ Bring a Guest** — a modal asks for an optional guest name. If you're not seated yet, you're seated first (if there's room) and the guest is placed independently of that (seated if room remains, else waitlisted on its own — never an all-or-nothing pair). If you're already seated, only the guest is placed. There's no limit on how many guests one player can bring — a second (or third) guest is labeled "Player's Guest 2", "Guest 3", etc. Submitting a guest name that matches one you've already added to this game doesn't silently create a duplicate — you're asked to confirm it's really a different person first. Leaving the game (or the waitlist) removes every guest you reserved on it too, whichever list each is in.

- [ ] Tap **Bring a Guest** while not yet seated, with room for both — confirm you're seated, the guest is seated too, and the guest's name appears on the card as "Player's Guest (Name)"
- [ ] Do the same with only one seat open — confirm you're seated but your guest lands on the waitlist instead
- [ ] Do the same with the game already full — confirm both you and your guest land on the waitlist as separate entries
- [ ] Tap **Bring a Guest** while already seated — confirm only the guest is placed (your own seat is untouched)
- [ ] Bring a second, differently-named guest — confirm both appear, numbered ("Player's Guest 1" / "Player's Guest 2")
- [ ] Submit a guest name matching one you already added to this game — confirm a confirmation prompt appears instead of a second guest being silently created
- [ ] Confirm that prompt — confirm the second same-named guest is now added
- [ ] Cancel that prompt — confirm nothing was added
- [ ] Leave a blank guest name — confirm it renders as "Player's Guest" with no parenthetical
- [ ] Leave the game while you have a seated guest — confirm both you and your guest are removed, and any freed seats get backfilled from the waitlist (more than one person/guest can be promoted in a single Leave if more than one seat frees up at once)
- [ ] Leave the waitlist while your guest is also waitlisted — confirm your guest is removed from the waitlist too
- [ ] Have someone else leave in a way that promotes your waitlisted guest into a seat — confirm the DM about the freed seat goes to you (the owner), not an attempt to message the guest
- [ ] Try this on a locked event — confirm the same lock message as Join/Leave
- [ ] As a greeter on a non-Light game, try to bring a guest — confirm the whole flow is blocked the same way Join is, with no guest added either
- [ ] Run `/game bgstats` (1.3g) on a game with a guest — confirm the guest does not appear in the BG Stats roster or the "Players" field (a guest has no BGG/BG Stats account)

### 1.3f Bring Confirm / Cancel

**What it does:** After adding a game via BGG or manual entry, the bot asks if you're bringing the game. Confirming adds it to your library.

- [ ] After suggesting a BGG game, click **Yes, I'll bring it** — confirm game is added to your library (check with `/library mine`)
- [ ] Click **No** — confirm the game is still in the lineup but not added to your library

### 1.3g `/game bgstats`

**What it does:** Generates a QR code (and, for small enough tables — or always, if `SHORT_LINK_BASE_URL` is configured, see 4.7a — a "Log in BG Stats" button) for one of the current channel's suggested games, pre-filled with that game, its seated players, and a location — useful for a one-off play (especially in `/room` private rooms, which have no automatic scheduler pass). Works the same in event channels and private rooms; anyone who can see the game card can run it, not just its creator.

- [ ] With `SHORT_LINK_BASE_URL` configured (4.7a), run `/game bgstats title:Wingspan` in an event channel with players seated — confirm a public reply with a "📊 Log in BG Stats" button and a QR code image, regardless of how many players are seated
- [ ] Confirm the button opens BG Stats (or, pasted/decoded, contains) the correct game, the event's configured location, and the seated players
- [ ] Without `SHORT_LINK_BASE_URL` configured, run the same command — confirm the button is **omitted** (BG Stats' full payload, including the fields it requires per player/game, exceeds Discord's 512-char button limit even for a solo play) but the QR code is still present, and the reply text explains why there's no button
- [ ] Confirm the QR code decodes to (or, via the short link, redirects to) the exact same play details the button would have used, regardless of player count
- [ ] Scan the QR code (or tap the button) and confirm BG Stats opens the pre-filled play screen without an "Invalid data" JSON error (regression: BG Stats' Android app requires explicit `winner`, `startPlayer`, `highestWins`, and `noPoints` values, even though all four are documented as optional)
- [ ] For a game with a BGG id, confirm BG Stats opens successfully on iOS **and** macOS/Mac Catalyst without crashing (regression: `game.bggId` was sent as a quoted JSON string instead of the number BG Stats' schema expects, which threw a Core Data type-coercion exception — crashed outright on macOS, and silently closed the app on iOS)
- [ ] For a seated player with a linked BGG account (`/bgg link`), confirm their BGG username appears instead of their Discord display name
- [ ] Run `/game bgstats title:Wingspan location:Sean's place` — confirm the supplied location overrides the event's default
- [ ] Run the same command inside a `/room`-created private room with a suggested game — confirm it works identically, and that location is blank unless the `location` option is given (rooms have no location of their own)
- [ ] Run with a title that doesn't match any suggested game — confirm a clear ephemeral "No game called... found" error listing current games
- [ ] With `SHORT_LINK_BASE_URL` configured, run `/game bgstats` for a game whose link hasn't been opened yet — confirm a "🔗 BG Stats Link" field reads "Not yet opened"
- [ ] Open that same link/QR — confirm the **original posted message** updates in place (no need to re-run the command) to show the open count and a relative "last opened" time; open it again and confirm the count increments further
- [ ] Run `/game bgstats` again for the same game (regenerating a new link/message) — confirm its "🔗 BG Stats Link" field reflects the combined open count across both links, and opening either link updates both posted messages
- [ ] Without `SHORT_LINK_BASE_URL` configured, confirm the "🔗 BG Stats Link" field is omitted entirely (there's no short link to track opens on)

### 1.3h Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message with four buttons — 🎲 Suggest a Game, 🙋 Request a Game to Bring, 📋 My Games to Bring, 🍿 Snacks — posted automatically in the event channel the moment it's created, alongside (not replacing) the existing plain-text welcome message. Built for members on mobile who'd rather tap a button than learn/type a slash command; each button leads to the exact same result as its slash-command equivalent, just entered via a modal (popup text form) instead of command options. Because the hub only ever lives inside one specific event channel, it always resolves that event directly from the channel — there's no event picker step here, unlike running the bare slash commands outside an event channel.

- [ ] Create a new event — confirm the "🎮 Quick Actions" message appears in the new event channel, pinned, alongside the separate plain-text welcome message
- [ ] Tap "🎲 Suggest a Game" — confirm a modal pops up asking for a game title
- [ ] Submit the modal with a game already in the group library — confirm it's added to the lineup exactly as `/game suggest` would (posts a game card, same duplicate-detection, same "owner must be attending" check)
- [ ] Submit the modal with a title not in the library — confirm it falls through to the BGG search flow, same as `/game suggest`
- [ ] Submit the modal with a title already suggested for this event — confirm the same "already in the lineup" message `/game suggest` gives, with a jump link to the existing card
- [ ] Tap "🙋 Request a Game to Bring" — confirm a modal pops up asking for a game name
- [ ] Submit the modal with a game in the group library whose owner is attending — confirm the request is created and the assigned owner gets DMed, identical to `/library request`
- [ ] Submit the modal with a game not in the library, or whose owner(s) aren't attending — confirm the same error messages `/library request` gives
- [ ] Tap "📋 My Games to Bring" — confirm it shows the same ephemeral embed `/library bring` (no game param) shows for this event, listing only requests tied to games you (or a linked delegate) own
- [ ] Tap "📋 My Games to Bring" with nothing of yours requested — confirm "None of your games have been requested for this event"
- [ ] Tap "🍿 Snacks" — confirm the same panel described in 1.11d, scoped to this event
- [ ] Manually un-pin the hub message — confirm it stays unpinned afterward (known limitation: unlike the Game Lineup/Games to Bring pins, which refresh and re-pin on every suggest/request, nothing currently re-triggers the hub pin after event creation, so there's no later action that would restore it)

## 1.4 `/library` — Game Library

### 1.4a `/library add`

**What it does:** Adds a game you own to the shared library. Follows a priority order: checks your own library, then the group library, then the BGG catalog. When BGG finds an exact match, shows a confirm prompt before adding so the user can verify it's the right game.

#### Basic add — already owned
- [ ] `/library add game:Wingspan` when you already own it — confirm "already in your library" duplicate message
- [ ] Case-insensitive: `/library add game:wingspan` when you own "Wingspan" — same duplicate message
- [ ] `/library add game:Wingspan` when a member who's linked you as a delegate (1.4n) owns it, and you don't — confirm `**Wingspan** is already in your library (shared from <@owner>'s library).` rather than the "adding your copy?" prompt

#### Others already own the game
- [ ] When another user owns the game (exact name match), confirm "already in the group library — adding your copy?" prompt with **Yes, add my copy** and **Cancel** buttons
- [ ] Click **Yes, add my copy** — confirm game is added
- [ ] Confirm this "adding your copy?" prompt still appears for a stranger's matching entry when there's no library link between you — linking only changes the behavior for linked delegates (see 1.4n)

#### Partial match in group library
- [ ] `/library add game:wing` when "Wingspan" is in the group library — confirm a "similar games in the group library" select menu appears
- [ ] Select a match — confirm "adding your copy?" flow
- [ ] Select "None of these — search BGG" — confirm BGG catalog search continues
- [ ] `/library add game:wing` where the only "Wingspan" entry in the group library is owned by a member who's linked you as a delegate (1.4n) — select it from the dropdown — confirm "already in your library (shared from @owner's library)" instead of the "adding your copy?" flow

#### BGG exact match (confirm prompt)
- [ ] `/library add game:Wingspan` on an empty library — confirm a "Found **Wingspan** on BGG — is that the game?" confirm prompt appears
- [ ] Click **Yes** — confirm game is added with BGG details; no "add details" modal appears
- [ ] Click **No** — confirm BGG is dismissed and the "add details" modal appears for custom entry

#### BGG multiple matches (select UI)
- [ ] `/library add game:arkham` — confirm a "which did you mean?" select menu appears
- [ ] Select a game from the dropdown — confirm the BGG confirm prompt appears
- [ ] Confirm **Yes** — confirm game is added with BGG details
- [ ] Search a very generic term with many BGG matches — confirm the dropdown is capped at Discord's 25-option select menu limit rather than erroring

#### Live BGG search fallback
- [ ] Type a game name that's new/obscure enough to miss the local BGG catalog but findable on BGG directly (e.g. a recent release) — confirm it still resolves (BGG confirm prompt or select UI) instead of falling through to the custom-game path
- [ ] Repeat the same search a second time — confirm it now resolves instantly from the local catalog (no delay from a live BGG lookup)

#### No matches anywhere — custom game
- [ ] `/library add game:My Custom Game` with nothing matching anywhere (including a live BGG search) — confirm game is added immediately and the "add details" modal appears

### 1.4b `/library remove`

**What it does:** Removes one of your games from the library. Supports fuzzy/partial name matching.

- [ ] `/library remove game:Catan` (exact match) — confirm "Removed **Catan** from your library"
- [ ] `/library remove game:cat` (partial match for "Catan") — confirm a select menu of matching games appears
- [ ] Select a game from the partial match menu — confirm it is removed
- [ ] Attempt to remove a game not in your library — confirm "not found" error

### 1.4c `/library mine`

**What it does:** Lists all base games you've added to the library, plus any linked delegates' games. Expansions imported via `/library import bgg` are excluded. Paginates with Previous/Next buttons when large (same pattern as `/library list`, 1.4d) — a member linked to several delegates' libraries can easily exceed a single embed field's capacity.

- [ ] Run `/library mine` with games added — confirm all your base games are listed
- [ ] If you have imported BGG expansions — confirm they do NOT appear in `/library mine`
- [ ] Run `/library mine` with no games — confirm "You haven't added any games" message
- [ ] With another member's library linked to you as a delegate (1.4n), run `/library mine` — confirm their games appear alongside your own, each marked `*(shared from <@ownerId>)*`
- [ ] With enough games (yours plus any linked delegates') to exceed one page:
  - [ ] Confirm **← Previous** and **Next →** buttons appear, with a blue **Go to… (X/Y)** button between them showing the current page
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown with different games
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too
  - [ ] Confirm no error occurs regardless of how large the combined list is (regression: this previously crashed once the list exceeded Discord's embed description limit)

### 1.4d `/library list`

**What it does:** Shows all base games in the library grouped by game with all owners listed. Paginates with Previous/Next buttons when large.

- [ ] Run `/library list` — confirm all library base games appear with owners
- [ ] Confirm games with complexity set show 🟢/🟡/🔴 icons before the name
- [ ] Games without complexity data should appear without an icon
- [ ] Run with an empty library — confirm "No games in the library yet"
- [ ] With a large library:
  - [ ] Confirm **← Previous** and **Next →** buttons appear
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too

### 1.4e `/library view`

**What it does:** Shows full details for a specific game. Lazily enriches from BGG on first view (tags, expansions, weight, complexity, best player count, how-to-play video, thumbnail).

- [ ] `/library view game:Root` — confirm embed shows player range, best player count, play time, complexity with role mention, tags, Resources field (how-to-play link + BGG files link), thumbnail in top-right, and Powered by BGG logo
- [ ] View a game with no BGG data — confirm enrichment runs and data appears
- [ ] View a game where you are an owner — confirm edit footer hint appears
- [ ] View a game that doesn't exist — confirm "not found" message

### 1.4f `/library edit`

**What it does:** Lets you update the details of a game you own (player count, play time, tags, expansions, and complexity). Every field in the modal is pre-filled with its current value, so deleting a field's text and saving clears that field rather than leaving the old value in place.

- [ ] `/library edit game:Wingspan` — confirm the edit modal appears, pre-filled with the game's current values
- [ ] Update player range, save — confirm updated values appear in `/library view`
- [ ] Set an expansion you own (e.g. `Prelude`), save, then re-open `/library edit` and clear the Expansions field entirely — confirm `/library view` no longer lists any expansions
- [ ] Clear the player range, play time, tags, and complexity fields (leave every field blank), save — confirm `/library view` shows none of those values set, rather than the previous ones
- [ ] Set Complexity to `Medium` — confirm 🟡 icon appears in `/library list`
- [ ] Set Complexity to `light` (lowercase) — confirm it is accepted and normalized to `Light`
- [ ] Set Complexity to an invalid value (e.g. `Extreme`) — confirm a warning is shown and the previous value is kept
- [ ] Attempt to edit a game you don't own — confirm permission error

### 1.4g `/library clear`

**What it does:** Removes all of your own games from the library. Self-only — cannot target another user. Admins can clear another user's library via `/admin library clear`.

- [ ] Run `/library clear` — confirm all your own games are removed (verify with `/library mine`)
- [ ] Run with no games in your library — confirm "You have no games in the library to remove"
- [ ] Confirm a regular user cannot clear another user's library via this command

### 1.4h `/library request`

**What it does:** Requests a specific game be brought to an event. No "please bring this" DM goes out yet — asking is deferred until the event's lineup locks (4.7), so the bot can pick fairly from each owner's *final* confirmed-brings count instead of an early, mostly-arbitrary snapshot. At lock, the request is asked of the owner the copy-select assigned it to (an explicit pick), or — when no copy-select is shown, or **Bot decides** was selected — the owner who suggested the game (if they own a copy and are attending), otherwise whichever attending owner currently has the fewest confirmed-or-pending asks for that event, with "🎲 ... ✅ Confirm bringing" and "❌ Can't bring it" buttons. Confirming behaves the same as `/library bring game:<name>`; declining cascades the same DM to the next eligible attending owner (see "Declining via the DM button" below). **Games suggested with expansions:** when a game is suggested with `with_expansions:True` and the suggester picks expansions (1.3a), those expansions are saved on the game's bring request, shown as "(+ Expansion)" next to the game in the "Games to Bring" pin, and the lock-time ask goes first to an attending owner who owns *every* picked expansion — ahead of the suggester and ahead of fairness. If none of them can (nobody attending owns them all, or they all decline), the remaining attending owners are asked for the base game instead so it isn't left unbrought; their DM says which requested expansions they don't have. If the waitlist for a suggested game grows enough to need a second copy (1.3e/2.3e/3.3e), that just updates how many owners get asked at lock — it doesn't trigger an ask itself. A request made *after* the lineup is already locked has no future lock to wait for, so it's asked immediately instead.

**Prerequisites:** an active event must exist, and the game being requested must already be in the library, owned by someone who has RSVP'd (see 1.4a/2.4a/3.4a to add a game first).

#### Basic request (no expansions in library)
- [ ] `/library request game:Catan` from a non-event channel — confirm request targets the soonest upcoming event
- [ ] `/library request game:Catan` from inside a specific event channel — confirm request targets that event
- [ ] Request the same game twice — confirm duplicate is blocked
- [ ] None of the game's owners are RSVP'd — confirm "None of the owners are attending" error
- [ ] The literal owner has NOT RSVP'd, but a member they've linked as a delegate (1.4n) has RSVP'd yes/maybe — confirm the request still succeeds instead of hitting "None of the owners are attending"
- [ ] On an event whose lineup hasn't locked yet, confirm no DM is sent to anyone, and the reply notes "An owner will be asked to bring it once the lineup locks"
- [ ] Force the lineup to lock (4.7), then confirm the assigned owner receives a DM with a "✅ Confirm bringing" button for the requested game (include any owned expansions in the DM text)
- [ ] With 2+ attending owners and no expansion copy-select shown, confirm the DM (once sent, at lock) goes to whichever owner currently has the fewest confirmed-or-pending asks for that event (or the game's suggester, if they own it), not just the first owner alphabetically/by id
- [ ] Request 4 different games that the same two attending owners each own (and neither suggested) — at lock, confirm the four "please bring" DMs are split evenly between the two owners (2 each), not all sent to one, and that no game's DM goes to both owners
- [ ] Have one owner suggest (`/game suggest`) a game that a second attending owner also owns, then request it — at lock, confirm only the suggester is asked, not the other owner
- [ ] Pick a specific owner in the copy-select for a game their co-owner suggested — confirm the copy-select owner is the one asked (an explicit "specialized copy" pick beats the suggester)
- [ ] Request a game on an event whose lineup is **already locked** — confirm the DM goes out immediately (no deferral) since there's no future lock left to wait for

#### Request with expansion copy select
- [ ] Request a game where at least one attending owner has expansions — confirm "Which copy would you like?" select appears
- [ ] Select a specific owner's copy — confirm announcement includes "— bringing: @owner" immediately, but (pre-lock) that owner doesn't receive the DM until the lineup locks
- [ ] Select **Bot decides** — confirm no owner is chosen or announced yet (no "— bringing: @owner" in the reply); once the lineup locks, confirm the bot then assigns the owner with the fewest confirmed-or-pending asks (or the suggester, if they own it) and DMs them

#### Confirming via the DM button
- [ ] Tap "✅ Confirm bringing" in the DM — confirm it behaves the same as `/library bring game:<name>` (message edits to show confirmed, ✅ appears next to the game in the event's request pin)
- [ ] Tap the DM button as an account that no longer owns the requested game — confirm "You can only confirm bringing games you own" reply, and the request is **not** marked confirmed
- [ ] Confirm the same request via `/library bring game:<name>` instead of the DM button — confirm the earlier DM is edited afterward to note "Confirmed via /library bring", with its button removed
- [ ] Tap a "please bring this" DM button for a request that's since been dropped (e.g. the game ended up with zero seated players at lock, 4.7) — confirm a graceful "no longer exists" edit rather than an error or a duplicate confirmation

#### Declining via the DM button
- [ ] Tap "❌ Can't bring it" in the DM — confirm the message updates to a "No problem" acknowledgment with buttons removed, and (with a second attending owner available) that owner receives the same "please bring this" DM
- [ ] Decline with no other attending owner left to ask — confirm the decline itself still succeeds (no error), just with nobody left to cascade to; the request pin's copy count reflects the shortfall
- [ ] Tap "❌ Can't bring it" a second time (or on a stale/forwarded DM) after already declining — confirm "You weren't asked to bring this one" rather than a duplicate decline or a crash
- [ ] Tap "❌ Can't bring it" on a request that's since been dropped — confirm the same graceful "no longer exists" edit as the confirm button

### 1.4i `/library unrequest`

**What it does:** Cancels your own game requests for an event. Self-only — shows only your own requests. Hosts can remove any request via `/host library unrequest`.

- [ ] Run `/library unrequest` inside an event channel — confirm only your own requests appear in the select menu
- [ ] Select a request and remove it — confirm it disappears from the request pin
- [ ] Run `/library unrequest` with no personal requests — confirm "You haven't requested any games for this event"
- [ ] Run from outside an event channel — confirm event picker appears; selecting an event shows your requests for that event only
- [ ] 👑 Confirm regular users cannot see or remove other users' requests via this command (test account must have neither the Host role nor Manage Events permission — see note below)

### 1.4j `/library bring`

**What it does:** Shows which of your library games have been requested for upcoming events, or confirms you're bringing a game.

- [ ] Run `/library bring` — confirm only your games that have been requested appear
- [ ] Run `/library bring game:Root` (where Root is requested with your copy preferred) — confirm success message with expansion list
- [ ] Click Confirm — confirm ✅ appears next to the game in the event's request pin
- [ ] Run with a game that hasn't been requested — confirm "That game hasn't been requested" error
- [ ] As a member linked as a delegate (1.4n) of the owner whose copy was requested, run `/library bring` — confirm the owner's requested game appears in your view too, and `/library bring game:X` lets you see expansion availability and confirm bringing it exactly as if it were your own
- [ ] With a 2-copies-needed request (1.3e) where only one owner has confirmed, run `/library bring` view mode — confirm the line shows "X/2 copies confirmed" rather than a single ✅, both for the confirmed owner's own view and for the still-outstanding owner's view

### 1.4k `/library import`

#### `/library import bgg`

**What it does:** Imports all owned games and expansions from your linked BoardGameGeek collection. The "Import my library now" button shown after `/bgg link` (1.6a/2.6a/3.6a) triggers this same import. When it finishes, the reply ends with a small note that new games you add on BoardGameGeek will now be picked up automatically every N days (see 4.10) — left out if an admin has turned that off (`/admin library autosync`, 3.9e1) — and the import counts as a sync, so the automatic one waits a full interval before its first run.

- [ ] Run without a linked BGG account — confirm "You don't have a BoardGameGeek account linked" error
- [ ] Run with a linked account — confirm success message with game/expansion counts
- [ ] Run a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] After a successful import, confirm the reply ends with "New games you add on BoardGameGeek will be picked up automatically every 7 days. Run `/bgg unlink` to stop that." — and that the note is absent once an admin runs `/admin library autosync days:0`
- [ ] After importing, add a new game to your BGG collection and confirm it is NOT in the library until the next automatic sync (4.10) or a manual `/library import bgg`

#### `/library import csv`

**What it does:** Bulk-imports games from a CSV file. Available to any server member.

- [ ] Run `/library import csv` with a valid CSV — confirm games are added
- [ ] Run with malformed CSV — confirm appropriate error message
- [ ] Run with a CSV containing duplicate rows for the same game — confirm no duplicate library entries are created

### 1.4l `/library search`

**What it does:** Searches the library with filters for title, player count, tags, duration, and complexity. `title` matches any game whose name contains the typed words (case-insensitive, word-prefix, small typos tolerated — the same matching as the "did you mean" picker in `/library view`), and leaves expansions out. When exactly one game matches, the bot skips the results list and shows that game's full `/library view` card instead. If no `tag`/`tag2`/`tag3`, `complexity`, or `title` option is given, it defaults to your own `/myroles` preferences (1.5) instead of requiring you to type them every time.

- [ ] `/library search title:catan` with several matching games in the library (e.g. "Catan" and "Catan Junior") — confirm a results list of every game whose name matches, and the description reads "N games matching title **catan**"
- [ ] `/library search title:ticket ride` (words out of the full name, wrong case) — confirm it still finds "Ticket to Ride"
- [ ] `/library search title:` of a game with exactly one match — confirm no results list appears; instead the same full game card as `/library view <game>` is shown (owners, players, play time, etc.)
- [ ] `/library search title:` of a base game whose expansion is also in the library — confirm the expansion does not appear in the results, so the base game alone resolves to its view card
- [ ] `/library search title:catan tag:Family` — confirm title and tag combine (both must match)
- [ ] With `/myroles` preferences set, run `/library search title:<a game outside your preferred genres>` — confirm the game is still found and there is no "(from your /myroles)" note (preferences never narrow a title search)
- [ ] `/library search title:zzzzz` — confirm "No games found matching title **zzzzz**."
- [ ] Run any `/library search` filter combination that matches exactly one game (e.g. `players:` + `tag:` narrowing to one) — confirm that single result is also shown as the full view card
- [ ] `/library search players:4` — confirm results include games supporting 4 players, sorted by proximity to 4
- [ ] `/library search players:2,4` (multiple counts) — confirm games matching either count appear
- [ ] `/library search tag:Co-op` — confirm only Co-op tagged games appear
- [ ] `/library search tag:Co-op tag2:Party` — confirm results include games matching EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library search tag:Co-op tag2:Party tag3:Strategy` — confirm all three tags are OR'd together
- [ ] `/library search duration:60` — confirm games with play time within ±15 minutes of 60 appear
- [ ] `/library search min_duration:30` — confirm only games with play time ≥ 30 minutes appear
- [ ] `/library search max_duration:60` — confirm only games with play time ≤ 60 minutes appear
- [ ] `/library search min_duration:30 max_duration:60` — confirm only games within that exact range appear
- [ ] `/library search complexity:Light` — confirm only Light games appear
- [ ] Combine filters (e.g. `players`, `tag`, and `complexity` together) — confirm all filters apply together (AND across filter types, OR within tag1/2/3)
- [ ] Set genre/difficulty preferences via `/myroles` (1.5), then run `/library search` with no options at all — confirm it searches using those preferences instead of erroring, and the result description notes "(from your /myroles)"
- [ ] With `/myroles` preferences set, run `/library search tag:Party` (a tag different from your preference) — confirm the explicit tag wins over your preferences, with no "(from your /myroles)" note
- [ ] With no `/myroles` preferences set, run `/library search` with no options at all — confirm error: "Provide at least one valid filter: `title`, `players`, `tag`, or `duration` — or set your preferences with `/myroles` to search based on those."
- [ ] Search with valid filters but no matches — confirm "No games matched your filters"

### 1.4m `/library random`

**What it does:** Picks 3 random games from the library, optionally filtered by tags and complexity. If no `tag`/`tag2`/`tag3` or `complexity` option is given, it defaults to your own `/myroles` preferences (1.5) instead of picking from the whole library. Picks are weighted toward games that haven't been scheduled onto an event lineup recently (or ever) — never excluded, just less likely to come up again right away.

- [ ] `/library random` with no filters and no `/myroles` preferences set — confirm 3 fully random games are shown, with a footer tip to set `/myroles`
- [ ] `/library random tag:Co-op` — confirm all 3 results are Co-op tagged
- [ ] `/library random tag:Co-op tag2:Party` — confirm results match EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library random complexity:Light` — confirm all 3 results are Light complexity
- [ ] `/library random tag:Co-op complexity:Heavy` — confirm results match the tag AND the complexity together
- [ ] Set genre/difficulty preferences via `/myroles` (1.5), then run `/library random` with no options at all — confirm the title includes "(from your /myroles)" and results are filtered to those preferences
- [ ] With `/myroles` preferences set, run `/library random complexity:Heavy` (different from your preference) — confirm the explicit complexity wins, with no "(from your /myroles)" note
- [ ] Filter for a tag/complexity combination with no matching games — confirm it falls back to 3 unfiltered random picks with a "No `<filter>` games found — here are 3 random picks instead" title
- [ ] Run multiple times — confirm different results each time
- [ ] With a mix of library games where some were scheduled onto a recent locked event's lineup and others never have been — run `/library random` many times — confirm the never-(recently-)scheduled games come up noticeably more often, though a recently-scheduled game can still occasionally appear (it's biased, not excluded)

### 1.4n `/library link` / `/library unlink`

**What it does:** `/library link user:@X` grants @X delegate access to your library — they can view your games in their own `/library mine`, and can request/bring them, but this never gives them write access (add/remove/edit/clear) and never gives you access to theirs. It's one-directional: for two people to fully share with each other, each runs `/library link` once naming the other. `/library unlink user:@X` removes the link and can be run by either party.

- [ ] `/library link user:@Bob` (run by Alice) — confirm reply: "<@Bob> can now see your games in their `/library mine`, and can request/confirm bringing them. This only shares *your* library with them — if you'd like the same access to theirs, they'll need to run `/library link user:@you`."
- [ ] As Bob, run `/library mine` (1.4c) — confirm Alice's games now appear, marked `*(shared from <@Alice>)*`
- [ ] As Alice, run `/library mine` — confirm Bob's games do NOT appear — the link is one-directional, and Alice only granted access, she didn't receive any
- [ ] Run `/library link user:@Bob` again as Alice (already linked) — confirm reply: "<@Bob> can already view and manage bringing for your library." and no duplicate link is created
- [ ] `/library link user:@yourself` (target = yourself) — confirm "You can't link your own account to itself."
- [ ] `/library link user:@SomeBot` (target = a bot account) — confirm "You can't link a bot account."
- [ ] `/library unlink user:@Bob` run by Alice (the grantor) — confirm "Library link with <@Bob> removed." and Bob's `/library mine` no longer shows Alice's games
- [ ] Re-link Alice → Bob, then run `/library unlink user:@Alice` as Bob (the delegate, not the original grantor) — confirm the link is still removed even though Bob didn't create it
- [ ] `/library unlink user:@Carol` where no link exists between you and Carol — confirm "You don't have a library link with <@Carol>."
- [ ] With Alice → Bob and Alice → Carol both linked, run `/library unlink user:@Bob` — confirm only the Alice–Bob link is removed; Carol's shared access to Alice's library is unaffected

## 1.5 `/myroles` — Game Preferences

**What it does:** A 2-step interactive flow for members to set their difficulty preference and up to 5 genre tags. Roles are updated on Save.

### Prerequisites
- [ ] At least one game tag must exist (run `/admin tags sync` first)

### Test Cases

- [ ] Run `/myroles` — confirm Step 1 (difficulty) embed appears with difficulty buttons
- [ ] Click a difficulty button (e.g. Light) — confirm it highlights and updates the embed
- [ ] Click **Next: Pick Genres →** — confirm Step 2 (genre) embed appears
- [ ] Select up to 5 genre tags — confirm they highlight green
- [ ] Attempt to select a 6th genre — confirm buttons are disabled ("limit reached")
- [ ] Click **Save** — confirm roles are updated in the server
- [ ] Run `/myroles` again after saving — confirm existing roles are pre-selected

## 1.6 `/bgg` — BGG Account Linking

**What it does:** Lets members link their BoardGameGeek username to their Discord account on this server, with a one-click option to sync their BGG collection into the library right away.

### 1.6a `/bgg link`
- [ ] Run `/bgg link username:validuser` — confirm BGG API validates and success embed appears with "Powered by BGG" logo and an "Import my library now" button
- [ ] Click "Import my library now" — confirm it behaves like `/library import bgg` (1.4k): success message with game/expansion counts, and games appear in `/library mine`
- [ ] Click "Import my library now" a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] Run `/bgg link username:nonexistentuser` — confirm "We couldn't verify that BoardGameGeek account" message
- [ ] Run with same username already linked — confirm "already linked" message

### 1.6b `/bgg unlink`
- [ ] Run after linking — confirm account is removed
- [ ] Run with no account linked — confirm "You don't have a BGG account linked" message

### 1.6c `/bgg profile`
- [ ] Run after linking — confirm embed shows linked username, BGG profile link, and linked date
- [ ] Run with no account linked — confirm helpful error with hint to use `/bgg link`

## 1.7 `/marketplace` — Community Marketplace

### 1.7a `/marketplace post sell`

**What it does:** Creates a for-sale listing, optionally enriched with BGG game details and current BGG marketplace price data.

**Prerequisites:** most cases below assume a marketplace channel is already configured via `/admin marketplace config` (3.9m) — the "no channel configured" case further down is intentionally tested without it.

- [ ] Run `/marketplace post sell item:Wingspan offers_allowed:true condition:Very Good` (renamed from `bids_allowed`) — confirm BGG price screen appears (ephemeral) with current marketplace prices and "Powered by BGG" logo
- [ ] Select a price option (use suggested, enter custom, or open to offers) — confirm forum post created with item name, price, a "Negotiable?" field showing "💬 Open to Offers", condition, and "I'm Interested" button
- [ ] Run with `offers_allowed:false` (renamed from `bids_allowed`) — confirm the listing embed's "Negotiable?" field shows "🔒 Firm Price" instead of "💬 Open to Offers", and the forum post now also shows a "⚡ Buy It Now" button alongside "I'm Interested" (see 5.1a for the full Buy It Now flow)
- [ ] Confirm the post-creation confirmation embed (shown right after posting) also has a "Negotiable?" field with the matching value ("💬 Open to Offers" / "🔒 Firm Price") — this field was previously named "Bids" with values "Allowed"/"Firm price"
- [ ] Select "List as open to offers" — confirm listing shows "Open to offers"
- [ ] Run with `notes` — confirm notes appear in the listing embed
- [ ] Confirm BGG thumbnail appears in the embed (if BGG found the item)
- [ ] Confirm "Powered by BGG" logo appears in the forum post embed
- [ ] Run when no marketplace channel is configured — confirm listing is still created, response notes no channel configured
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows combined price estimate
- [ ] Run with an item that IS an expansion (e.g. `Wingspan: European Expansion`) — confirm the expansion-select step is **skipped**; instead a prompt asks whether to include the base game, with "✅ Include `<Base Game>`" and "➡️ Just the Expansion" buttons
- [ ] Choose to include the base game — confirm the price screen title includes "+ Base Game" and combines pricing for both items; the resulting listing embed's title also shows "+ Base Game" and includes an "Includes Base Game" field
- [ ] Choose "Just the Expansion" — confirm the listing posts normally with no base-game bundling; the embed still shows a "Base game on BGG" reference link, marked "(not included)"

#### Custom / non-BGG items
- [ ] Start typing an item name that has no BGG match, then select the "📝 not on BGG / custom item" autocomplete option — confirm no BGG price screen appears and you're instead prompted to add a reference link (**Add Link** / **Skip** buttons)
- [ ] Click **Add Link**, submit a URL in the modal — confirm the listing embed shows a "Reference link" entry pointing to that URL
- [ ] Click **Skip** — confirm the listing posts with no reference link and no BGG thumbnail
- [ ] Click **Add Link** and submit a non-URL string (e.g. plain text) — confirm graceful validation rather than a broken link field
- [ ] Confirm a custom/non-BGG listing's forum/text post shows **no** "Powered by BGG" logo (there's no BGG data to attribute) — whether Add Link or Skip was chosen

#### Catalog match confirmation (regression: a search like "gloom" no longer silently attaches the wrong game, e.g. "Gloom" instead of the intended "Gloomhaven")
- [ ] Type an item name and pick a real suggestion from the autocomplete dropdown — confirm it goes straight to the next step (price screen / expansion select / include-base-game prompt) with **no** "Found a possible match" confirmation in between
- [ ] Type an item name and submit **without** picking a suggestion (e.g. type "gloom" and press Enter before the dropdown is used) where that text happens to exactly match a *different*, shorter real BGG entry — confirm a "Found a possible match" prompt appears showing the matched game's name/year (and thumbnail, if any), instead of silently attaching it
- [ ] On that prompt, tap "✅ Yes, that's it" — confirm the wizard continues normally from there (expansion select / include-base-game / price screen) using the matched game's data
- [ ] On that prompt, tap "🔍 Search again" — confirm a modal appears asking for a new item name; submit one — confirm it re-resolves and shows another confirmation prompt if it matches something (still unconfirmed, since typed text is never an explicit pick), or the no-BGG-match reference-link prompt if it matches nothing
- [ ] On that prompt, tap "📝 Not on BGG" — confirm it clears the matched game and falls through to the same reference-link prompt (Add Link / Skip) as an item with no BGG match at all
- [ ] Type text and submit **without** picking a suggestion, using a name obscure/new enough to miss the local BGG catalog but findable via a live BGG search — confirm it still shows a "Found a possible match" prompt instead of falling straight to the no-BGG-match reference-link flow
- [ ] Use the marketplace hub's "📦 Sell an Item" / "🔄 Propose a Trade" wizard (1.7m) instead of the slash command — confirm every item name entered there (always free-typed, since a modal has no autocomplete) goes through this same confirmation step whenever it matches a catalog entry

### 1.7b `/marketplace post trade`

**What it does:** Creates a trade listing for an item you want to trade away.

- [ ] Run `/marketplace post trade item:Catan condition:Good looking_for:Wingspan` — confirm trade listing posted to forum with "For Trade" tag, an "Offering" field showing the item name, and a "Looking For" field showing "Wingspan" (the two fields display side by side)
- [ ] Confirm the post-creation confirmation embed ("Trade listing created — Catan") also shows the "Offering" field immediately before the "Looking For" field
- [ ] Run without `looking_for` — confirm listing shows "Open to offers"
- [ ] Confirm "I'm Interested" button appears on the forum post
- [ ] Select the "📝 not on BGG / custom item" autocomplete option — confirm the same Add Link / Skip reference-link flow as `/marketplace post sell` (see 1.7a) applies here too
- [ ] Run with an item that IS an expansion — confirm the same include-base-game prompt from `/marketplace post sell` (see 1.7a) appears before the trade listing is created

### 1.7c `/marketplace price`

**What it does:** Looks up current BGG marketplace prices for an item without creating a listing.

- [ ] Run `/marketplace price item:Wingspan` — confirm ephemeral embed shows price range, median, avg, distribution histogram, and "Powered by BGG" logo
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows per-item breakdown and combined estimate with total listing count
- [ ] Run with an item that IS an expansion — confirm the include-base-game prompt appears instead of an expansion-select step; choosing to include the base game shows a per-item price breakdown including the base game
- [ ] Run with a custom/non-BGG item (type a name not in the catalog) — confirm "not in the BGG catalog" error
- [ ] Confirm no listing is created and nothing is posted to the marketplace channel
- [ ] Pick a real autocomplete suggestion — confirm the price embed shows no "best-guess" note
- [ ] Type text and submit **without** picking a suggestion, where it happens to exactly match a different real BGG entry — confirm the price embed includes a "⚠️ Best-guess match" note naming the actual game the prices are for (unlike `post sell`/`post trade`, price check has no interactive confirmation step — it's read-only, so the note is shown instead)

### 1.7d `/marketplace conditions`

**What it does:** Shows the condition grading scale used for marketplace listings.

- [ ] Run `/marketplace conditions` — confirm ephemeral embed appears with all five grades: New, Like New, Very Good, Good, Acceptable, each with a description
- [ ] Confirm the embed is only visible to the user who ran the command

### 1.7e `/marketplace browse`

**What it does:** Shows active listings in an ephemeral text list (up to 5 at a time), followed by a legend explaining the status/type icons.

- [ ] Run with no listings — confirm "No active listings found"
- [ ] Run with active listings — confirm list shows item name, price/offer, and seller username
- [ ] Run with a listing that has open offers — confirm the list shows an inline "(N offer(s))" annotation next to the price/offer for that listing
- [ ] Run with `type:sell` — confirm only sell listings appear
- [ ] Run with `type:trade` — confirm only trade listings appear
- [ ] Run with more than 5 active listings — confirm "Showing 5 of N. Check the marketplace channel for all listings."
- [ ] Confirm the reply ends with a legend line: "🟢 Active · 🟡 Pending offer(s) · 🔴 Sold/Traded · ⚫ Closed  |  🏷️ For Sale · 🔄 For Trade" (browse itself only ever shows 🟢/🟡, since closed/sold listings aren't "active" — the legend still covers the full set members will see elsewhere, e.g. in `/marketplace my`)

### 1.7f `/marketplace my`

**What it does:** Shows your own listings with their status, offers, and IDs, followed by the same status/type legend as `/marketplace browse`. Sold/closed listings older than a week are left off the list entirely (they're done, and clutter this view once they've aged out) — active/pending listings always show regardless of age.

- [ ] Run with no listings — confirm "You don't have any listings"
- [ ] Run with listings — confirm all your listings are shown with status, price/offer, an "(N open offer(s))" annotation when offers are open, and listing ID
- [ ] Confirm the reply ends with the status/type legend (see 1.7e)
- [ ] Close or let a listing sell, then run this again right away — confirm it still appears (within the retention window)
- [ ] Take a sold/closed listing older than a week (e.g. edit its `updatedAt` in `data/marketplace.json` back by 8+ days) — confirm it no longer appears in the list
- [ ] With only old sold/closed listings (no active/pending ones), confirm the reply reads "You don't have any active listings. (Sold/closed listings older than a week aren't shown here.)" rather than the "no listings at all" message — since you do have listings, just none worth showing right now

### 1.7g "I'm Interested" button flow

**What it does:** Buyer clicks button, modal opens, an offer is submitted, seller is notified. Firm-price listings also show a "Buy It Now" button that skips the seller-review step entirely.

**Requires a second account — moved to Part 5.1a.** This flow needs a distinct buyer and seller identity (you can't make an offer on your own listing, and Discord won't let an account DM itself), so it can't be exercised by one tester alone — see Part 5.1a below.

### 1.7h Negotiation — Accept / Deny / Counter

**What it does:** Seller responds to offers with Accept, Deny, or Counter buttons sent via DM (or thread fallback if DMs are disabled).

**Requires a second account — moved to Part 5.1b.** Accept/Deny/Counter is a live exchange between a seller's DM and a buyer's DM, so it needs two people/accounts watching for prompts around the same time — see Part 5.1b below.

### 1.7i Negotiation modes

**What it does:** Controls whether offer negotiation is visible publicly in the forum thread or in a private thread.

**Requires a second account — moved to Part 5.1c.** Verifying what each mode shows means comparing what the buyer's action produces against what the seller sees, which needs both identities — see Part 5.1c below.

### 1.7j `/marketplace close` and `/marketplace reopen`

**What it does:** Seller closes a listing; either party can reopen it if the deal falls through.

- [ ] Run `/marketplace close <id>` as the seller — confirm listing status becomes ⚫ Closed and forum post updates
- [ ] 👑 Run `/marketplace close <id>` as a different user (non-admin) — confirm "You can only close your own listings"
- [ ] Run `/marketplace reopen <id>` as the seller — confirm listing status returns to Active (or Pending if offers exist)
- [ ] Run `/marketplace reopen <id>` as a different user — confirm error

### 1.7k Transaction log

**What it does:** Every marketplace event is appended to `data/marketplace_log.jsonl`.

- [ ] After creating a listing, open `data/marketplace_log.jsonl` — confirm a `listing_created` entry with correct `guildId`, `listingId`, `listingName`, `actorId`, and `timestamp`
- [ ] After an offer is accepted, confirm `bid_accepted` and `listing_sold` entries appear
- [ ] After an offer is denied, confirm `bid_denied` entry appears
- [ ] Confirm no entries are missing for any action in the flow above

### 1.7l Permission boundaries (Regular Member)

- [ ] Confirm a regular member CAN use `post sell`, `post trade`, `price`, `conditions`, `browse`, `my`, `close` (own listings), `reopen` (own listings), `edit` (own listings)
- [ ] 👑 Try `/admin marketplace config` and `/admin marketplace purge` as a regular member — confirm "requires Manage Server permission"

### 1.7m Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" **forum post** (not a plain channel message — forum channels pin threads, not messages) in the configured marketplace channel, with buttons for 📦 Sell an Item, 🔄 Propose a Trade, 🔍 Browse Listings, and 📋 My Listings. Created (or refreshed) automatically whenever `/admin marketplace config` (3.9m) sets the channel. Sell/Trade need an item name, which a modal only supports as free text (no autocomplete like the slash command's `item` option) — so the wizard collects the name via modal, then condition via a native select, then a second step specific to each type (sell: offers-allowed via buttons; trade: a "what are you looking for?" modal), before handing off to the exact same listing-creation flow (BGG lookup, expansion select, price screen) the slash commands use.

**Prerequisites:** a marketplace channel configured via `/admin marketplace config` (3.9m).

- [ ] Configure the marketplace channel — confirm a "🎮 Quick Actions" post appears in the forum, pinned to the top
- [ ] Tap "📦 Sell an Item" — confirm a modal asks for an item name
- [ ] Submit the modal — confirm a condition select appears (New / Like New / Very Good / Good / Acceptable)
- [ ] Select a condition — confirm "✅ Allow Offers" / "🔒 Firm Price" buttons appear
- [ ] Tap either offers button — confirm it proceeds exactly like `/marketplace post sell` would from that point (BGG match on a base game → expansion select; BGG match on an expansion → include-base-game prompt; otherwise → price screen; no BGG match → reference-link prompt)
- [ ] Tap "🔄 Propose a Trade" — confirm a modal asks for an item name
- [ ] Submit the modal and select a condition — confirm a **second modal** appears asking "What are you looking for in return?" (regression: this step used to be skipped entirely, silently listing every hub-created trade as "Open to offers")
- [ ] Submit the "looking for" modal with a value (e.g. "Wingspan or Ark Nova") — confirm the resulting listing's "Looking For" field shows that value, then proceeds through the listing flow exactly like `/marketplace post trade` would (BGG match → expansion select / include-base-game prompt; no match → reference-link prompt)
- [ ] Submit the "looking for" modal blank — confirm the listing shows "Open to offers", same as leaving `/marketplace post trade`'s `looking_for` option unset
- [ ] Tap "🔍 Browse Listings" — confirm it shows the same output as `/marketplace browse` with no type filter (all sell + trade listings), including the status/type legend (1.7e)
- [ ] Tap "📋 My Listings" — confirm it shows the same output as `/marketplace my` for the tapping user, including the legend and the one-week retention filter on old sold/closed listings (1.7f)
- [ ] Start the Sell (or Trade) wizard, then wait or restart the bot before finishing a step — confirm tapping a stale condition/offers button, or submitting the "looking for" modal after the session expired, shows a "session has expired" message rather than an error or a crash

### 1.7n `/marketplace edit`

**What it does:** Lets the owner of a still-active/pending listing update its price (sell) / looking-for (trade) / notes without reposting from scratch. Opens a modal pre-filled with the listing's current values; type, condition, and offers-allowed aren't editable (repost if those need to change). Saving refreshes the forum/text-channel post in place.

- [ ] Run `/marketplace edit id:<your active sell listing>` — confirm a modal opens with the current asking price (or blank if "open to offers") and notes pre-filled
- [ ] Change the price and submit — confirm the forum post's "Price" field updates to the new value (still labeled "Price", not "Sold For" — that label only appears once the listing actually sells, see 5.1b) and the ephemeral reply confirms "...has been updated"
- [ ] Leave the price field blank and submit — confirm the listing reverts to "Open to offers"
- [ ] Enter a non-numeric price (e.g. "free") — confirm "Invalid price..." and nothing is saved
- [ ] Run `/marketplace edit` on a trade listing — confirm the modal shows a "Looking for" field (not a price field), pre-filled with the current value; changing it updates the post's "Looking For" field
- [ ] Change only the notes field — confirm the post's Notes field updates and price/looking-for are untouched
- [ ] 👑 Run as a different user (non-admin) on someone else's listing — confirm "You can only edit your own listings" and nothing is saved (note: unlike `close`, admins do **not** get an override here — editing another member's listing content stays owner-only)
- [ ] Run on a sold or closed listing — confirm "Only active or pending listings can be edited" and no modal opens
- [ ] Confirm the autocomplete on `id` only offers your own active/pending listings (same filter as `close`)

### 1.7o `/marketplace import` and `/marketplace template`

**What it does:** Posts several listings at once from a CSV file. `/marketplace template` sends a sample CSV (columns: `type` sell/trade (blank = sell), `item`, `condition`, `price`, `offers_allowed`, `looking_for`, `notes`, `bgg_id`). `/marketplace import file:<csv>` validates the file and shows an ephemeral **preview** — each row with its BGG match (✅ exact, ⚠️ best guess, ➖ none = custom item), plus a list of rows with problems — and nothing is created until you tap **✅ Post these listings**. Matching uses the local BGG catalog only (no live BGG calls), so imported listings have no thumbnail/expansion bundling. A `bgg_id` value overrides name matching. Limits: 25 rows, 100 KB, `.csv` only. An item you already have an active/pending listing for (same type and name), or a repeat within the file, is skipped.

- [ ] Run `/marketplace template` — confirm an ephemeral reply with a downloadable `marketplace-import-template.csv` (header + a sell, a firm-price sell, and a trade example) and an explanation of the columns
- [ ] Fill the template with 3 valid rows (including one trade) and run `/marketplace import` — confirm the preview lists all 3 with BGG match indicators and shows "3 listings ready"; confirm **no listing exists yet** (`/marketplace my` is unchanged)
- [ ] Tap **Post these listings** — confirm 3 listings are created and posted to the marketplace channel, with the right condition/price/"Open to Offers" vs "Firm Price"/looking-for/notes, and the summary reply says "Created 3 listings"
- [ ] Use an item name that only partially matches a BGG game (e.g. "Gloom") — confirm the preview flags "⚠️ Best-guess BGG match" naming the game; add the correct `bgg_id` and re-import — confirm it now shows ✅
- [ ] Use an item that isn't on BGG — confirm the preview says "No BGG match — posts as a custom item" and it posts fine without a BGG link
- [ ] Add rows with problems (missing item, invalid condition like "mint", price "abc", `offers_allowed` = maybe, a firm-price row with no price, non-numeric `bgg_id`, unknown `type`) — confirm each is listed as "❌ Line N: ..." with the correct line number, valid rows still import, and the bad ones are not created
- [ ] Use a `bgg_id` that doesn't exist — confirm that row is reported as not in the catalog and skipped
- [ ] Import an item you already have an active listing for — confirm it's shown as "⏭️ Skipped" and not duplicated; repeat the same item twice in one file — confirm the second is skipped
- [ ] Tap **Cancel** — confirm "Import cancelled — nothing was posted." and no listings exist; tapping **Post** on an old preview afterward says the preview expired
- [ ] Tap **Post these listings** twice quickly (or on an already-used preview) — confirm listings are only created once
- [ ] As a different user, tap Post or Cancel on someone else's preview — confirm "This isn't your import." and the original user can still confirm
- [ ] Upload a non-`.csv` file, an oversized file (>100 KB), an empty file, a file missing the `item` or `condition` column, a header-only file, and a file with 26 rows — confirm each gets a clear rejection message and no preview
- [ ] With no marketplace channel configured (`/admin marketplace config`), import — confirm the preview footer warns nothing will be posted, and after confirming the summary notes the listings were saved but couldn't be posted
- [ ] Confirm the import appears in the transaction log (1.7k) as `listing_created` entries with `source=csv_import`

## 1.8 `/room` — Private Rooms

### 1.8a `/room create`

**What it does:** Creates a new private text channel visible only to whoever you mention, plus hosts and admins — hidden from everyone else. Posts a message pinging each invited person, and creates the channel under a separate category (default "Private Rooms", configurable via `/admin room config`, 3.9o) so it's never mixed in with event/archive channels. Requires a `date` (when the room auto-closes — see 4.8), unless `persist:true` is set, which creates a room with no expiration at all — see 1.8c to toggle this later. A persistent room's channel name and topic are prefixed with 📌 so hosts/admins can spot it in the channel list without opening it.

**Prerequisites:** none — any server member can run this, not just hosts/admins.

- [ ] Run `/room create people:@Alice @Bob date:August 22` — confirm a new channel is created under the "Private Rooms" category, and the ping message + confirmation both state it expires August 22
- [ ] Run `/room create people:@Alice persist:true` with no `date` — confirm the room is created with no expiration, the channel name and topic are prefixed with 📌, and the ping message + confirmation both say it persists until closed
- [ ] Confirm a normal (non-persistent) room's channel name and topic are **not** prefixed with 📌
- [ ] Attempt to create a room with neither `date` nor `persist:true` — confirm a clear "Provide a `date`..." error and no channel is created
- [ ] Run with an unparseable `date` (e.g. "whenever") — confirm a clear parse error and no channel is created
- [ ] Run with a `date` already in the past — confirm "That date has already passed" error and no channel is created
- [ ] Confirm the channel is hidden from `@everyone` — a member who wasn't mentioned and has no Host/Admin role cannot see it
- [ ] Confirm you (the creator), the mentioned people, and any Host/Admin role member can all see the channel
- [ ] Confirm a message posts in the new channel `@`mentioning each invited person
- [ ] Run with a `name` option — confirm the channel is named accordingly
- [ ] Run without a `name` option — confirm a reasonable auto-generated name is used instead
- [ ] Run with `people` containing no valid `@`mentions (e.g. plain text) — confirm a clear error and no channel is created
- [ ] Mention yourself along with others — confirm you aren't invited twice/duplicated
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and the room is still created for the remaining valid people
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error and no channel is created
- [ ] Create a second room in the same server — confirm it reuses the existing "Private Rooms" category rather than creating a duplicate

### 1.8b `/room close`

**What it does:** Deletes a private room. Must be run inside the room's own channel. The room's creator or any host/admin can close it — nobody else.

- [ ] Run inside a room you created — confirm the channel is deleted
- [ ] Run inside a room someone else created, as a Host or Admin — confirm it works
- [ ] Run inside a room someone else created, as a regular member with no elevated role — confirm "Only the room's creator or a host/admin can close this room" error, and the channel is **not** deleted
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 1.8c `/room persist`

**What it does:** Turns a private room's auto-expiration on (`enabled:true`) or off (`enabled:false`, requires a new `date`). Must be run inside the room's own channel. The room's creator or any host/admin can toggle it — nobody else. See 4.8 for how auto-expiration works. The channel's 📌 name/topic prefix updates immediately to match.

- [ ] Run `/room persist enabled:true` inside a room that has a `date` — confirm the reply says the room will no longer auto-expire, the channel name and topic gain the 📌 prefix, and it survives past its original expiration date
- [ ] Run `/room persist enabled:false` inside a persistent room, with a `date` — confirm the reply confirms the new expiration, the channel name and topic lose the 📌 prefix, and the room auto-closes on that date (4.8)
- [ ] Run `/room persist enabled:false` inside a persistent room, with **no** `date` — confirm a clear "Provide a `date`..." error and the room remains persistent
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can change this room's expiration" error, and nothing changes
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 1.8d `/room invite`

**What it does:** Adds more people to an existing private room, granting them channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can invite — nobody else.

- [ ] Run `/room invite people:@Carol` inside a room — confirm Carol gains access to the channel, is pinged in a message, and the confirmation reply says she was added
- [ ] Confirm the newly added person now shows up if the room is later inspected (e.g. they count toward "already in this room" on a repeat invite)
- [ ] Mention someone who's already the creator or an existing invitee — confirm a clear "isn't already in this room" error and no channel/reply changes
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and any other valid mentions are still added
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can invite people to this room" error, and nobody is added
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 1.8e `/room kick`

**What it does:** Removes someone from an existing private room, revoking their channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can kick — nobody else. The room's creator cannot be kicked (close the room instead).

- [ ] Run `/room kick user:@Carol` inside a room Carol was invited to — confirm Carol loses access to the channel, a message announces her removal, and the confirmation reply says she was removed
- [ ] Attempt to kick the room's creator — confirm "You can't remove the room's creator..." error and nothing changes
- [ ] Attempt to kick someone who was never invited to this room — confirm a clear "hasn't been individually invited" error and nothing changes
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can remove people from this room" error, and nobody is removed
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 1.8f Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message posted automatically the moment a room is created, alongside the existing plain-text welcome message — buttons for 🎲 Suggest a Game, ➕ Invite, 👢 Kick, 📌 Toggle Auto-Expire, and 🍿 Snacks. Close Room isn't on this panel — with the row already at Discord's 5-button cap, closing (the one destructive action here) is left as a deliberate typed `/room close` rather than a tap target. The Suggest a Game button is the exact same one used in event channels (same modal, same underlying flow) — it just resolves this room instead of an event when tapped here. Invite/Kick use Discord's native member-picker (a dropdown of server members) instead of typing mentions or a user option. Every button enforces the same "room creator or host/admin" permission check as its slash-command equivalent — except 🍿 Snacks, which (like `/snacks`) has no creator/host/admin restriction at all.

- [ ] Create a room — confirm the "🎮 Quick Actions" message appears, pinned, alongside the separate plain-text welcome message
- [ ] Tap "🎲 Suggest a Game" — confirm the same modal/flow as the event-channel hub, correctly suggesting into this room
- [ ] Tap "➕ Invite" as the room's creator — confirm a member-picker appears; selecting one or more people grants them channel access and adds them to the room, identical to `/room invite`
- [ ] Tap "➕ Invite" as a member with no elevated role who isn't the room's creator — confirm the same permission error `/room invite` gives
- [ ] Tap "👢 Kick" with nobody individually invited yet — confirm "Nobody has been individually invited to this room..." instead of an empty/broken picker
- [ ] Tap "👢 Kick" and select someone invited to the room — confirm they lose access, identical to `/room kick`
- [ ] Tap "👢 Kick" and select the room's creator — confirm "You can't remove the room's creator..." same as the command
- [ ] Tap "📌 Toggle Auto-Expire" on a room with a set expiration date — confirm it immediately becomes persistent (no modal), same as `/room persist enabled:true`
- [ ] Tap "📌 Toggle Auto-Expire" on a persistent room — confirm a modal asks for a new expiration date, and submitting it sets the date and turns persistence back off, same as `/room persist enabled:false date:...`
- [ ] Tap "🍿 Snacks" — confirm the same panel described in 1.11d, scoped to this room; unlike every other button here, a member with no elevated role who didn't create the room can use it too
- [ ] Confirm there is no "Close Room" button on this panel — closing a room is still available, just only via `/room close`

## 1.9 General Chat — Quick Actions Hub

### 1.9a Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message in a designated, already-populated chat channel (e.g. #general) — set via `/admin general config` (3.9q). Unlike the event/room/marketplace hubs, this one isn't tied to any single command; it's a standalone panel of the most-used member actions that don't otherwise have a home: 🔍 View a Game, 📚 Browse Library, 📋 My Games, 🎲 Random Game, and 🙋 Request a Game to Bring. All five are library-focused — there's no RSVP shortcut here; RSVP happens on the event's own announcement post. The Request button is the *exact same* `/library request` hub button used in event channels — since that flow already falls back to the soonest upcoming event when there's no specific event-channel context, it works correctly from any channel with no changes. View works the same way, delegating to `/library view` (1.4e) via a one-field modal (there's no autocomplete available in a modal, so it always goes through the same exact-match/partial-match resolution `/library view` itself uses).

**Prerequisites:** a channel configured via `/admin general config` (3.9q).

- [ ] Configure the general hub channel — confirm the "🎮 Quick Actions" message appears there, pinned
- [ ] Tap "🔍 View a Game" — confirm a modal appears asking for a game name
- [ ] Submit a name that's an exact match in the library — confirm the same embed `/library view` (1.4e) would show
- [ ] Submit a partial/misspelled name — confirm a "did you mean" select menu appears, same as `/library view`
- [ ] Submit a name with no match at all — confirm the same "wasn't found in the library" message as `/library view`
- [ ] Tap "📚 Browse Library" — confirm the same output as `/library list` (1.4a)
- [ ] Tap "📋 My Games" — confirm the same output as `/library mine` (1.4b), listing only your own (and shared-with-you) games
- [ ] Tap "🎲 Random Game" — confirm the same output as running `/library random` with no options, including the personalization fallback to your `/myroles` (1.5) preferences if set
- [ ] Tap "🙋 Request a Game to Bring" — confirm the same modal/flow as the event-channel hub (1.3h), targeting the soonest upcoming event since there's no specific event channel here

---

## 1.10 `/hub` — On-Demand Quick Actions

**What it does:** Every pinned "Quick Actions" hub (event, 1.3h; room, 1.8f; marketplace, 1.7m; general chat, 1.9a) is a standing message someone can scroll past or lose track of. `/hub` reposts the same buttons on demand as an ephemeral reply only the runner can see, by detecting which context the channel it's run in matches — no arguments needed. Reuses the exact same embed/button-building functions as each pinned hub, so the buttons behave identically (same customIds, same handlers). The board game challenge channel (3.9s) is the one exception with no standing pinned message of its own — `/hub` there surfaces `/challenge status` and `/challenge leaderboard` (1.12a/b) as buttons instead.

- [ ] Run `/hub` inside a private room — confirm an ephemeral reply with the same embed/buttons as that room's pinned hub (1.8f)
- [ ] Run `/hub` inside an active event channel — confirm an ephemeral reply with the same embed/buttons as that event's pinned hub (1.3h)
- [ ] Run `/hub` inside a **cancelled or archived** event's channel — confirm it falls through to the "no hub for this channel" message rather than showing a stale event hub
- [ ] Run `/hub` inside the marketplace's pinned hub thread (Forum mode) — confirm an ephemeral reply with the same embed/buttons as the marketplace hub (1.7m)
- [ ] Run `/hub` directly in the marketplace channel (Text mode — no separate hub thread, so this must match on the channel itself) — confirm the same ephemeral marketplace hub reply
- [ ] Run `/hub` inside the configured general-chat hub channel (3.9q) — confirm an ephemeral reply with the same embed/buttons as the general hub (1.9a)
- [ ] Run `/hub` inside the configured board game challenge channel (3.9s), with the feature enabled — confirm an ephemeral reply with "📊 Status" and "🏆 Leaderboard" buttons, and confirm each behaves exactly like the matching `/challenge` subcommand (1.12a/b)
- [ ] Run `/hub` in the configured challenge channel while the feature is set to **disabled** — confirm it falls through to the "no hub for this channel" message rather than showing the challenge hub
- [ ] Run `/hub` in any other channel (not a room, event, marketplace hub thread, configured general channel, or configured challenge channel) — confirm a graceful ephemeral message explaining no hub applies here, rather than an error
- [ ] Confirm every button on the `/hub` reply works exactly the same as tapping it on the pinned message (same handlers, same customIds) — for the challenge channel, the same as running the matching `/challenge` subcommand directly

---

## 1.11 `/snacks` — Snack Sign-Up

**Prerequisites:** an event channel or private room to run these in — `/snacks` replies with a context error anywhere else.

### 1.11a `/snacks add`

**What it does:** Adds an item to the snack sign-up list for the event or private room channel you run it in. There's no matching/dedup against what others already listed — it's just a running list of who's bringing what. Creates (on the first add) or updates a pinned "🍿 Snacks List" message in the channel, mirroring how the Game Lineup/Games to Bring pins work.

- [ ] Run inside an event channel — confirm a pinned "🍿 Snacks List" message appears (created on first use) listing your item next to your display name
- [ ] Run inside a private room — confirm the same, scoped to that room's channel
- [ ] Run a second time with a different item, same person — confirm both items now show under your name, not just the latest
- [ ] Run as a different person in the same channel — confirm both people's items show together on the same pinned list
- [ ] Run outside of an event channel or private room — confirm "This must be used inside an event channel or a private room" and nothing is added
- [ ] Manually un-pin the Snacks List message, then add another item — confirm the existing message is edited and re-pinned rather than a duplicate being posted

### 1.11b `/snacks list`

**What it does:** Shows the current snack sign-up list for this channel ephemerally — the same content as the pinned message, for anyone who wants a private look without scrolling.

- [ ] Run with items already on the list — confirm the ephemeral reply matches the pinned message
- [ ] Run with nothing added yet — confirm "No snacks have been added yet"
- [ ] Run outside of an event channel or private room — confirm the same context error as `/snacks add`

### 1.11c `/snacks remove`

**What it does:** Removes one of your own snack items from this channel's list. If you've only added one item it's removed directly; if you've added more than one, you're shown a select menu to pick which one. Nobody can remove someone else's item.

- [ ] Run having added exactly one item — confirm it's removed immediately and the pinned list updates
- [ ] Run having added two or more items — confirm a select menu (listing only your own items) lets you choose which one to remove, and only that one disappears from the pinned list
- [ ] Run having added nothing — confirm "You haven't added any snacks yet"
- [ ] Run outside of an event channel or private room — confirm the same context error as `/snacks add`

### 1.11d Quick Actions Hub (button panel)

**What it does:** Both the event-channel hub (1.3h) and the private-room hub (1.8f) get a 🍿 Snacks button. Tapping it shows an ephemeral view of the current list, plus ➕ Add a Snack and 🗑️ Remove Mine buttons. Add opens the same one-field modal `/snacks add` fills in via options; Remove Mine follows the same direct-removal/select-menu logic as `/snacks remove`, depending on how many items you've personally added.

- [ ] Tap "🍿 Snacks" — confirm an ephemeral reply showing the current list (or "No snacks have been added yet"), with Add and Remove Mine buttons
- [ ] Tap "🍿 Snacks" having added nothing yourself — confirm "🗑️ Remove Mine" is disabled
- [ ] Tap "➕ Add a Snack" — confirm a modal asks what you're bringing, and submitting it adds to the list and updates the pinned message, same as `/snacks add`
- [ ] Tap "🗑️ Remove Mine" having added exactly one item — confirm it's removed directly, same as `/snacks remove`
- [ ] Tap "🗑️ Remove Mine" having added more than one item — confirm a select menu lets you pick which one to remove

### 1.11d Lock-time snack reminder

**What it does:** When an event's lineup locks (see 4.7), the bot DMs every member who has snacks on that event's snack list a reminder of exactly what *they* signed up to bring, with a link to the event channel and a note that `/snacks remove` takes something off. It goes out right after the "please bring this game" asks. Members who RSVP'd "can't go" are skipped, and a member with DMs disabled is skipped without blocking anyone else or the lock itself. Private rooms have no lock, so they get no reminder.

- [ ] Before the lineup locks, have two members add snacks (one adds two items) via `/snacks add` — then lock the event (wait for the lock time, or use the configured lock window) and confirm each member receives one DM listing only their own snacks (the two-item member sees both, in the order added), with the event channel linked
- [ ] Confirm a member who is also being asked to bring a game gets both the "please bring this game" DM and the snack reminder
- [ ] Have a member with a snack RSVP "can't go" before the lock — confirm they get no reminder
- [ ] Remove a snack with `/snacks remove` before the lock — confirm the reminder no longer lists it (and that a member who removed all their snacks gets no DM)
- [ ] Lock an event with no snack list at all — confirm no snack DMs are sent and the lock completes normally
- [ ] With one snack-holder's DMs disabled, confirm the other member still gets their reminder and the schedule is still posted

## 1.12 `/challenge` — "Guess the Board Game"

**Prerequisites:** an admin must run `/admin challenge config` (3.9s) to set a channel and turn the feature on — see 4.9 for the full automated hint/reveal flow, and 3.9s for the `frequency` setting (daily/weekly/bi-weekly) that governs how often a new challenge cycle starts. No permission differences between member/host/admin, so this section isn't mirrored into Parts 2/3.

### 1.12a `/challenge leaderboard`

**What it does:** Shows the top 10 point scorers for this server, most points first.

- [ ] Run with nobody having scored yet — confirm "No points on the board yet — guess correctly in the board game challenge to get started!"
- [ ] Run after at least one correct guess has been recorded — confirm an ephemeral leaderboard embed listing scorers ranked highest-first

### 1.12b `/challenge status`

**What it does:** Shows this cycle's hints so far and when the next one posts (or the reveal, once all 3 are out). Ephemeral, for anyone who missed the original posts. In daily mode, the schedule text shows only the hour (no day-of-week, since every stage falls on the cycle's own day) — see 3.9s.

- [ ] Run when the feature isn't configured/enabled — confirm "The board game challenge isn't set up on this server yet"
- [ ] Run when enabled but no challenge is currently active (e.g. Sunday, between reveal and the next Monday), with the default (weekly) schedule — confirm "No challenge is active right now — the next one starts Monday at 8am in #channel"
- [ ] Run after hint 1 has posted, with the default schedule — confirm only hint 1's text is shown, plus "Next hint: Wednesday 8am"
- [ ] Confirm the embed ends with a small-text note that the mystery game is always one of BGG's top 500 ranked base games, never an expansion
- [ ] Run after all 3 hints have posted, with the default schedule — confirm all 3 hints are shown, plus "the answer reveals Saturday 6pm"
- [ ] After changing the schedule via `/admin challenge config` (3.9s), e.g. hint 1 to Tuesday 9am — confirm the "next one starts" / "Next hint" text reflects the new day/time, not the old default
- [ ] With `frequency:daily` set, run status at any point in the cycle — confirm the schedule text shows just the hour (e.g. "Next hint: **12pm**"), with no day-of-week name anywhere in it

### 1.12c Guessing (plain messages in the configured channel)

**What it does:** Reply with your guess as a normal message in the configured channel. A guess is matched against the game's title after normalizing case/punctuation (apostrophes are dropped entirely, e.g. "Captain's" → "captains") and leading articles, with typo tolerance for small misspellings. The guess can include or omit a colon/parenthetical subtitle on either side — matching against the base title alone, the subtitle alone, or the two combined — and word order doesn't matter (e.g. for "Star Trek: Captain's Chair", "captains chair", "star trek captains chair", and "captains chair star trek" are all accepted, as is a squashed-together variant like "ThunderRoad Vendetta" for "Thunder Road: Vendetta"). A correct guess is deleted immediately (so the answer never sits visible for others to copy), a public "🎉 \<user\> guessed it! (+N points)" message posts in the channel so the win is obviously visible (without revealing the title), the guesser is separately DMed their exact points/running total, and the pinned leaderboard message updates immediately to reflect it (see 4.9's live-updating leaderboard pin note); an incorrect guess is left in place with a ❌ reaction. **Close guesses:** a wrong guess that still shares a meaningful word with the title (e.g. "Pandemic" or "Pandemic Legacy Season 1" for "Pandemic Legacy: Season 2") is deleted like a correct one, since it gives part of the answer away, and the bot posts "🔥 \<user\> is getting close — part of that guess was right!" without the guess or the title. No points are awarded. Filler words ("the", "game", "board", "edition"…), bare numbers, and words under 3 letters never count toward "close". Short words must match exactly, and longer words (5+ letters) may be one typo off. If the bot can't delete the guess (missing Manage Messages), it posts nothing, so the guess is never flagged in the open. These are the same verdicts the Facebook challenge (4.11) uses: both share one judging function. **Ambiguous base-only guesses:** if the guess only matches the title's base (no subtitle) *and* the BGG catalog has other games sharing that same base (e.g. "Ticket to Ride" for "Ticket to Ride: Europe", or "Star Wars" for "Star Wars: A Queen's Gambit"), the bot doesn't score it right away — it replies with a "which game did you mean?" dropdown listing those games (best-ranked first, max 25) — only ranked base games appear, never expansions, promos, or unranked/brand-new BGG entries (their expansion flag can't be trusted, so they're left out entirely; the real answer is always included). Only the person who guessed can use the dropdown (anyone else clicking gets a private "This isn't your guess to answer."). Picking the right game scores exactly like a normal correct guess; picking a wrong one replaces the prompt with "❌ Not quite — try guessing again in the channel!" and they can keep guessing. If the catalog has no other game with that base, a base-only guess is still accepted instantly. Points are 100 (guessed after hint 1), 80 (after hint 2), or 50 (after hint 3) — everyone who guesses correctly scores, not just the first person, and each person can only score once per cycle.

- [ ] Post an obviously wrong guess after hint 1 — confirm it's reacted with ❌ and stays visible, and the pinned leaderboard is untouched
- [ ] Post the exact title (any case/punctuation) — confirm the message is deleted, a public "guessed it! (+100 points)" message posts in the channel (without the title), you're DMed your points and running total, and the pinned leaderboard message updates to show it (without needing a new correct guess or the reveal)
- [ ] Post a close typo of the title — confirm it's still accepted as correct
- [ ] For a multi-word answer (e.g. "Pandemic Legacy: Season 2"), post just one main word of it (e.g. "Pandemic") — confirm the guess is deleted, "🔥 \<you\> is getting close — part of that guess was right!" posts without the guess or the title, no points are awarded, the leaderboard is untouched, and you can keep guessing
- [ ] Post a guess that shares only a filler word or a number with the title (e.g. "The Game" or "2") — confirm it gets the plain ❌ reaction, not "close"
- [ ] Remove the bot's Manage Messages permission in the challenge channel and post a close guess — confirm no "getting close" message posts, and Railway logs show "Could not delete close guess … not announcing it". Restore the permission afterwards.
- [ ] For a game with a colon subtitle (e.g. "Thunder Road: Vendetta"), post just the base title with no subtitle — confirm it's accepted instantly if no other BGG game shares that base, otherwise confirm the "which game did you mean?" dropdown appears (see next bullets)
- [ ] When the dropdown appears (e.g. guessing "Ticket to Ride" when the answer is "Ticket to Ride: Europe"), confirm the list includes the real answer and other same-base games (no expansions), and nothing has been scored yet
- [ ] Regression (#115): with a game that has a huge expansion/promo catalog as the answer (e.g. "Arkham Horror: The Card Game (Revised Core Set)"), guess just "Arkham Horror" — confirm the dropdown lists only ranked base games (e.g. the Card Game, Revised Core Set, Third Edition, Arkham Horror) and no scenario packs, mythos packs, promo cards, or other expansions
- [ ] Pick the correct game from the dropdown — confirm the prompt changes to "✅ Correct!", a public "guessed it!" message posts (without the title), you're DMed your points, and the pinned leaderboard updates
- [ ] Pick a wrong game from the dropdown — confirm "❌ Not quite — try guessing again in the channel!", no points awarded, and you can post another guess
- [ ] As a different person, try the dropdown that was sent for someone else's guess — confirm a private "This isn't your guess to answer." and nothing is scored
- [ ] Guess a title including the subtitle (e.g. "ticket to ride europe") — confirm it's scored immediately with no dropdown
- [ ] For the same game, post the base and subtitle together with the words reordered (e.g. "vendetta thunder road") — confirm it's still accepted
- [ ] For a game with a possessive in the subtitle (e.g. "Star Trek: Captain's Chair"), post just the subtitle without the apostrophe (e.g. "captains chair") — confirm it's accepted
- [ ] As a second person, post the correct title after the same hint — confirm they're also scored (both scored, not just the first), each getting their own public announcement, and both show up on the (single, same) pinned leaderboard message
- [ ] As someone who already guessed correctly this cycle, post the correct title again — confirm nothing happens (no double DM, no double announcement, no double points, no extra pin update)
- [ ] Post a guess in any other channel — confirm the bot ignores it entirely (no reaction, no deletion, no announcement, no pin update)
- [ ] Check `/challenge leaderboard` after a correct guess — confirm the new total is reflected, matching the pinned leaderboard message

---

# Part 2 — Host Tests (Host role / Manage Events permission)

Hosts retain full Regular Member access, so this part fully repeats Part 1's checks (run them against a Host-role account) before adding the Host-only commands in 2.8.

## 2.1 `/help`

**What it does:** Displays an ephemeral embed listing all available commands, tier-filtered to the invoking user's permissions.

- [ ] 👑 Run `/help` as a host — confirm the **🎪 /host** section appears in addition to user commands, but **no Admin section**
- [ ] Confirm `/game cancel` description says "Remove your own game suggestion"
- [ ] Confirm `/library clear` description says "Remove all your own games at once"
- [ ] Confirm the response is ephemeral
- [ ] Confirm `/host` commands **are visible** in the Discord slash command picker; `/admin` commands are **not**

## 2.2 `/event` — Event Viewing

### 2.2a `/event list`

**What it does:** Lists all upcoming (non-cancelled, non-archived) game nights with IDs, dates, times, and RSVP counts.

- [ ] With at least one active event — confirm it shows the event with its ID and details
- [ ] With no active events — confirm it shows "No upcoming game nights scheduled"
- [ ] Confirm the response is ephemeral

### 2.2b RSVP Buttons

**What it does:** Members click Going / Maybe / Can't Go on the RSVP embed to update their RSVP status. In RSVP-only mode, Going/Maybe grants access to the event channel.

**Prerequisites:** an event must already exist with its RSVP embed posted (created via `/host event create`, 2.8a) — see the global Prerequisites section above.

- [ ] Click **Going** — confirm:
  - RSVP count updates in the embed
  - Member gains access to the event channel (if RSVP-only mode)
- [ ] Click **Maybe** — confirm similar behavior to Going
- [ ] Click **Can't Go** — confirm:
  - RSVP count updates
  - Member loses access to the event channel (if RSVP-only mode)
- [ ] Toggle between statuses (Going → Maybe → Can't Go → Going) — confirm counts stay accurate
- [ ] Remove "Interested" from the Discord scheduled event directly — confirm bot marks user as Can't Go

## 2.3 `/game` — Game Suggestions

All `/game` commands should be used inside an active event channel unless otherwise noted.

### 2.3a `/game suggest`

**What it does:** Suggests a game for the event (or, from inside a private room, for that room — see below). Checks the group library first (exact match → partial match → BGG search). Every path (library match, BGG result, manual entry) ends with a required "how well do you know it?" teaching prompt before the card is posted (see 1.3a), then prompts to add tags if not already tagged.

#### From a private room
- [ ] Run `/game suggest title:Wingspan` from inside a `/room`-created private room channel (1.8a) — confirm it posts the game card directly in the room, with no event picker
- [ ] Suggest a library game whose owner is a member of the room but not attending any event — confirm it's allowed (attendance is checked against room membership, not event RSVPs)
- [ ] Suggest a library game whose owner is **not** a member of the room — confirm "None of the owners are attending" error, same wording as the event case
- [ ] Confirm Join/Leave buttons on a room-suggested game card work the same as in an event channel
- [ ] Confirm suggesting in a room does **not** create a request-pin or lineup-pin entry — "bring to a future event" tracking doesn't apply to an ad-hoc room

#### From a library game (exact match)
- [ ] Add a game to your library first (`/library add game:Wingspan`)
- [ ] RSVP Going to the event
- [ ] Run `/game suggest title:Wingspan` — confirm game card appears in the event channel with owner listed
- [ ] Confirm the suggester is automatically shown as a seated player on the game card
- [ ] Confirm the tag picker appears if the game has no tags set
- [ ] Try suggesting the same game again — confirm "already in the lineup" duplicate error

#### From a library game (partial match)
- [ ] Run `/game suggest title:Wing` (partial) — confirm a dropdown appears with library matches and a "Search BGG instead" option
- [ ] Select a match from the dropdown — confirm the game is added

#### Game owner not attending
- [ ] Attempt to suggest a game where the owner has not RSVP'd — confirm "None of the owners are attending" error

#### From BGG search
- [ ] Run `/game suggest title:Ticket to Ride` — confirm BGG results dropdown appears
- [ ] Confirm results are sorted newest publish year first
- [ ] Select a result — confirm game card is posted with BGG-sourced data
- [ ] If the BGG game has no tags — confirm tag picker appears
- [ ] Select tags, click Save — confirm tags appear on the game card and prompt to confirm bringing the game
- [ ] Click Skip on tag picker — confirm bring prompt appears
- [ ] Search a generic term with more than 24 BGG matches — confirm **← Previous** / **Page X of Y** / **Next →** buttons appear below the dropdown, with Previous disabled on page 1
- [ ] Click **Next →** — confirm the dropdown updates to the next page of results (newest-first order continues across pages) and **Previous** becomes enabled
- [ ] Navigate to the last page — confirm **Next →** is disabled
- [ ] Search a term with 24 or fewer matches — confirm no pagination buttons appear (dropdown only)

#### With expansions
- [ ] Run `/game suggest title:Wingspan with_expansions:True`
- [ ] Select the game from BGG results — confirm expansion selection dropdown appears
- [ ] Select expansions and confirm — confirm game card shows expansions
- [ ] If a game has no expansions — confirm it posts directly without the expansion step
- [ ] Run `/game suggest title:<a game in the library that has expansions> with_expansions:True` — confirm the expansion dropdown says "an owner who has them will be asked to bring it", and expansions someone in the group owns show "In the group library" beside them
- [ ] Pick an expansion that exactly one attending owner has (and at least one other attending owner has the base game only) — confirm the suggestion posts normally and the "Games to Bring" pin lists the game as "<game> *(+ <expansion>)*"
- [ ] Lock the lineup — confirm only the owner who has that expansion is DMed (not every base-game owner), the DM reads "…bring **<game>** (with <expansion>)…", and the other base-game owner gets nothing
- [ ] Have that owner tap **❌ Can't bring it** — confirm the next attending base-game owner is DMed next, and that DM includes "⚠️ you don't have the requested <expansion>"
- [ ] Pick an expansion that no attending owner has — confirm the "added to the lineup" reply ends with "⚠️ No attending owner has all of: <expansion>. An owner will still be asked to bring the base game.", and at lock one base-game owner is still DMed with the missing-expansion heads-up
- [ ] Pick two expansions owned by different attending owners (neither owns both) — confirm the no-owner-has-all warning appears, since a single owner is asked to bring them together
- [ ] Suggest with `with_expansions:True` but select no expansions — confirm behaviour is identical to a normal suggest (no warning, pin shows no "(+ …)", lock-time ask is by the usual fairness/suggester rules)
- [ ] Run `/library bring` as the owner who has the picked expansion — confirm the game shows "(with <expansion>)"; as another base-game owner, confirm it shows the "⚠️ you don't have…" note instead. Confirm bringing as either — confirm the "you're confirmed" message uses the same wording

#### Manual entry
- [ ] Select "None of these — enter details manually" from the BGG dropdown
- [ ] Fill in the modal (title, players, duration) and submit — confirm game card is posted
- [ ] Leave optional fields blank — confirm it posts without them

#### From outside an event channel
- [ ] Run `/game suggest title:Catan` from a non-event channel — confirm an event picker dropdown appears
- [ ] Select an event — confirm the suggest flow continues normally
- [ ] With multiple upcoming events, run `/game suggest` for a title that has no library match, select an event from the picker — confirm the BGG search dropdown appears next (regression: the event picker used to lose track of the typed title if it wasn't resolved as part of the same interaction, making it look like nothing happened after picking an event)
- [ ] Same as above but with a title that **is** an exact library match — confirm the game card posts directly (with the owner listed) right after picking the event, no extra step
- [ ] Restart/redeploy the bot between running `/game suggest` (before picking an event) and selecting an event from the picker — confirm the picker still resolves the original title correctly afterward (the title/expansion choice now travels with the dropdown itself rather than living in the bot process's memory)
- [ ] Select an event from the picker for a lineup that has already locked (4.7) — confirm the same "lineup is locked" message you'd get from suggesting directly in that event's channel

### 2.3b `/game list`

**What it does:** Lists all games suggested for the current event channel with player count, duration, and seats. Must be used inside an event channel.

- [ ] Run `/game list` in an event channel with games — confirm all games appear with stats and jump links
- [ ] Run `/game list` in a channel with no games — confirm "No games have been added yet"
- [ ] Run `/game list` in a non-event channel (e.g. general) — confirm helpful error: "Use `/game list` inside an event channel…"

### 2.3c `/game cancel`

**What it does:** Removes a game suggestion from the lineup. The person who suggested the game, that event's host, or an admin can remove it via this command; hosts can also remove any game via `/host game cancel`. If the given title isn't an exact match, falls back to a fuzzy match against the current lineup (e.g. `catan` matches "Settlers of Catan").

- [ ] Remove your own game suggestion: `/game cancel title:Wingspan` — confirm card is deleted
- [ ] Remove your own game suggestion using a partial/fuzzy title, e.g. `/game cancel title:catan` when "Settlers of Catan" is in the lineup — confirm it's found and removed
- [ ] With two similarly-named games in the lineup (e.g. "Wingspan" and "Wingspan: Asia"), run `/game cancel title:wing` — confirm the bot asks you to be more specific instead of guessing, and neither game is removed
- [ ] As the host of this event, remove a game suggested by someone else via `/game cancel` (not `/host game cancel`) — confirm it succeeds instead of the suggester-only error
- [ ] Attempt to cancel a game not in the lineup (no exact or fuzzy match) — confirm "No game called X found" error

### 2.3d Game Card Buttons — Join / Leave

**What it does:** Players click Join to take a seat in a game, Leave to vacate it.

- [ ] Click **Join** on a game card — confirm name appears in the seats list and count updates
- [ ] Click **Join** again on the same game — confirm "You're already in this game" error
- [ ] Click **Leave** — confirm name is removed and count updates
- [ ] Click **Leave** without being in the game — confirm "You're not in this game" error
- [ ] Fill all seats to the max player count — confirm the Join button becomes the Waitlist button

### 2.3e Game Card Buttons — Waitlist

**What it does:** When a game is full, players join a waitlist. If the waitlist reaches the minimum player count, the request pin is updated to reflect 2 copies needed — and if that game has a `/library request` (1.4h) outstanding, the bot automatically asks one more attending owner (load-balanced, excluding anyone already asked/confirmed/declined) to bring a second copy, the same "🎲 ... ✅ Confirm bringing / ❌ Can't bring it" DM as the initial request. If the waitlist later drops back below the threshold, that extra ask is retracted — its DM is edited to say it's no longer needed and its buttons removed — rather than left outstanding. When a seated player leaves and the game is full, the first waitlisted player is automatically promoted into the freed seat and removed from the waitlist (they get a DM if their DMs are open).

- [ ] Fill a game to max players, then click **Join Waitlist** — confirm added to waitlist section
- [ ] Click **Join Waitlist** when already on waitlist — confirm "You're already on the waitlist" error
- [ ] Click **Join Waitlist** when a seat is still available — confirm "There's still an open seat" error
- [ ] Add enough players to the waitlist to reach the minimum player count, with a `/library request` (1.4h) already outstanding for that game and 2+ attending owners — confirm the request pin updates to show "X/2 copies confirmed" and a second attending owner receives a "please bring a copy" DM
- [ ] Do the same with only 1 owner attending — confirm the pin still shows the updated copy count, but no second DM is sent (no eligible second owner to ask)
- [ ] Click **Leave Waitlist** — confirm removed from waitlist
- [ ] Dropping below min players on waitlist, with a second owner's ask still outstanding (unconfirmed) — confirm the pin reverts to 1 copy needed and that owner's DM is edited to say it's no longer needed, with its buttons removed
- [ ] Dropping below min players after the second owner already confirmed — confirm the pin reverts to 1 copy needed but the existing confirmation is left alone (a harmless extra confirmed copy), not retracted
- [ ] With a full game and at least one person on the waitlist, have a seated player click **Leave** — confirm the first waitlisted person is moved into the freed seat, removed from the waitlist list, and (if their DMs are open) receives a DM saying a seat opened up
- [ ] Do the same when promoting the waitlist below the minimum player count drops it back below 2 groups — confirm the request pin reverts to 1 copy needed

### 2.3e1 Game Card Buttons — I Can Teach

No permission differences from a regular member (see 1.3e1 for the full checklist) — confirm the **🎓 I Can Teach** button behaves the same for this role.

### 2.3e2 Game Card Buttons — Bring a Guest

No permission differences from a regular member (see 1.3e2 for the full checklist) — confirm a Host can tap **➕ Bring a Guest** and it behaves exactly the same.

### 2.3f Bring Confirm / Cancel

**What it does:** After adding a game via BGG or manual entry, the bot asks if you're bringing the game. Confirming adds it to your library.

- [ ] After suggesting a BGG game, click **Yes, I'll bring it** — confirm game is added to your library (check with `/library mine`)
- [ ] Click **No** — confirm the game is still in the lineup but not added to your library

## 2.4 `/library` — Game Library

### 2.4a `/library add`

**What it does:** Adds a game you own to the shared library. Follows a priority order: checks your own library, then the group library, then the BGG catalog. When BGG finds an exact match, shows a confirm prompt before adding so the user can verify it's the right game.

#### Basic add — already owned
- [ ] `/library add game:Wingspan` when you already own it — confirm "already in your library" duplicate message
- [ ] Case-insensitive: `/library add game:wingspan` when you own "Wingspan" — same duplicate message
- [ ] `/library add game:Wingspan` when a member who's linked you as a delegate (2.4n) owns it, and you don't — confirm `**Wingspan** is already in your library (shared from <@owner>'s library).` rather than the "adding your copy?" prompt

#### Others already own the game
- [ ] When another user owns the game (exact name match), confirm "already in the group library — adding your copy?" prompt with **Yes, add my copy** and **Cancel** buttons
- [ ] Click **Yes, add my copy** — confirm game is added
- [ ] Confirm this "adding your copy?" prompt still appears for a stranger's matching entry when there's no library link between you — linking only changes the behavior for linked delegates (see 2.4n)

#### Partial match in group library
- [ ] `/library add game:wing` when "Wingspan" is in the group library — confirm a "similar games in the group library" select menu appears
- [ ] Select a match — confirm "adding your copy?" flow
- [ ] Select "None of these — search BGG" — confirm BGG catalog search continues
- [ ] `/library add game:wing` where the only "Wingspan" entry in the group library is owned by a member who's linked you as a delegate (2.4n) — select it from the dropdown — confirm "already in your library (shared from @owner's library)" instead of the "adding your copy?" flow

#### BGG exact match (confirm prompt)
- [ ] `/library add game:Wingspan` on an empty library — confirm a "Found **Wingspan** on BGG — is that the game?" confirm prompt appears
- [ ] Click **Yes** — confirm game is added with BGG details; no "add details" modal appears
- [ ] Click **No** — confirm BGG is dismissed and the "add details" modal appears for custom entry

#### BGG multiple matches (select UI)
- [ ] `/library add game:arkham` — confirm a "which did you mean?" select menu appears
- [ ] Select a game from the dropdown — confirm the BGG confirm prompt appears
- [ ] Confirm **Yes** — confirm game is added with BGG details
- [ ] Search a very generic term with many BGG matches — confirm the dropdown is capped at Discord's 25-option select menu limit rather than erroring

#### Live BGG search fallback
- [ ] Type a game name that's new/obscure enough to miss the local BGG catalog but findable on BGG directly (e.g. a recent release) — confirm it still resolves (BGG confirm prompt or select UI) instead of falling through to the custom-game path
- [ ] Repeat the same search a second time — confirm it now resolves instantly from the local catalog (no delay from a live BGG lookup)

#### No matches anywhere — custom game
- [ ] `/library add game:My Custom Game` with nothing matching anywhere (including a live BGG search) — confirm game is added immediately and the "add details" modal appears

### 2.4b `/library remove`

**What it does:** Removes one of your games from the library. Supports fuzzy/partial name matching.

- [ ] `/library remove game:Catan` (exact match) — confirm "Removed **Catan** from your library"
- [ ] `/library remove game:cat` (partial match for "Catan") — confirm a select menu of matching games appears
- [ ] Select a game from the partial match menu — confirm it is removed
- [ ] Attempt to remove a game not in your library — confirm "not found" error

### 2.4c `/library mine`

**What it does:** Lists all base games you've added to the library, plus any linked delegates' games. Expansions imported via `/library import bgg` are excluded. Paginates with Previous/Next buttons when large (same pattern as `/library list`, 2.4d) — a member linked to several delegates' libraries can easily exceed a single embed field's capacity.

- [ ] Run `/library mine` with games added — confirm all your base games are listed
- [ ] If you have imported BGG expansions — confirm they do NOT appear in `/library mine`
- [ ] Run `/library mine` with no games — confirm "You haven't added any games" message
- [ ] With another member's library linked to you as a delegate (2.4n), run `/library mine` — confirm their games appear alongside your own, each marked `*(shared from <@ownerId>)*`
- [ ] With enough games (yours plus any linked delegates') to exceed one page:
  - [ ] Confirm **← Previous** and **Next →** buttons appear, with a blue **Go to… (X/Y)** button between them showing the current page
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown with different games
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too
  - [ ] Confirm no error occurs regardless of how large the combined list is (regression: this previously crashed once the list exceeded Discord's embed description limit)

### 2.4d `/library list`

**What it does:** Shows all base games in the library grouped by game with all owners listed. Paginates with Previous/Next buttons when large.

- [ ] Run `/library list` — confirm all library base games appear with owners
- [ ] Confirm games with complexity set show 🟢/🟡/🔴 icons before the name
- [ ] Games without complexity data should appear without an icon
- [ ] Run with an empty library — confirm "No games in the library yet"
- [ ] With a large library:
  - [ ] Confirm **← Previous** and **Next →** buttons appear
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too

### 2.4e `/library view`

**What it does:** Shows full details for a specific game. Lazily enriches from BGG on first view (tags, expansions, weight, complexity, best player count, how-to-play video, thumbnail).

- [ ] `/library view game:Root` — confirm embed shows player range, best player count, play time, complexity with role mention, tags, Resources field (how-to-play link + BGG files link), thumbnail in top-right, and Powered by BGG logo
- [ ] View a game with no BGG data — confirm enrichment runs and data appears
- [ ] View a game where you are an owner — confirm edit footer hint appears
- [ ] View a game that doesn't exist — confirm "not found" message

### 2.4f `/library edit`

**What it does:** Lets you update the details of a game you own (player count, play time, tags, expansions, and complexity). Every field in the modal is pre-filled with its current value, so deleting a field's text and saving clears that field rather than leaving the old value in place.

- [ ] `/library edit game:Wingspan` — confirm the edit modal appears, pre-filled with the game's current values
- [ ] Update player range, save — confirm updated values appear in `/library view`
- [ ] Set an expansion you own (e.g. `Prelude`), save, then re-open `/library edit` and clear the Expansions field entirely — confirm `/library view` no longer lists any expansions
- [ ] Clear the player range, play time, tags, and complexity fields (leave every field blank), save — confirm `/library view` shows none of those values set, rather than the previous ones
- [ ] Set Complexity to `Medium` — confirm 🟡 icon appears in `/library list`
- [ ] Set Complexity to `light` (lowercase) — confirm it is accepted and normalized to `Light`
- [ ] Set Complexity to an invalid value (e.g. `Extreme`) — confirm a warning is shown and the previous value is kept
- [ ] Attempt to edit a game you don't own — confirm permission error

### 2.4g `/library clear`

**What it does:** Removes all of your own games from the library. Self-only — cannot target another user. Admins can clear another user's library via `/admin library clear`.

- [ ] Run `/library clear` — confirm all your own games are removed (verify with `/library mine`)
- [ ] Run with no games in your library — confirm "You have no games in the library to remove"
- [ ] Confirm a host cannot clear another user's library via this command

### 2.4h `/library request`

**What it does:** Requests a specific game be brought to an event. No "please bring this" DM goes out yet — asking is deferred until the event's lineup locks (4.7), so the bot can pick fairly from each owner's *final* confirmed-brings count instead of an early, mostly-arbitrary snapshot. At lock, the request is asked of the owner the copy-select assigned it to (an explicit pick), or — when no copy-select is shown, or **Bot decides** was selected — the owner who suggested the game (if they own a copy and are attending), otherwise whichever attending owner currently has the fewest confirmed-or-pending asks for that event, with "🎲 ... ✅ Confirm bringing" and "❌ Can't bring it" buttons. Confirming behaves the same as `/library bring game:<name>`; declining cascades the same DM to the next eligible attending owner (see "Declining via the DM button" below). **Games suggested with expansions:** when a game is suggested with `with_expansions:True` and the suggester picks expansions (1.3a), those expansions are saved on the game's bring request, shown as "(+ Expansion)" next to the game in the "Games to Bring" pin, and the lock-time ask goes first to an attending owner who owns *every* picked expansion — ahead of the suggester and ahead of fairness. If none of them can (nobody attending owns them all, or they all decline), the remaining attending owners are asked for the base game instead so it isn't left unbrought; their DM says which requested expansions they don't have. If the waitlist for a suggested game grows enough to need a second copy (1.3e/2.3e/3.3e), that just updates how many owners get asked at lock — it doesn't trigger an ask itself. A request made *after* the lineup is already locked has no future lock to wait for, so it's asked immediately instead.

**Prerequisites:** an active event must exist, and the game being requested must already be in the library, owned by someone who has RSVP'd (see 1.4a/2.4a/3.4a to add a game first).

#### Basic request (no expansions in library)
- [ ] `/library request game:Catan` from a non-event channel — confirm request targets the soonest upcoming event
- [ ] `/library request game:Catan` from inside a specific event channel — confirm request targets that event
- [ ] Request the same game twice — confirm duplicate is blocked
- [ ] None of the game's owners are RSVP'd — confirm "None of the owners are attending" error
- [ ] The literal owner has NOT RSVP'd, but a member they've linked as a delegate (2.4n) has RSVP'd yes/maybe — confirm the request still succeeds instead of hitting "None of the owners are attending"
- [ ] On an event whose lineup hasn't locked yet, confirm no DM is sent to anyone, and the reply notes "An owner will be asked to bring it once the lineup locks"
- [ ] Force the lineup to lock (4.7), then confirm the assigned owner receives a DM with a "✅ Confirm bringing" button for the requested game (include any owned expansions in the DM text)
- [ ] With 2+ attending owners and no expansion copy-select shown, confirm the DM (once sent, at lock) goes to whichever owner currently has the fewest confirmed-or-pending asks for that event (or the game's suggester, if they own it), not just the first owner alphabetically/by id
- [ ] Request 4 different games that the same two attending owners each own (and neither suggested) — at lock, confirm the four "please bring" DMs are split evenly between the two owners (2 each), not all sent to one, and that no game's DM goes to both owners
- [ ] Have one owner suggest (`/game suggest`) a game that a second attending owner also owns, then request it — at lock, confirm only the suggester is asked, not the other owner
- [ ] Pick a specific owner in the copy-select for a game their co-owner suggested — confirm the copy-select owner is the one asked (an explicit "specialized copy" pick beats the suggester)
- [ ] Request a game on an event whose lineup is **already locked** — confirm the DM goes out immediately (no deferral) since there's no future lock left to wait for

#### Request with expansion copy select
- [ ] Request a game where at least one attending owner has expansions — confirm "Which copy would you like?" select appears
- [ ] Select a specific owner's copy — confirm announcement includes "— bringing: @owner" immediately, but (pre-lock) that owner doesn't receive the DM until the lineup locks
- [ ] Select **Bot decides** — confirm no owner is chosen or announced yet (no "— bringing: @owner" in the reply); once the lineup locks, confirm the bot then assigns the owner with the fewest confirmed-or-pending asks (or the suggester, if they own it) and DMs them

#### Confirming via the DM button
- [ ] Tap "✅ Confirm bringing" in the DM — confirm it behaves the same as `/library bring game:<name>` (message edits to show confirmed, ✅ appears next to the game in the event's request pin)
- [ ] Tap the DM button as an account that no longer owns the requested game — confirm "You can only confirm bringing games you own" reply, and the request is **not** marked confirmed
- [ ] Confirm the same request via `/library bring game:<name>` instead of the DM button — confirm the earlier DM is edited afterward to note "Confirmed via /library bring", with its button removed
- [ ] Tap a "please bring this" DM button for a request that's since been dropped (e.g. the game ended up with zero seated players at lock, 4.7) — confirm a graceful "no longer exists" edit rather than an error or a duplicate confirmation

### 2.4i `/library unrequest`

**What it does:** Cancels your own game requests for an event. Self-only — shows only your own requests. Hosts can remove any request via `/host library unrequest`.

- [ ] Run `/library unrequest` inside an event channel — confirm only your own requests appear in the select menu
- [ ] Select a request and remove it — confirm it disappears from the request pin
- [ ] Run `/library unrequest` with no personal requests — confirm "You haven't requested any games for this event"
- [ ] Run from outside an event channel — confirm event picker appears; selecting an event shows your requests for that event only
- [ ] 👑 Confirm this command still only shows your own requests, even as a Host — **note:** the code gates full visibility on the `Manage Events` permission itself, so a real Host-role account may *also* see every request here rather than just its own. If you observe that, it's a product behavior question (should `/library unrequest` stay self-only even for Hosts?) rather than a test-setup mistake — flag it rather than assuming the test is wrong.

### 2.4j `/library bring`

**What it does:** Shows which of your library games have been requested for upcoming events, or confirms you're bringing a game.

- [ ] Run `/library bring` — confirm only your games that have been requested appear
- [ ] Run `/library bring game:Root` (where Root is requested with your copy preferred) — confirm success message with expansion list
- [ ] Click Confirm — confirm ✅ appears next to the game in the event's request pin
- [ ] Run with a game that hasn't been requested — confirm "That game hasn't been requested" error
- [ ] As a member linked as a delegate (2.4n) of the owner whose copy was requested, run `/library bring` — confirm the owner's requested game appears in your view too, and `/library bring game:X` lets you see expansion availability and confirm bringing it exactly as if it were your own

### 2.4k `/library import`

#### `/library import bgg`

**What it does:** Imports all owned games and expansions from your linked BoardGameGeek collection. The "Import my library now" button shown after `/bgg link` (1.6a/2.6a/3.6a) triggers this same import. When it finishes, the reply ends with a small note that new games you add on BoardGameGeek will now be picked up automatically every N days (see 4.10) — left out if an admin has turned that off (`/admin library autosync`, 3.9e1) — and the import counts as a sync, so the automatic one waits a full interval before its first run.

- [ ] Run without a linked BGG account — confirm "You don't have a BoardGameGeek account linked" error
- [ ] Run with a linked account — confirm success message with game/expansion counts
- [ ] Run a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] After a successful import, confirm the reply ends with "New games you add on BoardGameGeek will be picked up automatically every 7 days. Run `/bgg unlink` to stop that." — and that the note is absent once an admin runs `/admin library autosync days:0`
- [ ] After importing, add a new game to your BGG collection and confirm it is NOT in the library until the next automatic sync (4.10) or a manual `/library import bgg`

#### `/library import csv`

**What it does:** Bulk-imports games from a CSV file. Available to any server member.

- [ ] Run `/library import csv` with a valid CSV — confirm games are added
- [ ] Run with malformed CSV — confirm appropriate error message
- [ ] Run with a CSV containing duplicate rows for the same game — confirm no duplicate library entries are created

### 2.4l `/library search`

**What it does:** Searches the library with filters for title, player count, tags, duration, and complexity. `title` matches any game whose name contains the typed words (case-insensitive, word-prefix, small typos tolerated — the same matching as the "did you mean" picker in `/library view`), and leaves expansions out. When exactly one game matches, the bot skips the results list and shows that game's full `/library view` card instead. If no `tag`/`tag2`/`tag3`, `complexity`, or `title` option is given, it defaults to your own `/myroles` preferences (2.5) instead of requiring you to type them every time.

- [ ] `/library search title:catan` with several matching games in the library (e.g. "Catan" and "Catan Junior") — confirm a results list of every game whose name matches, and the description reads "N games matching title **catan**"
- [ ] `/library search title:ticket ride` (words out of the full name, wrong case) — confirm it still finds "Ticket to Ride"
- [ ] `/library search title:` of a game with exactly one match — confirm no results list appears; instead the same full game card as `/library view <game>` is shown (owners, players, play time, etc.)
- [ ] `/library search title:` of a base game whose expansion is also in the library — confirm the expansion does not appear in the results, so the base game alone resolves to its view card
- [ ] `/library search title:catan tag:Family` — confirm title and tag combine (both must match)
- [ ] With `/myroles` preferences set, run `/library search title:<a game outside your preferred genres>` — confirm the game is still found and there is no "(from your /myroles)" note (preferences never narrow a title search)
- [ ] `/library search title:zzzzz` — confirm "No games found matching title **zzzzz**."
- [ ] Run any `/library search` filter combination that matches exactly one game (e.g. `players:` + `tag:` narrowing to one) — confirm that single result is also shown as the full view card
- [ ] `/library search players:4` — confirm results include games supporting 4 players, sorted by proximity to 4
- [ ] `/library search players:2,4` (multiple counts) — confirm games matching either count appear
- [ ] `/library search tag:Co-op` — confirm only Co-op tagged games appear
- [ ] `/library search tag:Co-op tag2:Party` — confirm results include games matching EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library search tag:Co-op tag2:Party tag3:Strategy` — confirm all three tags are OR'd together
- [ ] `/library search duration:60` — confirm games with play time within ±15 minutes of 60 appear
- [ ] `/library search min_duration:30` — confirm only games with play time ≥ 30 minutes appear
- [ ] `/library search max_duration:60` — confirm only games with play time ≤ 60 minutes appear
- [ ] `/library search min_duration:30 max_duration:60` — confirm only games within that exact range appear
- [ ] `/library search complexity:Light` — confirm only Light games appear
- [ ] Combine filters (e.g. `players`, `tag`, and `complexity` together) — confirm all filters apply together (AND across filter types, OR within tag1/2/3)
- [ ] Set genre/difficulty preferences via `/myroles` (2.5), then run `/library search` with no options at all — confirm it searches using those preferences instead of erroring, and the result description notes "(from your /myroles)"
- [ ] With `/myroles` preferences set, run `/library search tag:Party` (a tag different from your preference) — confirm the explicit tag wins over your preferences, with no "(from your /myroles)" note
- [ ] With no `/myroles` preferences set, run `/library search` with no options at all — confirm error: "Provide at least one valid filter: `title`, `players`, `tag`, or `duration` — or set your preferences with `/myroles` to search based on those."
- [ ] Search with valid filters but no matches — confirm "No games matched your filters"

### 2.4m `/library random`

**What it does:** Picks 3 random games from the library, optionally filtered by tags and complexity. If no `tag`/`tag2`/`tag3` or `complexity` option is given, it defaults to your own `/myroles` preferences (2.5) instead of picking from the whole library. Picks are weighted toward games that haven't been scheduled onto an event lineup recently (or ever) — never excluded, just less likely to come up again right away.

- [ ] `/library random` with no filters and no `/myroles` preferences set — confirm 3 fully random games are shown, with a footer tip to set `/myroles`
- [ ] `/library random tag:Co-op` — confirm all 3 results are Co-op tagged
- [ ] `/library random tag:Co-op tag2:Party` — confirm results match EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library random complexity:Light` — confirm all 3 results are Light complexity
- [ ] `/library random tag:Co-op complexity:Heavy` — confirm results match the tag AND the complexity together
- [ ] Set genre/difficulty preferences via `/myroles` (2.5), then run `/library random` with no options at all — confirm the title includes "(from your /myroles)" and results are filtered to those preferences
- [ ] With `/myroles` preferences set, run `/library random complexity:Heavy` (different from your preference) — confirm the explicit complexity wins, with no "(from your /myroles)" note
- [ ] Filter for a tag/complexity combination with no matching games — confirm it falls back to 3 unfiltered random picks with a "No `<filter>` games found — here are 3 random picks instead" title
- [ ] Run multiple times — confirm different results each time
- [ ] With a mix of library games where some were scheduled onto a recent locked event's lineup and others never have been — run `/library random` many times — confirm the never-(recently-)scheduled games come up noticeably more often, though a recently-scheduled game can still occasionally appear (it's biased, not excluded)

### 2.4n `/library link` / `/library unlink`

**What it does:** `/library link user:@X` grants @X delegate access to your library — they can view your games in their own `/library mine`, and can request/bring them, but this never gives them write access (add/remove/edit/clear) and never gives you access to theirs. It's one-directional: for two people to fully share with each other, each runs `/library link` once naming the other. `/library unlink user:@X` removes the link and can be run by either party.

- [ ] `/library link user:@Bob` (run by Alice) — confirm reply: "<@Bob> can now see your games in their `/library mine`, and can request/confirm bringing them. This only shares *your* library with them — if you'd like the same access to theirs, they'll need to run `/library link user:@you`."
- [ ] As Bob, run `/library mine` (2.4c) — confirm Alice's games now appear, marked `*(shared from <@Alice>)*`
- [ ] As Alice, run `/library mine` — confirm Bob's games do NOT appear — the link is one-directional, and Alice only granted access, she didn't receive any
- [ ] Run `/library link user:@Bob` again as Alice (already linked) — confirm reply: "<@Bob> can already view and manage bringing for your library." and no duplicate link is created
- [ ] `/library link user:@yourself` (target = yourself) — confirm "You can't link your own account to itself."
- [ ] `/library link user:@SomeBot` (target = a bot account) — confirm "You can't link a bot account."
- [ ] `/library unlink user:@Bob` run by Alice (the grantor) — confirm "Library link with <@Bob> removed." and Bob's `/library mine` no longer shows Alice's games
- [ ] Re-link Alice → Bob, then run `/library unlink user:@Alice` as Bob (the delegate, not the original grantor) — confirm the link is still removed even though Bob didn't create it
- [ ] `/library unlink user:@Carol` where no link exists between you and Carol — confirm "You don't have a library link with <@Carol>."
- [ ] With Alice → Bob and Alice → Carol both linked, run `/library unlink user:@Bob` — confirm only the Alice–Bob link is removed; Carol's shared access to Alice's library is unaffected

## 2.5 `/myroles` — Game Preferences

**What it does:** A 2-step interactive flow for members to set their difficulty preference and up to 5 genre tags. Roles are updated on Save.

- [ ] Run `/myroles` — confirm Step 1 (difficulty) embed appears with difficulty buttons
- [ ] Click a difficulty button (e.g. Light) — confirm it highlights and updates the embed
- [ ] Click **Next: Pick Genres →** — confirm Step 2 (genre) embed appears
- [ ] Select up to 5 genre tags — confirm they highlight green
- [ ] Attempt to select a 6th genre — confirm buttons are disabled ("limit reached")
- [ ] Click **Save** — confirm roles are updated in the server
- [ ] Run `/myroles` again after saving — confirm existing roles are pre-selected

## 2.6 `/bgg` — BGG Account Linking

**What it does:** Lets members link their BoardGameGeek username to their Discord account on this server, with a one-click option to sync their BGG collection into the library right away.

### 2.6a `/bgg link`
- [ ] Run `/bgg link username:validuser` — confirm BGG API validates and success embed appears with "Powered by BGG" logo and an "Import my library now" button
- [ ] Click "Import my library now" — confirm it behaves like `/library import bgg` (2.4k): success message with game/expansion counts, and games appear in `/library mine`
- [ ] Click "Import my library now" a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] Run `/bgg link username:nonexistentuser` — confirm "We couldn't verify that BoardGameGeek account" message
- [ ] Run with same username already linked — confirm "already linked" message

### 2.6b `/bgg unlink`
- [ ] Run after linking — confirm account is removed
- [ ] Run with no account linked — confirm "You don't have a BGG account linked" message

### 2.6c `/bgg profile`
- [ ] Run after linking — confirm embed shows linked username, BGG profile link, and linked date
- [ ] Run with no account linked — confirm helpful error with hint to use `/bgg link`

## 2.7 `/marketplace` — Community Marketplace (member-level commands)

### 2.7a `/marketplace post sell`

**What it does:** Creates a for-sale listing, optionally enriched with BGG game details and current BGG marketplace price data.

**Prerequisites:** most cases below assume a marketplace channel is already configured via `/admin marketplace config` (3.9m) — the "no channel configured" case further down is intentionally tested without it.

- [ ] Run `/marketplace post sell item:Wingspan offers_allowed:true condition:Very Good` (renamed from `bids_allowed`) — confirm BGG price screen appears (ephemeral) with current marketplace prices and "Powered by BGG" logo
- [ ] Select a price option (use suggested, enter custom, or open to offers) — confirm forum post created with item name, price, a "Negotiable?" field showing "💬 Open to Offers", condition, and "I'm Interested" button
- [ ] Run with `offers_allowed:false` (renamed from `bids_allowed`) — confirm the listing embed's "Negotiable?" field shows "🔒 Firm Price" instead of "💬 Open to Offers", and the forum post now also shows a "⚡ Buy It Now" button alongside "I'm Interested" (see 5.1a for the full Buy It Now flow)
- [ ] Confirm the post-creation confirmation embed (shown right after posting) also has a "Negotiable?" field with the matching value ("💬 Open to Offers" / "🔒 Firm Price") — this field was previously named "Bids" with values "Allowed"/"Firm price"
- [ ] Select "List as open to offers" — confirm listing shows "Open to offers"
- [ ] Run with `notes` — confirm notes appear in the listing embed
- [ ] Confirm BGG thumbnail appears in the embed (if BGG found the item)
- [ ] Confirm "Powered by BGG" logo appears in the forum post embed
- [ ] Run when no marketplace channel is configured — confirm listing is still created, response notes no channel configured
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows combined price estimate
- [ ] Run with an item that IS an expansion (e.g. `Wingspan: European Expansion`) — confirm the expansion-select step is **skipped**; instead a prompt asks whether to include the base game, with "✅ Include `<Base Game>`" and "➡️ Just the Expansion" buttons
- [ ] Choose to include the base game — confirm the price screen title includes "+ Base Game" and combines pricing for both items; the resulting listing embed's title also shows "+ Base Game" and includes an "Includes Base Game" field
- [ ] Choose "Just the Expansion" — confirm the listing posts normally with no base-game bundling; the embed still shows a "Base game on BGG" reference link, marked "(not included)"

#### Custom / non-BGG items
- [ ] Start typing an item name that has no BGG match, then select the "📝 not on BGG / custom item" autocomplete option — confirm no BGG price screen appears and you're instead prompted to add a reference link (**Add Link** / **Skip** buttons)
- [ ] Click **Add Link**, submit a URL in the modal — confirm the listing embed shows a "Reference link" entry pointing to that URL
- [ ] Click **Skip** — confirm the listing posts with no reference link and no BGG thumbnail
- [ ] Click **Add Link** and submit a non-URL string (e.g. plain text) — confirm graceful validation rather than a broken link field
- [ ] Confirm a custom/non-BGG listing's forum/text post shows **no** "Powered by BGG" logo (there's no BGG data to attribute) — whether Add Link or Skip was chosen

#### Catalog match confirmation (regression: a search like "gloom" no longer silently attaches the wrong game, e.g. "Gloom" instead of the intended "Gloomhaven")
- [ ] Type an item name and pick a real suggestion from the autocomplete dropdown — confirm it goes straight to the next step (price screen / expansion select / include-base-game prompt) with **no** "Found a possible match" confirmation in between
- [ ] Type an item name and submit **without** picking a suggestion (e.g. type "gloom" and press Enter before the dropdown is used) where that text happens to exactly match a *different*, shorter real BGG entry — confirm a "Found a possible match" prompt appears showing the matched game's name/year (and thumbnail, if any), instead of silently attaching it
- [ ] On that prompt, tap "✅ Yes, that's it" — confirm the wizard continues normally from there (expansion select / include-base-game / price screen) using the matched game's data
- [ ] On that prompt, tap "🔍 Search again" — confirm a modal appears asking for a new item name; submit one — confirm it re-resolves and shows another confirmation prompt if it matches something (still unconfirmed, since typed text is never an explicit pick), or the no-BGG-match reference-link prompt if it matches nothing
- [ ] On that prompt, tap "📝 Not on BGG" — confirm it clears the matched game and falls through to the same reference-link prompt (Add Link / Skip) as an item with no BGG match at all
- [ ] Type text and submit **without** picking a suggestion, using a name obscure/new enough to miss the local BGG catalog but findable via a live BGG search — confirm it still shows a "Found a possible match" prompt instead of falling straight to the no-BGG-match reference-link flow
- [ ] Use the marketplace hub's "📦 Sell an Item" / "🔄 Propose a Trade" wizard (2.7m) instead of the slash command — confirm every item name entered there (always free-typed, since a modal has no autocomplete) goes through this same confirmation step whenever it matches a catalog entry

### 2.7b `/marketplace post trade`

**What it does:** Creates a trade listing for an item you want to trade away.

- [ ] Run `/marketplace post trade item:Catan condition:Good looking_for:Wingspan` — confirm trade listing posted to forum with "For Trade" tag, an "Offering" field showing the item name, and a "Looking For" field showing "Wingspan" (the two fields display side by side)
- [ ] Confirm the post-creation confirmation embed ("Trade listing created — Catan") also shows the "Offering" field immediately before the "Looking For" field
- [ ] Run without `looking_for` — confirm listing shows "Open to offers"
- [ ] Confirm "I'm Interested" button appears on the forum post
- [ ] Select the "📝 not on BGG / custom item" autocomplete option — confirm the same Add Link / Skip reference-link flow as `/marketplace post sell` (see 2.7a) applies here too
- [ ] Run with an item that IS an expansion — confirm the same include-base-game prompt from `/marketplace post sell` (see 2.7a) appears before the trade listing is created

### 2.7c `/marketplace price`

**What it does:** Looks up current BGG marketplace prices for an item without creating a listing.

- [ ] Run `/marketplace price item:Wingspan` — confirm ephemeral embed shows price range, median, avg, distribution histogram, and "Powered by BGG" logo
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows per-item breakdown and combined estimate with total listing count
- [ ] Run with an item that IS an expansion — confirm the include-base-game prompt appears instead of an expansion-select step; choosing to include the base game shows a per-item price breakdown including the base game
- [ ] Run with a custom/non-BGG item (type a name not in the catalog) — confirm "not in the BGG catalog" error
- [ ] Confirm no listing is created and nothing is posted to the marketplace channel
- [ ] Pick a real autocomplete suggestion — confirm the price embed shows no "best-guess" note
- [ ] Type text and submit **without** picking a suggestion, where it happens to exactly match a different real BGG entry — confirm the price embed includes a "⚠️ Best-guess match" note naming the actual game the prices are for (unlike `post sell`/`post trade`, price check has no interactive confirmation step — it's read-only, so the note is shown instead)

### 2.7d `/marketplace conditions`

**What it does:** Shows the condition grading scale used for marketplace listings.

- [ ] Run `/marketplace conditions` — confirm ephemeral embed appears with all five grades: New, Like New, Very Good, Good, Acceptable, each with a description
- [ ] Confirm the embed is only visible to the user who ran the command

### 2.7e `/marketplace browse`

**What it does:** Shows active listings in an ephemeral text list (up to 5 at a time), followed by a legend explaining the status/type icons.

- [ ] Run with no listings — confirm "No active listings found"
- [ ] Run with active listings — confirm list shows item name, price/offer, and seller username
- [ ] Run with a listing that has open offers — confirm the list shows an inline "(N offer(s))" annotation next to the price/offer for that listing
- [ ] Run with `type:sell` — confirm only sell listings appear
- [ ] Run with `type:trade` — confirm only trade listings appear
- [ ] Run with more than 5 active listings — confirm "Showing 5 of N. Check the marketplace channel for all listings."
- [ ] Confirm the reply ends with a legend line: "🟢 Active · 🟡 Pending offer(s) · 🔴 Sold/Traded · ⚫ Closed  |  🏷️ For Sale · 🔄 For Trade" (browse itself only ever shows 🟢/🟡, since closed/sold listings aren't "active" — the legend still covers the full set members will see elsewhere, e.g. in `/marketplace my`)

### 2.7f `/marketplace my`

**What it does:** Shows your own listings with their status, offers, and IDs, followed by the same status/type legend as `/marketplace browse`. Sold/closed listings older than a week are left off the list entirely (they're done, and clutter this view once they've aged out) — active/pending listings always show regardless of age.

- [ ] Run with no listings — confirm "You don't have any listings"
- [ ] Run with listings — confirm all your listings are shown with status, price/offer, an "(N open offer(s))" annotation when offers are open, and listing ID
- [ ] Confirm the reply ends with the status/type legend (see 1.7e)
- [ ] Close or let a listing sell, then run this again right away — confirm it still appears (within the retention window)
- [ ] Take a sold/closed listing older than a week (e.g. edit its `updatedAt` in `data/marketplace.json` back by 8+ days) — confirm it no longer appears in the list
- [ ] With only old sold/closed listings (no active/pending ones), confirm the reply reads "You don't have any active listings. (Sold/closed listings older than a week aren't shown here.)" rather than the "no listings at all" message — since you do have listings, just none worth showing right now

### 2.7g "I'm Interested" button flow

**What it does:** Buyer clicks button, modal opens, an offer is submitted, seller is notified. Firm-price listings also show a "Buy It Now" button that skips the seller-review step entirely.

**Requires a second account — moved to Part 5.1a.** This flow needs a distinct buyer and seller identity (you can't make an offer on your own listing, and Discord won't let an account DM itself), so it can't be exercised by one tester alone — see Part 5.1a below.

### 2.7h Negotiation — Accept / Deny / Counter

**What it does:** Seller responds to offers with Accept, Deny, or Counter buttons sent via DM (or thread fallback if DMs are disabled).

**Requires a second account — moved to Part 5.1b.** Accept/Deny/Counter is a live exchange between a seller's DM and a buyer's DM, so it needs two people/accounts watching for prompts around the same time — see Part 5.1b below.

### 2.7i Negotiation modes

**What it does:** Controls whether offer negotiation is visible publicly in the forum thread or in a private thread.

**Requires a second account — moved to Part 5.1c.** Verifying what each mode shows means comparing what the buyer's action produces against what the seller sees, which needs both identities — see Part 5.1c below.

### 2.7j `/marketplace close` and `/marketplace reopen`

**What it does:** Seller closes a listing; either party can reopen it if the deal falls through.

- [ ] Run `/marketplace close <id>` as the seller — confirm listing status becomes ⚫ Closed and forum post updates
- [ ] 👑 Run `/marketplace close <id>` as a different user (non-admin) — confirm "You can only close your own listings"
- [ ] Run `/marketplace reopen <id>` as the seller — confirm listing status returns to Active (or Pending if offers exist)
- [ ] Run `/marketplace reopen <id>` as a different user — confirm error

### 2.7k Transaction log

**What it does:** Every marketplace event is appended to `data/marketplace_log.jsonl`.

- [ ] After creating a listing, open `data/marketplace_log.jsonl` — confirm a `listing_created` entry with correct `guildId`, `listingId`, `listingName`, `actorId`, and `timestamp`
- [ ] After an offer is accepted, confirm `bid_accepted` and `listing_sold` entries appear
- [ ] After an offer is denied, confirm `bid_denied` entry appears
- [ ] Confirm no entries are missing for any action in the flow above

### 2.7l Permission boundaries (Host)

- [ ] Confirm a Host CAN use `post sell`, `post trade`, `price`, `conditions`, `browse`, `my`, `close` (own listings), `reopen` (own listings), `edit` (own listings) — same as a regular member
- [ ] 👑 Try `/admin marketplace config` and `/admin marketplace purge` as a Host — confirm "requires Manage Server permission" (Host role alone does not grant this)

### 2.7m Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" **forum post** (not a plain channel message — forum channels pin threads, not messages) in the configured marketplace channel, with buttons for 📦 Sell an Item, 🔄 Propose a Trade, 🔍 Browse Listings, and 📋 My Listings. Created (or refreshed) automatically whenever `/admin marketplace config` (3.9m) sets the channel. Sell/Trade need an item name, which a modal only supports as free text (no autocomplete like the slash command's `item` option) — so the wizard collects the name via modal, then condition via a native select, then a second step specific to each type (sell: offers-allowed via buttons; trade: a "what are you looking for?" modal), before handing off to the exact same listing-creation flow (BGG lookup, expansion select, price screen) the slash commands use.

**Prerequisites:** a marketplace channel configured via `/admin marketplace config` (3.9m).

- [ ] Configure the marketplace channel — confirm a "🎮 Quick Actions" post appears in the forum, pinned to the top
- [ ] Tap "📦 Sell an Item" — confirm a modal asks for an item name
- [ ] Submit the modal — confirm a condition select appears (New / Like New / Very Good / Good / Acceptable)
- [ ] Select a condition — confirm "✅ Allow Offers" / "🔒 Firm Price" buttons appear
- [ ] Tap either offers button — confirm it proceeds exactly like `/marketplace post sell` would from that point (BGG match on a base game → expansion select; BGG match on an expansion → include-base-game prompt; otherwise → price screen; no BGG match → reference-link prompt)
- [ ] Tap "🔄 Propose a Trade" — confirm a modal asks for an item name
- [ ] Submit the modal and select a condition — confirm a **second modal** appears asking "What are you looking for in return?" (regression: this step used to be skipped entirely, silently listing every hub-created trade as "Open to offers")
- [ ] Submit the "looking for" modal with a value (e.g. "Wingspan or Ark Nova") — confirm the resulting listing's "Looking For" field shows that value, then proceeds through the listing flow exactly like `/marketplace post trade` would (BGG match → expansion select / include-base-game prompt; no match → reference-link prompt)
- [ ] Submit the "looking for" modal blank — confirm the listing shows "Open to offers", same as leaving `/marketplace post trade`'s `looking_for` option unset
- [ ] Tap "🔍 Browse Listings" — confirm it shows the same output as `/marketplace browse` with no type filter (all sell + trade listings), including the status/type legend (1.7e)
- [ ] Tap "📋 My Listings" — confirm it shows the same output as `/marketplace my` for the tapping user, including the legend and the one-week retention filter on old sold/closed listings (1.7f)
- [ ] Start the Sell (or Trade) wizard, then wait or restart the bot before finishing a step — confirm tapping a stale condition/offers button, or submitting the "looking for" modal after the session expired, shows a "session has expired" message rather than an error or a crash

### 2.7n `/marketplace edit`

**What it does:** Lets the owner of a still-active/pending listing update its price (sell) / looking-for (trade) / notes without reposting from scratch. Opens a modal pre-filled with the listing's current values; type, condition, and offers-allowed aren't editable (repost if those need to change). Saving refreshes the forum/text-channel post in place.

- [ ] Run `/marketplace edit id:<your active sell listing>` — confirm a modal opens with the current asking price (or blank if "open to offers") and notes pre-filled; changing the price and submitting updates the post's "Price" field
- [ ] Leave the price field blank and submit — confirm the listing reverts to "Open to offers"
- [ ] Enter a non-numeric price (e.g. "free") — confirm "Invalid price..." and nothing is saved
- [ ] Run `/marketplace edit` on a trade listing — confirm the modal shows a "Looking for" field (not a price field), pre-filled with the current value; changing it updates the post's "Looking For" field
- [ ] 👑 Run as a different user on someone else's listing (Host, not the owner) — confirm "You can only edit your own listings" — Host does not grant an override here, unlike `close`
- [ ] Run on a sold or closed listing — confirm "Only active or pending listings can be edited" and no modal opens

### 2.7o `/marketplace import` and `/marketplace template`

No permission differences from a regular member (see 1.7o for the full checklist) — confirm a Host can run `/marketplace template` and `/marketplace import` and that the preview/confirm flow behaves exactly the same.

## 2.8 `/host` — Host Commands

**What it does:** Provides elevated event and moderation commands to members with the Host role (or Manage Events permission). Non-hosts should not see these commands in the Discord command picker.

### 2.8a `/host event create`

**What it does:** Creates a Discord scheduled event, a text channel, and posts an RSVP embed in the configured announcements channel. If the announcements channel is a **Forum Channel**, the event becomes a forum thread instead of a plain message, tagged "Upcoming" (see 3.9a for eager tag creation). The thread's text carries a short summary under the @everyone ping — the date/time, location, and (shortened) description — because forum cards only preview a post's text, not its embed; without it the card is a large empty box. If event flyers are on (3.9w), a generated flyer image is attached to the RSVP post, and used as the Facebook photo when the event is posted there.

- [ ] Create an event with required fields only: `/host event create title:Board Game Bash date:August 22 time:7pm` — confirm:
  - Discord scheduled event is created, named `Board Game Bash — <full date>`
  - A channel named `august-22-board-game-bash` appears under "Events" (the default event category name)
  - Channel topic and welcome message both reference "Board Game Bash"
  - Channel topic also ends with "Event ID: `<id>`" — confirm the ID matches the one shown in the RSVP embed footer, so the ID is visible from the event channel itself, not just the announcement post
  - RSVP embed is posted in the announcements channel, titled `Board Game Bash — <full date>`
- [ ] With the announcements channel set to a Forum Channel (3.9a), create an event — confirm a new forum thread is posted with the "Upcoming" tag applied
- [ ] Regression (#112): look at that thread in the forum's card/gallery view — confirm the card shows "@everyone", the 📅 date/time, and the 📍 location (plus the description, if you gave one) instead of a large empty box
- [ ] Create a forum event whose `location` is `@everyone` and whose `description` is `@here <@&some-role-id>` — confirm the only ping is the single leading @everyone (no second ping, no role/user pinged), and the text still reads naturally
- [ ] Create a forum event with a very long description — confirm the card text is cut off with "…" while the embed inside the thread still shows the full description
- [ ] Attempt to create an event without `title` — confirm Discord rejects it as a missing required option
- [ ] Create an event with all fields (end_time, location, link, description) — confirm all appear in the embed
- [ ] Confirm date formats work: `aug 22`, `August 22`, `august 22, 2026`, `Sept 2nd` (regression: the 4-letter "Sept" abbreviation previously failed to parse — only 3-letter "Sep" and the full "September" worked)
- [ ] Confirm time formats work: `7pm`, `7:00 PM`, `19:00`
- [ ] Attempt to create an event with a date/time already in the past — confirm the bot handles it gracefully (rejects with a clear error, or accepts per design) rather than silently creating a broken past event

#### Facebook mirroring (requires a connected Page — see 3.9u)
- [ ] With `post_by_default` off, create an event with `facebook:true` and all fields filled in — confirm the reply says "Also posted to Facebook", and the Page has a new post showing the 🎲 title, 📅 date, 🕖 time, 📍 location, description, 🔗 link, and "💬 RSVP and see the game lineup on our Discord: <invite>" (if an invite is configured) — and **no** member names
- [ ] In that same reply, confirm a "📅 Create a matching Facebook Event" link appears, and that it opens the pre-filled form described in 2.8k
- [ ] Create an event without `facebook` while `post_by_default` is off — confirm nothing is posted to Facebook and the reply has no Facebook line
- [ ] Set `post_by_default:true` (3.9u) and create an event without `facebook` — confirm it posts to Facebook; then create one with `facebook:false` — confirm it does not
- [ ] Create a Facebook-posted event whose description mentions a member (`@someone`) and uses `**bold**` — confirm the Facebook post shows the text without the mention or the asterisks
- [ ] Disconnect the Page (`/admin facebook config page_id:none`) and create an event with `facebook:true` — confirm the Discord event is still created normally and the reply warns "Couldn't post to Facebook: Facebook isn't connected on this server — … `/admin facebook config`"
- [ ] With the Page connected but its token env var removed or invalid, create an event with `facebook:true` — confirm the Discord event is still created, and the reply warns with the reason and suggests retrying with `/host event edit id:<id> facebook:true`

#### Event flyers (requires flyers turned on — see 3.9w)
- [ ] With flyers on, create an event — confirm the RSVP post (text channel or forum thread) has a flyer image attached showing the logo (if set), "<server name> presents", the title, weekday + date, "Located at" + location, the time range, the description, and QR codes for Discord and/or Facebook (only the ones configured in 3.9u)
- [ ] Scan both QR codes with a phone — confirm the Discord one opens the configured invite and the Facebook one opens the Page
- [ ] With flyers on, create an event with `facebook:true` — confirm the reply ends with "Also posted to Facebook with the flyer", and the Facebook post is a photo of the same flyer with the usual event text as its caption
- [ ] With flyers on, create an event with a very long title, location, and description — confirm the flyer text shrinks/ends with "…" and never overlaps the QR codes
- [ ] With flyers off, create an event — confirm no image is attached and any Facebook post is text-only (unchanged behaviour)

### 2.8b `/host event edit`

**What it does:** Updates an existing game night in place — title, date, time, end_time, location, link, and description are all editable — without cancelling and recreating it. The Discord scheduled event, event channel name/topic, and RSVP embed are all kept in sync, as is the event's Facebook post if it has one. `facebook:true` posts the event to the server's Facebook Page (or refreshes an existing post), and `facebook:false` deletes that post.

**Prerequisites:** an event must already exist (created via 2.8a) — grab its ID from the RSVP embed footer or the event channel's topic.

- [ ] Run `/host event edit id:<event-id>` with no other options — confirm "Provide at least one field to update" error
- [ ] Run `/host event edit id:<event-id> location:New Venue` — confirm the RSVP embed updates to show the new location
- [ ] Run `/host event edit id:<event-id> title:New Title` — confirm the event channel is renamed and re-topic'd, the Discord scheduled event's name updates, and the RSVP embed title updates
- [ ] With a forum announcements channel, run `/host event edit id:<event-id> location:New Venue` — confirm the thread's text (📍 line) updates along with the embed, so the forum card never shows a stale location, and that editing does not re-ping @everyone
- [ ] Run `/host event edit id:<event-id> date:<a new date>` with no `end_time` — confirm the event's overall duration is preserved (end time shifts by the same amount as the date/start time)
- [ ] Run `/host event edit id:<event-id> end_time:<a new end time>` — confirm only the end time changes
- [ ] Attempt to edit with an invalid ID — confirm "No event found" error
- [ ] Attempt to edit a cancelled event — confirm "already cancelled and cannot be edited" error
- [ ] Attempt to edit an archived event — confirm "already concluded and cannot be edited" error
- [ ] Attempt to parse an invalid date/time — confirm a clear parse error, matching `/host event create`'s error style

#### Facebook mirroring (requires a connected Page — see 3.9u)
- [ ] On an event that was posted to Facebook, run `/host event edit id:<event-id> location:New Venue` — confirm the reply says "Facebook post updated", followed by the reminder to update any Facebook Event by hand, and that the existing Facebook post's 📍 line changes in place (no second post)
- [ ] On an event that was **not** posted to Facebook, run `/host event edit id:<event-id> location:New Venue` — confirm nothing happens on Facebook and the reply has no Facebook line
- [ ] On an event that was not posted to Facebook, run `/host event edit id:<event-id> facebook:true` with no other options — confirm it's accepted (no "Provide at least one field" error), the reply ends with "Posted to Facebook", and the post appears on the Page
- [ ] Run `/host event edit id:<event-id> facebook:true` again on that same event — confirm the existing post is refreshed, not duplicated
- [ ] Run `/host event edit id:<event-id> facebook:false` — confirm the reply ends with "Removed the Facebook post", the post is gone from the Page, and a later `location:` edit no longer touches Facebook
- [ ] Run `/host event edit id:<event-id> facebook:false` on an event that was never posted — confirm "nothing to remove"
- [ ] Post an event, delete its post by hand on Facebook, then run `/host event edit id:<event-id> facebook:false` — confirm it still reports "Removed the Facebook post" rather than an error

#### Event flyers (requires flyers turned on — see 3.9w)
- [ ] On an event with a flyer, edit `location:` (or title, date, time, end_time, description) — confirm the RSVP post's flyer image is replaced with one showing the new details (no second image left behind)
- [ ] On an event with a flyer, edit only `link:` — confirm the RSVP post's flyer image is left as-is
- [ ] On an event whose Facebook post is a flyer photo, edit `location:` — confirm a **new** Facebook photo post with the updated flyer appears, the old post is deleted, and the reply says "Replaced the Facebook post with the updated flyer … likes and comments on the old post don't carry over"
- [ ] On an event whose Facebook post is a flyer photo, edit only `link:` — confirm the existing Facebook post's caption updates in place (same post, likes/comments kept)
- [ ] On an event that was posted to Facebook as text before flyers were turned on, edit `location:` — confirm the text post is edited in place, not replaced
- [ ] Cancel an event whose Facebook post is a flyer photo — confirm the photo post's caption changes to start with "❌ CANCELLED" (the image itself stays)

### 2.8c `/host event cancel`

**What it does:** Cancels a game night, deletes the Discord scheduled event, removes the RSVP embed, and cleans up the event channel. If the RSVP was a forum thread, it's tagged "Cancelled" and locked/archived instead of deleted. If the event was posted to Facebook, that post is edited to say CANCELLED rather than deleted, so people who saw it there find out.

- [ ] Cancel an event as the creator: `/host event cancel id:<event-id>` — confirm event is removed
- [ ] Cancel an event as a host (non-creator) — confirm it works
- [ ] With a forum announcements channel, cancel an event — confirm the forum thread is tagged "Cancelled", gets a "this event has been cancelled" message, and is locked/archived
- [ ] Attempt to cancel with an invalid ID — confirm "No event found" error
- [ ] Attempt to cancel an already-cancelled event — confirm "already cancelled" error
- [ ] Cancel an event that was posted to Facebook (3.9u) — confirm the Facebook post is edited (not deleted) to start with "❌ CANCELLED — this event is no longer happening." and no longer includes the "RSVP … on our Discord" line
- [ ] Cancel a Facebook-posted event from Discord's own event UI (Cancel Event on the scheduled event) instead of the command — confirm the Facebook post is marked CANCELLED the same way

### 2.8d `/host event archive`

**What it does:** Manually archives channels for all past events that haven't been archived yet. If the RSVP was a forum thread, it's tagged "Concluded" and locked/archived.

- [ ] Run `/host event archive` with no past events — confirm "No past event channels to archive"
- [ ] Run with a past event — confirm channel moves to "Archive" category and a lock-date message is posted
- [ ] With a forum announcements channel, archive a past event — confirm the forum thread is tagged "Concluded", gets a "this event has concluded" message, and is locked/archived

### 2.8e `/host event privacy`

**What it does:** Opens or restricts a single event's channel, overriding the server-wide `open_channels` default (3.9a) for just that event — e.g. to open up a channel that was created RSVP-only, or lock down one that was created open, without changing the default for future events.

- [ ] With an event created RSVP-only, run `/host event privacy id:<event-id> open:true` — confirm the channel becomes visible to everyone (no longer hidden from `@everyone`)
- [ ] With an event created open, run `/host event privacy id:<event-id> open:false` — confirm the channel is hidden from `@everyone`, and that the event creator plus everyone currently RSVP'd Going/Maybe still has access
- [ ] After closing an open event via `open:false`, have a new member RSVP Going — confirm they gain channel access same as any RSVP-only event (2.2b)
- [ ] Run the same `open:true`/`open:false` value the channel is already set to — confirm a "already open to everyone"/"already RSVP-only" message and no channel changes
- [ ] Attempt on an invalid event ID — confirm "No event found" error
- [ ] Attempt on a cancelled or archived event — confirm the same "already cancelled"/"already concluded" errors as `/host event edit` (2.8b)
- [ ] 👑 Attempt as a non-host — confirm "Only hosts can change an event's channel visibility" error

### 2.8f `/host event greeters`

**What it does:** Sets, views, or removes an event's greeters — up to 2 members who rotate each event. While assigned, a greeter can only join, waitlist, or suggest Light-complexity games (unconfirmed/unknown complexity counts as not-Light and is blocked too), keeping them free to help arriving guests. If there are two greeters, they can never both be seated (or waitlisted) on the same game. Assigning a greeter who's already seated somewhere that violates these rules automatically removes them from that seat/waitlist spot (and the other greeter's seat if they're doubled up), and reports what was removed. `remove:@user` removes just that one greeter (no seat reconciliation needed — lifting the restriction never creates a conflict), leaving any other greeter untouched; `clear:true` removes both at once; running the command with no options shows who's currently set instead of erroring.

- [ ] Run `/host event greeters id:<event-id> greeter1:@Alice` — confirm the reply confirms Alice is now a greeter, restricted to Light games
- [ ] Run `/host event greeters id:<event-id> greeter1:@Alice greeter2:@Bob` — confirm the reply also notes they can't both be seated on the same game
- [ ] Run `/host event greeters id:<event-id> greeter1:@Alice greeter2:@Alice` — confirm a "must be different users" error and nothing changes
- [ ] With Alice and Bob both set as greeters, run `/host event greeters id:<event-id> remove:@Alice` — confirm Alice is removed and can join/suggest any game again, while Bob remains a greeter with the restriction still in effect; reply notes "Remaining greeter: @Bob"
- [ ] With only Alice set as a greeter, run `/host event greeters id:<event-id> remove:@Alice` — confirm the reply says "No greeters remain for this event"
- [ ] Run `/host event greeters id:<event-id> remove:@Carol` when Carol isn't currently a greeter — confirm "isn't currently a greeter" error and nothing changes
- [ ] Run `/host event greeters id:<event-id> clear:true` — confirm greeters are cleared and both members can freely join/suggest any game again
- [ ] Run with no options at all, before any greeters are set — confirm the reply says "No greeters currently set" plus a usage hint (`greeter1`/`remove`/`clear:true`)
- [ ] Run with no options at all, with Alice and Bob already set as greeters — confirm the reply shows "Current greeter(s) for event `<id>`: @Alice and @Bob"
- [ ] Attempt on an invalid event ID — confirm "No event found" error
- [ ] Attempt on a cancelled or archived event — confirm the same "already cancelled"/"already concluded" errors as `/host event edit` (2.8b)
- [ ] 👑 Attempt as a non-host — confirm "Only hosts can set greeters" error
- [ ] With Alice already seated on a Medium/Heavy game, assign her as `greeter1` — confirm she's automatically removed from that game's seats, its posted card updates live, and the reply lists what was removed
- [ ] With Alice already on a Medium/Heavy game's waitlist, assign her as a greeter — confirm she's removed from the waitlist too, with the same live-card update
- [ ] With Alice and Bob both already seated together on the same Light game, assign them as `greeter1`/`greeter2` — confirm Bob (the second-listed) is removed while Alice keeps her seat, and the reply explains why
- [ ] As a greeter, attempt to Join a Medium/Heavy game — confirm "As a greeter for this event, you can only sign up for Light-complexity games..." error and the seat is not taken
- [ ] As a greeter, attempt to Join a game with no confirmed complexity (BGG has no weight data) — confirm the same restriction applies (unknown complexity is treated as not-Light)
- [ ] As a greeter, Join a Light-complexity game — confirm it works normally
- [ ] As a greeter, attempt to `/game suggest` a Medium/Heavy (or unknown-complexity) game — confirm the suggestion is rejected before it's posted, with the same Light-complexity error (suggesting auto-seats you, so it counts as signing up)
- [ ] As a greeter, `/game suggest` a Light-complexity game — confirm it posts normally
- [ ] With two greeters assigned, have the first Join a Light game, then have the second attempt to Join or Waitlist that same game — confirm "Both greeters can't be on the same game..." error
- [ ] With two greeters assigned, confirm each can freely join *different* Light games at the same time
- [ ] Confirm a regular (non-greeter) member is unaffected by any of the above restrictions

### 2.8g `/host game cancel`

**What it does:** Removes any game from the event lineup regardless of who suggested it. If the given title isn't an exact match, falls back to a fuzzy match against the current lineup (e.g. `catan` matches "Settlers of Catan").

- [ ] Remove another user's game: `/host game cancel title:Wingspan` — confirm card is deleted
- [ ] Remove a game using a partial/fuzzy title, e.g. `/host game cancel title:catan` — confirm it's found and removed
- [ ] With two similarly-named games in the lineup, run `/host game cancel` with an ambiguous partial title — confirm the bot asks you to be more specific instead of guessing
- [ ] Attempt to cancel a game not in the lineup (no exact or fuzzy match) — confirm "No game called X found" error

### 2.8h `/host library unrequest`

**What it does:** Shows all game requests for an event (not just the host's own) and allows removing any of them.

- [ ] Run inside an event channel — confirm ALL game requests appear (not just yours)
- [ ] Remove another user's request — confirm it disappears from the request pin
- [ ] Run with no requests — confirm "No games have been requested for this event"
- [ ] Run from outside an event channel — confirm event picker appears; selecting an event shows all requests

### 2.8i `/host challenge points`

**What it does:** Adds or subtracts a set number of points from one user's board game challenge leaderboard total — `amount` positive to add, negative to subtract. Works even for a user who's never guessed correctly (their total starts at 0). A subtraction that would go below 0 is clamped at 0, with a note in the reply that it was clamped. Updates the pinned leaderboard message (4.9) immediately.

- [ ] With a user already on the leaderboard, run `/host challenge points user:<them> amount:50` — confirm a success message with their new total, and the pinned leaderboard message reflects it
- [ ] Run `/host challenge points user:<them> amount:-30` — confirm their total decreases by 30, no clamp note
- [ ] Run a subtraction larger than their current total (e.g. they have 20, subtract 50) — confirm their total shows as 0 and the reply includes a note that it was clamped
- [ ] Run for a user with no leaderboard entry yet, with a positive amount — confirm they now appear on `/challenge leaderboard` with that total
- [ ] Run with `amount:0` — confirm "Amount must be non-zero" and nothing changes

### 2.8j `/host event repost`

**What it does:** Replaces one of the event channel's pinned, edit-in-place messages with a fresh, up-to-date copy at the bottom of the channel — for when the original has scrolled far up or become hard to find. Run inside an active event channel and choose **Game lineup**, **Games to bring**, **Snacks list**, **Quick Actions buttons**, or **All of the above**. The old message is deleted, the new one is posted and pinned, and it keeps updating in place from then on. Only the person running it sees the confirmation.

- [ ] Add a few games and let the lineup scroll up the channel, then run `/host event repost item:Game lineup` — confirm a new "Game Lineup" message appears at the bottom with the current games, it is pinned, the old one is gone, and the ephemeral reply says "Reposted: Game lineup"
- [ ] Suggest another game afterward — confirm the **new** message updates in place (no second lineup message appears)
- [ ] Repeat for **Games to bring** (with at least one request) and **Quick Actions buttons** — confirm each is reposted, pinned, and its buttons still work
- [ ] With a snack list started (`/snacks add`), repost **Snacks list** — confirm the reposted list shows the current snacks; add another snack and confirm the new message updates in place
- [ ] Repost **Snacks list** when nobody has added a snack yet — confirm the reply says there was nothing to repost and nothing is posted
- [ ] Choose **All of the above** — confirm lineup, games to bring, and Quick Actions are reposted (and the snack list too if one exists), with a summary of anything skipped
- [ ] Manually delete the pinned lineup message first, then repost it — confirm it still works (no error) and a fresh pinned message appears
- [ ] Run outside an event channel (e.g. a general channel or a private room) — confirm "Run this inside an active event channel" and nothing is posted
- [ ] Run in an archived or cancelled event's channel — confirm the same "active event channel" message
- [ ] 👑 Attempt as a regular member (no Manage Events) — confirm the command isn't available / is refused ("Only hosts and admins can repost event lists")

### 2.8k `/host event facebook-event`

**What it does:** Shows a link to Facebook's "Create event" form, pre-filled from a game night that's already been posted to Facebook. Facebook doesn't let bots create Events, so the host opens the link, adds the location, and taps Create. The same link is shown automatically in the reply whenever an event is posted to Facebook; this command shows it again later. Facebook doesn't document the link's parameters, so they could stop working; if they do, the form just opens emptier.

**Prerequisites:** an event posted to Facebook (2.8a with `facebook:true`). Be acting as the RuleBook Rebels Page on Facebook when opening the link, so the Page is the event host.

- [ ] Run `/host event facebook-event id:<id>` for a Facebook-posted event with a flyer. Click the link and confirm the Create event form shows:
  - the event name;
  - the correct start date/time (not 12:00 AM);
  - the details box with the date/time, "Location: …", the description, and the Discord invite, with no "�" marks;
  - the flyer as the cover photo;
  - "Your original post will be tagged with this event".
  Facebook can't pre-fill the location or the end time. Confirm "In person or virtual" and the location are empty, and the end time is Facebook's default of start + 3 hours. Confirm the bot's reply tells the host to choose "In person", add the location, and set the exact end time, e.g. "set it to 5:00 PM". Do those, tap Create, and confirm the Facebook Event appears on the Page **attached to the bot's flyer post**: one post with its linked event, not a post plus a separate, duplicate-looking event. (Regression: before the link added `dialog_entry_point=page_intercept_notif`, the form said "Your original post will be tagged" but the event came out separate.)
- [ ] Do the same for an event posted **without** a flyer — confirm the reply says "time and details" (no mention of a flyer) and the form has no cover photo
- [ ] Run it for an event that isn't on Facebook — confirm "isn't on Facebook yet" with the `/host event edit id:<id> facebook:true` hint
- [ ] Run it for a cancelled event — confirm "already cancelled"
- [ ] Run it with an invalid ID — confirm "No event found"

## 2.9 `/room` — Private Rooms

### 2.9a `/room create`

**What it does:** Creates a new private text channel visible only to whoever you mention, plus hosts and admins — hidden from everyone else. Posts a message pinging each invited person, and creates the channel under a separate category (default "Private Rooms", configurable via `/admin room config`, 3.9o) so it's never mixed in with event/archive channels. Requires a `date` (when the room auto-closes — see 4.8), unless `persist:true` is set, which creates a room with no expiration at all — see 2.9c to toggle this later. A persistent room's channel name and topic are prefixed with 📌 so hosts/admins can spot it in the channel list without opening it.

**Prerequisites:** none — any server member can run this, not just hosts/admins.

- [ ] Run `/room create people:@Alice @Bob date:August 22` — confirm a new channel is created under the "Private Rooms" category, and the ping message + confirmation both state it expires August 22
- [ ] Run `/room create people:@Alice persist:true` with no `date` — confirm the room is created with no expiration, the channel name and topic are prefixed with 📌, and the ping message + confirmation both say it persists until closed
- [ ] Confirm a normal (non-persistent) room's channel name and topic are **not** prefixed with 📌
- [ ] Attempt to create a room with neither `date` nor `persist:true` — confirm a clear "Provide a `date`..." error and no channel is created
- [ ] Run with an unparseable `date` (e.g. "whenever") — confirm a clear parse error and no channel is created
- [ ] Run with a `date` already in the past — confirm "That date has already passed" error and no channel is created
- [ ] Confirm the channel is hidden from `@everyone` — a member who wasn't mentioned and has no Host/Admin role cannot see it
- [ ] Confirm you (the creator), the mentioned people, and any Host/Admin role member can all see the channel
- [ ] Confirm a message posts in the new channel `@`mentioning each invited person
- [ ] Run with a `name` option — confirm the channel is named accordingly
- [ ] Run without a `name` option — confirm a reasonable auto-generated name is used instead
- [ ] Run with `people` containing no valid `@`mentions (e.g. plain text) — confirm a clear error and no channel is created
- [ ] Mention yourself along with others — confirm you aren't invited twice/duplicated
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and the room is still created for the remaining valid people
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error and no channel is created
- [ ] Create a second room in the same server — confirm it reuses the existing "Private Rooms" category rather than creating a duplicate

### 2.9b `/room close`

**What it does:** Deletes a private room. Must be run inside the room's own channel. The room's creator or any host/admin can close it — nobody else.

- [ ] Run inside a room you created — confirm the channel is deleted
- [ ] Run inside a room someone else created, as a Host or Admin — confirm it works
- [ ] Run inside a room someone else created, as a regular member with no elevated role — confirm "Only the room's creator or a host/admin can close this room" error, and the channel is **not** deleted
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 2.9c `/room persist`

**What it does:** Turns a private room's auto-expiration on (`enabled:true`) or off (`enabled:false`, requires a new `date`). Must be run inside the room's own channel. The room's creator or any host/admin can toggle it — nobody else. See 4.8 for how auto-expiration works. The channel's 📌 name/topic prefix updates immediately to match.

- [ ] Run `/room persist enabled:true` inside a room that has a `date` — confirm the reply says the room will no longer auto-expire, the channel name and topic gain the 📌 prefix, and it survives past its original expiration date
- [ ] Run `/room persist enabled:false` inside a persistent room, with a `date` — confirm the reply confirms the new expiration, the channel name and topic lose the 📌 prefix, and the room auto-closes on that date (4.8)
- [ ] Run `/room persist enabled:false` inside a persistent room, with **no** `date` — confirm a clear "Provide a `date`..." error and the room remains persistent
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can change this room's expiration" error, and nothing changes
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 2.9d `/room invite`

**What it does:** Adds more people to an existing private room, granting them channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can invite — nobody else.

- [ ] Run `/room invite people:@Carol` inside a room — confirm Carol gains access to the channel, is pinged in a message, and the confirmation reply says she was added
- [ ] Confirm the newly added person now shows up if the room is later inspected (e.g. they count toward "already in this room" on a repeat invite)
- [ ] Mention someone who's already the creator or an existing invitee — confirm a clear "isn't already in this room" error and no channel/reply changes
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and any other valid mentions are still added
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can invite people to this room" error, and nobody is added
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 2.9e `/room kick`

**What it does:** Removes someone from an existing private room, revoking their channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can kick — nobody else. The room's creator cannot be kicked (close the room instead).

- [ ] Run `/room kick user:@Carol` inside a room Carol was invited to — confirm Carol loses access to the channel, a message announces her removal, and the confirmation reply says she was removed
- [ ] Attempt to kick the room's creator — confirm "You can't remove the room's creator..." error and nothing changes
- [ ] Attempt to kick someone who was never invited to this room — confirm a clear "hasn't been individually invited" error and nothing changes
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can remove people from this room" error, and nobody is removed
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 2.9f Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message posted automatically the moment a room is created, alongside the existing plain-text welcome message — buttons for 🎲 Suggest a Game, ➕ Invite, 👢 Kick, 📌 Toggle Auto-Expire, and 🍿 Snacks. Close Room isn't on this panel — with the row already at Discord's 5-button cap, closing (the one destructive action here) is left as a deliberate typed `/room close` rather than a tap target. The Suggest a Game button is the exact same one used in event channels (same modal, same underlying flow) — it just resolves this room instead of an event when tapped here. Invite/Kick use Discord's native member-picker (a dropdown of server members) instead of typing mentions or a user option. Every button enforces the same "room creator or host/admin" permission check as its slash-command equivalent — except 🍿 Snacks, which (like `/snacks`) has no creator/host/admin restriction at all.

- [ ] Create a room — confirm the "🎮 Quick Actions" message appears, pinned, alongside the separate plain-text welcome message
- [ ] Tap "🎲 Suggest a Game" — confirm the same modal/flow as the event-channel hub, correctly suggesting into this room
- [ ] Tap "➕ Invite" as the room's creator — confirm a member-picker appears; selecting one or more people grants them channel access and adds them to the room, identical to `/room invite`
- [ ] Tap "➕ Invite" as a member with no elevated role who isn't the room's creator — confirm the same permission error `/room invite` gives
- [ ] Tap "👢 Kick" with nobody individually invited yet — confirm "Nobody has been individually invited to this room..." instead of an empty/broken picker
- [ ] Tap "👢 Kick" and select someone invited to the room — confirm they lose access, identical to `/room kick`
- [ ] Tap "👢 Kick" and select the room's creator — confirm "You can't remove the room's creator..." same as the command
- [ ] Tap "📌 Toggle Auto-Expire" on a room with a set expiration date — confirm it immediately becomes persistent (no modal), same as `/room persist enabled:true`
- [ ] Tap "📌 Toggle Auto-Expire" on a persistent room — confirm a modal asks for a new expiration date, and submitting it sets the date and turns persistence back off, same as `/room persist enabled:false date:...`
- [ ] Tap "🍿 Snacks" — confirm the same panel described in 1.11d, scoped to this room; unlike every other button here, a member with no elevated role who didn't create the room can use it too
- [ ] Confirm there is no "Close Room" button on this panel — closing a room is still available, just only via `/room close`

## 2.10 General Chat — Quick Actions Hub

### 2.10a Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message in a designated, already-populated chat channel (e.g. #general) — set via `/admin general config` (3.9q). Unlike the event/room/marketplace hubs, this one isn't tied to any single command; it's a standalone panel of the most-used member actions that don't otherwise have a home: 🔍 View a Game, 📚 Browse Library, 📋 My Games, 🎲 Random Game, and 🙋 Request a Game to Bring. All five are library-focused — there's no RSVP shortcut here; RSVP happens on the event's own announcement post. The Request button is the *exact same* `/library request` hub button used in event channels — since that flow already falls back to the soonest upcoming event when there's no specific event-channel context, it works correctly from any channel with no changes. View works the same way, delegating to `/library view` (2.4e) via a one-field modal (there's no autocomplete available in a modal, so it always goes through the same exact-match/partial-match resolution `/library view` itself uses).

**Prerequisites:** a channel configured via `/admin general config` (3.9q).

- [ ] Configure the general hub channel — confirm the "🎮 Quick Actions" message appears there, pinned
- [ ] Tap "🔍 View a Game" — confirm a modal appears asking for a game name
- [ ] Submit a name that's an exact match in the library — confirm the same embed `/library view` (2.4e) would show
- [ ] Submit a partial/misspelled name — confirm a "did you mean" select menu appears, same as `/library view`
- [ ] Submit a name with no match at all — confirm the same "wasn't found in the library" message as `/library view`
- [ ] Tap "📚 Browse Library" — confirm the same output as `/library list` (2.4a)
- [ ] Tap "📋 My Games" — confirm the same output as `/library mine` (2.4b), listing only your own (and shared-with-you) games
- [ ] Tap "🎲 Random Game" — confirm the same output as running `/library random` with no options, including the personalization fallback to your `/myroles` (2.5) preferences if set
- [ ] Tap "🙋 Request a Game to Bring" — confirm the same modal/flow as the event-channel hub (1.3h), targeting the soonest upcoming event since there's no specific event channel here

---

# Part 3 — Admin Tests (Admin role / Manage Guild permission)

Admins retain full Regular Member and Host access, so this part fully repeats Parts 1 and 2's checks (run them against an Admin-role account) before adding the Admin-only commands in 3.9.

## 3.1 `/help`

**What it does:** Displays an ephemeral embed listing all available commands, tier-filtered to the invoking user's permissions. For admins, the Admin commands follow in a second ephemeral message titled "Admin commands", because the full list is over Discord's 6000-character limit for one message.

- [ ] Run `/help` as an admin — confirm **two** ephemeral messages appear: the first with the user commands and **🎪 /host**, the second titled "Admin commands" with **🔧 /admin — Server & library configuration**, **🔧 /admin — Welcome, marketplace, Facebook & flyers**, and **🔧 /admin — Rooms, challenge & usage**. Regression check: the admin list once exceeded Discord's 1024-character field limit, and later its 6000-character per-message limit. Both made `/help` fail with no response at all for every admin.
- [ ] Confirm the "Admin commands" message lists `/admin facebook config`/`test` and `/admin flyer config`/`preview`
- [ ] Confirm `/game cancel` description says "Remove your own game suggestion"
- [ ] Confirm `/library clear` description says "Remove all your own games at once"
- [ ] Confirm the response is ephemeral
- [ ] Confirm `/admin` commands **are visible** in the Discord slash command picker, along with `/host`
- [ ] Confirm `/admin library syncall` is listed in the Admin section

## 3.2 `/event` — Event Viewing

### 3.2a `/event list`

**What it does:** Lists all upcoming (non-cancelled, non-archived) game nights with IDs, dates, times, and RSVP counts.

- [ ] With at least one active event — confirm it shows the event with its ID and details
- [ ] With no active events — confirm it shows "No upcoming game nights scheduled"
- [ ] Confirm the response is ephemeral

### 3.2b RSVP Buttons

**What it does:** Members click Going / Maybe / Can't Go on the RSVP embed to update their RSVP status. In RSVP-only mode, Going/Maybe grants access to the event channel.

**Prerequisites:** an event must already exist with its RSVP embed posted (created via `/host event create`, 2.8a) — see the global Prerequisites section above.

- [ ] Click **Going** — confirm:
  - RSVP count updates in the embed
  - Member gains access to the event channel (if RSVP-only mode)
- [ ] Click **Maybe** — confirm similar behavior to Going
- [ ] Click **Can't Go** — confirm:
  - RSVP count updates
  - Member loses access to the event channel (if RSVP-only mode)
- [ ] Toggle between statuses (Going → Maybe → Can't Go → Going) — confirm counts stay accurate
- [ ] Remove "Interested" from the Discord scheduled event directly — confirm bot marks user as Can't Go

## 3.3 `/game` — Game Suggestions

All `/game` commands should be used inside an active event channel unless otherwise noted.

### 3.3a `/game suggest`

**What it does:** Suggests a game for the event (or, from inside a private room, for that room — see below). Checks the group library first (exact match → partial match → BGG search). Every path (library match, BGG result, manual entry) ends with a required "how well do you know it?" teaching prompt before the card is posted (see 1.3a), then prompts to add tags if not already tagged.

#### From a private room
- [ ] Run `/game suggest title:Wingspan` from inside a `/room`-created private room channel (1.8a) — confirm it posts the game card directly in the room, with no event picker
- [ ] Suggest a library game whose owner is a member of the room but not attending any event — confirm it's allowed (attendance is checked against room membership, not event RSVPs)
- [ ] Suggest a library game whose owner is **not** a member of the room — confirm "None of the owners are attending" error, same wording as the event case
- [ ] Confirm Join/Leave buttons on a room-suggested game card work the same as in an event channel
- [ ] Confirm suggesting in a room does **not** create a request-pin or lineup-pin entry — "bring to a future event" tracking doesn't apply to an ad-hoc room

#### From a library game (exact match)
- [ ] Add a game to your library first (`/library add game:Wingspan`)
- [ ] RSVP Going to the event
- [ ] Run `/game suggest title:Wingspan` — confirm game card appears in the event channel with owner listed
- [ ] Confirm the suggester is automatically shown as a seated player on the game card
- [ ] Confirm the tag picker appears if the game has no tags set
- [ ] Try suggesting the same game again — confirm "already in the lineup" duplicate error

#### From a library game (partial match)
- [ ] Run `/game suggest title:Wing` (partial) — confirm a dropdown appears with library matches and a "Search BGG instead" option
- [ ] Select a match from the dropdown — confirm the game is added

#### Game owner not attending
- [ ] Attempt to suggest a game where the owner has not RSVP'd — confirm "None of the owners are attending" error

#### From BGG search
- [ ] Run `/game suggest title:Ticket to Ride` — confirm BGG results dropdown appears
- [ ] Confirm results are sorted newest publish year first
- [ ] Select a result — confirm game card is posted with BGG-sourced data
- [ ] If the BGG game has no tags — confirm tag picker appears
- [ ] Select tags, click Save — confirm tags appear on the game card and prompt to confirm bringing the game
- [ ] Click Skip on tag picker — confirm bring prompt appears
- [ ] Search a generic term with more than 24 BGG matches — confirm **← Previous** / **Page X of Y** / **Next →** buttons appear below the dropdown, with Previous disabled on page 1
- [ ] Click **Next →** — confirm the dropdown updates to the next page of results (newest-first order continues across pages) and **Previous** becomes enabled
- [ ] Navigate to the last page — confirm **Next →** is disabled
- [ ] Search a term with 24 or fewer matches — confirm no pagination buttons appear (dropdown only)

#### With expansions
- [ ] Run `/game suggest title:Wingspan with_expansions:True`
- [ ] Select the game from BGG results — confirm expansion selection dropdown appears
- [ ] Select expansions and confirm — confirm game card shows expansions
- [ ] If a game has no expansions — confirm it posts directly without the expansion step
- [ ] Run `/game suggest title:<a game in the library that has expansions> with_expansions:True` — confirm the expansion dropdown says "an owner who has them will be asked to bring it", and expansions someone in the group owns show "In the group library" beside them
- [ ] Pick an expansion that exactly one attending owner has (and at least one other attending owner has the base game only) — confirm the suggestion posts normally and the "Games to Bring" pin lists the game as "<game> *(+ <expansion>)*"
- [ ] Lock the lineup — confirm only the owner who has that expansion is DMed (not every base-game owner), the DM reads "…bring **<game>** (with <expansion>)…", and the other base-game owner gets nothing
- [ ] Have that owner tap **❌ Can't bring it** — confirm the next attending base-game owner is DMed next, and that DM includes "⚠️ you don't have the requested <expansion>"
- [ ] Pick an expansion that no attending owner has — confirm the "added to the lineup" reply ends with "⚠️ No attending owner has all of: <expansion>. An owner will still be asked to bring the base game.", and at lock one base-game owner is still DMed with the missing-expansion heads-up
- [ ] Pick two expansions owned by different attending owners (neither owns both) — confirm the no-owner-has-all warning appears, since a single owner is asked to bring them together
- [ ] Suggest with `with_expansions:True` but select no expansions — confirm behaviour is identical to a normal suggest (no warning, pin shows no "(+ …)", lock-time ask is by the usual fairness/suggester rules)
- [ ] Run `/library bring` as the owner who has the picked expansion — confirm the game shows "(with <expansion>)"; as another base-game owner, confirm it shows the "⚠️ you don't have…" note instead. Confirm bringing as either — confirm the "you're confirmed" message uses the same wording

#### Manual entry
- [ ] Select "None of these — enter details manually" from the BGG dropdown
- [ ] Fill in the modal (title, players, duration) and submit — confirm game card is posted
- [ ] Leave optional fields blank — confirm it posts without them

#### From outside an event channel
- [ ] Run `/game suggest title:Catan` from a non-event channel — confirm an event picker dropdown appears
- [ ] Select an event — confirm the suggest flow continues normally
- [ ] With multiple upcoming events, run `/game suggest` for a title that has no library match, select an event from the picker — confirm the BGG search dropdown appears next (regression: the event picker used to lose track of the typed title if it wasn't resolved as part of the same interaction, making it look like nothing happened after picking an event)
- [ ] Same as above but with a title that **is** an exact library match — confirm the game card posts directly (with the owner listed) right after picking the event, no extra step
- [ ] Restart/redeploy the bot between running `/game suggest` (before picking an event) and selecting an event from the picker — confirm the picker still resolves the original title correctly afterward (the title/expansion choice now travels with the dropdown itself rather than living in the bot process's memory)
- [ ] Select an event from the picker for a lineup that has already locked (4.7) — confirm the same "lineup is locked" message you'd get from suggesting directly in that event's channel

### 3.3b `/game list`

**What it does:** Lists all games suggested for the current event channel with player count, duration, and seats. Must be used inside an event channel.

- [ ] Run `/game list` in an event channel with games — confirm all games appear with stats and jump links
- [ ] Run `/game list` in a channel with no games — confirm "No games have been added yet"
- [ ] Run `/game list` in a non-event channel (e.g. general) — confirm helpful error: "Use `/game list` inside an event channel…"

### 3.3c `/game cancel`

**What it does:** Removes a game suggestion from the lineup. The person who suggested the game, that event's host, or an admin can remove it via this command; hosts/admins can also remove any game via `/host game cancel`. If the given title isn't an exact match, falls back to a fuzzy match against the current lineup (e.g. `catan` matches "Settlers of Catan").

- [ ] Remove your own game suggestion: `/game cancel title:Wingspan` — confirm card is deleted
- [ ] Remove your own game suggestion using a partial/fuzzy title, e.g. `/game cancel title:catan` when "Settlers of Catan" is in the lineup — confirm it's found and removed
- [ ] With two similarly-named games in the lineup (e.g. "Wingspan" and "Wingspan: Asia"), run `/game cancel title:wing` — confirm the bot asks you to be more specific instead of guessing, and neither game is removed
- [ ] As an admin, remove a game suggested by someone else via `/game cancel` (not `/host game cancel`) — confirm it succeeds instead of the suggester-only error
- [ ] Attempt to cancel a game not in the lineup (no exact or fuzzy match) — confirm "No game called X found" error

### 3.3d Game Card Buttons — Join / Leave

**What it does:** Players click Join to take a seat in a game, Leave to vacate it.

- [ ] Click **Join** on a game card — confirm name appears in the seats list and count updates
- [ ] Click **Join** again on the same game — confirm "You're already in this game" error
- [ ] Click **Leave** — confirm name is removed and count updates
- [ ] Click **Leave** without being in the game — confirm "You're not in this game" error
- [ ] Fill all seats to the max player count — confirm the Join button becomes the Waitlist button

### 3.3e Game Card Buttons — Waitlist

**What it does:** When a game is full, players join a waitlist. If the waitlist reaches the minimum player count, the request pin is updated to reflect 2 copies needed — and if that game has a `/library request` (1.4h) outstanding, the bot automatically asks one more attending owner (load-balanced, excluding anyone already asked/confirmed/declined) to bring a second copy, the same "🎲 ... ✅ Confirm bringing / ❌ Can't bring it" DM as the initial request. If the waitlist later drops back below the threshold, that extra ask is retracted — its DM is edited to say it's no longer needed and its buttons removed — rather than left outstanding. When a seated player leaves and the game is full, the first waitlisted player is automatically promoted into the freed seat and removed from the waitlist (they get a DM if their DMs are open).

- [ ] Fill a game to max players, then click **Join Waitlist** — confirm added to waitlist section
- [ ] Click **Join Waitlist** when already on waitlist — confirm "You're already on the waitlist" error
- [ ] Click **Join Waitlist** when a seat is still available — confirm "There's still an open seat" error
- [ ] Add enough players to the waitlist to reach the minimum player count, with a `/library request` (1.4h) already outstanding for that game and 2+ attending owners — confirm the request pin updates to show "X/2 copies confirmed" and a second attending owner receives a "please bring a copy" DM
- [ ] Do the same with only 1 owner attending — confirm the pin still shows the updated copy count, but no second DM is sent (no eligible second owner to ask)
- [ ] Click **Leave Waitlist** — confirm removed from waitlist
- [ ] Dropping below min players on waitlist, with a second owner's ask still outstanding (unconfirmed) — confirm the pin reverts to 1 copy needed and that owner's DM is edited to say it's no longer needed, with its buttons removed
- [ ] Dropping below min players after the second owner already confirmed — confirm the pin reverts to 1 copy needed but the existing confirmation is left alone (a harmless extra confirmed copy), not retracted
- [ ] With a full game and at least one person on the waitlist, have a seated player click **Leave** — confirm the first waitlisted person is moved into the freed seat, removed from the waitlist list, and (if their DMs are open) receives a DM saying a seat opened up
- [ ] Do the same when promoting the waitlist below the minimum player count drops it back below 2 groups — confirm the request pin reverts to 1 copy needed

### 3.3e1 Game Card Buttons — I Can Teach

No permission differences from a regular member (see 1.3e1 for the full checklist) — confirm the **🎓 I Can Teach** button behaves the same for this role.

### 3.3e2 Game Card Buttons — Bring a Guest

No permission differences from a regular member (see 1.3e2 for the full checklist) — confirm an Admin can tap **➕ Bring a Guest** and it behaves exactly the same.

### 3.3f Bring Confirm / Cancel

**What it does:** After adding a game via BGG or manual entry, the bot asks if you're bringing the game. Confirming adds it to your library.

- [ ] After suggesting a BGG game, click **Yes, I'll bring it** — confirm game is added to your library (check with `/library mine`)
- [ ] Click **No** — confirm the game is still in the lineup but not added to your library

## 3.4 `/library` — Game Library

### 3.4a `/library add`

**What it does:** Adds a game you own to the shared library. Follows a priority order: checks your own library, then the group library, then the BGG catalog. When BGG finds an exact match, shows a confirm prompt before adding so the user can verify it's the right game.

#### Basic add — already owned
- [ ] `/library add game:Wingspan` when you already own it — confirm "already in your library" duplicate message
- [ ] Case-insensitive: `/library add game:wingspan` when you own "Wingspan" — same duplicate message
- [ ] `/library add game:Wingspan` when a member who's linked you as a delegate (3.4n) owns it, and you don't — confirm `**Wingspan** is already in your library (shared from <@owner>'s library).` rather than the "adding your copy?" prompt

#### Others already own the game
- [ ] When another user owns the game (exact name match), confirm "already in the group library — adding your copy?" prompt with **Yes, add my copy** and **Cancel** buttons
- [ ] Click **Yes, add my copy** — confirm game is added
- [ ] Confirm this "adding your copy?" prompt still appears for a stranger's matching entry when there's no library link between you — linking only changes the behavior for linked delegates (see 3.4n)

#### Partial match in group library
- [ ] `/library add game:wing` when "Wingspan" is in the group library — confirm a "similar games in the group library" select menu appears
- [ ] Select a match — confirm "adding your copy?" flow
- [ ] Select "None of these — search BGG" — confirm BGG catalog search continues
- [ ] `/library add game:wing` where the only "Wingspan" entry in the group library is owned by a member who's linked you as a delegate (3.4n) — select it from the dropdown — confirm "already in your library (shared from @owner's library)" instead of the "adding your copy?" flow

#### BGG exact match (confirm prompt)
- [ ] `/library add game:Wingspan` on an empty library — confirm a "Found **Wingspan** on BGG — is that the game?" confirm prompt appears
- [ ] Click **Yes** — confirm game is added with BGG details; no "add details" modal appears
- [ ] Click **No** — confirm BGG is dismissed and the "add details" modal appears for custom entry

#### BGG multiple matches (select UI)
- [ ] `/library add game:arkham` — confirm a "which did you mean?" select menu appears
- [ ] Select a game from the dropdown — confirm the BGG confirm prompt appears
- [ ] Confirm **Yes** — confirm game is added with BGG details
- [ ] Search a very generic term with many BGG matches — confirm the dropdown is capped at Discord's 25-option select menu limit rather than erroring

#### Live BGG search fallback
- [ ] Type a game name that's new/obscure enough to miss the local BGG catalog but findable on BGG directly (e.g. a recent release) — confirm it still resolves (BGG confirm prompt or select UI) instead of falling through to the custom-game path
- [ ] Repeat the same search a second time — confirm it now resolves instantly from the local catalog (no delay from a live BGG lookup)

#### No matches anywhere — custom game
- [ ] `/library add game:My Custom Game` with nothing matching anywhere (including a live BGG search) — confirm game is added immediately and the "add details" modal appears

### 3.4b `/library remove`

**What it does:** Removes one of your games from the library. Supports fuzzy/partial name matching.

- [ ] `/library remove game:Catan` (exact match) — confirm "Removed **Catan** from your library"
- [ ] `/library remove game:cat` (partial match for "Catan") — confirm a select menu of matching games appears
- [ ] Select a game from the partial match menu — confirm it is removed
- [ ] Attempt to remove a game not in your library — confirm "not found" error

### 3.4c `/library mine`

**What it does:** Lists all base games you've added to the library, plus any linked delegates' games. Expansions imported via `/library import bgg` are excluded. Paginates with Previous/Next buttons when large (same pattern as `/library list`, 3.4d) — a member linked to several delegates' libraries can easily exceed a single embed field's capacity.

- [ ] Run `/library mine` with games added — confirm all your base games are listed
- [ ] If you have imported BGG expansions — confirm they do NOT appear in `/library mine`
- [ ] Run `/library mine` with no games — confirm "You haven't added any games" message
- [ ] With another member's library linked to you as a delegate (3.4n), run `/library mine` — confirm their games appear alongside your own, each marked `*(shared from <@ownerId>)*`
- [ ] With enough games (yours plus any linked delegates') to exceed one page:
  - [ ] Confirm **← Previous** and **Next →** buttons appear, with a blue **Go to… (X/Y)** button between them showing the current page
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown with different games
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too
  - [ ] Confirm no error occurs regardless of how large the combined list is (regression: this previously crashed once the list exceeded Discord's embed description limit)

### 3.4d `/library list`

**What it does:** Shows all base games in the library grouped by game with all owners listed. Paginates with Previous/Next buttons when large.

- [ ] Run `/library list` — confirm all library base games appear with owners
- [ ] Confirm games with complexity set show 🟢/🟡/🔴 icons before the name
- [ ] Games without complexity data should appear without an icon
- [ ] Run with an empty library — confirm "No games in the library yet"
- [ ] With a large library:
  - [ ] Confirm **← Previous** and **Next →** buttons appear
  - [ ] **← Previous** is disabled on the first page
  - [ ] Click **Next →** — confirm page 2 is shown
  - [ ] **Next →** is disabled on the last page
  - [ ] Click **Go to… (X/Y)** — confirm a small modal opens asking for a page number or game name
  - [ ] Type a page number (e.g. 12) and submit — confirm that page is shown and Previous/Next continue from it
  - [ ] Type the start of a game name (e.g. "wing") — confirm the page containing the first game whose name starts with that text is shown (a name that only appears mid-title, like "duel" for "Wonders Duel", also works when nothing starts with it)
  - [ ] Type a page number out of range (0 or past the last page) or a name that isn't on the list — confirm a private error ("Pick a page between 1 and N" / "No game matching …") and the list stays on the same page
  - [ ] Confirm the Go to… button is present (and works) on the first and last page too

### 3.4e `/library view`

**What it does:** Shows full details for a specific game. Lazily enriches from BGG on first view (tags, expansions, weight, complexity, best player count, how-to-play video, thumbnail).

- [ ] `/library view game:Root` — confirm embed shows player range, best player count, play time, complexity with role mention, tags, Resources field (how-to-play link + BGG files link), thumbnail in top-right, and Powered by BGG logo
- [ ] View a game with no BGG data — confirm enrichment runs and data appears
- [ ] View a game where you are an owner — confirm edit footer hint appears
- [ ] View a game that doesn't exist — confirm "not found" message

### 3.4f `/library edit`

**What it does:** Lets you update the details of a game you own (player count, play time, tags, expansions, and complexity). Every field in the modal is pre-filled with its current value, so deleting a field's text and saving clears that field rather than leaving the old value in place.

- [ ] `/library edit game:Wingspan` — confirm the edit modal appears, pre-filled with the game's current values
- [ ] Update player range, save — confirm updated values appear in `/library view`
- [ ] Set an expansion you own (e.g. `Prelude`), save, then re-open `/library edit` and clear the Expansions field entirely — confirm `/library view` no longer lists any expansions
- [ ] Clear the player range, play time, tags, and complexity fields (leave every field blank), save — confirm `/library view` shows none of those values set, rather than the previous ones
- [ ] Set Complexity to `Medium` — confirm 🟡 icon appears in `/library list`
- [ ] Set Complexity to `light` (lowercase) — confirm it is accepted and normalized to `Light`
- [ ] Set Complexity to an invalid value (e.g. `Extreme`) — confirm a warning is shown and the previous value is kept
- [ ] Attempt to edit a game you don't own — confirm permission error

### 3.4g `/library clear`

**What it does:** Removes all of your own games from the library via this self-only command. Use `/admin library clear` to clear another user's library.

- [ ] Run `/library clear` — confirm all your own games are removed (verify with `/library mine`)
- [ ] Run with no games in your library — confirm "You have no games in the library to remove"
- [ ] Confirm this command still only removes your own games, even as an Admin (use `/admin library clear` to target someone else)

### 3.4h `/library request`

**What it does:** Requests a specific game be brought to an event. No "please bring this" DM goes out yet — asking is deferred until the event's lineup locks (4.7), so the bot can pick fairly from each owner's *final* confirmed-brings count instead of an early, mostly-arbitrary snapshot. At lock, the request is asked of the owner the copy-select assigned it to (an explicit pick), or — when no copy-select is shown, or **Bot decides** was selected — the owner who suggested the game (if they own a copy and are attending), otherwise whichever attending owner currently has the fewest confirmed-or-pending asks for that event, with "🎲 ... ✅ Confirm bringing" and "❌ Can't bring it" buttons. Confirming behaves the same as `/library bring game:<name>`; declining cascades the same DM to the next eligible attending owner (see "Declining via the DM button" below). **Games suggested with expansions:** when a game is suggested with `with_expansions:True` and the suggester picks expansions (1.3a), those expansions are saved on the game's bring request, shown as "(+ Expansion)" next to the game in the "Games to Bring" pin, and the lock-time ask goes first to an attending owner who owns *every* picked expansion — ahead of the suggester and ahead of fairness. If none of them can (nobody attending owns them all, or they all decline), the remaining attending owners are asked for the base game instead so it isn't left unbrought; their DM says which requested expansions they don't have. If the waitlist for a suggested game grows enough to need a second copy (1.3e/2.3e/3.3e), that just updates how many owners get asked at lock — it doesn't trigger an ask itself. A request made *after* the lineup is already locked has no future lock to wait for, so it's asked immediately instead.

**Prerequisites:** an active event must exist, and the game being requested must already be in the library, owned by someone who has RSVP'd (see 1.4a/2.4a/3.4a to add a game first).

#### Basic request (no expansions in library)
- [ ] `/library request game:Catan` from a non-event channel — confirm request targets the soonest upcoming event
- [ ] `/library request game:Catan` from inside a specific event channel — confirm request targets that event
- [ ] Request the same game twice — confirm duplicate is blocked
- [ ] None of the game's owners are RSVP'd — confirm "None of the owners are attending" error
- [ ] The literal owner has NOT RSVP'd, but a member they've linked as a delegate (3.4n) has RSVP'd yes/maybe — confirm the request still succeeds instead of hitting "None of the owners are attending"
- [ ] On an event whose lineup hasn't locked yet, confirm no DM is sent to anyone, and the reply notes "An owner will be asked to bring it once the lineup locks"
- [ ] Force the lineup to lock (4.7), then confirm the assigned owner receives a DM with a "✅ Confirm bringing" button for the requested game (include any owned expansions in the DM text)
- [ ] With 2+ attending owners and no expansion copy-select shown, confirm the DM (once sent, at lock) goes to whichever owner currently has the fewest confirmed-or-pending asks for that event (or the game's suggester, if they own it), not just the first owner alphabetically/by id
- [ ] Request 4 different games that the same two attending owners each own (and neither suggested) — at lock, confirm the four "please bring" DMs are split evenly between the two owners (2 each), not all sent to one, and that no game's DM goes to both owners
- [ ] Have one owner suggest (`/game suggest`) a game that a second attending owner also owns, then request it — at lock, confirm only the suggester is asked, not the other owner
- [ ] Pick a specific owner in the copy-select for a game their co-owner suggested — confirm the copy-select owner is the one asked (an explicit "specialized copy" pick beats the suggester)
- [ ] Request a game on an event whose lineup is **already locked** — confirm the DM goes out immediately (no deferral) since there's no future lock left to wait for

#### Request with expansion copy select
- [ ] Request a game where at least one attending owner has expansions — confirm "Which copy would you like?" select appears
- [ ] Select a specific owner's copy — confirm announcement includes "— bringing: @owner" immediately, but (pre-lock) that owner doesn't receive the DM until the lineup locks
- [ ] Select **Bot decides** — confirm no owner is chosen or announced yet (no "— bringing: @owner" in the reply); once the lineup locks, confirm the bot then assigns the owner with the fewest confirmed-or-pending asks (or the suggester, if they own it) and DMs them

#### Confirming via the DM button
- [ ] Tap "✅ Confirm bringing" in the DM — confirm it behaves the same as `/library bring game:<name>` (message edits to show confirmed, ✅ appears next to the game in the event's request pin)
- [ ] Tap the DM button as an account that no longer owns the requested game — confirm "You can only confirm bringing games you own" reply, and the request is **not** marked confirmed
- [ ] Confirm the same request via `/library bring game:<name>` instead of the DM button — confirm the earlier DM is edited afterward to note "Confirmed via /library bring", with its button removed
- [ ] Tap a "please bring this" DM button for a request that's since been dropped (e.g. the game ended up with zero seated players at lock, 4.7) — confirm a graceful "no longer exists" edit rather than an error or a duplicate confirmation

### 3.4i `/library unrequest`

**What it does:** Cancels your own game requests for an event. Self-only — shows only your own requests. Hosts/admins can remove any request via `/host library unrequest`.

- [ ] Run `/library unrequest` inside an event channel — confirm only your own requests appear in the select menu
- [ ] Select a request and remove it — confirm it disappears from the request pin
- [ ] Run `/library unrequest` with no personal requests — confirm "You haven't requested any games for this event"
- [ ] Run from outside an event channel — confirm event picker appears; selecting an event shows your requests for that event only

### 3.4j `/library bring`

**What it does:** Shows which of your library games have been requested for upcoming events, or confirms you're bringing a game.

- [ ] Run `/library bring` — confirm only your games that have been requested appear
- [ ] Run `/library bring game:Root` (where Root is requested with your copy preferred) — confirm success message with expansion list
- [ ] Click Confirm — confirm ✅ appears next to the game in the event's request pin
- [ ] Run with a game that hasn't been requested — confirm "That game hasn't been requested" error
- [ ] As a member linked as a delegate (3.4n) of the owner whose copy was requested, run `/library bring` — confirm the owner's requested game appears in your view too, and `/library bring game:X` lets you see expansion availability and confirm bringing it exactly as if it were your own

### 3.4k `/library import`

#### `/library import bgg`

**What it does:** Imports all owned games and expansions from your linked BoardGameGeek collection. The "Import my library now" button shown after `/bgg link` (1.6a/2.6a/3.6a) triggers this same import. When it finishes, the reply ends with a small note that new games you add on BoardGameGeek will now be picked up automatically every N days (see 4.10) — left out if an admin has turned that off (`/admin library autosync`, 3.9e1) — and the import counts as a sync, so the automatic one waits a full interval before its first run.

- [ ] Run without a linked BGG account — confirm "You don't have a BoardGameGeek account linked" error
- [ ] Run with a linked account — confirm success message with game/expansion counts
- [ ] Run a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] After a successful import, confirm the reply ends with "New games you add on BoardGameGeek will be picked up automatically every 7 days. Run `/bgg unlink` to stop that." — and that the note is absent once an admin runs `/admin library autosync days:0`
- [ ] After importing, add a new game to your BGG collection and confirm it is NOT in the library until the next automatic sync (4.10) or a manual `/library import bgg`

#### `/library import csv`

**What it does:** Bulk-imports games from a CSV file. Available to any server member.

- [ ] Run `/library import csv` with a valid CSV — confirm games are added
- [ ] Run with malformed CSV — confirm appropriate error message
- [ ] Run with a CSV containing duplicate rows for the same game — confirm no duplicate library entries are created

### 3.4l `/library search`

**What it does:** Searches the library with filters for title, player count, tags, duration, and complexity. `title` matches any game whose name contains the typed words (case-insensitive, word-prefix, small typos tolerated — the same matching as the "did you mean" picker in `/library view`), and leaves expansions out. When exactly one game matches, the bot skips the results list and shows that game's full `/library view` card instead. If no `tag`/`tag2`/`tag3`, `complexity`, or `title` option is given, it defaults to your own `/myroles` preferences (3.5) instead of requiring you to type them every time.

- [ ] `/library search title:catan` with several matching games in the library (e.g. "Catan" and "Catan Junior") — confirm a results list of every game whose name matches, and the description reads "N games matching title **catan**"
- [ ] `/library search title:ticket ride` (words out of the full name, wrong case) — confirm it still finds "Ticket to Ride"
- [ ] `/library search title:` of a game with exactly one match — confirm no results list appears; instead the same full game card as `/library view <game>` is shown (owners, players, play time, etc.)
- [ ] `/library search title:` of a base game whose expansion is also in the library — confirm the expansion does not appear in the results, so the base game alone resolves to its view card
- [ ] `/library search title:catan tag:Family` — confirm title and tag combine (both must match)
- [ ] With `/myroles` preferences set, run `/library search title:<a game outside your preferred genres>` — confirm the game is still found and there is no "(from your /myroles)" note (preferences never narrow a title search)
- [ ] `/library search title:zzzzz` — confirm "No games found matching title **zzzzz**."
- [ ] Run any `/library search` filter combination that matches exactly one game (e.g. `players:` + `tag:` narrowing to one) — confirm that single result is also shown as the full view card
- [ ] `/library search players:4` — confirm results include games supporting 4 players, sorted by proximity to 4
- [ ] `/library search players:2,4` (multiple counts) — confirm games matching either count appear
- [ ] `/library search tag:Co-op` — confirm only Co-op tagged games appear
- [ ] `/library search tag:Co-op tag2:Party` — confirm results include games matching EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library search tag:Co-op tag2:Party tag3:Strategy` — confirm all three tags are OR'd together
- [ ] `/library search duration:60` — confirm games with play time within ±15 minutes of 60 appear
- [ ] `/library search min_duration:30` — confirm only games with play time ≥ 30 minutes appear
- [ ] `/library search max_duration:60` — confirm only games with play time ≤ 60 minutes appear
- [ ] `/library search min_duration:30 max_duration:60` — confirm only games within that exact range appear
- [ ] `/library search complexity:Light` — confirm only Light games appear
- [ ] Combine filters (e.g. `players`, `tag`, and `complexity` together) — confirm all filters apply together (AND across filter types, OR within tag1/2/3)
- [ ] Set genre/difficulty preferences via `/myroles` (3.5), then run `/library search` with no options at all — confirm it searches using those preferences instead of erroring, and the result description notes "(from your /myroles)"
- [ ] With `/myroles` preferences set, run `/library search tag:Party` (a tag different from your preference) — confirm the explicit tag wins over your preferences, with no "(from your /myroles)" note
- [ ] With no `/myroles` preferences set, run `/library search` with no options at all — confirm error: "Provide at least one valid filter: `title`, `players`, `tag`, or `duration` — or set your preferences with `/myroles` to search based on those."
- [ ] Search with valid filters but no matches — confirm "No games matched your filters"

### 3.4m `/library random`

**What it does:** Picks 3 random games from the library, optionally filtered by tags and complexity. If no `tag`/`tag2`/`tag3` or `complexity` option is given, it defaults to your own `/myroles` preferences (3.5) instead of picking from the whole library. Picks are weighted toward games that haven't been scheduled onto an event lineup recently (or ever) — never excluded, just less likely to come up again right away.

- [ ] `/library random` with no filters and no `/myroles` preferences set — confirm 3 fully random games are shown, with a footer tip to set `/myroles`
- [ ] `/library random tag:Co-op` — confirm all 3 results are Co-op tagged
- [ ] `/library random tag:Co-op tag2:Party` — confirm results match EITHER tag (OR logic across tag/tag2/tag3)
- [ ] `/library random complexity:Light` — confirm all 3 results are Light complexity
- [ ] `/library random tag:Co-op complexity:Heavy` — confirm results match the tag AND the complexity together
- [ ] Set genre/difficulty preferences via `/myroles` (3.5), then run `/library random` with no options at all — confirm the title includes "(from your /myroles)" and results are filtered to those preferences
- [ ] With `/myroles` preferences set, run `/library random complexity:Heavy` (different from your preference) — confirm the explicit complexity wins, with no "(from your /myroles)" note
- [ ] Filter for a tag/complexity combination with no matching games — confirm it falls back to 3 unfiltered random picks with a "No `<filter>` games found — here are 3 random picks instead" title
- [ ] Run multiple times — confirm different results each time
- [ ] With a mix of library games where some were scheduled onto a recent locked event's lineup and others never have been — run `/library random` many times — confirm the never-(recently-)scheduled games come up noticeably more often, though a recently-scheduled game can still occasionally appear (it's biased, not excluded)

### 3.4n `/library link` / `/library unlink`

**What it does:** `/library link user:@X` grants @X delegate access to your library — they can view your games in their own `/library mine`, and can request/bring them, but this never gives them write access (add/remove/edit/clear) and never gives you access to theirs. It's one-directional: for two people to fully share with each other, each runs `/library link` once naming the other. `/library unlink user:@X` removes the link and can be run by either party.

- [ ] `/library link user:@Bob` (run by Alice) — confirm reply: "<@Bob> can now see your games in their `/library mine`, and can request/confirm bringing them. This only shares *your* library with them — if you'd like the same access to theirs, they'll need to run `/library link user:@you`."
- [ ] As Bob, run `/library mine` (3.4c) — confirm Alice's games now appear, marked `*(shared from <@Alice>)*`
- [ ] As Alice, run `/library mine` — confirm Bob's games do NOT appear — the link is one-directional, and Alice only granted access, she didn't receive any
- [ ] Run `/library link user:@Bob` again as Alice (already linked) — confirm reply: "<@Bob> can already view and manage bringing for your library." and no duplicate link is created
- [ ] `/library link user:@yourself` (target = yourself) — confirm "You can't link your own account to itself."
- [ ] `/library link user:@SomeBot` (target = a bot account) — confirm "You can't link a bot account."
- [ ] `/library unlink user:@Bob` run by Alice (the grantor) — confirm "Library link with <@Bob> removed." and Bob's `/library mine` no longer shows Alice's games
- [ ] Re-link Alice → Bob, then run `/library unlink user:@Alice` as Bob (the delegate, not the original grantor) — confirm the link is still removed even though Bob didn't create it
- [ ] `/library unlink user:@Carol` where no link exists between you and Carol — confirm "You don't have a library link with <@Carol>."
- [ ] With Alice → Bob and Alice → Carol both linked, run `/library unlink user:@Bob` — confirm only the Alice–Bob link is removed; Carol's shared access to Alice's library is unaffected

## 3.5 `/myroles` — Game Preferences

**What it does:** A 2-step interactive flow for members to set their difficulty preference and up to 5 genre tags. Roles are updated on Save.

- [ ] Run `/myroles` — confirm Step 1 (difficulty) embed appears with difficulty buttons
- [ ] Click a difficulty button (e.g. Light) — confirm it highlights and updates the embed
- [ ] Click **Next: Pick Genres →** — confirm Step 2 (genre) embed appears
- [ ] Select up to 5 genre tags — confirm they highlight green
- [ ] Attempt to select a 6th genre — confirm buttons are disabled ("limit reached")
- [ ] Click **Save** — confirm roles are updated in the server
- [ ] Run `/myroles` again after saving — confirm existing roles are pre-selected

## 3.6 `/bgg` — BGG Account Linking

**What it does:** Lets members link their BoardGameGeek username to their Discord account on this server, with a one-click option to sync their BGG collection into the library right away.

### 3.6a `/bgg link`
- [ ] Run `/bgg link username:validuser` — confirm BGG API validates and success embed appears with "Powered by BGG" logo and an "Import my library now" button
- [ ] Click "Import my library now" — confirm it behaves like `/library import bgg` (3.4k): success message with game/expansion counts, and games appear in `/library mine`
- [ ] Click "Import my library now" a second time — confirm all entries show as "already in your library" (no duplicates)
- [ ] Run `/bgg link username:nonexistentuser` — confirm "We couldn't verify that BoardGameGeek account" message
- [ ] Run with same username already linked — confirm "already linked" message

### 3.6b `/bgg unlink`
- [ ] Run after linking — confirm account is removed
- [ ] Run with no account linked — confirm "You don't have a BGG account linked" message

### 3.6c `/bgg profile`
- [ ] Run after linking — confirm embed shows linked username, BGG profile link, and linked date
- [ ] Run with no account linked — confirm helpful error with hint to use `/bgg link`

## 3.7 `/marketplace` — Community Marketplace (member-level commands)

### 3.7a `/marketplace post sell`

**What it does:** Creates a for-sale listing, optionally enriched with BGG game details and current BGG marketplace price data.

**Prerequisites:** most cases below assume a marketplace channel is already configured via `/admin marketplace config` (3.9m) — the "no channel configured" case further down is intentionally tested without it.

- [ ] Run `/marketplace post sell item:Wingspan offers_allowed:true condition:Very Good` (renamed from `bids_allowed`) — confirm BGG price screen appears (ephemeral) with current marketplace prices and "Powered by BGG" logo
- [ ] Select a price option (use suggested, enter custom, or open to offers) — confirm forum post created with item name, price, a "Negotiable?" field showing "💬 Open to Offers", condition, and "I'm Interested" button
- [ ] Run with `offers_allowed:false` (renamed from `bids_allowed`) — confirm the listing embed's "Negotiable?" field shows "🔒 Firm Price" instead of "💬 Open to Offers", and the forum post now also shows a "⚡ Buy It Now" button alongside "I'm Interested" (see 5.1a for the full Buy It Now flow)
- [ ] Confirm the post-creation confirmation embed (shown right after posting) also has a "Negotiable?" field with the matching value ("💬 Open to Offers" / "🔒 Firm Price") — this field was previously named "Bids" with values "Allowed"/"Firm price"
- [ ] Select "List as open to offers" — confirm listing shows "Open to offers"
- [ ] Run with `notes` — confirm notes appear in the listing embed
- [ ] Confirm BGG thumbnail appears in the embed (if BGG found the item)
- [ ] Confirm "Powered by BGG" logo appears in the forum post embed
- [ ] Run when no marketplace channel is configured — confirm listing is still created, response notes no channel configured
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows combined price estimate
- [ ] Run with an item that IS an expansion (e.g. `Wingspan: European Expansion`) — confirm the expansion-select step is **skipped**; instead a prompt asks whether to include the base game, with "✅ Include `<Base Game>`" and "➡️ Just the Expansion" buttons
- [ ] Choose to include the base game — confirm the price screen title includes "+ Base Game" and combines pricing for both items; the resulting listing embed's title also shows "+ Base Game" and includes an "Includes Base Game" field
- [ ] Choose "Just the Expansion" — confirm the listing posts normally with no base-game bundling; the embed still shows a "Base game on BGG" reference link, marked "(not included)"

#### Custom / non-BGG items
- [ ] Start typing an item name that has no BGG match, then select the "📝 not on BGG / custom item" autocomplete option — confirm no BGG price screen appears and you're instead prompted to add a reference link (**Add Link** / **Skip** buttons)
- [ ] Click **Add Link**, submit a URL in the modal — confirm the listing embed shows a "Reference link" entry pointing to that URL
- [ ] Click **Skip** — confirm the listing posts with no reference link and no BGG thumbnail
- [ ] Click **Add Link** and submit a non-URL string (e.g. plain text) — confirm graceful validation rather than a broken link field
- [ ] Confirm a custom/non-BGG listing's forum/text post shows **no** "Powered by BGG" logo (there's no BGG data to attribute) — whether Add Link or Skip was chosen

#### Catalog match confirmation (regression: a search like "gloom" no longer silently attaches the wrong game, e.g. "Gloom" instead of the intended "Gloomhaven")
- [ ] Type an item name and pick a real suggestion from the autocomplete dropdown — confirm it goes straight to the next step (price screen / expansion select / include-base-game prompt) with **no** "Found a possible match" confirmation in between
- [ ] Type an item name and submit **without** picking a suggestion (e.g. type "gloom" and press Enter before the dropdown is used) where that text happens to exactly match a *different*, shorter real BGG entry — confirm a "Found a possible match" prompt appears showing the matched game's name/year (and thumbnail, if any), instead of silently attaching it
- [ ] On that prompt, tap "✅ Yes, that's it" — confirm the wizard continues normally from there (expansion select / include-base-game / price screen) using the matched game's data
- [ ] On that prompt, tap "🔍 Search again" — confirm a modal appears asking for a new item name; submit one — confirm it re-resolves and shows another confirmation prompt if it matches something (still unconfirmed, since typed text is never an explicit pick), or the no-BGG-match reference-link prompt if it matches nothing
- [ ] On that prompt, tap "📝 Not on BGG" — confirm it clears the matched game and falls through to the same reference-link prompt (Add Link / Skip) as an item with no BGG match at all
- [ ] Type text and submit **without** picking a suggestion, using a name obscure/new enough to miss the local BGG catalog but findable via a live BGG search — confirm it still shows a "Found a possible match" prompt instead of falling straight to the no-BGG-match reference-link flow
- [ ] The marketplace hub's "📦 Sell an Item" / "🔄 Propose a Trade" wizard (1.7m) always free-types the item name (a modal has no autocomplete) — already covered when repeating Part 1's checks

### 3.7b `/marketplace post trade`

**What it does:** Creates a trade listing for an item you want to trade away.

- [ ] Run `/marketplace post trade item:Catan condition:Good looking_for:Wingspan` — confirm trade listing posted to forum with "For Trade" tag, an "Offering" field showing the item name, and a "Looking For" field showing "Wingspan" (the two fields display side by side)
- [ ] Confirm the post-creation confirmation embed ("Trade listing created — Catan") also shows the "Offering" field immediately before the "Looking For" field
- [ ] Run without `looking_for` — confirm listing shows "Open to offers"
- [ ] Confirm "I'm Interested" button appears on the forum post
- [ ] Select the "📝 not on BGG / custom item" autocomplete option — confirm the same Add Link / Skip reference-link flow as `/marketplace post sell` (see 3.7a) applies here too
- [ ] Run with an item that IS an expansion — confirm the same include-base-game prompt from `/marketplace post sell` (see 3.7a) appears before the trade listing is created

### 3.7c `/marketplace price`

**What it does:** Looks up current BGG marketplace prices for an item without creating a listing.

- [ ] Run `/marketplace price item:Wingspan` — confirm ephemeral embed shows price range, median, avg, distribution histogram, and "Powered by BGG" logo
- [ ] Run with an item that has expansions — confirm expansion select step appears; selecting expansions shows per-item breakdown and combined estimate with total listing count
- [ ] Run with an item that IS an expansion — confirm the include-base-game prompt appears instead of an expansion-select step; choosing to include the base game shows a per-item price breakdown including the base game
- [ ] Run with a custom/non-BGG item (type a name not in the catalog) — confirm "not in the BGG catalog" error
- [ ] Confirm no listing is created and nothing is posted to the marketplace channel
- [ ] Pick a real autocomplete suggestion — confirm the price embed shows no "best-guess" note
- [ ] Type text and submit **without** picking a suggestion, where it happens to exactly match a different real BGG entry — confirm the price embed includes a "⚠️ Best-guess match" note naming the actual game the prices are for (unlike `post sell`/`post trade`, price check has no interactive confirmation step — it's read-only, so the note is shown instead)

### 3.7d `/marketplace conditions`

**What it does:** Shows the condition grading scale used for marketplace listings.

- [ ] Run `/marketplace conditions` — confirm ephemeral embed appears with all five grades: New, Like New, Very Good, Good, Acceptable, each with a description
- [ ] Confirm the embed is only visible to the user who ran the command

### 3.7e `/marketplace browse`

**What it does:** Shows active listings in an ephemeral text list (up to 5 at a time), followed by a legend explaining the status/type icons.

- [ ] Run with no listings — confirm "No active listings found"
- [ ] Run with active listings — confirm list shows item name, price/offer, and seller username
- [ ] Run with a listing that has open offers — confirm the list shows an inline "(N offer(s))" annotation next to the price/offer for that listing
- [ ] Run with `type:sell` — confirm only sell listings appear
- [ ] Run with `type:trade` — confirm only trade listings appear
- [ ] Run with more than 5 active listings — confirm "Showing 5 of N. Check the marketplace channel for all listings."
- [ ] Confirm the reply ends with a legend line: "🟢 Active · 🟡 Pending offer(s) · 🔴 Sold/Traded · ⚫ Closed  |  🏷️ For Sale · 🔄 For Trade" (browse itself only ever shows 🟢/🟡, since closed/sold listings aren't "active" — the legend still covers the full set members will see elsewhere, e.g. in `/marketplace my`)

### 3.7f `/marketplace my`

**What it does:** Shows your own listings with their status, offers, and IDs, followed by the same status/type legend as `/marketplace browse`. Sold/closed listings older than a week are left off the list entirely (they're done, and clutter this view once they've aged out) — active/pending listings always show regardless of age.

- [ ] Run with no listings — confirm "You don't have any listings"
- [ ] Run with listings — confirm all your listings are shown with status, price/offer, an "(N open offer(s))" annotation when offers are open, and listing ID
- [ ] Confirm the reply ends with the status/type legend (see 1.7e)
- [ ] Close or let a listing sell, then run this again right away — confirm it still appears (within the retention window)
- [ ] Take a sold/closed listing older than a week (e.g. edit its `updatedAt` in `data/marketplace.json` back by 8+ days) — confirm it no longer appears in the list
- [ ] With only old sold/closed listings (no active/pending ones), confirm the reply reads "You don't have any active listings. (Sold/closed listings older than a week aren't shown here.)" rather than the "no listings at all" message — since you do have listings, just none worth showing right now

### 3.7g "I'm Interested" button flow

**What it does:** Buyer clicks button, modal opens, an offer is submitted, seller is notified. Firm-price listings also show a "Buy It Now" button that skips the seller-review step entirely.

**Requires a second account — moved to Part 5.1a.** This flow needs a distinct buyer and seller identity (you can't make an offer on your own listing, and Discord won't let an account DM itself), so it can't be exercised by one tester alone — see Part 5.1a below.

### 3.7h Negotiation — Accept / Deny / Counter

**What it does:** Seller responds to offers with Accept, Deny, or Counter buttons sent via DM (or thread fallback if DMs are disabled).

**Requires a second account — moved to Part 5.1b.** Accept/Deny/Counter is a live exchange between a seller's DM and a buyer's DM, so it needs two people/accounts watching for prompts around the same time — see Part 5.1b below.

### 3.7i Negotiation modes

**What it does:** Controls whether offer negotiation is visible publicly in the forum thread or in a private thread.

**Requires a second account — moved to Part 5.1c.** Verifying what each mode shows means comparing what the buyer's action produces against what the seller sees, which needs both identities — see Part 5.1c below.

### 3.7j `/marketplace close` and `/marketplace reopen`

**What it does:** Seller closes a listing; either party can reopen it if the deal falls through. Admins can additionally close any user's listing.

- [ ] Run `/marketplace close <id>` as the seller — confirm listing status becomes ⚫ Closed and forum post updates
- [ ] Run `/marketplace close <id>` on **another user's** listing as an Admin — confirm it succeeds (Admins bypass the ownership check)
- [ ] Run `/marketplace reopen <id>` as the seller — confirm listing status returns to Active (or Pending if offers exist)

### 3.7k Transaction log

**What it does:** Every marketplace event is appended to `data/marketplace_log.jsonl`.

- [ ] After creating a listing, open `data/marketplace_log.jsonl` — confirm a `listing_created` entry with correct `guildId`, `listingId`, `listingName`, `actorId`, and `timestamp`
- [ ] After an offer is accepted, confirm `bid_accepted` and `listing_sold` entries appear
- [ ] After an offer is denied, confirm `bid_denied` entry appears
- [ ] Confirm no entries are missing for any action in the flow above

### 3.7l `/marketplace edit`

**What it does:** Lets the owner of a still-active/pending listing update its price (sell) / looking-for (trade) / notes without reposting from scratch. Opens a modal pre-filled with the listing's current values; type, condition, and offers-allowed aren't editable (repost if those need to change). Saving refreshes the forum/text-channel post in place, and logs a `listing_edited` entry (3.7k).

- [ ] Run `/marketplace edit id:<your active sell listing>` — confirm a modal opens with the current asking price (or blank if "open to offers") and notes pre-filled; changing the price and submitting updates the post's "Price" field
- [ ] Leave the price field blank and submit — confirm the listing reverts to "Open to offers"
- [ ] Enter a non-numeric price (e.g. "free") — confirm "Invalid price..." and nothing is saved
- [ ] Run `/marketplace edit` on a trade listing — confirm the modal shows a "Looking for" field (not a price field), pre-filled with the current value; changing it updates the post's "Looking For" field
- [ ] 👑 As an Admin, try editing another member's listing — confirm "You can only edit your own listings" — Admin does not grant an override here, unlike `/admin marketplace purge`
- [ ] Run on a sold or closed listing — confirm "Only active or pending listings can be edited" and no modal opens

## 3.8 `/host` — Host Commands

**What it does:** Provides elevated event and moderation commands, also available to Admins since Admin implies Host-level access.

### 3.8a `/host event create`

**What it does:** Creates a Discord scheduled event, a text channel, and posts an RSVP embed in the configured announcements channel. If the announcements channel is a **Forum Channel**, the event becomes a forum thread instead of a plain message, tagged "Upcoming" (see 3.9a for eager tag creation). The thread's text carries a short summary under the @everyone ping — the date/time, location, and (shortened) description — because forum cards only preview a post's text, not its embed; without it the card is a large empty box. If event flyers are on (3.9w), a generated flyer image is attached to the RSVP post, and used as the Facebook photo when the event is posted there.

- [ ] Create an event with required fields only: `/host event create title:Board Game Bash date:August 22 time:7pm` — confirm:
  - Discord scheduled event is created, named `Board Game Bash — <full date>`
  - A channel named `august-22-board-game-bash` appears under "Events" (the default event category name)
  - Channel topic and welcome message both reference "Board Game Bash"
  - Channel topic also ends with "Event ID: `<id>`" — confirm the ID matches the one shown in the RSVP embed footer, so the ID is visible from the event channel itself, not just the announcement post
  - RSVP embed is posted in the announcements channel, titled `Board Game Bash — <full date>`
- [ ] With the announcements channel set to a Forum Channel (3.9a), create an event — confirm a new forum thread is posted with the "Upcoming" tag applied
- [ ] Regression (#112): look at that thread in the forum's card/gallery view — confirm the card shows "@everyone", the 📅 date/time, and the 📍 location (plus the description, if you gave one) instead of a large empty box
- [ ] Create a forum event whose `location` is `@everyone` and whose `description` is `@here <@&some-role-id>` — confirm the only ping is the single leading @everyone (no second ping, no role/user pinged), and the text still reads naturally
- [ ] Create a forum event with a very long description — confirm the card text is cut off with "…" while the embed inside the thread still shows the full description
- [ ] Attempt to create an event without `title` — confirm Discord rejects it as a missing required option
- [ ] Create an event with all fields (end_time, location, link, description) — confirm all appear in the embed
- [ ] Confirm date formats work: `aug 22`, `August 22`, `august 22, 2026`, `Sept 2nd` (regression: the 4-letter "Sept" abbreviation previously failed to parse — only 3-letter "Sep" and the full "September" worked)
- [ ] Confirm time formats work: `7pm`, `7:00 PM`, `19:00`
- [ ] Attempt to create an event with a date/time already in the past — confirm the bot handles it gracefully (rejects with a clear error, or accepts per design) rather than silently creating a broken past event

#### Facebook mirroring (requires a connected Page — see 3.9u)
- [ ] With `post_by_default` off, create an event with `facebook:true` and all fields filled in — confirm the reply says "Also posted to Facebook", and the Page has a new post showing the 🎲 title, 📅 date, 🕖 time, 📍 location, description, 🔗 link, and "💬 RSVP and see the game lineup on our Discord: <invite>" (if an invite is configured) — and **no** member names
- [ ] In that same reply, confirm a "📅 Create a matching Facebook Event" link appears, and that it opens the pre-filled form described in 2.8k
- [ ] Create an event without `facebook` while `post_by_default` is off — confirm nothing is posted to Facebook and the reply has no Facebook line
- [ ] Set `post_by_default:true` (3.9u) and create an event without `facebook` — confirm it posts to Facebook; then create one with `facebook:false` — confirm it does not
- [ ] Create a Facebook-posted event whose description mentions a member (`@someone`) and uses `**bold**` — confirm the Facebook post shows the text without the mention or the asterisks
- [ ] Disconnect the Page (`/admin facebook config page_id:none`) and create an event with `facebook:true` — confirm the Discord event is still created normally and the reply warns "Couldn't post to Facebook: Facebook isn't connected on this server — … `/admin facebook config`"
- [ ] With the Page connected but its token env var removed or invalid, create an event with `facebook:true` — confirm the Discord event is still created, and the reply warns with the reason and suggests retrying with `/host event edit id:<id> facebook:true`

#### Event flyers (requires flyers turned on — see 3.9w)
- [ ] With flyers on, create an event — confirm the RSVP post (text channel or forum thread) has a flyer image attached showing the logo (if set), "<server name> presents", the title, weekday + date, "Located at" + location, the time range, the description, and QR codes for Discord and/or Facebook (only the ones configured in 3.9u)
- [ ] Scan both QR codes with a phone — confirm the Discord one opens the configured invite and the Facebook one opens the Page
- [ ] With flyers on, create an event with `facebook:true` — confirm the reply ends with "Also posted to Facebook with the flyer", and the Facebook post is a photo of the same flyer with the usual event text as its caption
- [ ] With flyers on, create an event with a very long title, location, and description — confirm the flyer text shrinks/ends with "…" and never overlaps the QR codes
- [ ] With flyers off, create an event — confirm no image is attached and any Facebook post is text-only (unchanged behaviour)

### 3.8b `/host event edit`

**What it does:** Updates an existing game night in place — title, date, time, end_time, location, link, and description are all editable — without cancelling and recreating it. The Discord scheduled event, event channel name/topic, and RSVP embed are all kept in sync, as is the event's Facebook post if it has one. `facebook:true` posts the event to the server's Facebook Page (or refreshes an existing post), and `facebook:false` deletes that post.

**Prerequisites:** an event must already exist (created via 3.8a) — grab its ID from the RSVP embed footer or the event channel's topic.

- [ ] Run `/host event edit id:<event-id>` with no other options — confirm "Provide at least one field to update" error
- [ ] Run `/host event edit id:<event-id> location:New Venue` — confirm the RSVP embed updates to show the new location
- [ ] Run `/host event edit id:<event-id> title:New Title` — confirm the event channel is renamed and re-topic'd, the Discord scheduled event's name updates, and the RSVP embed title updates
- [ ] With a forum announcements channel, run `/host event edit id:<event-id> location:New Venue` — confirm the thread's text (📍 line) updates along with the embed, so the forum card never shows a stale location, and that editing does not re-ping @everyone
- [ ] Run `/host event edit id:<event-id> date:<a new date>` with no `end_time` — confirm the event's overall duration is preserved (end time shifts by the same amount as the date/start time)
- [ ] Run `/host event edit id:<event-id> end_time:<a new end time>` — confirm only the end time changes
- [ ] Attempt to edit with an invalid ID — confirm "No event found" error
- [ ] Attempt to edit a cancelled event — confirm "already cancelled and cannot be edited" error
- [ ] Attempt to edit an archived event — confirm "already concluded and cannot be edited" error
- [ ] Attempt to parse an invalid date/time — confirm a clear parse error, matching `/host event create`'s error style

#### Facebook mirroring (requires a connected Page — see 3.9u)
- [ ] On an event that was posted to Facebook, run `/host event edit id:<event-id> location:New Venue` — confirm the reply says "Facebook post updated", followed by the reminder to update any Facebook Event by hand, and that the existing Facebook post's 📍 line changes in place (no second post)
- [ ] On an event that was **not** posted to Facebook, run `/host event edit id:<event-id> location:New Venue` — confirm nothing happens on Facebook and the reply has no Facebook line
- [ ] On an event that was not posted to Facebook, run `/host event edit id:<event-id> facebook:true` with no other options — confirm it's accepted (no "Provide at least one field" error), the reply ends with "Posted to Facebook", and the post appears on the Page
- [ ] Run `/host event edit id:<event-id> facebook:true` again on that same event — confirm the existing post is refreshed, not duplicated
- [ ] Run `/host event edit id:<event-id> facebook:false` — confirm the reply ends with "Removed the Facebook post", the post is gone from the Page, and a later `location:` edit no longer touches Facebook
- [ ] Run `/host event edit id:<event-id> facebook:false` on an event that was never posted — confirm "nothing to remove"
- [ ] Post an event, delete its post by hand on Facebook, then run `/host event edit id:<event-id> facebook:false` — confirm it still reports "Removed the Facebook post" rather than an error

#### Event flyers (requires flyers turned on — see 3.9w)
- [ ] On an event with a flyer, edit `location:` (or title, date, time, end_time, description) — confirm the RSVP post's flyer image is replaced with one showing the new details (no second image left behind)
- [ ] On an event with a flyer, edit only `link:` — confirm the RSVP post's flyer image is left as-is
- [ ] On an event whose Facebook post is a flyer photo, edit `location:` — confirm a **new** Facebook photo post with the updated flyer appears, the old post is deleted, and the reply says "Replaced the Facebook post with the updated flyer … likes and comments on the old post don't carry over"
- [ ] On an event whose Facebook post is a flyer photo, edit only `link:` — confirm the existing Facebook post's caption updates in place (same post, likes/comments kept)
- [ ] On an event that was posted to Facebook as text before flyers were turned on, edit `location:` — confirm the text post is edited in place, not replaced
- [ ] Cancel an event whose Facebook post is a flyer photo — confirm the photo post's caption changes to start with "❌ CANCELLED" (the image itself stays)

### 3.8c `/host event cancel`

**What it does:** Cancels a game night, deletes the Discord scheduled event, removes the RSVP embed, and cleans up the event channel. If the RSVP was a forum thread, it's tagged "Cancelled" and locked/archived instead of deleted. If the event was posted to Facebook, that post is edited to say CANCELLED rather than deleted, so people who saw it there find out.

- [ ] Cancel an event as the creator: `/host event cancel id:<event-id>` — confirm event is removed
- [ ] Cancel an event created by someone else — confirm it works (Admin can cancel any event)
- [ ] With a forum announcements channel, cancel an event — confirm the forum thread is tagged "Cancelled", gets a "this event has been cancelled" message, and is locked/archived
- [ ] Attempt to cancel with an invalid ID — confirm "No event found" error
- [ ] Attempt to cancel an already-cancelled event — confirm "already cancelled" error
- [ ] Cancel an event that was posted to Facebook (3.9u) — confirm the Facebook post is edited (not deleted) to start with "❌ CANCELLED — this event is no longer happening." and no longer includes the "RSVP … on our Discord" line
- [ ] Cancel a Facebook-posted event from Discord's own event UI (Cancel Event on the scheduled event) instead of the command — confirm the Facebook post is marked CANCELLED the same way

### 3.8d `/host event archive`

**What it does:** Manually archives channels for all past events that haven't been archived yet. If the RSVP was a forum thread, it's tagged "Concluded" and locked/archived.

- [ ] Run `/host event archive` with no past events — confirm "No past event channels to archive"
- [ ] Run with a past event — confirm channel moves to "Archive" category and a lock-date message is posted
- [ ] With a forum announcements channel, archive a past event — confirm the forum thread is tagged "Concluded", gets a "this event has concluded" message, and is locked/archived

### 3.8e `/host event privacy`

**What it does:** Opens or restricts a single event's channel, overriding the server-wide `open_channels` default (3.9a) for just that event — e.g. to open up a channel that was created RSVP-only, or lock down one that was created open, without changing the default for future events.

- [ ] With an event created RSVP-only, run `/host event privacy id:<event-id> open:true` — confirm the channel becomes visible to everyone (no longer hidden from `@everyone`)
- [ ] With an event created open, run `/host event privacy id:<event-id> open:false` — confirm the channel is hidden from `@everyone`, and that the event creator plus everyone currently RSVP'd Going/Maybe still has access
- [ ] After closing an open event via `open:false`, have a new member RSVP Going — confirm they gain channel access same as any RSVP-only event (2.2b)
- [ ] Run the same `open:true`/`open:false` value the channel is already set to — confirm a "already open to everyone"/"already RSVP-only" message and no channel changes
- [ ] Attempt on an invalid event ID — confirm "No event found" error
- [ ] Attempt on a cancelled or archived event — confirm the same "already cancelled"/"already concluded" errors as `/host event edit` (3.8b)
- [ ] 👑 Attempt as a non-host — confirm "Only hosts can change an event's channel visibility" error

### 3.8f `/host event greeters`

**What it does:** Sets, views, or removes an event's greeters — up to 2 members who rotate each event. While assigned, a greeter can only join, waitlist, or suggest Light-complexity games (unconfirmed/unknown complexity counts as not-Light and is blocked too), keeping them free to help arriving guests. If there are two greeters, they can never both be seated (or waitlisted) on the same game. Assigning a greeter who's already seated somewhere that violates these rules automatically removes them from that seat/waitlist spot (and the other greeter's seat if they're doubled up), and reports what was removed. `remove:@user` removes just that one greeter, leaving any other in place; `clear:true` removes both; no options shows who's currently set.

See 2.8f for the full checklist — this Admin-tier pass just confirms Admins retain the same access Hosts have:

- [ ] Run `/host event greeters id:<event-id> greeter1:@Alice greeter2:@Bob` as an Admin — confirm it works the same as for a Host
- [ ] As a greeter, confirm the Join/Waitlist/`/game suggest` restrictions from 2.8f still apply regardless of who assigned the greeter role

### 3.8g `/host game cancel`

**What it does:** Removes any game from the event lineup regardless of who suggested it. If the given title isn't an exact match, falls back to a fuzzy match against the current lineup (e.g. `catan` matches "Settlers of Catan").

- [ ] Remove another user's game: `/host game cancel title:Wingspan` — confirm card is deleted
- [ ] Remove a game using a partial/fuzzy title, e.g. `/host game cancel title:catan` — confirm it's found and removed
- [ ] With two similarly-named games in the lineup, run `/host game cancel` with an ambiguous partial title — confirm the bot asks you to be more specific instead of guessing
- [ ] Attempt to cancel a game not in the lineup (no exact or fuzzy match) — confirm "No game called X found" error

### 3.8h `/host library unrequest`

**What it does:** Shows all game requests for an event (not just the caller's own) and allows removing any of them.

- [ ] Run inside an event channel — confirm ALL game requests appear (not just yours)
- [ ] Remove another user's request — confirm it disappears from the request pin
- [ ] Run with no requests — confirm "No games have been requested for this event"
- [ ] Run from outside an event channel — confirm event picker appears; selecting an event shows all requests

### 3.8i `/host challenge points`

**What it does:** Adds or subtracts a set number of points from one user's board game challenge leaderboard total — `amount` positive to add, negative to subtract. Works even for a user who's never guessed correctly (their total starts at 0). A subtraction that would go below 0 is clamped at 0, with a note in the reply that it was clamped. Updates the pinned leaderboard message (4.9) immediately.

- [ ] With a user already on the leaderboard, run `/host challenge points user:<them> amount:50` — confirm a success message with their new total, and the pinned leaderboard message reflects it
- [ ] Run `/host challenge points user:<them> amount:-30` — confirm their total decreases by 30, no clamp note
- [ ] Run a subtraction larger than their current total (e.g. they have 20, subtract 50) — confirm their total shows as 0 and the reply includes a note that it was clamped
- [ ] Run for a user with no leaderboard entry yet, with a positive amount — confirm they now appear on `/challenge leaderboard` with that total
- [ ] Run with `amount:0` — confirm "Amount must be non-zero" and nothing changes

### 3.8j `/host event repost`

See 2.8j for the full checklist — this Admin-tier pass just confirms Admins retain the same access Hosts have: run `/host event repost item:All of the above` in an active event channel and confirm the lineup, games to bring, and Quick Actions messages are reposted and pinned.

### 3.8k `/host event facebook-event`

See 2.8k for the full checklist — this Admin-tier pass just confirms Admins have the same access: run `/host event facebook-event id:<id>` for an event posted to Facebook and confirm the pre-filled link appears.

## 3.9 `/admin` — Admin Commands

**What it does:** Provides server configuration commands to members with the Admin role (or Manage Guild permission). Non-admins should not see these commands in the Discord command picker.

- [ ] 👑 Confirm `/admin` commands are **not visible** in the command picker for regular members and hosts (cross-check using those accounts)
- [ ] Confirm `/admin` commands **are visible** for members with the Admin role

### 3.9a `/admin event config`

**What it does:** Sets server-wide defaults used when hosts create new events.

- [ ] Run `/admin event config` with no options — confirm it shows current defaults
- [ ] Set a default location: `/admin event config location:Library Room 1` — confirm it saves
- [ ] Set a default start time: `/admin event config time:7:00 PM` — confirm it saves
- [ ] Set an announcements channel: `/admin event config announcements:#announcements` — confirm it saves
- [ ] Set the announcements channel to a **Forum Channel** — confirm it saves and the forum channel's tag list is eagerly populated with "Upcoming", "Cancelled", and "Concluded" tags (check the forum channel's tag settings in Discord) before any event is created
- [ ] Set open channels to true/false — confirm it saves and new events respect the setting
- [ ] Set event category and archive category — confirm new events and archives use the correct category
- [ ] Set `archive_retention_days:14` — confirm it saves and the config summary shows "14 days"
- [ ] Set `archive_retention_days:3` (below the 7-day minimum) — confirm it is floored to 7 days
- [ ] Set `archive_retention_days:0` — confirm the config summary shows "Never auto-delete"
- [ ] Run `/admin event config` on a server that has never touched this setting — confirm the config summary shows "48h before event" (the default — lineup locking is on by default, not opt-in)
- [ ] Set `lock_hours_before_event:24` — confirm the config summary shows "24h before event"
- [ ] Set `lock_hours_before_event:0` — confirm the config summary shows "Disabled" (this is how to opt out, since 0 is no longer the default)
- [ ] Set `table_count:2` — confirm it saves and the config summary reflects it (see 4.7 for the scheduler behavior this feeds — note this is now a *floor*, the actual lock-time table count can be higher based on RSVPs)
- [ ] Set `max_tables:6` (e.g. a venue's physical table count) — confirm the config summary shows "(capped at 6)" next to the scheduler tables line; set to `0` — confirm the "(capped at ...)" note disappears (uncapped, the default)
- [ ] Set `light_buffer_minutes`, `medium_buffer_minutes`, `heavy_buffer_minutes` — confirm all three save independently and appear in the config summary
- [ ] Set `heavy_game_break_minutes:15` — confirm it saves and the config summary reflects it (see 4.7 for the scheduler behavior this feeds); set to `0` — confirm the config summary shows "Disabled"
- [ ] Run `/admin event config` on a server that has never touched `break_minutes` — confirm the config summary shows "Disabled" (0 is now the default — see 4.7 for why: padding comes from each game's own complexity buffer instead of a flat extra break)
- [ ] Set `break_minutes:45` — confirm the config summary shows "45m before a person's next game can start" (see 4.7); set back to `0` — confirm it shows "Disabled" again
- [ ] Set `flex_tables:1` — confirm it saves and the config summary shows "(1 reserved for Light games)" alongside the Scheduler tables line (see 4.7); set back to `0` — confirm that note disappears
- [ ] Set `max_game_repeats:1` — confirm it saves and the config summary shows "1x" (see 4.7)
- [ ] Set `post_bgstats_links:true` — confirm the config summary shows "Enabled" (see 4.7 for the behavior this feeds); set back to `false` — confirm it shows "Disabled" (the default)
- [ ] Run `/admin event config` with no options on a server that's never set a timezone — confirm the config summary shows "Timezone: UTC ⚠️ *not configured...*" with a nudge to set a real IANA timezone
- [ ] Set `timezone:America/New_York` — confirm it saves and the config summary shows "Timezone: America/New_York"
- [ ] Set an invalid value, e.g. `timezone:Not/A_Zone` — confirm a clear ephemeral error naming the bad value and suggesting the IANA format (e.g. `America/New_York`), and that the config is **not** changed
- [ ] With `timezone` set to a non-UTC zone (e.g. `America/New_York`), create an event (2.8a) with a date/time — confirm the RSVP embed's Date/Time and the native Discord scheduled event ("Interested" tab) show the **same** time to you as the viewer (regression: previously the announcement text was formatted in the host server's own local timezone rather than the configured one, so it could silently disagree with the native event depending on where the bot process happened to be running)
- [ ] Confirm the RSVP embed's Date/Time fields render as Discord's own auto-localizing timestamp (hover/click behavior, or compare against a teammate in a different timezone if available) rather than fixed text

### 3.9b `/admin library clear`

**What it does:** Clears all library entries for a specified server member. Admin-only — use for moderation or cleanup.

- [ ] Run `/admin library clear user:@SomeMember` — confirm all their games are removed
- [ ] Run for a user with no library entries — confirm appropriate message

### 3.9c `/admin library sync`

**What it does:** Force re-fetches a game's data from BoardGameGeek, overwriting cached BGG fields (thumbnail, how-to-play video, expansions, best player count).

**Prerequisites:** the library must already contain a game with a BGG ID (added via BGG search rather than manual entry — see 3.4a) for the success case.

- [ ] Run `/admin library sync game:Wingspan` — confirm updated embed shows with "✅ synced from BoardGameGeek" message
- [ ] Run with a game name that doesn't exist in the library — confirm "not found" error with partial match suggestions
- [ ] Run for a game with no BGG ID — confirm "no BGG ID — nothing to sync" error

### 3.9d `/admin library syncall`

**What it does:** Re-syncs every game in the library from BoardGameGeek in one pass (slow, rate-limited), batching up to 20 BGG IDs per request. Admin-only. `force:true` (default, or omitted) overwrites existing data on every game with a BGG ID. `force:false` only fetches and fills in games that are missing at least one BGG-sourced field (tags, expansions, best player count, complexity, how-to-play video, or thumbnail) — a non-destructive "enrich" pass that leaves already-enriched games untouched and doesn't re-query BGG for them.

**Prerequisites:** the library should contain a small mix of games with and without a BGG ID, so both the "refreshed" and "skipped" counts can be verified in one run.

- [ ] Run `/admin library syncall` (no `force` option) with a small library — confirm all games with a BGG ID are refreshed and a summary count is shown, including overwriting a game that already had different manually-set data
- [ ] Run `/admin library syncall force:False` — confirm only games missing BGG data are queried/updated, and an already fully-enriched game's existing data is left unchanged
- [ ] Run `/admin library syncall force:False` again immediately after — confirm the reply says nothing is missing BGG data and no BGG request is made
- [ ] With a large library (or otherwise a sync that runs past 15 minutes), let `syncall` finish — confirm the "Sync complete — N updated, N failed." result arrives as a **DM** from the bot (with a note that the command ran longer than Discord allows for a reply) instead of being lost, and that the logs show no "Invalid Webhook Token" error. A sync that finishes within 15 minutes still replies ephemerally in the channel as before
- [ ] Confirm games with no BGG ID are skipped and counted separately (not treated as failures)
- [ ] Run with an empty library — confirm an appropriate "nothing to sync" message
- [ ] Confirm the command does not time out or double-reply on a larger library (should defer/edit the reply while syncing)

### 3.9e `/admin library backfilltop`

**What it does:** Pre-warms `game_info.json` with full BGG data for BGG's own top-ranked games catalog (the same pool `/admin challenge config`'s weekly game selection draws from, see 4.9) — not just whatever's already in someone's personal library. This exists because the weekly challenge's BGG-outage fallback (4.9) can only substitute a cached game, and personal library entries overlap the top-ranked pool by chance (observed as low as ~1% in practice) — this targets the pool the challenge actually needs. Admin-only, slow and rate-limited like `syncall`, batching up to 20 BGG IDs per request. `count` (default 500, max 500) limits how many top-ranked games to cover. `force:false` (default) only fetches games with no cache entry yet or missing at least one BGG-sourced field; `force:true` re-fetches and overwrites every game in range regardless.

**Prerequisites:** none specific — the top-ranked pool is BGG's own global catalog, not guild- or library-specific.

- [ ] Run `/admin library backfilltop count:10` on a fresh cache — confirm it creates brand-new `game_info.json` entries (not just updates to existing ones) for top-ranked games nobody has personally added, and a summary count is shown
- [ ] Run `/admin library backfilltop count:10` again immediately after (no `force`) — confirm it reports nothing to backfill and makes no BGG request, since all 10 are now fully cached
- [ ] Run `/admin library backfilltop count:10 force:true` — confirm it re-fetches all 10 regardless of already being fully cached
- [ ] For a backfill that runs past 15 minutes (e.g. `count:500` on a fresh cache), confirm the "Backfill complete" result is delivered by DM, same as `syncall` (3.9d)
- [ ] Confirm a top-ranked game that's already in someone's library (and already fully enriched) is skipped under the default `force:false`, not double-counted or re-fetched
- [ ] Confirm the command does not time out or double-reply for a larger `count` (should defer/edit the reply while backfilling, same as `syncall`)
- [ ] After backfilling a small `count`, force `getBGGGame` to fail (or simulate a BGG outage) and let the weekly challenge's random pick land outside that backfilled set — confirm the challenge still degrades gracefully (per 4.9) rather than assuming backfilltop guarantees full coverage of every possible pick

### 3.9e1 `/admin library autosync`

**What it does:** Shows, or sets, how often members' linked BoardGameGeek collections are automatically re-synced into the library on this server (see 4.10). `days` is the number of days between syncs; **0 turns automatic re-sync off**; leaving it blank just shows the current setting. Defaults to **7 days** (on) for every server, including servers configured before this setting existed. Admin-only (Manage Server) — hidden from members. Members can still run `/library import bgg` themselves whatever this is set to.

- [ ] Run `/admin library autosync` with no options on a server that never touched it — confirm "Automatic BoardGameGeek library re-sync: every **7 days**." with a hint on how to change it, and nothing is changed
- [ ] Run `/admin library autosync days:3` — confirm the confirmation reads "every **3 days**", and a later no-option run shows 3
- [ ] Run `/admin library autosync days:1` — confirm singular wording ("every **1 day**")
- [ ] Run `/admin library autosync days:0` — confirm it says re-sync is **off**, and that no automatic sync happens afterward (4.10)
- [ ] Run `/admin library autosync days:-1` and `days:400` — confirm Discord rejects both (valid range is 0–365)
- [ ] Run `/admin library autosync` as a non-admin — confirm the command is not offered / is refused
- [ ] Set a different value on a second server the bot is in — confirm each server keeps its own interval

### 3.9e `/admin tags add`

**What it does:** Creates a new game genre or difficulty tag and its corresponding Discord role.

- [ ] `/admin tags add name:Puzzle` — confirm Discord role is created and tag is saved
- [ ] `/admin tags add name:Puzzle color:Red` — confirm role is created with the selected color (use autocomplete)
- [ ] `/admin tags add name:Hard type:Difficulty` — confirm role is created with difficulty type
- [ ] Add a tag with a duplicate name — confirm "already exists" error

### 3.9f `/admin tags remove`

**What it does:** Untracks a game tag and deletes its Discord role — but only if the bot created that role. Tags that were linked to a pre-existing role via `/admin tags sync` (not created by the bot) are untracked without deleting the underlying Discord role.

- [ ] `/admin tags remove name:Puzzle` (bot-created role) — confirm Discord role is deleted, tag is removed, and the reply says "Tag **Puzzle** removed."
- [ ] Remove a tag that was linked from a pre-existing role (see 3.9h) — confirm the Discord role is **not** deleted, the tag is untracked, and the reply explains the role was left in place
- [ ] Attempt to remove a non-existent tag — confirm "No tag named X found. Use `/admin tags list`" error

### 3.9g `/admin tags list`

**What it does:** Lists all current game genre and difficulty tags.

- [ ] Run `/admin tags list` — confirm all tags appear grouped by Difficulty and Genre
- [ ] Run with no tags set up — confirm "No game tags set up yet"

### 3.9h `/admin tags sync`

**What it does:** Ensures a Discord role exists for every built-in game tag and difficulty level. If a role with the same name (case-insensitive) already exists on the server, it is linked/reused instead of creating a duplicate; only tags with no matching role get a newly created one.

- [ ] Run `/admin tags sync` on a fresh server with no matching roles — confirm all built-in genre tags and difficulty roles (Light, Medium, Heavy) are created, and the summary reports "X roles created"
- [ ] Manually create a Discord role with the exact name of one of the built-in tags (e.g. "Party") *before* running sync — confirm sync links to that existing role instead of creating a duplicate, and the summary reports "1 existing role linked"
- [ ] Run sync again after a full sync — confirm "already synced" for all and no duplicates or re-creation
- [ ] Confirm no two Discord roles end up with the same tag name after running sync repeatedly

### 3.9i `/admin tags clear`

**What it does:** Untracks all game tags. Discord roles that the bot created are deleted; roles that were linked from a pre-existing role (via sync) are left in place and only untracked.

- [ ] Run `/admin tags clear` with only bot-created tags — confirm all tag roles are deleted from Discord and the tag list is cleared
- [ ] Run `/admin tags clear` when at least one tag was linked from a pre-existing role (see 3.9h) — confirm that role is **not** deleted from Discord, the reply reports it as "untracked but left in place", and bot-created roles are still deleted normally
- [ ] Run with no tags set up — confirm "No game tags to remove"
- [ ] Confirm the action suggests using `/admin tags sync` to recreate/relink them

### 3.9j `/admin welcome config`

**What it does:** Sets the welcome channel, the public new-member announcement channel, an optional announcement image/GIF URL, rules channel, Facebook group URL, and BGG group URL for the automatic welcome flow. The welcome channel gets the private walkthrough/introductions embed aimed at the new member; the announcement channel (if set) gets a separate, short public post — randomized flavor text in the style of Discord's own native join messages (e.g. "🌊 @NewMember just slid into **\<server\>**!") with the member's avatar, a member-count footer, a "👋 Wave to say hi!" button, and (if configured, or if a bundled default GIF asset has been shipped — see `WELCOME_ANNOUNCEMENT_DEFAULT_GIF_PATH` in `src/utils/welcomeAnnouncement.ts`) a big hello character/GIF image — visible to the whole server rather than just the new member. Clicking the wave button publicly replies "👋 @Clicker waved to @NewMember!" (or an ephemeral "can't wave to yourself" if the new member clicks their own button). All three announcement-related settings are independently optional. The command's reply also tips admins toward pairing this with Discord's own native System Messages welcome message (Server Settings → Overview) for its "just slid into the server" join messages, which is a separate, per-server Discord setting the bot doesn't control.

- [ ] Run with no options — confirm current config is displayed, including "Announcement channel", "Announcement image/GIF", and the 💡 tip about Discord's native System Messages welcome message
- [ ] Set channel: `/admin welcome config channel:#welcome`
- [ ] Set announcement channel: `/admin welcome config announcement_channel:#general`
- [ ] Set announcement image URL: `/admin welcome config announcement_image_url:https://example.com/wave.gif`
- [ ] Set rules channel: `/admin welcome config rules_channel:#rules`
- [ ] Set Facebook URL: `/admin welcome config facebook_url:https://facebook.com/groups/...`
- [ ] Set BGG URL: `/admin welcome config bgg_url:https://boardgamegeek.com/guild/...`
- [ ] Confirm all six values persist after setting them
- [ ] With no announcement channel configured, confirm a new member join produces no public announcement post (welcome channel/DM behavior unaffected)
- [ ] With an announcement image URL configured, confirm the public announcement's big image is that URL; with it unset, confirm no image appears (unless a bundled default GIF asset has been shipped)

### 3.9k `/admin welcome test`

**What it does:** Sends the welcome message to yourself as a preview.

- [ ] Run `/admin welcome test` — confirm the welcome message appears in the welcome channel, the public announcement (with its "👋 Wave to say hi!" button and, if configured, its image/GIF) appears in the announcement channel, and a DM is sent
- [ ] Click "👋 Wave to say hi!" on the announcement as a different member — confirm a public reply "👋 @Clicker waved to @You!" appears
- [ ] Click "👋 Wave to say hi!" as the previewed member themselves — confirm an ephemeral "You can't wave to yourself" reply instead
- [ ] With a BGG group URL configured (3.9j), confirm the welcome embed includes a "🎲 BoardGameGeek" field linking to it
- [ ] With no BGG group URL configured, confirm the welcome embed omits the BoardGameGeek field entirely
- [ ] With no announcement channel configured, confirm no public announcement is posted and the command still succeeds

### 3.9l `/admin welcome greet`

**What it does:** Manually sends the welcome message to a specific server member.

- [ ] `/admin welcome greet member:@SomeUser` — confirm welcome message is sent to that user's DMs, posted in the welcome channel, and the public announcement (with its wave button and, if configured, its image/GIF) is posted in the announcement channel

### 3.9m `/admin marketplace config`

**What it does:** Configures the marketplace channel — either a Forum channel or a Text channel, both supported side by side per server — and the negotiation mode.

- [ ] Run `/admin marketplace config` with no options — confirm current config is displayed (channel and mode)
- [ ] Run `/admin marketplace config channel:#marketplace-forum negotiation_mode:Public` pointing at a **Forum channel** — confirm settings saved, echoed back, and "Forum tags created/verified and Quick Actions hub posted" shown
- [ ] Try setting a voice channel (or another unsupported type) — confirm error: "must be a Forum Channel or a Text Channel"
- [ ] Run `/admin marketplace config negotiation_mode:Private` — confirm mode changes to private
- [ ] After setting a forum channel, confirm the six tags (`For Sale`, `For Trade`, `Active`, `Pending`, `Sold`, `Closed`) are visible in the channel's tag list
- [ ] After setting a forum channel, also confirm a pinned "🎮 Quick Actions" post appears (1.7m/2.7m) — created alongside the tags, not requiring a listing to be posted first
- [ ] Re-run `/admin marketplace config channel:...` pointing at the same forum channel again — confirm the existing "🎮 Quick Actions" post is refreshed in place rather than a second one being created

#### Text-channel mode (comparison checklist)

Text channels have no forum tags and no thread is created for a listing — each listing is a single plain message (embed + button) in the channel. Status/type visibility is provided by a pinned "🛒 Marketplace Listings" index message instead, grouped by For Sale / For Trade and linking to each listing message, refreshed automatically whenever a listing is created, closed, reopened, or sold. Follow-up activity that would post into a forum thread (new-offer notifications, DM-disabled fallback buttons, sold/closed announcements) is instead posted as a **reply** to the listing message.

- [ ] Run `/admin marketplace config channel:#marketplace-text` pointing at a **Text channel** — confirm it's accepted (no "must be a Forum Channel" error) and the reply shows "Quick Actions hub and listing index posted"
- [ ] Confirm a pinned "🎮 Quick Actions" **message** (not a thread) appears in the text channel, with the same Sell/Trade/Browse/My Listings buttons as the forum hub
- [ ] Confirm a pinned "🛒 Marketplace Listings" message appears, initially reading "No active listings right now"
- [ ] Post a sell listing (via `/marketplace post sell` or the hub's "📦 Sell an Item" button) — confirm it posts as a single plain message in the text channel (embed + "I'm Interested"/"Buy It Now" button, no thread created), and the pinned listing index updates to include it under "🏷️ For Sale" with a working link
- [ ] Post a trade listing — confirm it appears under "🔄 For Trade" in the pinned index
- [ ] With negotiation mode set to Public, submit an offer on a text-mode listing — confirm the "new offer" notification appears as a **reply** to the listing message (not a new top-level message, no thread), and the seller still gets DM action buttons
- [ ] Temporarily disable DMs from server members, submit an offer on a text-mode listing — confirm the DM-fallback response buttons are posted as a reply to the listing message
- [ ] Close, then reopen, a text-mode listing — confirm the button is removed/restored on the listing message on each transition (no lock/archive, since there's no thread), and the pinned index drops/re-adds the listing accordingly
- [ ] Sell a text-mode listing via Buy It Now or Accept Offer — confirm the pinned index removes it, the listing message's button is removed, and a "sold" reply is posted to the listing message
- [ ] Reconfigure the marketplace channel from Text back to Forum (or vice versa) — confirm the previously-configured mode's pinned messages/posts are left untouched (not deleted) and the newly configured mode's hub/tags or hub/index are set up fresh

### 3.9n `/admin marketplace purge`

**What it does:** Admin bulk-deletes listings by status, with an optional user filter. Any thread or message backing a purged listing is deleted too (forum post thread, or the plain listing message in text-channel mode), so purged listings don't linger as posts in the marketplace channel; in text-channel mode the pinned listing index is also refreshed to drop purged listings.

- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"
- [ ] Run as admin with no options — confirm sold + closed listings deleted, active/pending remain; reply shows `(filter: sold_closed)`
- [ ] Run with `user:@member` and no status — confirm ALL of that member's listings are purged (default becomes `all` when user is specified); reply shows `(filter: all)`
- [ ] Run with `status:Active` — confirm only active listings are removed, pending/sold/closed remain
- [ ] Run with `status:Active + Pending` — confirm active and pending listings are removed
- [ ] Run with `status:All` — confirm every listing is removed
- [ ] Confirm purge count and filter label are reported accurately in the reply
- [ ] For a purged listing that has a forum post, confirm its forum thread is deleted from the marketplace channel (not just archived/left behind)
- [ ] For a purged listing with no forum thread (e.g. never posted), confirm the purge still completes cleanly with no error
- [ ] In text-channel mode, purge an active listing — confirm its listing message is deleted and it disappears from the pinned listing index
- [ ] After an admin purge, open `data/marketplace_log.jsonl` — confirm an `admin_purge` entry with count in `details`

### 3.9o `/admin room config`

**What it does:** Sets the Discord category name used for `/room` private channels (default "Private Rooms").

- [ ] Run `/admin room config` with no options — confirm it shows the current category name
- [ ] Run `/admin room config category:Secret Rooms` — confirm it saves and the reply reflects the new name
- [ ] Create a room after changing the category — confirm it's placed under the newly configured category, creating it if it doesn't already exist

### 3.9p `/admin usage`

**What it does:** Shows, per this server, which slash commands (and subcommands) have been called and how many times, plus a count of how often each optional parameter was supplied — never the parameter values themselves. Tracking starts from whenever this feature was deployed; nothing is backfilled. Usage is saved in the background after the command starts, so a slow or failing save never delays or blocks the command itself.

- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"
- [ ] On a server with no prior command activity since this feature was deployed, run `/admin usage` — confirm "No command usage recorded yet."
- [ ] Run a few different commands and subcommands (e.g. `/help`, `/library add`, `/admin event config location:...`), then run `/admin usage` — confirm each shows up as its full path (e.g. `/library add`, `/admin event config`) with an accurate call count, sorted most-used first
- [ ] For a command run with an optional parameter (e.g. `/admin event config location:...`), confirm the reply shows that parameter name and count (e.g. `location: 1`) — and confirm the actual value typed (e.g. the location text) never appears anywhere in the reply
- [ ] Run the same command again without that optional parameter — confirm the total call count increases but the parameter's count does not
- [ ] Confirm this is per-server: running commands on a different server the bot is in does not affect this server's counts
- [ ] Run the same command three times in quick succession, then `/admin usage` — confirm all three are counted (background saves run one at a time, so none overwrite another)
- [ ] Regression (2026-12-14 "The application did not respond"): after a deploy, run several different commands (e.g. `/help`, `/admin challenge config`, `/library mine`) — confirm each responds right away. In Railway logs, confirm each `[interaction]` line is followed by normal activity, not silence; if the storage bucket is ever slow or unreachable, the logs should show a `[CommandUsage] Failed to record usage:` line with a `TimeoutError` while the command itself still answers

### 3.9q `/admin general config`

**What it does:** Sets the text channel where the general chat "🎮 Quick Actions" hub (1.9a/2.10a) is posted and pinned. Distinct from `/admin welcome config` (3.9j) — that's for the one-time new-member greeting; this is meant for an ongoing, already-populated channel like #general.

- [ ] Run `/admin general config` with no options — confirm it shows the current channel (or "*not set*")
- [ ] Run `/admin general config channel:#general` — confirm the "🎮 Quick Actions" message is posted and pinned there, and the reply confirms it
- [ ] Try setting a voice channel or other non-text channel — confirm "must be a regular text channel" error, and nothing is saved
- [ ] Run `/admin general config channel:#general` again pointing at the same channel — confirm the existing hub message is refreshed in place rather than a second one being posted
- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"

### 3.9r `/admin bgstats`

**What it does:** Shows, for this server's most recently locked event, which scheduled games' BG Stats links/QR codes have actually been opened at least once, and which haven't — plus a summary count. This is the closest available signal to "did anyone use this," since BG Stats gives the bot no callback once someone opens the link.

- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"
- [ ] On a server with no locked events, run `/admin bgstats` — confirm "No locked events yet"
- [ ] Lock an event whose lineup ended up with zero scheduled games — confirm "locked with no scheduled games"
- [ ] Lock an event with 2+ scheduled games, open one game's link/QR, leave the rest untouched, then run `/admin bgstats` — confirm the opened game shows its open count and a relative "last opened" time, the others show "not opened yet", and the summary line reads "N of M scheduled games opened at least once"
- [ ] Run `/game bgstats` again for the same game to regenerate its link, then open the new link — confirm `/admin bgstats` shows the combined open count across both links for that game, not a reset count
- [ ] With multiple locked events in this server's history, confirm `/admin bgstats` always reflects only the most recently locked one
- [ ] Confirm a walk-up (1-seated) game appears in the list alongside table-scheduled games — it never gets a real table slot (4.7), but a BG Stats link is still posted for it, so it's still eligible for open-tracking here
- [ ] Confirm this is per-server: a locked event in a different server the bot is in doesn't appear here

### 3.9s `/admin challenge config`

**What it does:** Sets the text channel where the "Guess the Board Game" challenge posts hints/reveals and reads guesses, turns the feature on or off (default: off), sets how often a new cycle starts (`frequency`: daily/weekly/bi-weekly, default weekly), sets the day-of-week + local hour (interpreted using the server's `timezone`, `/admin event config` 3.9a) each of the 3 hints and the reveal post at, and sets whether starting a new cycle first deletes the previous cycle's hint + reveal posts (`cleanup_old_posts`, default off). Each `*_hour` option accepts either 12-hour ("8am", "8pm") or 24-hour ("20") input. Defaults reproduce the original fixed weekly schedule: hint 1 Monday 8am, hint 2 Wednesday 8am, hint 3 Friday 8am, reveal Saturday 6pm. Options: `channel`, `enabled`, `frequency`, `start_date`, `cleanup_old_posts`, `clue1_day`/`clue1_hour`, `clue2_day`/`clue2_hour`, `clue3_day`/`clue3_hour`, `reveal_day`/`reveal_hour`. If `enabled:true` is set with no channel given and none already configured, the bot auto-creates a **#board-game-challenge** text channel (reusing one by that name if it already exists) and posts a short welcome message there explaining the feature, instead of blocking with an error.

**Frequency:**
- **Weekly** (default): one cycle per week, starting Monday — the `*_day` options set which weekday each stage falls on, exactly as before this setting existed.
- **Daily**: all 3 hints + the reveal happen within a single day — the `*_day` options are ignored entirely (there's no "day of week" within a 1-day cycle); only the `*_hour` options matter, and they should be spread across the day (e.g. 8am/12pm/4pm/8pm) rather than all the same hour.
- **Bi-weekly**: reuses the same weekday-based schedule as weekly, but only starts a new cycle every *other* week — the week in between is idle. Which weeks are "on" is anchored to `start_date` (any date in the desired starting week — it's normalized to that week's Monday); if `start_date` isn't given the first time bi-weekly is turned on, it defaults to the current week.

- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"
- [ ] Run with no options — confirm it shows the current channel ("*not set*" if none), enabled state, **Frequency: Weekly**, "Cleanup old posts on new cycle: **No**", and all 4 schedule lines (hint 1/2/3 + reveal, each as "Weekday Hour[am/pm]") — confirm nothing is auto-created just from viewing config
- [ ] Run with `cleanup_old_posts:true` — confirm the reply shows "Cleanup old posts on new cycle: **Yes**" and no other setting changes
- [ ] With the Facebook challenge also on, confirm that line adds "(on Facebook, hint posts only — reveal posts are kept)"
- [ ] With no Facebook Page connected, run with `facebook:true` — confirm the reply shows "Facebook challenge (separate game, same schedule): **Yes**" plus a "⚠️ The Facebook challenge can't run yet" warning naming what's missing (`/admin facebook config`, or the `FACEBOOK_PAGE_TOKEN_<pageId>` env var)
- [ ] With the Page and token set up (3.9u), run with `facebook:true` — confirm no warning appears; then run `facebook:false` and confirm it shows **No** (see 4.11 for the challenge itself)
- [ ] Run with a non-text channel (e.g. a voice or forum channel) as `channel` — confirm "The challenge channel must be a **Text Channel**" and nothing is saved
- [ ] Run with a valid text channel and `enabled:true` — confirm both save, and the reply reflects the new channel/state
- [ ] Run with only `channel` set (no `enabled` option) — confirm the channel saves and the reply still shows "Enabled: No", since the feature needs both a channel and `enabled:true` before it posts
- [ ] With no channel ever set, run with only `enabled:true` (no `channel` option) — confirm a **#board-game-challenge** channel is created, a welcome message posts in it, and the reply shows "📌 Created #board-game-challenge since no channel was configured" plus the new channel in "Channel:"
- [ ] Repeat the above in a server that already has a **#board-game-challenge** text channel (not yet configured) — confirm that existing channel is reused instead of a second one being created
- [ ] Run with e.g. `clue1_day:tuesday clue1_hour:9` (24-hour form) — confirm the reply's "Hint 1" line now reads "Tuesday 9am", and only that line changes (hint 2/3/reveal keep their prior values)
- [ ] Run with `clue1_hour:9pm` (12-hour form) — confirm the "Hint 1" line reads "Tuesday 9pm"
- [ ] Run with an unparseable hour (e.g. `clue1_hour:noon`) — confirm a clear "Could not parse..." error and nothing is saved
- [ ] Set all 4 schedule pairs to distinct day/hour combinations in one call, mixing 12-hour and 24-hour input — confirm all 4 save and the reply reflects each independently
- [ ] Run `/challenge status` afterward (with both channel and enabled set) — confirm it now reflects the newly configured channel and schedule instead of "isn't set up"

**Frequency-specific:**
- [ ] Run with `frequency:daily` — confirm the reply shows "Frequency: **Daily**" and the schedule lines show just the hour (e.g. "Hint 1: **8am** (daily)") with no weekday name; the welcome message posted when auto-creating a channel (or the next time one is created) reflects "Each day..." instead of "Each week..."
- [ ] Run with `frequency:weekly` after having set daily/bi-weekly — confirm it reverts to showing weekday names on the schedule lines
- [ ] Run with `frequency:biweekly` and no `start_date` — confirm the reply shows "Frequency: **Bi-weekly**" and an "On weeks: starting `<this week's Monday>`, then every other week" line
- [ ] Run with `frequency:biweekly start_date:"August 22"` (any day of the desired starting week, not necessarily a Monday) — confirm the anchor shown is normalized to that week's Monday
- [ ] Run with an unparseable `start_date` (e.g. "whenever") — confirm a clear "Could not parse..." error and nothing is saved
- [ ] Having already set a bi-weekly anchor, run `/admin challenge config` again changing only an unrelated setting (e.g. a schedule hour) — confirm the existing anchor is left untouched, not silently reset

### 3.9t `/admin challenge reset-scores`

**What it does:** Zeroes the board game challenge leaderboard for every user on the server — the same totals shown by `/challenge leaderboard` and the pinned leaderboard message. Requires `confirm:true`; without it, nothing is changed. Irreversible. Does not touch past challenges' own record of who guessed correctly each week (still shown on old reveal posts) — only the running point totals.

- [ ] 👑 Run as non-admin — confirm "requires Manage Server permission"
- [ ] Run with `confirm:false` (or omitted) — confirm "cancelled" and the leaderboard is unchanged
- [ ] With at least one user on the leaderboard, run with `confirm:true` — confirm a success message, `/challenge leaderboard` now shows "No points on the board yet", and the pinned leaderboard message (4.9) updates to reflect the reset
- [ ] Get a fresh correct guess after resetting — confirm scoring still works normally and the new total starts from 0, not the pre-reset value

### 3.9u `/admin facebook config`

**What it does:** Connects the server to a Facebook Page that events can be mirrored to (as ordinary Page posts — Facebook doesn't allow bots to create real Facebook Events), sets whether new events post there by default, and sets the Discord invite link added to those posts. The Page access token is never typed into Discord: it's read from a `FACEBOOK_PAGE_TOKEN_<pageId>` env var on the bot's host (Railway). Each server's settings are independent.

**Prerequisites:** a Facebook Page you're an admin of, and a Meta developer app with a Page access token that has the `pages_manage_posts` permission. Add it on Railway as `FACEBOOK_PAGE_TOKEN_<pageId>` for the environment you're testing.

- [ ] Run with no options on a fresh server — confirm it shows Page "*not connected*", "Post new events by default: No", and the invite as "*not set*"
- [ ] Run `page_id:<your numeric Page ID>` **before** setting the env var — confirm it saves and shows "⚠️ no access token yet" with the exact env var name to set
- [ ] Set that env var on Railway, wait for the redeploy, and run with no options — confirm "✅ access token found", and that the token's value is never shown
- [ ] Run `page_id:RulebookRebels` (a vanity name, not the numeric ID) — confirm it's rejected with a hint to find the ID under About → Page transparency, and nothing is saved
- [ ] Run `page_id:<id> discord_invite:discord.gg/abc123` (no `https://`) — confirm the invite is rejected **and** the Page ID in the same command isn't saved either
- [ ] Run `discord_invite:https://discord.gg/<code>` and `post_by_default:true` — confirm the reply says "Facebook posting updated" and shows both values
- [ ] Run `discord_invite:none` — confirm the invite is cleared and new Facebook posts no longer include the "RSVP … on our Discord" line
- [ ] Run `page_id:none` — confirm the Page shows "*not connected*" again, and `/host event create … facebook:true` now warns that Facebook isn't connected
- [ ] In a second server, run with no options — confirm it shows its own (unconnected) settings, unaffected by the first server's

### 3.9v `/admin facebook test`

**What it does:** Read-only check that the bot can reach the configured Facebook Page with its token, reporting the Page's name. Posts nothing. It can't confirm the token has `pages_manage_posts`, so the first real event post is the final check of posting.

- [ ] With no Page connected — confirm "Facebook isn't connected yet"
- [ ] With a Page set but no token env var — confirm the reply names the missing `FACEBOOK_PAGE_TOKEN_<pageId>` env var
- [ ] With a valid token — confirm "✅ Connected to the Facebook Page **<Page name>**" and that nothing new appears on the Page
- [ ] With an invalid or expired token — confirm "❌ Couldn't reach the Facebook Page: the Facebook Page access token is invalid or expired …"

### 3.9w `/admin flyer config`

**What it does:** Turns auto-generated event flyers on or off, and sets the flyer's logo, presenter name (the "<name> presents" line, which defaults to the server name), and colours. With flyers on, every new event gets a flyer image built from its details — attached to the Discord RSVP post, and used as the photo when the event is posted to Facebook (3.9u). Flyers aren't stored; they're re-rendered whenever the event's printed details change. Each server's logo and colours are its own; a server with no logo gets a flyer without one.

- [ ] Run with no options on a fresh server — confirm "Generate flyers for new events: No", logo "*none — flyers show no logo*", each colour shown with "*(default)*", and the QR code status line
- [ ] Run `enabled:true` — confirm it saves and shows "Event flyers updated"
- [ ] Run `logo:<a transparent PNG>` — confirm "Logo: uploaded", then `/admin flyer preview` shows it at the top of the flyer
- [ ] Run `logo:<a .gif or .webp>` — confirm "The logo must be a PNG or JPEG image" and the previous logo is kept
- [ ] Run `logo:<an image over 4 MB>` — confirm "over 4 MB" and nothing changes
- [ ] Run `logo:<image> remove_logo:true` together — confirm "not both" and nothing changes
- [ ] Run `remove_logo:true` — confirm "Logo: *none*" and the preview no longer shows a logo
- [ ] Run with no options — confirm "Presenter line" shows "<server name> presents" marked as the server name
- [ ] Run `presenter_name:Rulebook Rebels` — confirm "Presenter line: "Rulebook Rebels presents"" and `/admin flyer preview` shows it instead of the server name
- [ ] Run `presenter_name:` with 33+ characters — confirm the "1–32 characters" error and nothing is saved
- [ ] Run `presenter_name:default` — confirm the flyer goes back to the server name
- [ ] Run `background_color:#2b2d42 accent_color:#ffd166 text_color:#ffffff` — confirm the preview uses those colours
- [ ] Run `background_color:teal` — confirm the "isn't a colour" error and nothing is saved (including any other options in the same command)
- [ ] Run `background_color:default` — confirm the background goes back to the default and shows "*(default)*"
- [ ] In a second server, run with no options — confirm its flyer settings (and logo) are independent of the first server's

### 3.9x `/admin flyer preview`

**What it does:** Shows an ephemeral preview of the flyer using the current settings and the server's next upcoming event (or a sample event if there isn't one). Works even while flyers are switched off. Posts nothing to Discord channels or Facebook.

- [ ] With no upcoming events — confirm a flyer image appears with "Preview using a sample event"
- [ ] With an upcoming event — confirm the preview shows that event's details and the reply names it
- [ ] With flyers off — confirm the reply notes flyers are currently **off** and how to turn them on
- [ ] With neither a Discord invite nor a Facebook Page configured (3.9u) — confirm the flyer has no QR code row at all; with just one configured, confirm only that QR code appears

## 3.10 `/room` — Private Rooms

### 3.10a `/room create`

**What it does:** Creates a new private text channel visible only to whoever you mention, plus hosts and admins — hidden from everyone else. Posts a message pinging each invited person, and creates the channel under a separate category (default "Private Rooms", configurable via `/admin room config`, 3.9o) so it's never mixed in with event/archive channels. Requires a `date` (when the room auto-closes — see 4.8), unless `persist:true` is set, which creates a room with no expiration at all — see 3.10c to toggle this later. A persistent room's channel name and topic are prefixed with 📌 so hosts/admins can spot it in the channel list without opening it.

**Prerequisites:** none — any server member can run this, not just hosts/admins.

- [ ] Run `/room create people:@Alice @Bob date:August 22` — confirm a new channel is created under the "Private Rooms" category, and the ping message + confirmation both state it expires August 22
- [ ] Run `/room create people:@Alice persist:true` with no `date` — confirm the room is created with no expiration, the channel name and topic are prefixed with 📌, and the ping message + confirmation both say it persists until closed
- [ ] Confirm a normal (non-persistent) room's channel name and topic are **not** prefixed with 📌
- [ ] Attempt to create a room with neither `date` nor `persist:true` — confirm a clear "Provide a `date`..." error and no channel is created
- [ ] Run with an unparseable `date` (e.g. "whenever") — confirm a clear parse error and no channel is created
- [ ] Run with a `date` already in the past — confirm "That date has already passed" error and no channel is created
- [ ] Confirm the channel is hidden from `@everyone` — a member who wasn't mentioned and has no Host/Admin role cannot see it
- [ ] Confirm you (the creator), the mentioned people, and any Host/Admin role member can all see the channel
- [ ] Confirm a message posts in the new channel `@`mentioning each invited person
- [ ] Run with a `name` option — confirm the channel is named accordingly
- [ ] Run without a `name` option — confirm a reasonable auto-generated name is used instead
- [ ] Run with `people` containing no valid `@`mentions (e.g. plain text) — confirm a clear error and no channel is created
- [ ] Mention yourself along with others — confirm you aren't invited twice/duplicated
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and the room is still created for the remaining valid people
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error and no channel is created
- [ ] Create a second room in the same server — confirm it reuses the existing "Private Rooms" category rather than creating a duplicate

### 3.10b `/room close`

**What it does:** Deletes a private room. Must be run inside the room's own channel. The room's creator or any host/admin can close it — nobody else.

- [ ] Run inside a room you created — confirm the channel is deleted
- [ ] Run inside a room someone else created, as a Host or Admin — confirm it works
- [ ] Run inside a room someone else created, as a regular member with no elevated role — confirm "Only the room's creator or a host/admin can close this room" error, and the channel is **not** deleted
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 3.10c `/room persist`

**What it does:** Turns a private room's auto-expiration on (`enabled:true`) or off (`enabled:false`, requires a new `date`). Must be run inside the room's own channel. The room's creator or any host/admin can toggle it — nobody else. See 4.8 for how auto-expiration works. The channel's 📌 name/topic prefix updates immediately to match.

- [ ] Run `/room persist enabled:true` inside a room that has a `date` — confirm the reply says the room will no longer auto-expire, the channel name and topic gain the 📌 prefix, and it survives past its original expiration date
- [ ] Run `/room persist enabled:false` inside a persistent room, with a `date` — confirm the reply confirms the new expiration, the channel name and topic lose the 📌 prefix, and the room auto-closes on that date (4.8)
- [ ] Run `/room persist enabled:false` inside a persistent room, with **no** `date` — confirm a clear "Provide a `date`..." error and the room remains persistent
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can change this room's expiration" error, and nothing changes
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 3.10d `/room invite`

**What it does:** Adds more people to an existing private room, granting them channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can invite — nobody else.

- [ ] Run `/room invite people:@Carol` inside a room — confirm Carol gains access to the channel, is pinged in a message, and the confirmation reply says she was added
- [ ] Confirm the newly added person now shows up if the room is later inspected (e.g. they count toward "already in this room" on a repeat invite)
- [ ] Mention someone who's already the creator or an existing invitee — confirm a clear "isn't already in this room" error and no channel/reply changes
- [ ] Mention someone who has since left the server — confirm they're skipped with a note in the reply, and any other valid mentions are still added
- [ ] Mention only people who've all left the server — confirm a clear "couldn't find any" error
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can invite people to this room" error, and nobody is added
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 3.10e `/room kick`

**What it does:** Removes someone from an existing private room, revoking their channel access and updating the stored room record. Must be run inside the room's own channel. The room's creator or any host/admin can kick — nobody else. The room's creator cannot be kicked (close the room instead).

- [ ] Run `/room kick user:@Carol` inside a room Carol was invited to — confirm Carol loses access to the channel, a message announces her removal, and the confirmation reply says she was removed
- [ ] Attempt to kick the room's creator — confirm "You can't remove the room's creator..." error and nothing changes
- [ ] Attempt to kick someone who was never invited to this room — confirm a clear "hasn't been individually invited" error and nothing changes
- [ ] Run as a Host or Admin on a room you didn't create — confirm it works
- [ ] Run as a regular member with no elevated role on a room you didn't create — confirm "Only the room's creator or a host/admin can remove people from this room" error, and nobody is removed
- [ ] Run outside of any private room channel — confirm "This command must be run inside a private room channel..." error

### 3.10f Quick Actions Hub (button panel)

**What it does:** A pinned "🎮 Quick Actions" message posted automatically the moment a room is created, alongside the existing plain-text welcome message — buttons for 🎲 Suggest a Game, ➕ Invite, 👢 Kick, 📌 Toggle Auto-Expire, and 🍿 Snacks. Close Room isn't on this panel — with the row already at Discord's 5-button cap, closing (the one destructive action here) is left as a deliberate typed `/room close` rather than a tap target. The Suggest a Game button is the exact same one used in event channels (same modal, same underlying flow) — it just resolves this room instead of an event when tapped here. Invite/Kick use Discord's native member-picker (a dropdown of server members) instead of typing mentions or a user option. Every button enforces the same "room creator or host/admin" permission check as its slash-command equivalent — except 🍿 Snacks, which (like `/snacks`) has no creator/host/admin restriction at all.

- [ ] Create a room — confirm the "🎮 Quick Actions" message appears, pinned, alongside the separate plain-text welcome message
- [ ] Tap "🎲 Suggest a Game" — confirm the same modal/flow as the event-channel hub, correctly suggesting into this room
- [ ] Tap "➕ Invite" as an Admin on a room you didn't create — confirm a member-picker appears; selecting one or more people grants them channel access and adds them to the room, identical to `/room invite`
- [ ] Tap "👢 Kick" and select someone invited to the room — confirm they lose access, identical to `/room kick`
- [ ] Tap "👢 Kick" and select the room's creator — confirm "You can't remove the room's creator..." same as the command
- [ ] Tap "📌 Toggle Auto-Expire" on a room with a set expiration date — confirm it immediately becomes persistent (no modal), same as `/room persist enabled:true`
- [ ] Tap "📌 Toggle Auto-Expire" on a persistent room — confirm a modal asks for a new expiration date, and submitting it sets the date and turns persistence back off, same as `/room persist enabled:false date:...`
- [ ] Tap "🍿 Snacks" — confirm the same panel described in 1.11d, scoped to this room
- [ ] Confirm there is no "Close Room" button on this panel — closing a room is still available, just only via `/room close`

---

# Part 4 — System & Automated Behavior

These features are triggered by Discord events and scheduled timers rather than a slash command's permission check. Exercising them typically requires server ownership or Admin-level Discord permissions (adding/removing the bot, editing scheduled events), even though they aren't part of the tiered command model above.

## 4.1 Automatic Archiving (Event Completion)

**What it does:** When a Discord scheduled event is marked as "Completed" by the server, the bot automatically archives the associated channel. If the RSVP was a forum thread, it's tagged "Concluded" and locked/archived.

- [ ] Mark a test event as completed in Discord — confirm:
  - Event channel moves to Archive category
  - Lock-date message is posted in the channel
  - Channel remains writable for 7 days
- [ ] With a forum announcements channel, let an event auto-archive — confirm the forum thread is tagged "Concluded" and locked/archived

## 4.2 Delayed Channel Lock

**What it does:** 7 days after archiving, the bot locks the channel by setting `SendMessages: false` (and `AddReactions: false`, when the bot has the Add Reactions permission) for everyone. The lock never changes who can *see* the channel — a private (RSVP-only) event channel stays hidden from non-attendees, an open one stays visible.

**Prerequisites:** run 4.1 first so there's an archived event channel to lock.

- [ ] Check `gamenights.json` for a record with `archived: true` and a `lockAt` date — confirm `locked` is not yet set
- [ ] After the `lockAt` date passes (or manually set `lockAt` to a past date and restart the bot) — confirm:
  - Bot sets `SendMessages: false` on the channel
  - Message posted: "This channel is now read-only"
  - Members can no longer post in the channel
  - `locked: true` is saved to `gamenights.json`
- [ ] Restart the bot with a past-due `lockAt` record — confirm the lock is applied on startup without waiting for the hourly check
- [ ] Regression (#118): with the bot authorized via the current invite link (includes Add Reactions), lock an archived channel — confirm `@everyone` shows Send Messages ✗ and Add Reactions ✗, no `Missing Permissions` in the logs, and `locked: true` is saved
- [ ] Regression (#118): with a bot that has NOT yet been re-authorized (no Add Reactions), lock an archived channel — confirm it still locks (Send Messages ✗, "now read-only" posted, `locked: true`), and the logs show a warning that it locked without blocking reactions because the bot lacks Add Reactions
- [ ] Lock an archived **private** (RSVP-only) event channel — confirm a non-attendee still cannot see it afterward, and attendees can see it but can no longer post. Regression: the lock used to replace `@everyone`'s permissions, dropping the View Channel ✗ and exposing the channel — confirm `@everyone` now shows View Channel ✗ **and** Send Messages ✗ together
- [ ] Make the archive category read-only (`@everyone` Send Messages ✗) without allowing Send Messages for the bot's role there, then let a lock run — confirm it fails with `Missing Permissions` followed by a "Hint:" log line pointing at the archive category, and `locked` stays unset. Then allow Send Messages for the bot's role on the category — confirm the next hourly check locks it
- [ ] Lock an archived **open** event channel — confirm everyone can still see it but nobody can post

## 4.3 Archived Channel Auto-Deletion

**What it does:** If an admin sets `archive_retention_days` (via `/admin event config`, see 3.9a) to a non-zero value, the bot permanently deletes an archived channel once that many days have passed since the lock date. A value of 0 (the default) disables auto-deletion entirely.

**Prerequisites:** run 4.2 first so there's a locked channel with a `lockAt` date to measure retention against.

- [ ] With `archive_retention_days` unset or `0` — confirm an archived/locked channel is never auto-deleted, no matter how old
- [ ] Set `archive_retention_days:14` via `/admin event config` — confirm the config summary shows "Archived channel retention: 14 days"
- [ ] Manually set a `lockAt` date far enough in the past to exceed retention (or wait it out) — confirm the channel is deleted from the server on the next hourly check
- [ ] Check `bot.log` — confirm `Auto-deleted archived channel for game night <id> after <N> days` is logged
- [ ] Set `archive_retention_days:3` (below the enforced minimum) — confirm it is silently floored to 7 days
- [ ] Set `archive_retention_days:0` after previously setting a positive value — confirm the config summary reverts to "Never auto-delete" and no further deletions occur

## 4.4 Auto Role Creation (`guildCreate`)

**What it does:** When the bot is added to a new server, it automatically creates two Discord roles — **Admin** (red, with ManageGuild/ManageEvents/ManageRoles/ManageMessages/ManageChannels) and **Host** (blue, with ManageEvents/ManageMessages) — so the server owner can immediately assign the right people without manually creating roles.

- [ ] Add the bot to a brand-new test server — confirm two roles appear: **Admin** (red) and **Host** (blue)
- [ ] Confirm the **Admin** role has at minimum: Manage Server, Manage Events, Manage Roles, Manage Messages, Manage Channels
- [ ] Confirm the **Host** role has at minimum: Manage Events, Manage Messages
- [ ] Check `bot.log` — confirm `[GuildCreate] Created "Admin" role in <server>` and `[GuildCreate] Created "Host" role in <server>` lines appear
- [ ] Remove the bot and re-add it to a server where the Admin and Host roles already exist — confirm `[GuildCreate] "Admin" role already exists — skipping` and same for Host; no duplicate roles created
- [ ] Assign the **Host** role to a test member — confirm they can see `/host` commands but not `/admin` commands
- [ ] Assign the **Admin** role to a test member — confirm they can see both `/admin` and `/host` commands

## 4.5 Guild Data Lifecycle (`guildDelete` / Restore / Purge)

**What it does:** When the bot is removed from a server, its data (game nights, library, config, tags, BGG links, collections) is marked for deletion rather than deleted immediately. If the bot is re-added within 30 days, the marker is cleared and all data is restored automatically. If 30 days pass without the bot returning, a daily cleanup job permanently purges that guild's data from every storage file.

- [ ] Remove the bot from a test server — confirm `bot.log` shows `[GuildDelete] Bot removed from "<server>" — data marked for deletion in 30 days`
- [ ] Confirm the guild's entry appears in `data/deleted_guilds.json` with a `deletedAt` timestamp
- [ ] Re-add the bot to the same server within the 30-day window — confirm `bot.log` shows `[GuildCreate] Bot re-added to "<server>" — data restored (was pending deletion)`
- [ ] Confirm the guild's entry is removed from `deleted_guilds.json` and prior data (library, config, tags, etc.) is intact after rejoining
- [ ] Manually set a guild's `deletedAt` to more than 30 days ago and trigger the retention cleanup (restart the bot, or wait for the daily interval) — confirm `bot.log` shows `[GuildLifecycle] Retention window expired for "<server>" — purging data` followed by `[GuildLifecycle] Purged all data for guild <id>`
- [ ] After purge, confirm the guild's entries are gone from `gamenights.json`, `library.json`, `games.json`, `privateRooms.json`, `config.json`, `bgg_accounts.json`, `gameroles.json`, and `user_collections.json`, and any `library_requests.json` entries pointing to that guild's (now-deleted) events are also removed
- [ ] Confirm a guild that is NOT past the 30-day window is untouched by the cleanup job

## 4.6 Automatic Welcome (New Member Join)

**What it does:** When a new member joins the server, the bot sends a welcome DM, posts a message in the configured welcome channel, and (if configured) posts a public "everyone say hi" announcement in the announcement channel.

**Requires a second account — moved to Part 5.2.** Triggering this needs an account actually joining the server (a `guildMemberAdd` event), which requires a second identity or a kick-and-reinvite of an alt — see Part 5.2 below.

## 4.7 Lineup Lock + Scheduler

**What it does:** `lock_hours_before_event` (via `/admin event config`, 3.9a) defaults to 48h — locking is on out of the box; set it to `0` to disable it entirely. When non-zero, the bot locks an event's game suggestions and seats that many hours before its start time, then posts a suggested schedule. Each table runs its own independent timeline — freed the instant its current game ends, not synchronized to any shared "round" boundary — and each player has their own next-available clock, so a game can't start until enough of its seated players have cleared their configured break from their last game (see "Quorum-based starts" below — not necessarily *every* seated player). `table_count` (3.9a) is a **floor, not a fixed number**: the bot computes an effective table count at lock time from how many people RSVP'd "yes" and their `/myroles` complexity preferences (see "Smart table-count sizing" below), and uses whichever is higher — capped by `max_tables` (3.9a) if set, e.g. to a venue's actual physical table count. Game duration estimates use each game's stored playtime plus a teach/overflow buffer based on complexity (Light/Medium/Heavy, 3.9a) — a rough estimate, not a precision model; a bigger table doesn't add any further padding on top, since the complexity buffer is what already accounts for a game running long. This runs on the same hourly check as archiving (4.1-4.3), plus once on bot startup.

**Quorum-based starts.** A game doesn't wait for every signed-up player — only enough to reach its **recommended player count** (`suggestedPlayers`, BGG's community "best with N players" figure), using whichever seated players are ready soonest. This is deliberately *not* based on the game's bare minimum player count, since plenty of games technically support 1-2 players but don't actually play well that low. If a game has no recommended count on file, it falls back to waiting for every seated player, same as before this existed. A signed-up player left out of the quorum isn't dropped — their name still appears on the game's line as "(+ `@mention` can join once free)", and they're left completely free the whole time (never marked busy by a game they aren't estimated to actually be at), so they remain available for another suggestion or simply stay open the rest of the day if that was their only signup. **Trimming only happens when the excluded remainder is big enough to be its own genuine group (at or above the game's minimum player count).** A game only runs once, so anyone left out has no path back into it — that's an acceptable tradeoff when 2+ people are excluded together (there's at least a plausible group there), but not when it would strand a single leftover signup (or any remainder under the minimum) with literally nowhere to go. In that narrow case the game falls back to waiting for everyone, same as when there's no recommended count on file at all — a specific player never simply vanishes from a game they signed up for.

**A game with more real interest than fits at one table splits into groups, each getting a real session.** Once a game's seats fill to its `maxPlayers`, further joiners land on a waitlist — previously that waitlist was purely informational (the signup card's own "Group 2 forming" display already showed it, but nothing was ever actually scheduled for it; at lock time the whole waitlist was simply dropped). Now, if seats + waitlist together exceed `maxPlayers`, everyone interested is split into evenly-sized groups (e.g. 9 people at a max-4 table become three groups of 3, never an uneven 4/4/1 that would strand the last group below the game's minimum) and each group gets a real table session — group 1 keeps the game's plain title, group 2+ show as "`<Game>` (Group N)" so it's clear at a glance these are separate sessions, not a duplicate-listing bug. Every group requires its own **full** roster before it starts (no quorum-based partial trimming within a group — that would risk excluding someone from the specific group they were deliberately assigned to, with nowhere else to go); quorum-based partial starts (above) still work exactly as before for a game that isn't split. Extra groups are chained onto the **same table** as group 1, back-to-back, rather than spread across separate tables — this assumes there's normally only one physical copy of the game available, so a second group has to wait its turn at the same table rather than needing a duplicate copy elsewhere; it does not check whether a second copy was actually confirmed via the separate `/library request` "bring a 2nd copy" flow. If seats + waitlist exceed `maxPlayers` but no even split can keep every group at or above `minPlayers` (e.g. a max-6 game with 7 total interested and a minimum of 4), the game isn't split at all — only its `seats` get scheduled, and the excess simply stays waitlisted, same as before this existed. With `post_bgstats_links` on, each group posts its own separate BG Stats message/QR/link with its own play id, and `/admin bgstats` reports opens per group rather than collapsing a split game into a single, misleadingly low-looking count.

The schedule embed has one field per table (sorted by table number), listing that table's games in chronological order, each with its own real clock start/end time (Discord's auto-localizing `<t:...:t>` timestamp markup). Every displayed start/end time is rounded **up** to the next quarter-hour (:00/:15/:30/:45) — never down or to nearest — so a host or player can plan around a clean "starts at 2:15" rather than an arbitrary "2:19"; rounding up (not down) means a game is never shown as available before it actually is. This is purely a display concern — the scheduler's own placement/quorum/chaining math underneath always runs on the exact minute, unaffected by how times get rounded for posting. Every table line also lists that game's seated players as `@mention`s (comma-separated) right after the title/time, so it doubles as a call sheet. A game with no seated players (shouldn't normally happen for anything scheduled) simply omits the player list rather than showing an empty dash. Only the *last* game currently on a table can opportunistically repeat back-to-back into any remaining time before the event's end — under 30 minutes of raw playtime, before the complexity buffer — up to `max_game_repeats` total plays (3.9a); its line notes the play count, e.g. "(3x)". This only applies when the event has a real end time — an open-ended event has no edge to fill up against, so nothing repeats automatically. A repeat is also capped short of double-booking anyone: if one of the repeating game's players is also seated in another already-scheduled game elsewhere, the repeats stop right before that player's other game starts, rather than growing straight through it. If a table would play two Heavy-complexity games back-to-back, a `heavy_game_break_minutes`-long break (3.9a) is inserted beforehand — this now applies uniformly per table, regardless of how many other games came before it elsewhere.

**`break_minutes` (3.9a) now defaults to `0` — no separate flat break between a person's games.** Padding between someone's games comes entirely from each game's own complexity buffer (Light/Medium/Heavy, 3.9a) instead, which already scales to what was actually played — a Heavy game's 45-minute buffer is a more realistic recovery gap than a flat number applied identically after a 10-minute party game. Recap validation showed a flat extra break on top of the buffer compounds badly for anyone seated in several games without actually changing whether the whole day fits in the event window — it just delays the same total overrun further into the night. Set `break_minutes` to a non-zero value if a server wants extra breathing room on top of the buffer anyway (e.g. for a venue with a slow snack table).

**Table selection spreads load instead of always refilling the same low-numbered tables.** When a game could start at the exact same moment on more than one table (most often the same group returning for another game, with several tables equally free right then), the scheduler picks whichever of those tables has hosted the least total game-time so far, not just whichever table number happens to come first. Without this, a handful of low-numbered tables end up doing all the work — running into overtime — while higher-numbered ones barely get touched all day, even though there was nothing wrong with the signups themselves.

**Placing longer games before shorter ones, alone, made things worse.** A "longest game first" placement order was implemented and validated against a real recap, on the theory that a player signed up for both a short filler and a long/heavy game shouldn't have the short one grab their early availability and push the long game later. In an isolated case that held up — but against a real, densely-connected event (most players signed up for several overlapping games) used *by itself*, the effect cascaded hard: nearly every short game ended up queuing behind whichever long game claimed a shared player first, which grew the estimated span by several hours, roughly doubled the at-risk list, and pushed 2 real games out of the schedule entirely. Rather than pick one rule and hope it generalizes, the bot now runs **multiple placement strategies and keeps whichever actual result is best** — see below.

**Multi-pass placement: try a few strategies, keep the best result.** No single priority rule for "which game should claim a table/player next" wins in every situation — that's a known property of this class of scheduling problem (parallel tables + shared players with no fixed game order, i.e. resource-constrained project scheduling), not something specific to this bot. So instead of committing to one rule, the scheduler runs **three** deterministic placement passes from scratch — (1) today's original greedy-soonest (whichever game/table pair can start earliest wins, ties broken by longer duration, then by least-loaded table), (2) longest-game-first, (3) most-entangled-game-first (whichever game shares a seated player with the most *other* games gets priority, since a heavily-entangled game is more schedule-critical than a merely long one) — and keeps whichever of the three actually produces the best result: fewest games left unscheduled first, then lowest estimated total span, then fewest at-risk players. If every pass ties (the common case — most events don't have enough real contention for the rules to disagree), the original greedy-soonest pass wins by default, so a normal event's schedule looks exactly as it always has. This is fully automatic — no config, no toggle — and is logged internally (which pass won) for debugging, but isn't shown anywhere in the posted schedule.

**Games with exactly one seated player never occupy a real table/timeline slot.** They're too speculative to reserve table-time for — a handful of them could otherwise crowd out real signups' access to tables all day — so they never enter the per-table placement loop at all. Instead they're listed in their own "🌱 Open to walk-ups" field, below the table breakdown, with no table number or time estimate, so someone can still set the table up on their own and use it (plus its BG Stats QR code, if enabled) to recruit interest through the day. A game with 2+ seated players below its minimum player count still lands in "Not scheduled" with a reason; a game with zero seated players does too.

**`flex_tables` (3.9a) reserves the last N tables of the event's effective table count exclusively for Light-complexity games.** A Medium/Heavy game — and any game with no complexity set at all, treated conservatively as not flex-eligible — is restricted to the regular table pool and will never land on a reserved flex table even if every regular table is busy and a flex table sits idle; that idle time is the deliberate tradeoff for guaranteeing players who only want quick/light games always have somewhere to go, even when longer games dominate the rest of the venue. A Light game may use either pool, whichever gives it the earliest start — eligibility never forces it onto the flex table specifically. If `flex_tables` is set to or above the event's effective table count, at least 1 regular table is always kept — it never fully locks out non-Light games entirely. Defaults to `0` (disabled).

If a game's start was pushed later by a specific seated player still finishing an earlier game (rather than by table availability), its line notes "⏳ waiting on `@mention` to finish an earlier game" — this is shown on the delayed game's own line, visible to everyone seated in it, since the whole table waits on that player, not just a private inconvenience of theirs. When a table simply wasn't free yet (no specific player was the bottleneck), no such note appears.

If a game's start or end is projected to run past the event's configured end time, its line gets an inline "⚠️" note. Players seated in 2+ games where at least one is at risk of that (or never got scheduled at all) show up in a new "⚠️ May not get to play everything" field, `@mention`ed with a reason that names the specific at-risk game(s) rather than a bare count — a best-effort heads-up, not a guarantee the scheduler tried to prevent by rearranging anything. A player with only one game never appears here even if that single game is at risk (it's already visible via the "⚠️" note or "Not scheduled").

If the event has greeters set (`/host event greeters`, 2.8f), a "👋 Greeters" field listing them (`@mention`s, "and"-joined for two) appears as the very first field, ahead of the table breakdown. Events with no greeters set show no such field at all.

Locking also cleans up and follows up on the "Games to Bring" request pin (`/library request`, 1.4h/2.4h/3.4h) — in this order, all before the public schedule embed is posted: (1) any request whose title matches a suggested game that ends up with zero seated players is dropped and the pin is refreshed, even if an owner had already confirmed bringing it via `/library bring` — nobody signed up to play it, so there's no reason to ask an owner to lug it over; if that request had a pending "please bring this" DM outstanding, that DM is edited to say it's no longer needed and its button removed; (2) every request still on the pin at this point gets asked, for real, for the first time — no "please bring this" DM goes out before lock (see 1.4h), so this is the actual first ask for nearly every request, not a reminder to someone already pending. The bot picks the owner who suggested the game (if they own a copy and are attending), otherwise whichever attending owner currently has the fewest confirmed-or-pending asks for the event (or an explicitly copy-selected owner, if the requester picked one), same fairness logic as an immediate post-lock request. A request already fully covered by a proactive `/library bring` confirmation before lock isn't asked at all. A request with no matching suggested game at all (e.g. something brought along just to teach or show off, never suggested as a game to play) is left alone by the drop step — it was never tied to the signup system in the first place — but is still asked at lock like any other request. A request whose game has no owner in the library at all is simply left unasked (nobody eligible).

**Prerequisites:**
- `lock_hours_before_event` at its default (48h) or another non-zero value via `/admin event config` (3.9a) — this is on by default, so no setup is needed unless you want a different threshold.
- An event with several suggested games (`/game suggest`, 1.3a), seated by more than one confirmed player each — use several test accounts so some games can be given overlapping players (to see one delayed until the shared player's break clears) and others distinct players (to see them run concurrently on separate tables). Include a mix: at least one Light/Medium/Heavy game, one game under 30 minutes playtime, two Heavy games that can land at the same table back-to-back, a player seated in 2+ games, one game with exactly 1 seated player, and one game with a BGG-sourced recommended player count (`suggestedPlayers`) seated by more people than that count (so a straggler can be left out of its quorum). To test `flex_tables`, include at least one Light and one Medium/Heavy game competing for the same tables.
- To trigger the lock without waiting for real time to pass, manually set a game night's `startTimeISO` in storage to fall within the configured lock window and wait for the next hourly check (or restart the bot).
- To test the BG Stats buttons specifically, also set `post_bgstats_links:true` (3.9a), and link at least one seated test account's BGG account (`/bgg link`) so you can see the username-vs-display-name fallback in action.
- To test group-splitting, fill a game's seats to its `maxPlayers` and add enough waitlist joiners past that for at least 2 full groups (e.g. a max-4 game filled to 4 seats plus 5 more on the waitlist, for a 3/3/3 split).

- [ ] With the lock threshold crossed, confirm the bot posts a "🔒 Lineup Locked" embed in the event channel with one field per table
- [ ] With greeters set on the event (2.8f) before it locks, confirm the locked schedule embed's first field is "👋 Greeters" listing them by mention, ahead of the table fields
- [ ] With no greeters set, confirm the schedule embed has no "👋 Greeters" field at all
- [ ] Confirm every game's line shows a real `(<t:...:t>–<t:...:t>)` start/end time, not just an estimated duration
- [ ] Seat a game so its computed start or end lands off a quarter-hour (e.g. a table that naturally frees up at :07 or :52) — confirm the posted time is rounded **up** to the next :00/:15/:30/:45, never down and never to the nearest quarter
- [ ] Confirm each table's line lists that game's seated players as `@mention`s, comma-separated, after the title/time
- [ ] Leave one seated game with nobody able to teach it (suggester picked "I'm new to it", no 🎓 volunteers) and give another a teacher — at lock, confirm the event host receives a DM listing only the teacher-less game(s), and no DM is sent if every seated game has a teacher (or the only teacher-less games have no seated players)
- [ ] With snacks on the event's snack list, confirm that at lock each member who signed up receives a DM reminding them of their own snacks (see 1.11d), sent alongside the game-bring asks and before the schedule is posted
- [ ] With the host's DMs disabled, confirm the lock still completes normally (the DM failure is only logged)
- [ ] Seat a game with a guest (via **Bring a Guest**, 1.3e2) before it locks — confirm the locked schedule embed shows the guest's display name (e.g. "Player's Guest (Name)"), not a broken `<@guest:...>` mention
- [ ] Confirm two games sharing a seated player never overlap in time — the second one starts no earlier than the shared player's break clears after the first ends
- [ ] With two tables free the whole time, seat a shared player in games at both — confirm the second game's line notes "⏳ waiting on `@mention` to finish an earlier game", naming the shared player, rather than silently showing a later time with no explanation
- [ ] Confirm two games with no shared players can run fully concurrently on separate tables, both starting immediately, with no "waiting on" note on either
- [ ] Queue a game on a single table behind another (no player overlap, just no second table available) — confirm it does **not** get a "waiting on" note, since a specific player wasn't the reason it waited
- [ ] Seat the same table's group across two different games back-to-back (a shorter game finishing while other tables are still mid-game) — confirm the second game starts the moment the first ends at that table, without waiting on any other table
- [ ] With `break_minutes` set (3.9a) to a non-zero value, seat a player in two games with no other conflicts — confirm their second game starts at least `break_minutes` after their first game ends, not immediately
- [ ] Set `break_minutes:0` — confirm a shared player's second game can start immediately after their first ends, with no gap
- [ ] Seat a game with 4 signed-up players where the game's recommended count is 2 (BGG-sourced `suggestedPlayers`), and the other two are tied up in another game the whole time — confirm the game starts as soon as the first two are ready, without waiting for the other two (a 2-person excluded remainder meets the game's minimum, so it's not stranding anyone below a viable size)
- [ ] On that same game's line, confirm the two tied-up players still appear as "(+ `@mention`, `@mention` can join once free)" rather than vanishing from the schedule entirely
- [ ] Confirm the tied-up players' *other* game is completely unaffected — they're never marked busy by a game they were left out of
- [ ] Seat a game with exactly 3 signed-up players where the recommended count is 2, and one of the three is tied up elsewhere — confirm the game does **not** start with just the other two; it waits for the third player too, since excluding a lone straggler (1 person, below the game's minimum) would strand them with no path back into a game they signed up for
- [ ] Seat a game with no `suggestedPlayers` on file — confirm it falls back to waiting for every seated player (today's original behavior), with no "can join once free" note
- [ ] Seat a game with only 2 signed-up players total — confirm it never waits for a "3rd" player who doesn't exist, regardless of `suggestedPlayers`
- [ ] Fill a game to `maxPlayers` and add enough waitlist joiners for exactly 2 full groups (no remainder) — confirm both groups get real table sessions, group 2's line reads "`<Game>` (Group 2)", and both land on the **same** table number, group 2 starting only once group 1's table time ends there
- [ ] Repeat with enough waitlist for 3 groups where a naive split would leave an uneven leftover (e.g. 9 people at `maxPlayers:4`) — confirm the groups come out evenly sized (3/3/3), never an uneven split that strands the last group below `minPlayers`
- [ ] Seat one of a split game's later groups with a player who's individually tied up in an unrelated game elsewhere — confirm that specific group waits for them (not just for the previous group to finish at the table), and the group's line names them via the usual "⏳ waiting on" note
- [ ] With a split game whose `suggestedPlayers` is lower than its own group size, confirm each group still waits for its **full** assigned roster before starting — a group is never partially trimmed the way an un-split game's quorum can be
- [ ] Fill a game's seats to `maxPlayers` and add just enough waitlist that seats+waitlist exceed it, but not enough for any valid multi-group split to clear `minPlayers` — confirm the game is **not** split (only its seats get a table), and the excess stays waitlisted exactly as it did before this existed
- [ ] With `post_bgstats_links:true`, confirm a split game posts one BG Stats message/QR/link per group (not just for group 1), each with its own roster
- [ ] Run `/admin bgstats` after locking an event with a split game — confirm it reports opens per group rather than a single combined count for the whole game
- [ ] Seat a <30-min game as the only or last game currently on its table, with the event's end time still comfortably far off — confirm its line shows a play-count suffix like "(2x)" or "(3x)", repeating back-to-back until the window or `max_game_repeats` (3.9a) is reached
- [ ] Set `max_game_repeats:2` (3.9a) — confirm repeats are capped at 2 even where the remaining window would allow more
- [ ] Seat a <30-min game alone at its table, sharing a player with a second game placed on a different table right as the first one's single play would end — confirm the first game does **not** repeat-fill into a second play (that would double-book the shared player); confirm it repeats normally when no such conflict exists
- [ ] With no `end_time` set on the event, confirm short games never auto-repeat (there's no window edge to fill up against)
- [ ] With `heavy_game_break_minutes` set (3.9a), seat two Heavy-complexity games so they land back-to-back at the same table — confirm the second one's start time is pushed back by the break minutes relative to the first one's end, and that an unrelated table running its own back-to-back games (Heavy or not) is completely unaffected by that break
- [ ] Chain a Heavy game directly after a non-Heavy game at the same table — confirm no break is inserted between them
- [ ] Seat the same 2 players in two games back-to-back (the second only playable once the first ends), with a 3rd table that's sat idle since minute 0 — confirm the second game lands on the idle table, not back on the table the first game used, so load spreads across tables instead of piling onto the same one(s) all day
- [ ] Construct an event with enough shared-player contention that a naive single-strategy scheduler would leave more games unscheduled than necessary (e.g. several players each signed up for many overlapping games) — confirm the posted schedule's "Not scheduled" list and estimated total span are no worse than what a simple earliest-start approach alone would produce (see 4.7's multi-pass note above)
- [ ] Confirm an ordinary event with little or no real player overlap between games produces a schedule that looks exactly like it always has — multi-pass only changes anything when the 3 internal strategies would actually disagree, which most events won't trigger
- [ ] Set `flex_tables:1` (3.9a), then seat a Medium or Heavy game with every regular table busy and the flex table idle — confirm it does **not** use the flex table (queues behind a regular table instead), even though the flex table is sitting empty
- [ ] With the same setup, seat a Light game instead — confirm it **can** use the flex table when that gives it the earliest start
- [ ] Seat a game with no complexity set at all — confirm it's treated as not flex-eligible, restricted to regular tables the same as Medium/Heavy
- [ ] Set `flex_tables` equal to or higher than the event's effective table count — confirm at least 1 regular table remains usable by non-Light games rather than every table becoming flex-only
- [ ] Seat exactly 1 player on a game — confirm it appears in a "🌱 Open to walk-ups" field with no table number or time estimate, rather than being omitted from the schedule entirely
- [ ] With a 1-seated (walk-up) game and a fully-signed-up game both wanting a table at the same moment, confirm the walk-up game never takes a table slot from the fully-signed-up game — it never enters the table breakdown at all, only the "🌱 Open to walk-ups" list
- [ ] Confirm a game below its minimum player count (with 2+ seated) appears under "Not scheduled" with a reason, rather than being silently dropped
- [ ] Confirm the embed footer notes whether the estimated total fits within the event's start–end window
- [ ] Set up an event whose suggested games clearly overrun `end_time` (seat enough back-to-back/conflicting games, or a short `end_time`, that a game's start or end pushes past it) — confirm that specific game's line (and only that one) shows an inline "⚠️", while other games that still fit do not
- [ ] With no `end_time` set on the event, confirm nothing is ever flagged with "⚠️", regardless of total length
- [ ] Seat one player in 2+ games where at least one is pushed past the event's end time (or never gets scheduled because it can't meet its minimum players) — confirm a new "⚠️ May not get to play everything" field lists that player by mention, naming the specific at-risk game(s) in the reason rather than just a count
- [ ] Seat a different player in only 1 game that's similarly at risk — confirm they do **not** appear in the "May not get to play everything" field (already covered by the "⚠️" note or "Not scheduled")
- [ ] Seat a player in 2+ games that all comfortably fit — confirm they do not appear in the warning field at all
- [ ] After locking, run `/game suggest` in that event's channel — confirm it's rejected with a lineup-locked message instead of prompting to add a game
- [ ] After locking, click **Join** or **Leave** on an existing game card — confirm both are rejected with the same lineup-locked message
- [ ] After locking, click **Join Waitlist** or **Leave Waitlist** — confirm both are rejected the same way
- [ ] Confirm an event is only locked/scheduled once — running the hourly check again after locking doesn't re-post the schedule or re-lock
- [ ] Confirm a cancelled or already-archived event is never locked/scheduled, even past its threshold
- [ ] Set `lock_hours_before_event` back to `0` — confirm no further events get locked, and existing unlocked events remain fully open
- [ ] Request a game (`/library request`, 1.4h) that ends up with zero seated players at lock — confirm the request disappears from the "Games to Bring" pin after locking, even if `/library bring` (1.4j) was used to confirm it beforehand
- [ ] Request a game that keeps at least one seated player through lock, alongside a zero-seat one — confirm only the zero-seat game's request is dropped; the other remains on the pin
- [ ] Request a game that was never suggested via `/game suggest` at all (no matching `GameSuggestion`) — confirm it's left on the "Games to Bring" pin after lock, since it was never part of the signup system to begin with
- [ ] Confirm locking an event with no zero-seat requests to drop doesn't touch or re-post the "Games to Bring" pin at all
- [ ] Request a game that keeps its seated players through lock, and leave it unconfirmed via `/library bring` (1.4j) — confirm an owner (the suggester if they own it, otherwise whichever attending owner has the fewest confirmed-or-pending asks for the event) receives the "please bring this" DM with a "✅ Confirm bringing" button only once the event locks, not at request time
- [ ] Confirm an owner who already confirmed via `/library bring` (proactively, before lock) does **not** get asked at all
- [ ] Confirm the zero-signup drop and the owner-asking pass happen before the "🔒 Lineup Locked" schedule embed is posted, not after
- [ ] Request a game that ends up with zero seated players — since no DM is sent until lock, and the drop check runs first, its owner is never asked in the first place; there's no dangling DM to edit for a request created and dropped entirely within one lock cycle

**Smart table-count sizing:**

The effective table count used at lock time is `max(headcount floor, preference-split floor, table_count)`, capped at `max_tables` (3.9a) when set. The **headcount floor** assumes real games seat 3-6 players: it checks how evenly the RSVP "yes" count divides by 3, 4, 5, and 6 (normalized by the decimal remainder, not raw remainder, so e.g. 13 people cleanly picks size 6 → 3 tables, not a tie between sizes 3/4/6), and ties prefer the larger size (fewer, fuller tables). The **preference-split floor** sums a same-formula floor across however many of Light/Medium/Heavy have RSVP'd members with that exact `/myroles` complexity preference set — members with no preference set don't count toward any tier. Neither calculation reassigns or contacts any player; it only sizes how many parallel tables the scheduler is allowed to use. `max_tables` exists for the opposite reason — a real, physical ceiling (e.g. a venue only has 6 tables) that no amount of RSVP-driven sizing should exceed.

- [ ] With `table_count:1` and fewer than 3 RSVP "yes"s, lock the event — confirm the schedule still only uses 1 table (both floors are ≤1)
- [ ] With `table_count:1` and 13 RSVP "yes"s (none with a `/myroles` complexity preference set), and 3 mutually non-conflicting suggested games, lock the event — confirm all 3 run concurrently across 3 separate tables, all starting immediately (the headcount floor for 13 people is 3 tables), rather than 2 of them queuing sequentially as they would under the flat `table_count:1` default
- [ ] With `table_count:1`, RSVP 3 members who set `/myroles` complexity to Light and 3 who set it to Medium (6 total), and 2 non-conflicting suggested games (one Light, one Medium) — confirm both can run concurrently (preference-split floor of 2 outranks the headcount floor of 1 for a homogeneous group of 6)
- [ ] Confirm a member who RSVP'd "yes" but has since left the server doesn't break the lock — they're silently skipped rather than counted in either floor
- [ ] Confirm `table_count` still acts as a true floor — set it higher than either computed floor (e.g. `table_count:5` with only a couple of RSVPs) and confirm the event still gets sized for at least 5 tables
- [ ] Set `max_tables:2` with enough RSVPs/preferences that the computed floor would otherwise be higher — confirm the event never uses more than 2 tables, with any remaining games queuing sequentially instead
- [ ] Confirm `max_tables:0` (the default) leaves the computed floor uncapped

**`/admin event preview` (dry run):**
- [ ] Before the lock threshold is reached, run `/admin event preview` inside an event channel — confirm it shows an ephemeral embed shaped the same as a real lock's schedule embed (per-table itinerary with clock times, repeats, "May not get to play everything", "Not scheduled")
- [ ] After running the preview, confirm suggestions are still unlocked — `/game suggest` still works, and Join/Leave on game cards still works normally
- [ ] Confirm nothing is posted to the event channel itself, and no games have `scheduledTable`/`scheduledStartMinutes`/`scheduledEndMinutes`/`scheduledPlayCount`/`scheduledSessions` set in storage after a preview (including a game that would split into groups — its `scheduledSessions` array must stay unset too)
- [ ] Run `/admin event preview` again after changing `table_count`, `max_tables`, `flex_tables`, `heavy_game_break_minutes`, `break_minutes`, or `max_game_repeats` (3.9a) — confirm the preview reflects the new config immediately
- [ ] Run `/admin event preview` in a channel that isn't an event channel — confirm a clear "isn't an event channel" ephemeral error instead of a crash

**With `post_bgstats_links:true`:**
- [ ] Confirm a separate message with a QR code image is posted for each table-scheduled game *and* each "🌱 Open to walk-ups" game — but not for games listed under "Not scheduled"
- [ ] For a walk-up (1-seated) game's BG Stats post, confirm the message says it's open for walk-ups rather than showing a table/time range
- [ ] **With `SHORT_LINK_BASE_URL` configured** (see 4.7a below): confirm a "📊 Log in BG Stats" button is present regardless of how many players are seated, and tapping it opens directly to a new-play screen pre-filled with the correct game, location (the event's configured location), and the full seated roster for that table
- [ ] **Without `SHORT_LINK_BASE_URL` configured**: confirm the button is **omitted** for essentially any game with at least one seated player (the full BG Stats payload — including the `winner`/`startPlayer`/`highestWins`/`noPoints` fields BG Stats' app requires — now exceeds Discord's 512-char limit even for a solo play) and the message text explains why ("too many players for a tappable link") rather than silently vanishing
- [ ] Scan the QR code with a phone camera — confirm it scans quickly and decodes to (or, via the short link, redirects to) the exact same play details regardless of player count. The QR encodes the short link when one exists (small/simple code, easy to scan) and only falls back to the full raw link when `SHORT_LINK_BASE_URL` isn't configured (denser code, still functional but harder for a camera to lock onto)
- [ ] Scan the QR code (or tap the button) and confirm BG Stats opens the pre-filled play screen **without** an "Invalid data" JSON error (regression: BG Stats' Android app requires explicit `winner`, `startPlayer`, `highestWins`, and `noPoints` values even though all four are documented as optional — omitting any of them threw `JSONException: No value for <field>`)
- [ ] For a scheduled game with a BGG id, confirm BG Stats opens successfully on iOS **and** macOS/Mac Catalyst without crashing (regression: `game.bggId` was sent as a quoted JSON string instead of the number BG Stats' schema expects, throwing a Core Data type-coercion exception — crashed outright on macOS, and silently closed the app on iOS)
- [ ] For a seated player with a linked BGG account (`/bgg link`), confirm their BGG username is used as their player name in BG Stats rather than their Discord display name
- [ ] For a seated player without a linked BGG account, confirm their Discord display name is used instead

### 4.7a BG Stats short-link redirect service

**What it does:** Backs the "Log in BG Stats" button with a short `https://<domain>/s/<code>` URL instead of the full BG Stats deep link, so the button stays under Discord's 512-character link limit no matter how many players are seated. Visiting the short link serves a small landing page ("Log this play in BG Stats") with an "Open BG Stats" link, then auto-forwards to BG Stats after a 2-second pause — the pause gives the user context on what's about to happen, and the page still forwards on its own for anyone who doesn't tap the button. Requires `SHORT_LINK_BASE_URL` to be set to a public domain generated for this Railway service (Settings → Networking → Generate Domain); the bot listens on Railway's injected `$PORT`. If unset, this feature no-ops entirely — buttons fall back to the old "only if the raw link is short enough" behavior (see 4.7 above).

- [ ] With `SHORT_LINK_BASE_URL` set and the service redeployed, confirm the button's link is a short `<domain>/s/<code>` URL (not the raw `bgstatsapp.com` link) even for a large table
- [ ] Confirm the QR code image also encodes that same short link rather than the raw `bgstatsapp.com` URL — visually it should look noticeably simpler/less dense than before this was added, and should scan quickly with a phone camera
- [ ] Visit that short link directly in a browser — confirm it shows the "Log this play in BG Stats" landing page (not an instant silent redirect), and that it auto-forwards to the pre-filled BG Stats play screen on its own after ~2 seconds
- [ ] On the same page, tap/click the "Open BG Stats" link right away — confirm it takes you to the pre-filled play screen immediately, without waiting for the auto-forward
- [ ] **On an iPhone specifically**, confirm the auto-forward opens BG Stats and it *stays open* rather than flashing open and immediately closing (watch closely: Apple's universal-link activation is documented to require a genuine tap rather than a timed/automatic redirect like this one — this auto-forward was removed once already over reports of exactly this symptom, then re-added after a separate root cause, a `game.bggId` type bug, was found and fixed; if this recurs, the safest fix is to skip the meta-refresh for iOS user agents specifically rather than removing it for everyone)
- [ ] Visit `<domain>/s/<made-up-code>` — confirm a "Link not found" landing page (404) that does **not** auto-forward anywhere, rather than a crash or an open redirect to an arbitrary URL
- [ ] Confirm `/game bgstats` (1.3g) also produces a short-link button under the same configuration
- [ ] With `post_bgstats_links:false` (the default), confirm no BG Stats messages are posted at all — only the existing "🔒 Lineup Locked" schedule embed

## 4.8 Private Room Expiration

**What it does:** Every private room (`/room create`, 1.8a) has an expiration date, unless it was created with `persist:true` or later switched to persistent via `/room persist enabled:true` (1.8c). On the same hourly check as archiving and the lineup scheduler (plus once on startup), the bot closes any non-persistent room whose expiration date has passed — deleting the channel and its stored record — exactly as if `/room close` had been run. Persistent rooms are skipped by this check entirely, regardless of any stored `expiresAt`.

**Prerequisites:** a private room whose `date` has already passed — either wait for a room to actually expire, or manually edit its `expiresAt` in `data/privateRooms.json` to a past timestamp and wait for the next hourly check (or restart the bot).

- [ ] With a room's expiration date in the past, confirm the channel is deleted on the next hourly check (or bot startup) without anyone running `/room close`
- [ ] Confirm the room's entry is removed from `data/privateRooms.json` once expired
- [ ] Confirm a room whose expiration date hasn't passed yet is left untouched by the same check
- [ ] Confirm `/room close`, run manually before the expiration date, still works exactly as before (expiration doesn't interfere with early manual closing)
- [ ] Confirm a persistent room (created with `persist:true`, or switched via `/room persist enabled:true`) is left untouched by the hourly check even after its original/former expiration date would have passed

## 4.9 Board Game Challenge (Scheduled Hints + Reveal)

**What it does:** Once a server has `/admin challenge config` (3.9s) set with a channel and `enabled:true`, the bot runs a weekly cycle entirely on its own, on the same hourly check as the other scheduled features (plus once on startup), evaluated against the server's configured `timezone` (`/admin event config`, 3.9a) and its own per-guild schedule (also set via 3.9s, defaulting to Monday/Wednesday/Friday 8am + Saturday 6pm): at the configured hint 1 day/hour (within a short grace window — see below) it picks a random game from BGG's top 500 ranked games (excluding anything this server has played in roughly the last year) and posts hint 1 (with a "How to play" field explaining the rules — hints 2/3 omit it); at or after hint 2's day/hour, hint 2; at or after hint 3's day/hour, hint 3; at or after the reveal day/hour, it reveals the answer, lists everyone who guessed correctly that week, then updates the pinned "current standings" leaderboard message (see the live-updating leaderboard pin note below), then goes quiet until the next hint-1 day/hour comes around, **unless a challenge has already run this week** — checked by weekStart, not just "nothing currently active", specifically so a reveal that lands on the same weekday as hint 1 (e.g. a same-day testing schedule like Mon 8am/10am/12pm/5pm) can't immediately restart the whole cycle later that same day (see the regression note below). Hint 2/3/reveal's "at or after" checks are real-timestamp comparisons anchored to the challenge's own `weekStart` (not "is today exactly the configured weekday"), so a stage whose entire scheduled day was missed during an outage still catches up rather than being skipped forever — see the multi-day-outage note further below. **Starting a brand-new cycle is different** (see below) — it does not catch up indefinitely the way those already-in-progress stages do. See 1.12c for how guessing itself works. Each server gets its own independent random pick — two opted-in servers are never on the same game at the same time, so someone in both can't spoil it across servers.

**Note on timing precision (improved):** the hourly check (`src/events/ready.ts`) runs on the hour, every hour — e.g. 8:00, 9:00, 10:00 — regardless of when the bot process last started, rather than a fixed 60-minute interval anchored to startup time (which used to make a hint/reveal post anywhere up to 59 minutes after its configured hour, with the offset shifting on every restart/redeploy). A hint/reveal should now post within about a minute of its configured hour. Only the hour is configurable (not the minute — see `/admin challenge config`, 3.9s), so this alignment is as precise as the schedule itself can be.
- [ ] Restart the bot at an arbitrary offset (e.g. 8:04) — confirm the next scheduled hint/reveal still posts at essentially the top of its configured hour, not 4 minutes (or any other startup-dependent offset) after it

**Starting a new cycle waits for the next real occurrence — it does not catch up late (regression, fixed):** hint 2/3/reveal (and the hint-1-retry described further below) all catch up no matter how overdue, because a challenge is already running and losing it to an outage is worse than posting late. Deciding whether to *start* a brand-new challenge is different: it only fires within roughly 90 minutes of hint 1's scheduled moment (comfortably longer than the hourly check's own cadence, so normal timing jitter never causes a miss) — not "any time after it, indefinitely." If that window is missed entirely (the bot was off, the channel/data got reset, an admin reconfigured mid-afternoon, etc.), the next cycle simply waits for its next real occurrence (tomorrow for daily, next week for weekly, the next "on" week for bi-weekly) rather than firing immediately whenever the bot next happens to check. Reproduced live: with `frequency:daily` and hint 1 at 8am, resetting the challenge data at, say, 9pm used to immediately post a "today" challenge 13 hours late instead of waiting for tomorrow's 8am.
- [ ] With no active challenge and hint 1's moment several hours in the past (e.g. daily mode, well past today's hint-1 hour with no challenge yet) — confirm nothing posts, and it stays quiet until the *next* occurrence (tomorrow's hint-1 hour, or next week's for weekly/bi-weekly)
- [ ] With no active challenge and hint 1's moment only a few minutes in the past (e.g. simulated right after the top of its hour) — confirm it still starts normally, comfortably inside the 90-minute grace window

**Clue content (vaguest → most specific):** each hint holds up to 3 facts, individually omitted when BGG has no data for that one — a fact only appears once, in its designated hint, never repeated or duplicated across hints. Categories/mechanics are BGG's *raw* category/mechanic names (e.g. "Fantasy", "Card Game", "Dice Rolling") — not filtered through the small curated vocabulary the library-tagging system uses (`BGG_TO_TAG`), which only covers a handful of real BGG names and previously left genre blank for most games (regression: fixed).
- Hint 1: player count, duration, genre (up to 2 raw BGG categories, e.g. "Fantasy/Card Game genre") — the two broadest facts (count/duration) always have some value since BGG data defaults them, so hint 1 is never blank even with no genre on file. Genre should now show up for the large majority of games, not just the rare ones whose category happens to be one of `BGG_TO_TAG`'s handful of curated entries.
- Hint 2: mechanics (up to 2 raw BGG mechanics, e.g. "Mechanics: Dice Rolling, Set Collection"), weight/complexity (Light/Medium/Heavy), and best player count ("Best with N players") — the best-player-count fact always has a value, so hint 2 is never blank either.
- Hint 3: year released, designer(s), and publisher (first one only, if several are on file) — falls back to "That's all the data we've got — good luck!" only if all three are missing (a very thinly-documented catalog entry).
- [ ] Confirm hint 1's genre reflects the game's actual BGG category page (e.g. a game categorized "Fantasy" on BGG shows "Fantasy genre" in hint 1) even when that category isn't one of the ~8 names in `BGG_TO_TAG` — this used to silently disappear

**Hints are cumulative (improved — used to only show the newest one):** each hint post now shows every hint so far, labeled "**Hint 1:** ...", "**Hint 2:** ...", etc., not just the one that just posted — so nobody has to scroll back through the channel to find an earlier hint. This is all in the one message per stage; no old hint gets reposted as a separate message.
- [ ] Confirm hint 1's post shows only "**Hint 1:** ..."
- [ ] Confirm hint 2's post shows **both** "**Hint 1:** ..." and "**Hint 2:** ..." in that order, in the same message
- [ ] Confirm hint 3's post shows all of "**Hint 1:**", "**Hint 2:**", and "**Hint 3:**", in order, in the same message
- [ ] Confirm the "How to play" field still only appears on hint 1's post, not repeated on hint 2/3 just because their descriptions now include hint 1's text

**Prerequisites:** `/admin challenge config` set with a valid text channel and `enabled:true`. To actually observe a transition without waiting for the real day/time, either set the hint/reveal schedule (also via 3.9s) to something a few minutes out and wait for the next hourly check, or temporarily edit `data/board_game_challenges.json`'s `weekStart`/`hintsPostedCount` for this guild's entry (or the server's `timezone` in `data/config.json`) so the next hourly check's day/hour condition is met, then wait for the hourly check or restart the bot.

- [ ] With the feature freshly enabled and no challenge yet this week, reach the configured hint 1 day/hour (default Monday 8am local time; or simulate it) — confirm a new challenge is created and hint 1 posts in the configured channel, with a "Powered by BGG" attribution image, no title/thumbnail shown, a "How to play" field explaining the rules, and a description covering **only** player count/duration/genre (no weight, mechanics, year, designer, or publisher)
- [ ] Confirm `/challenge status` reflects hint 1 immediately after it posts
- [ ] Reach the configured hint 2 day/hour (default Wednesday 8am) — confirm hint 2 posts (and not before), with no "How to play" field this time, and a description covering **only** mechanics/weight/best-player-count (no categories, year, designer, or publisher)
- [ ] Reach the configured hint 3 day/hour (default Friday 8am) — confirm hint 3 posts (and not before), with a description covering **only** year/designer(s)/publisher — if more than one publisher is on file, confirm only the first is shown
- [ ] Reach the configured reveal day/hour (default Saturday 6pm) — confirm a reveal embed posts with the game's title, BGG link, thumbnail, and a list of everyone who guessed correctly this week (or "Nobody guessed it this week!" if no one did), and confirm the pinned leaderboard message (see below) reflects the final standings
- [ ] Confirm no new challenge is created between the reveal and the next hint 1 day/hour
- [ ] Confirm `/challenge leaderboard` totals match the sum of points awarded across the week's correct guesses, and match the pinned leaderboard message
- [ ] Restart the bot mid-week (e.g. right after hint 1) — confirm the next hourly check resumes correctly (doesn't re-post hint 1, still posts hint 2 on schedule) rather than losing track of where the week was
- [ ] If a reveal is somehow missed entirely for over a week (e.g. extended downtime), confirm the next check force-reveals the stale challenge rather than getting stuck and blocking all future weeks, and still updates the pinned leaderboard

**Live-updating leaderboard pin (improved — used to only refresh at the reveal):** a single pinned "🏆 Board Game Challenge — Leaderboard" message in the challenge channel is now edited in place every time someone guesses correctly (not just once a cycle, at the reveal), so it never sits showing stale standings mid-cycle. The bot tracks which message to edit; if that message is ever deleted, or none has been posted yet (a fresh setup, or the first correct guess after upgrading from an older version with no tracked pin), it falls back to posting a new one and pinning it (unpinning any of the bot's own other pins first, leaving any unrelated pin in the channel alone) rather than erroring.
- [ ] With no leaderboard pin yet in the channel, get one correct guess — confirm a new "🏆 Board Game Challenge — Leaderboard" message posts and gets pinned, showing that guess's points
- [ ] Get a second correct guess (same cycle or the next one) — confirm the **same** pinned message updates in place (edited, not a second new message posted/pinned)
- [ ] Manually delete the pinned leaderboard message, then get another correct guess — confirm the bot recovers gracefully: posts and pins a fresh one instead of erroring or leaving the leaderboard stuck unpinned
- [ ] Confirm getting a correct guess never posts/pins a second leaderboard message alongside the first (no duplicate pins accumulating in the channel over multiple cycles)
- [ ] Confirm an unrelated pin in the channel (not posted by the bot) is left alone throughout all of the above
- [ ] On a server whose `timezone` (3.9a) is behind UTC (e.g. `America/New_York`), confirm the staleness threshold is a true full cycle in *that* timezone, not UTC — this matters most in daily mode, where regression: reading a date-only `weekStart` as UTC midnight instead of local midnight pulled the threshold hours earlier than a real day, once forcing a reveal (skipping hint 2/3 entirely) hours before the local day was actually up
- [ ] Reconfigure the schedule mid-week (e.g. push hint 3 a day later after hint 2 has already posted) — confirm the change takes effect on the next hourly check without disturbing hints already posted
- [ ] With two servers both configured, confirm each gets a different game in the same week (not guaranteed every single week by chance, but confirm the selection logic is independent per server, not shared)
- [ ] Configure all 4 stages on the same weekday (e.g. hint 1 Mon 8am, hint 2 Mon 10am, hint 3 Mon 12pm, reveal Mon 5pm) and let a full cycle run through the reveal — confirm the check that runs *after* the reveal that same evening does **not** start a second challenge (no new hint posts, no second reveal); the feature should stay quiet until next Monday 8am, exactly as it would with the default multi-day spread

**Daily frequency (`/admin challenge config frequency:daily`):**
- [ ] With `frequency:daily` and hours e.g. 8am/12pm/4pm/8pm, freshly enable the feature — confirm a challenge is created and hint 1 posts at 8am *that same day*, regardless of what the `*_day` options are set to (they're ignored in daily mode)
- [ ] Confirm hint 2, hint 3, and the reveal all post later *that same day*, at 12pm/4pm/8pm respectively
- [ ] Confirm the very next day, a brand-new challenge starts at 8am (a new game, hint 1 again) — the cycle repeats daily rather than waiting a week
- [ ] Confirm the check that runs right after a reveal (later the same day) does **not** immediately start a second challenge that same day — the next one waits for the next day's hint-1 hour
- [ ] Switch an already-running weekly/bi-weekly server to `frequency:daily` mid-cycle — confirm this is a rough edge you should expect (same as reordering hint days already is): the in-flight challenge may behave oddly since its remaining stages now resolve to day-offset 0 instead of their old weekday; switching frequency is best done between cycles, not mid-cycle

**Bi-weekly frequency (`/admin challenge config frequency:biweekly`):**
- [ ] With `frequency:biweekly` freshly enabled and no `start_date` given, reach hint 1's day/hour — confirm a challenge starts this week, exactly like weekly mode would
- [ ] The following week (the "off" week), reach what would have been hint 1's day/hour — confirm **no** new challenge starts, and nothing posts in the channel
- [ ] Two weeks after the first challenge started (the next "on" week), reach hint 1's day/hour — confirm a new challenge starts with a fresh game
- [ ] Set `start_date` to a date in a future week — confirm nothing starts until that week arrives, even if hint 1's day/hour passes in the weeks before it
- [ ] Confirm hint 2/hint 3/reveal within an "on" week's challenge behave exactly like weekly mode (same weekday-based schedule) — bi-weekly only changes how often a *new* cycle starts, not how a cycle plays out once running
- [ ] If a bi-weekly challenge is somehow still unrevealed after a full 14 days (not just 7), confirm the force-reveal safety net still eventually fires — bi-weekly's staleness window is 14 days, not the 7 days weekly uses

**Recovering from a multi-day outage (not just a brief restart):** each stage's "is it time yet" check compares the real clock against that stage's exact scheduled instant (computed from the challenge's own `weekStart`), not "is today exactly the configured weekday" — so a stage whose entire scheduled day was missed (the bot was down all of Wednesday when hint 2 was due, say) still catches up once the bot is back, rather than being skipped forever. Catch-up happens one stage per hourly check, in order — it won't jump straight to the reveal and skip hints that never posted.
- [ ] With hint 1 already posted, simulate the bot being down through all of hint 2's scheduled day (e.g. edit `data/board_game_challenges.json`'s `hintsPostedCount` to stay at 1, then let the next hourly check land on hint 3's day or later) — confirm hint 2 still posts (late), instead of being silently skipped
- [ ] Continuing from the same scenario, confirm the *next* hourly check posts hint 3 (not the reveal) — each check advances exactly one stage, never skipping ahead
- [ ] Let checks continue normally from there — confirm the reveal eventually posts once hint 3 has gone out, completing the week with all 3 hints intact rather than a truncated one
- [ ] Confirm a normal, brief restart (seconds to minutes) is unaffected by this — hints still post at essentially their configured time, not measurably delayed by this change

**Recovering from hint 1 never posting at all (channel unavailable at creation time):** `startNewChallenge` creates the challenge record, then tries to post hint 1 — if the configured channel is unresolvable at that exact moment (e.g. deleted right after, or a stale value), the post silently fails and, without this fix, the challenge would sit stuck at `hintsPostedCount: 0` forever (`/challenge status` shows no hint text and a broken `#unknown` channel mention), since nothing else ever retries it. The scheduler now retries hint 1 on every check until it succeeds, and if the admin has since pointed `/admin challenge config` at a different channel, retries there instead of the channel that already failed (nothing was posted yet, so there's no consistency to preserve).
- [ ] Force this state to reproduce it: configure the channel to one you're about to delete, enable the feature, let hint 1's time pass with the channel already gone (or deny the bot's access to it) — confirm `/challenge status` shows a blank hint section and a broken channel mention, matching the bug
- [ ] Reconfigure `/admin challenge config` with a valid channel — confirm the *next* hourly check successfully posts hint 1 in the newly configured channel (not the old broken one), and `/challenge status` now shows it correctly
- [ ] Confirm subsequent hints/reveal proceed normally from there, using the corrected channel

**Falling back to cached game info when BGG itself is unreachable:** BGG occasionally 403s or 5xx's (`bgg.ts`'s `fetchXML` already retries a few times with backoff before giving up — see `src/utils/bgg.ts`), and if it's still down after those retries exhaust, `selectWeeklyGame` no longer just fails the cycle outright. It falls back to a random pick from *every* game cached in `game_info.json` (recency-filtered the same as a normal pick) — not just whichever ones happen to also be in the top-500 pool a live pick draws from, since that intersection is often close to empty by chance. `game_info.json` is populated by `/library add`/`/game` lookups, `/admin library syncall`/`backfilltop` (3.9d/3.9e), and — since this fallback was added — every one of the weekly challenge's own successful live picks, which are now saved back into the same cache (`force:true`, so a stale cached entry always gets refreshed by a newer live pick) purely as a side effect of succeeding normally; no separate admin action is required for coverage to grow over time. A cached entry may or may not have categories/mechanics/year/designer/publisher on file depending on when/how it was cached — generateClues already treats each of those as optional, so hint 1/2/3 simply show whatever facts the cached entry actually has (only falling back to "That's all the data we've got — good luck!" for hint 3 if none of the three are present). If nothing in the entire cache happens to be eligible, the cycle is skipped for this period exactly as it already was before this fallback existed (same as the "no BGG catalog entries available" case).
- [ ] With BGG unreachable (or `getBGGGame` mocked/forced to throw) and at least one non-recently-played game present anywhere in `game_info.json` (doesn't need to be in the top-500 pool), reach hint 1's moment — confirm a challenge still starts using that cached game
- [ ] With a cache entry that has categories/mechanics/year/designer/publisher on file (e.g. previously synced via `backfilltop` or a past successful live pick), confirm the resulting hints show those facts, not just player count/duration/weight
- [ ] With a cache entry missing those richer fields (e.g. one only ever added via `/library add` before this feature existed), confirm hint 3 falls back to "That's all the data we've got — good luck!" rather than blank or an error
- [ ] With BGG unreachable and *nothing* eligible cached at all, confirm the cycle is skipped for this period (same behavior as an empty catalog pool) rather than crashing or posting a broken hint
- [ ] Once BGG is reachable again, confirm a normal live pick succeeds and is itself saved into `game_info.json` (check for a new/updated entry matching its BGG id) — this is what grows fallback coverage over time without needing `backfilltop`
- [ ] Force `game_info.json`'s write to fail during a successful live pick (e.g. a temporary storage error) — confirm the challenge still starts normally with the live data; a caching failure must never block the cycle that just succeeded

**Duplicate-challenge guard (defense in depth):** a challenge's id is deterministic (`<guildId>-<weekStart>`), and every lookup by id (`recordHintPosted`, `revealChallenge`, `getChallenge`) resolves to whichever matching record comes first — so two challenges ever sharing an id would silently orphan one of them with no error anywhere (this happened once in production, from a since-fixed bug). The scheduler's own "already started this period" check is the primary defense; `createWeeklyChallenge` itself now also refuses outright to create a second record with an id that already exists, throwing instead — a backstop in case that primary check is ever bypassed by some other bug or race.
- [ ] This is normally unreachable through the bot's own UI (there's no way to force two challenges into the same period through legitimate use) — verified at the unit level instead: `createWeeklyChallenge` called twice for the same guild+weekStart rejects the second call rather than creating a duplicate or silently overwriting the first
- [ ] If this guard is ever tripped in practice (e.g. surfaced via a future bug), confirm it shows up as a clear `[BoardGameChallenge] Schedule check failed for guild <id>` error in the logs rather than crashing the bot or silently corrupting data

**Cleaning up the previous cycle's posts (`cleanup_old_posts`, off by default — see 3.9s):** when enabled, the moment a brand-new cycle starts, the bot deletes the immediately preceding cycle's hint 1/2/3 and reveal messages from the channel, so it doesn't accumulate every past cycle's posts. Off by default — some communities like keeping a scrollback of past answers. Best-effort: a message that's already gone (deleted by a mod, message too old for the bot's access, etc.) or a missing Manage Messages permission is logged and skipped per-message, never blocking the new cycle from starting.
- [ ] With `cleanup_old_posts:false` (the default), let a full cycle complete and a new one start — confirm the previous cycle's hint/reveal messages are **not** deleted
- [ ] Set `cleanup_old_posts:true`, let a full cycle complete (hints 1-3 + reveal all posted), then let the next cycle start — confirm the previous cycle's hint 1, hint 2, hint 3, and reveal messages are all deleted from the channel right as the new hint 1 posts
- [ ] Confirm the pinned leaderboard message is **not** deleted by this — only the hint/reveal posts, since the leaderboard is meant to persist across cycles
- [ ] With `cleanup_old_posts:true` on the very first cycle ever run for a server (no previous challenge exists yet) — confirm nothing errors and hint 1 posts normally
- [ ] With `cleanup_old_posts:true`, manually delete one of the previous cycle's messages yourself before the new cycle starts — confirm the bot logs a warning for that one message and still successfully starts the new cycle (doesn't get stuck or skip hint 1)
- [ ] Turn `cleanup_old_posts:true` on for a server with several past (un-cleaned-up) cycles already in its history — confirm only the single most recent cycle's messages are deleted when the next new cycle starts, not every past cycle at once

## 4.10 BGG Library Auto-Resync

**What it does:** Every hour the bot looks for members whose linked BoardGameGeek collection is due for a re-sync (default every 7 days, per server — see `/admin library autosync`, 3.9e1) and pulls it in, adding any games or expansions that are **new since their last sync** to the group library. It never removes anything by itself, and a game a member deliberately removed with `/library remove` stays removed (it was already in their last BGG snapshot, so it isn't "new"). When a game that came from BGG has since **left** the member's BGG collection but is still in the library, the member gets a separate DM listing it with **🗑️ Remove** / **✅ Keep in library** buttons — nothing is removed unless they tap Remove, and a game is only ever asked about once (the sync that notices it also refreshes the stored snapshot). Entries the member added by hand (no BGG id) are never asked about. If BGG returns an **empty** collection for a member who had games last time, the sync does nothing that cycle — no adds, no questions, snapshot untouched — as a guard against BGG glitches that would otherwise wipe the snapshot and re-add games the member had removed. Only members who linked BGG **and have imported at least once** are synced — linking alone never fills a library. If something was added, the member gets a DM listing it; if nothing is new, or the sync fails, they hear nothing. It paces itself for BGG: at most 5 members per hourly run with a pause between them, longest-overdue first, and a failing member is retried after about 6 hours rather than every hour. Check Railway logs for `[BggAutoSync]` lines.

**Prerequisites:** a test member with a linked BGG account (1.6a) who has run `/library import bgg` at least once. To avoid waiting a week: set `/admin library autosync days:1`, edit that member's record in `bgg_accounts.json` so `lastSyncedAt` (and `lastSyncAttemptAt`) is 2+ days ago — or remove `lastSyncedAt` entirely — then add a game to their BGG collection and restart the bot (the sweep also runs on startup) or wait for the top of the hour.

- [ ] With the member due and a new game on their BGG shelf — confirm the game appears in `/library mine`, the member gets a DM naming it (with how to `/library remove` it and `/bgg unlink` to stop), `bgg_accounts.json` shows a fresh `lastSyncedAt`, and the logs show `[BggAutoSync] <user> (guild <id>): +1 games`
- [ ] Add a new **expansion** on BGG and sync — confirm it is added as an expansion (listed separately in the DM, absent from `/library list`)
- [ ] Sync again with nothing new on BGG — confirm no DM is sent, nothing is duplicated, and `lastSyncedAt` still advances
- [ ] `/library remove` a game you still own on BGG, then let the next sync run — confirm it is **not** re-added. Then run `/library import bgg` — confirm that one does bring it back (a manual import always offers everything)
- [ ] Remove a game from your BGG collection (it's still in the library) and sync — confirm the game is **not** removed on its own, and you get a separate DM: "…no longer in your BoardGameGeek collection, but … still in the group library", listing it, with **🗑️ Remove it** and **✅ Keep in library** buttons and the line "Nothing is removed unless you tap Remove"
- [ ] Tap **🗑️ Remove** — confirm the message changes to "✅ Removed **<game>** from the library", the buttons disappear, the game is gone from `/library mine`, and another member's copy of the same game is untouched
- [ ] Tap **✅ Keep in library** on a different proposal — confirm "👍 Okay — leaving them in the library", the buttons disappear, and the game is still in `/library mine`. Run the sync again — confirm it does **not** ask about that game a second time
- [ ] Take several games off BGG at once — confirm one DM lists them all (marking expansions), the button reads "Remove all N", and with more than 15 the list is cut off with "…and N more"
- [ ] Tap a button on an old question after already answering it (or one older than 30 days) — confirm "This question has expired — nothing was removed" and nothing changes
- [ ] Before tapping Remove, re-add the game yourself with `/library add` (typed by name, no BGG match) — confirm Remove then leaves your entry alone and says there was nothing to remove
- [ ] A library game you added by hand with no BGG link, or one you never owned on BGG, that isn't in your BGG collection — confirm it is never asked about
- [ ] A game you had already removed with `/library remove` that later leaves BGG — confirm no question is sent
- [ ] Disable DMs from server members and let a game leave BGG — confirm no question is sent, the game stays in the library, and only a warning is logged
- [ ] Simulate BGG returning an empty collection for a member who had games (e.g. temporarily set their linked BGG username to a brand-new empty account in `bgg_accounts.json`) — confirm no DM, no changes to the library, a warning in the logs, `lastSyncedAt` still advances, and the next hourly run does **not** ask BGG again; then restore the username and confirm normal syncing resumes without re-adding any game you'd removed
- [ ] A manual `/library import bgg` after games have left BGG — confirm it does not ask about or remove them (removal questions come only from the automatic sync)
- [ ] A member who linked BGG with `/bgg link` but never imported — confirm their library is never touched and no BGG request is made for them
- [ ] A member who imported **before** this feature shipped (stored BGG snapshot, but no `lastSyncedAt`) — confirm they are picked up on the next run
- [ ] A member whose last sync was less than the interval ago — confirm nothing happens for them (no BGG request)
- [ ] Set `/admin library autosync days:0` — confirm no member on that server is synced, however overdue; set it back and confirm syncing resumes
- [ ] On a server whose saved config predates the setting (never ran `/admin library autosync`) — confirm syncing still happens at the 7-day default rather than being silently off
- [ ] Make BGG fail for one member (e.g. block BGG or use a deliberately bad username) — confirm a warning is logged, `lastSyncedAt` is unchanged, no DM is sent, and the same member is **not** retried on the next hourly run but is after ~6 hours; confirm other members in the same run still sync
- [ ] Have more than 5 members due at once — confirm only 5 are synced in one run (longest-overdue first, ~5 seconds apart) and the rest follow in later hourly runs
- [ ] Have a due member leave the server — confirm no BGG request is made for them
- [ ] Disable DMs from server members on a due member — confirm their library is still updated and `lastSyncedAt` still advances, with only a warning in the logs
- [ ] Restart the bot right as the hourly check fires — confirm overlapping runs do not double-sync anyone (a second run is skipped while one is in flight)
- [ ] Run `/bgg unlink` for a synced member — confirm they are no longer synced

---
---

# Part 6 — General Edge Cases (Any Role)

Run through this section once, regardless of which tier you're testing.

- [ ] Run any command in a DM (outside a server) — confirm graceful failure
- [ ] Run `/game suggest` in a channel with no active event and no upcoming events — confirm "There are no upcoming events" message
- [ ] Attempt to RSVP to a cancelled event — confirm the embed is removed or no longer responds
- [ ] Suggest a game when the event's channel has been archived — confirm "no longer active" message
- [ ] Verify bot handles BGG being unreachable — confirm graceful fallback to local catalog or manual entry
- [ ] Confirm all ephemeral responses are only visible to the invoking user
- [ ] Search BGG for a game with an apostrophe or ampersand in its name (e.g. "Star Trek: Captain's Chair") — confirm it displays with a real apostrophe/ampersand, not raw HTML entities (`&#039;`, `&amp;`), in the search dropdown, the game lineup list, and the "Games to Bring" list
- [ ] Manually un-pin the game lineup or "Games to Bring" message in an event channel, then trigger any update to it (e.g. suggest/cancel a game) — confirm the bot re-pins it automatically rather than leaving it unpinned
- [ ] Run `/event list` — confirm each event's date/time renders as a Discord timestamp (shows in your local time, updates live rather than being frozen text)
- [ ] Start `/marketplace post sell` up to the price-selection step (a "Set Custom Price" button visible), restart/redeploy the bot, then click the button — confirm it still works instead of saying the session expired (regression: in-progress sell/trade drafts previously lived only in memory and were lost on any bot restart)

---

# 👥 Multi-Person Tests

This is the entire group of tests that need a second, distinct Discord identity — save this section for a session when a second tester is actually around, and knock it all out in one sitting. Grouped by tier first (which permission level the flow needs), then by which pairing you need to recruit within that tier.

---

# Part 5 — Multi-Person Tests

These test cases involve genuine back-and-forth between two distinct Discord identities, or a real join event — they can't be completed by one tester working alone, even with several test accounts on hand. Grouped by tier (5.1 is a Member-tier flow; 5.2 is a System/Automated flow), then by which pairing you need to recruit within that.

**Prerequisites:**
- A second, distinct Discord account (see the global Prerequisites section above — reusing one of your three test accounts is fine).
- For 5.1: a marketplace channel configured (`/admin marketplace config`, 3.9m), and one account with an active sell or trade listing posted (`/marketplace post sell`/`post trade`, 1.7a/1.7b).
- For 5.2: a welcome channel configured, and ideally an announcement channel too (`/admin welcome config`, 3.9j).

## 4.11 Facebook Board Game Challenge (Hints, Guesses, Reveal)

**What it does:** With `/admin challenge config facebook:true` (3.9s) and a connected Facebook Page (3.9u), the bot runs a second "Guess the Board Game" challenge on the Page. It uses the **same schedule** as the Discord challenge but a **different game**. Hints 1–3 and the reveal are posted as image cards with the clues and a BGG credit in the caption. The cards have their own dark navy and gold "game show" look, deliberately unlike the event flyer, and include:
- the flyer logo (3.9w);
- a "?" tile;
- "HINT N OF 3" progress pips;
- upcoming hints shown as locked panels with their unlock time;
- a Discord QR code, if an invite is set (3.9u);
- a "Powered by BGG" badge. People guess by commenting. About once a minute the bot checks the hint posts' comments:
- **Correct guess:** the bot **hides** the comment (it's then only visible to its author and their friends), then replies "✅ Correct! Your guess is hidden…". The reply is hidden along with the comment.
- **Close guess** (wrong, but shares a meaningful word with the title, e.g. "Pandemic" for "Pandemic Legacy: Season 2"): the bot **hides** the comment, like a correct one, so it doesn't tip off other readers. It then replies "🔥 So close! Part of your guess is right — keep going!…". It isn't counted as correct. The rules are the same as Discord's close guesses (1.12c).
- **Wrong guess:** the bot replies "❌ Not it — keep guessing!"
- **Base title shared by several games** (e.g. "Ticket to Ride"): the bot asks for the full title.

Guesses are judged by the same function as the Discord challenge, so a guess gets the same verdict on both platforms. The bot's replies are threaded under the guess, but they **can't @-mention the commenter**. Facebook only lets a Page tag someone by their ID, and with Standard Access the bot never receives commenters' IDs (see "anonymous" below).

It's **anonymous**: Facebook doesn't give the bot commenters' names, so there's no leaderboard. Hint posts 2 and 3 and the reveal report how many correct guesses there have been. The reveal shows the answer, the game's box art, the count, and a link to the Discord version for points.

**Prerequisites:** the Page token must include `pages_read_user_content` and `pages_manage_engagement` as well as `pages_manage_posts` (3.9u). Testing needs at least one commenter **without** a role on the Meta app, to see the real anonymous behaviour. To avoid waiting days, set a near-term schedule with `/admin challenge config` (e.g. `frequency:daily` with consecutive hours).

- [ ] At hint 1's scheduled time, confirm a "Guess the Board Game — Hint 1 of 3" image post appears on the Page. Confirm the caption lists hint 1, explains how to guess, gives the reveal time, links the Discord invite (if set), and credits boardgamegeek.com.
- [ ] On that hint 1 card, confirm:
  - it looks clearly different from an event flyer (navy and gold, "?" tile);
  - Hints 2 and 3 appear as locked panels showing their scheduled unlock day and time;
  - the Discord QR code scans to the invite.
- [ ] With the Discord challenge also on, confirm the two tracks use **different** games this cycle (compare the two reveals afterwards)
- [ ] Comment a wrong guess — within about a minute, confirm the Page replies "❌ Not it — keep guessing!" and the comment stays visible to everyone
- [ ] Comment just one main word of a multi-word answer (e.g. "Pandemic" for "Pandemic Legacy: Season 2") from a second account — within about a minute, confirm:
  - the commenter sees their comment and the "🔥 So close!" reply;
  - logged out or from an unrelated account, neither is visible;
  - the next hint's correct-guess count doesn't include it.
- [ ] Comment the correct answer from a second account — within about a minute, confirm:
  - logged out or from an unrelated account, the comment and the bot's reply are **not visible**;
  - the commenter still sees their comment **and** the "✅ Correct!" reply.
- [ ] Comment just the shared base of a multi-game title (if the answer has one) — confirm the "🤔 That could be more than one game" reply
- [ ] At hint 2 and hint 3, confirm new posts appear with every hint so far, and the caption reports the correct-guess count so far ("Nobody has solved it yet" if none)
- [ ] Comment on an **older** hint post of the same cycle — confirm that guess is still answered
- [ ] At the reveal time, confirm a reveal post shows "THE ANSWER WAS …", the box art, the correct-guess count and the Discord QR code, with the BGG link in the caption. Confirm later comments on the hint posts are no longer answered.
- [ ] Confirm the reveal is dated: the card shows "Revealed <Month Day, Year>" and the caption's first line ends "(revealed <Month Day, Year>)", using the server's timezone. A reveal posting just after midnight UTC on an evening in the Americas should still show that evening's date.
- [ ] With `cleanup_old_posts:true` (3.9s), when the **next** cycle's hint 1 posts, confirm the previous cycle's three Facebook **hint** posts are deleted from the Page and its **reveal post is kept**. With it off, confirm nothing is deleted.
- [ ] Remove the Page's token env var while the challenge is on — confirm nothing posts, the bot doesn't crash, and Railway logs show "[FacebookChallenge] Skipping guild … env var isn't set"
- [ ] Turn the Facebook challenge on with the Discord challenge **off** — confirm the Facebook one still runs on the configured schedule

## 5.1 Buyer + Seller — Marketplace Negotiation *(Member-tier flow — neither side needs an elevated role)*

### 5.1a "I'm Interested" button flow

**What it does:** Buyer clicks button, modal opens, an offer is submitted, seller is notified. Firm-price listings also show a "Buy It Now" button that skips the seller-review step entirely — see the dedicated subsection below.

**Fixed-price sell listing:**
- [ ] Click "I'm Interested" on a firm-price listing — confirm modal opens with a message field only (no offer amount field)
- [ ] Submit the modal — confirm seller gets a DM notification headed "New offer on your **{item}** listing:" with **Accept/Deny only — no Counter button**, since a firm price has nothing left to negotiate
- [ ] Confirm the DM buttons disappear and a result stamp appears after the seller acts

**"Buy It Now" (firm-price listings only):**
- [ ] Confirm a firm-price listing shows **both** a "⚡ Buy It Now" button and the "🤝 I'm Interested" button; confirm a negotiable sell listing or a trade listing shows only "I'm Interested" (no Buy It Now)
- [ ] Click "Buy It Now" — confirm an ephemeral confirmation prompt appears naming the item and price, with Confirm Purchase / Cancel buttons, and a note that this is final
- [ ] Click "Cancel" — confirm the prompt updates to "Purchase cancelled." and the listing is untouched (still active, no offer created)
- [ ] Click "Confirm Purchase" — confirm: the listing is immediately marked 🔴 Sold (no seller review step); the buyer's prompt updates to "✅ Purchase confirmed! **{item}** is now marked as sold."; the seller gets a DM ("⚡ {buyer} just bought **{item}** with Buy It Now for {price}!") without ever seeing an Accept/Deny prompt; a "⚡ Sold instantly!" post appears in the forum thread before it archives
- [ ] If the seller has the item in their `/library`, confirm their Buy-It-Now DM includes the "remove it now that it's sold?" prompt and buttons, same as the regular Accept flow
- [ ] With an existing pending "I'm Interested" offer from a different buyer on the same firm listing, click "Buy It Now" as a third user and confirm — confirm the original offer's buyer gets a "sold to someone else via Buy It Now" DM and their Accept/Deny DM prompt is closed out (🔒 Closed), exactly like a regular Accept would do
- [ ] Attempt "Buy It Now" on your own listing — confirm "You can't buy your own listing" error
- [ ] Attempt "Buy It Now" on a listing that's already sold/closed — confirm "This listing is no longer available"
- [ ] Simulate two people confirming a purchase on the same listing back-to-back (e.g. two browser tabs / two accounts clicking Confirm Purchase in quick succession) — confirm only the first succeeds and the second gets "this listing is no longer available — someone else may have just bought it" instead of a duplicate sale

**Negotiable sell listing:**
- [ ] Click "I'm Interested" on a negotiable listing — confirm modal shows asking price as reference and an offer-amount field labeled "Your offer"
- [ ] Enter an offer amount and submit — confirm the offer is posted in the forum thread (public mode) or private thread (private mode), using the same "New offer on your ... listing" wording as the firm-price case above (there's no separate "bid" wording anywhere anymore)
- [ ] Confirm seller gets DM with the offer amount and Accept/Deny/Counter buttons
- [ ] Confirm listing status updates to 🟡 Pending in the forum post
- [ ] Click "I'm Interested" again as the same user — confirm error: "You already have an open offer"
- [ ] Click "I'm Interested" as the seller — confirm error: "You can't make an offer on your own listing"

**Trade listing:**
- [ ] Click "I'm Interested" on a trade listing — confirm modal shows "What are you offering in exchange?" field instead of a price field
- [ ] Submit with offer text — confirm offer appears in the forum thread notification

**Edge cases:**
- [ ] As buyer, submit an offer amount of 0 or a non-numeric value on a negotiable listing — confirm graceful validation rather than a broken offer
- [ ] Have two different buyer accounts both open offers on the same negotiable listing — confirm the seller sees both as separate open offers and can act on each independently

### 5.1b Negotiation — Accept / Deny / Counter / Reply

**What it does:** Seller responds to offers with Accept, Deny, Counter, or Reply buttons sent via DM (or thread fallback if DMs are disabled).

**Accept:**
- [ ] Seller clicks Accept on an offer in their DM — confirm the DM message updates to "✅ Accepted — deal done!" with buttons removed
- [ ] Confirm listing status becomes 🔴 Sold (sell) or 🔴 Traded (trade) in the forum post — note the underlying status value is `sold` for both sell **and** trade listings (there's no separate "traded" status), but the displayed Status field and every message below use type-aware wording: "sold" for a sell listing, "traded" for a trade listing
- [ ] Confirm the listing post's "Price" field is replaced with a "Sold For" field showing what was actually accepted (the final negotiated amount if there was a counter, otherwise the buyer's original offer, or the asking price for a Buy It Now) — **not** the original asking price if it differed
- [ ] For a trade, confirm the "Looking For" field is replaced with a "Traded For" field showing the actual item the buyer offered
- [ ] Confirm the seller's ephemeral reply reads "Offer accepted! **{item}** is now marked as sold" for a sell listing, or "...marked as traded" for a trade listing
- [ ] Confirm buyer gets DM: "Your offer on **{item}** was accepted by {seller}!"
- [ ] If other open offers exist, confirm those buyers get DM: "Sorry, **{item}** has been sold to someone else" (or "...traded to someone else" for a trade listing), **and** confirm their outstanding Accept/Deny/Counter (or Accept Counter/Decline) DM prompt is edited to show "🔒 Closed — this listing has been sold to someone else." (or "...traded to someone else." for a trade listing) with its buttons removed
- [ ] With an outstanding counter on one of the other offers, confirm accepting a different offer also closes that counter's DM prompt (same 🔒 Closed message) rather than leaving it clickable
- [ ] Confirm a "Deal done!" conclusion post appears in the forum thread before it archives, using the same type-aware wording — "...is now sold" for a sell listing, "...is now traded" for a trade listing
- [ ] If the seller has the sold/traded item in their `/library`, confirm the follow-up removal prompt reads "...now that it's sold?" for a sell listing or "...now that it's traded?" for a trade listing
- [ ] Confirm forum thread is archived

**Deny:**
- [ ] Seller clicks Deny — confirm DM message updates to "❌ Declined — offer denied." with buttons removed
- [ ] Confirm buyer is notified
- [ ] If no other open offers, confirm listing reverts to 🟢 Active
- [ ] If other offers still open, confirm listing stays 🟡 Pending

**Counter (negotiable sell listings and trades only — see firm-listing note below):**
- [ ] Seller clicks Counter — confirm modal opens for counter amount and message
- [ ] Confirm DM message updates to "💬 Counter offer sent — waiting for response." with buttons removed
- [ ] Buyer receives DM with counter details and Accept/Decline buttons
- [ ] Buyer accepts counter — confirm buyer's DM updates to "✅ Accepted" with buttons removed; listing becomes Sold (using the same sold/traded type-aware wording as the Accept section above); seller is notified via DM, including the same library-removal prompt if applicable; any other open offers get the same sold/traded "someone else" messaging as Accept above
- [ ] Buyer declines counter — confirm DM updates to "↩️ Withdrawn" with buttons removed
- [ ] Countering one offer leaves any other open offers on the same listing untouched — confirm the seller can still Accept/Deny/Counter those independently

**Firm-price listings have no Counter at all:**
- [ ] On a firm-price listing, confirm the seller's DM never shows a Counter button — only Accept/Deny/Reply
- [ ] If a stale/old Counter button somehow gets clicked on a firm listing, confirm the bot replies "This is a firm-price listing — there's no price to counter" instead of opening a modal

**Reply (free-text question, not a decision — available on every listing, including firm-price ones where Counter isn't):**
- [ ] Before a counter has happened, seller clicks Reply on a buyer's offer and sends a message (e.g. "does it include the expansion?") — confirm the seller's DM updates to "💬 Reply sent — waiting for response." with buttons removed, and the buyer receives a DM with the message plus **Withdraw Offer** and **Reply** buttons only (no "Accept", since there's no counter for them to accept)
- [ ] Buyer taps Reply and answers — confirm the seller receives a DM with the buyer's answer and their normal Accept/Deny/Counter/Reply row (Counter omitted on a firm-price listing)
- [ ] Confirm sending a Reply does **not** change the offer's status, the listing's status, or strip any *other* outstanding offer's buttons — it's purely a message, not a decision
- [ ] Attempt Reply as someone who is neither the seller nor that specific buyer — confirm "Only the seller or the other party can reply"
- [ ] Attempt Reply on an offer that's no longer open (already accepted/denied) — confirm "This offer is no longer open" and no modal opens

**Interacting via DM specifically (not a forum-thread fallback):**
- [ ] Confirm Accept clicked from the seller's DM works (no "Listing not found" error) — this is the normal path since these buttons are always sent via DM first
- [ ] Confirm Deny clicked from the seller's or buyer's DM works (no "Listing not found" error)
- [ ] Confirm Counter clicked from a DM, and the resulting counter-offer modal submission, both work (no "Listing not found" error)
- [ ] Confirm Reply clicked from a DM, and the resulting reply modal submission, both work (no "Listing not found" error)

**Edge cases:**
- [ ] Disable "Allow direct messages from server members" on the seller's account before a buyer submits an offer — confirm the Accept/Deny/Counter prompt falls back to a thread instead of failing silently (per the "What it does" note above)
- [ ] Seller tries to act on an offer a second time after already accepting/denying it (e.g. a stale DM with old buttons) — confirm the bot replies "This offer is no longer open" and strips the stale buttons, rather than double-processing it

### 5.1c Negotiation modes (public vs. private)

**What it does:** `/admin marketplace config`'s `negotiation_mode` (3.9m) controls whether an offer/counter/reply's content (amount, offer text, message) is ever visible in the public marketplace channel, or DM-only end to end. Private mode does **not** create a separate private thread — it's DM-only: nothing with any offer content is ever posted to the public channel, only the listing post itself (which just shows status, e.g. 🟡 Pending, with no offer details). If the recipient's DMs are disabled in private mode, there is deliberately **no** public fallback (unlike public mode, which falls back to posting the Accept/Deny/Counter/Reply buttons in the channel when a DM fails) — the offer simply can't reach them until they re-enable DMs, since falling back publicly would leak content private mode is meant to keep off the channel entirely.

- [ ] With negotiation_mode=public: click "I'm Interested" — confirm the offer's amount/message is posted as a text-only notification in the public forum/text-channel post (visible to all), with Accept/Deny/Counter/Reply buttons going to the seller via DM only
- [ ] With negotiation_mode=private: click "I'm Interested" — confirm **no** offer content is posted to the public channel at all (the listing post only reflects the updated 🟡 Pending status); the seller receives the offer details and Accept/Deny/Counter/Reply buttons only via DM
- [ ] With negotiation_mode=private, send a Counter or a Reply — confirm neither the counter's amount/message nor the reply's message text ever appears in the public channel, matching the initial offer's behavior
- [ ] With negotiation_mode=public, disable DMs on the recipient's account, then send an offer/counter/reply — confirm the buttons (not the content, which already posted publicly per the bullet above) get posted to the public channel as a fallback so the recipient can still respond
- [ ] With negotiation_mode=private, disable DMs on the recipient's account, then send an offer/counter/reply — confirm there is **no** public fallback of any kind (no content, no buttons) — this is expected, not a bug; the sender isn't told the DM failed, so consider this a known limitation to flag rather than something the recipient can work around

**Edge cases:**
- [ ] 👑 As a server owner (who can always see channels via Discord's own `Manage Threads`/`View Channel` permissions), confirm you still cannot see any offer content in private mode either — it was never posted anywhere public to begin with, so there's no thread-visibility question the way there would be if it used a private thread

## 5.2 New Member Join — Welcome Flow *(System/Automated flow — triggered by a real `guildMemberAdd` join event, not a slash command permission tier)*

**What it does:** When a new member joins the server, the bot sends a welcome DM, posts a message in the configured welcome channel, and (if an announcement channel is configured) posts a separate public announcement with randomized "just slid into the server"-style flavor text and a "👋 Wave to say hi!" button other members can click.

- [ ] Have a second account join the server (a fresh account, or an existing test account you first kick and then re-invite) — confirm the welcome message is automatically sent to the welcome channel and to the new member via DM
- [ ] Confirm the welcome channel embed includes a link to the rules channel, Facebook group, and BGG group (if configured via `/admin welcome config`), plus a "📅 Events" field (not "Game Nights") pointing at the announcements channel, "🎮 Quick Actions" (`/hub`), "🏷️ Game Preferences" (`/myroles`), "📚 Browse the Library" (`/library list`), and "🎲 Suggest a Game" (`/game suggest`) fields — note it deliberately does **not** mention `/library add`, since a brand-new member shouldn't feel pressed to add their own games on day one
- [ ] Confirm the DM lists `/hub`, `/myroles`, `/library list`, and `/game suggest`, and points to both `/getting-started` and `/help` — and, like the channel embed, does not mention `/library add`
- [ ] With an announcement channel configured (`/admin welcome config announcement_channel:#general`), confirm the join also posts a short public embed there — flavor text like "🌊 @NewMember just slid into **\<server\>**!" with the new member's avatar, a member-count footer, and a "👋 Wave to say hi!" button
- [ ] Have a third account (not the new member) click "👋 Wave to say hi!" — confirm a public reply "👋 @Clicker waved to @NewMember!" appears in the announcement channel
- [ ] Have the new member click "👋 Wave to say hi!" on their own announcement — confirm an ephemeral "You can't wave to yourself" reply instead of a public post
- [ ] With `announcement_image_url` also configured, confirm the public announcement shows that image/GIF as its big embed image

**Edge cases:**
- [ ] Trigger a join with `/admin welcome config` left at defaults (no rules channel, Facebook URL, or BGG URL set) — confirm the welcome message still sends cleanly without a broken link or placeholder text
- [ ] Disable DMs on the joining account beforehand — confirm the channel post still happens even if the DM can't be delivered
- [ ] With no announcement channel configured, confirm no public announcement is posted and the rest of the join flow (welcome channel + DM) is unaffected
- [ ] For servers that also want Discord's exact native "just slid into the server" join message with its own built-in wave button, enable it separately via Server Settings → Overview → "Send a random welcome message when someone joins this server" (requires a System Messages Channel) — this is independent of the bot and not something `/admin welcome config` controls
- [ ] With an announcement channel configured but deleted/inaccessible, confirm the join still completes (welcome channel post + DM still happen) and the bot logs a warning rather than crashing
