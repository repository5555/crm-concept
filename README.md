# Ironside CRM — demo

A fast, good-looking demo CRM for a fictional tool & supply store
(**Ironside Tool & Supply**, Columbus, OH). No build step and no
dependencies: plain HTML, CSS and JavaScript.

## Run it

```powershell
node server.mjs
```

Then open http://localhost:5180. (In Claude Code the `demo-crm` entry in
`.claude/launch.json` starts the same server.)

## What's inside

- **Today** — each rep's queue: overdue / today / this week to-dos, a quick
  "add a to-do" line that understands *"Call Kara at Ridgeline Friday about the
  quote"*, and **alerts** raised by tag rules (log, turn into a to-do, or
  dismiss). Switch rep at the top.
- **Impact 10** — *what should I be doing right now, and why?* The yellow
  ⚡ button (top right, the banner on Today, "Impact 10" under More on a
  phone, or `I`) shows a rep's **ten best moves**, ranked by what's at stake:
  late promises, money slipping away, quotes waiting on a yes, new leads,
  customers trying something new, top accounts nobody has called. Every card
  spells out **why it's on your list** in plain words, **the goal**, what to
  **say**, and the dollars involved. Big buttons: Call → "How did it go?"
  (Talked / Left voicemail / No answer — a missed call sets a try-again
  reminder two days out), Done, Log it, Tomorrow, or ✕ for "not needed", all
  with Undo. Finish the ten and **Give me 10 more** lines up the next round.
  Work done in the full CRM ticks cards off automatically. On a phone, swipe
  left for tomorrow or right to finish a to-do.
- **Weekly briefing** — every Monday-style recap for a rep or the team: last
  week's sales vs a usual week, touches, the quarter goal, what changed (first
  buys, big orders, sharp drops, accounts going quiet), this week's to-dos, and
  the **top 5 accounts to call** with the reasons and a suggested question.
  Copy it as text for an email, or print it. A banner on Today flags it once a
  week.
- **Rep scorecard** — each rep side by side: touches (and mix), to-dos done,
  overdue, A & B account coverage, book sales, quarter goal vs pace, growing vs
  shrinking; plus a detail panel with weekly touches and accounts going cold.
  The demo goal is the same quarter last year + 8%.
- **Log activity** (`L` anywhere, or the + button on phones) — call / email /
  text / visit / note, timestamped automatically, a one-line note with quick
  outcome chips, and an optional next to-do (tomorrow, 3 days, next week…).
  Notes are deliberately short — call recordings can summarise later.
- **Activity log** — everything logged, by day, filterable by type, rep and
  date, with touches per rep.
- **Tags** — behaviour tags that update themselves: first-time brand,
  category or SKU, spend down big over 30 days, quiet 30 / 90 days, growing,
  shrinking, big orders, no touch in 45 days — plus hand-picked tags. Build your
  own by describing it (*"electricians who haven't ordered in 60 days"*) or
  picking a rule. Filter accounts or the map by any tag.
- **Pulse** — performance of the whole book or a slice (rep, distance ring,
  industry): revenue by month, trend mix (growing / steady / shrinking / new /
  lapsed), biggest movers, category momentum and each distance ring.
- **Market** — total addressable market (TAM) and share of wallet. Each
  customer's yearly market is estimated from crew size × what that kind of
  business typically spends per person on what we sell (split by category);
  share = our last 12 months ÷ that. The page leads with the finding (*"We win
  20% of what our customers spend on tools"*), one bar for the whole wallet
  (ours / room with customers / open leads), a **Where the room is** scatter
  (market size vs share — the *Grow share* corner is big and mostly someone
  else's), share and room by distance ring, category, industry and rep, and
  every customer ranked by room to grow. Each account profile has a **Share of
  wallet** section with its category gaps; the map has a **Share** colour mode
  (pin size = market); Impact 10 adds a *Grow share* reason. Benchmarks live
  in `src/tam.js`.
- **Simple / Nerd mode** — one switch in the top bar (on a phone: More). Simple
  shows a rep four places in plain words: **Home** (your next move with what to
  ask, today's list, customers who need you), **My customers** (who needs a
  call, who's buying more or less, who's gone quiet), **Map & route**, and
  **Marketing** in four steps (pick who → what they get → send it → who
  bought). Opening a customer shows a one-screen card: what's going on, what
  to do next, who to call. Nerd mode is everything else. Both read the same
  data and run the same calculations (`src/mode.js`, `src/views/simple.js`,
  `src/views/simple-marketing.js`), so a change shows up in both.
- **Marketing campaigns** — every tag and list is an audience, and each gets a
  ready-made journey (welcome, win-back, restock nudge, new-from-brand,
  switch & save, VIP + Pro Day, season check-up, save the account…) laid out
  on a customer-journey board. A campaign page shows the steps (email, text,
  postcard, event invite, rep call or visit), a preview written to each
  customer, and a one-click launch that puts rep steps on their Today list and
  Impact 10. Results: who bought, what, which touch came before, and the extra
  sales against what they'd have bought anyway. Non-buyers become a tag (and the
  next campaign) in one click; each customer's profile shows their campaigns.
  A built-in **demo tour** walks the whole loop — see `docs/marketing-demo.md`.
  Opens, clicks and campaign-driven purchases are simulated for the demo.
- **Route planning** — the map's **Route** tab plans the day: pick stops (tap
  a pin → *Add to today's route*, or *Build it from my Impact 10*), and it puts
  them in the shortest loop out of the store and back, with drive time per leg,
  arrival times, miles and when you're back. It suggests customers worth a
  stop on the way (with the extra minutes), flags a better order, and hands
  off to Google Maps directions or copies the day as text. Impact 10 has a
  *Map my stops* button. Drive times are estimates from distance (no map API);
  the logic lives in `src/route.js`.
- **Map** — the store at the centre with distance rings; pins coloured by
  trend, recency, tier or brand; each ring shows count, spend, trend and mix.
- **Accounts, Contacts, Leads, Opportunities** — searchable, sortable lists
  with trend sparklines, tags, last touch and next to-do; full profiles with a
  24-month performance chart, "why it's tagged", and an activity timeline.
- **Ask for a list** — type or **say** a request such as *"growing accounts
  within 10 miles"* or *"DeWalt customers who never bought Milwaukee"*
  (Ctrl K anywhere, `V` to speak, or the Lists page).
- **Keyboard** — `I` Impact 10, `L` log, `V` voice, Ctrl K / `/` search & ask, `G` then
  `T B Y P R K M A C L O G S E` to jump, `N` new record, `D` day/night, `?` for all.

**Trend** compares an account's last 6 months with the same 6 months a year
earlier (±35% = growing / shrinking). Voice input uses the browser's built-in
speech recognition (Chrome / Edge / Safari; Chrome sends the audio to Google to
transcribe). It needs `localhost` or https.

## Demo data

`data/seed.json` is generated by `node scripts/generate-data.mjs`
(deterministic): 100 accounts with AI-enrichment-style profiles and ~3 years
of purchase history (power tools, compressors, generators, pressure washers,
material handling and more), ~200 contacts, ~630 logged activities, ~130
to-dos, 12 tags, 8 saved lists, 32 leads and 46 opportunities. All companies
and people are fictional; phone numbers use the reserved 555-01xx range.
Product brands are real tool brands.

Edits are saved in the browser (localStorage). The ↻ button in the sidebar
restores the original demo data. Dates shift automatically so the data always
looks current.

To move the store, edit `src/config.js` and re-run the generator.

## Plugging in Claude later

The "Ask" box uses a rule-based parser today. See
[docs/claude-integration.md](docs/claude-integration.md) for the switch and
a ready-to-adapt server endpoint.

Map tiles © OpenStreetMap contributors.

## Publishing

Before committing a release, run `node scripts/stamp.mjs`. It stamps every
script import and the stylesheet with a version taken from the code, so
browsers load the new files instead of a cached copy.
