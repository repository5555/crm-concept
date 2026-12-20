# Marketing campaigns — demo script

Three short demos for a marketing audience. Start at **Marketing** in the
sidebar: fourth from the top, with the megaphone icon (or press `G` then `E`). Before each run, click **Reset demo** on the
Marketing page so the numbers come out the same every time.

> Everything here is demo data. Opens and clicks are simulated, and so are the
> purchases a campaign causes. Each "who bought" row is a real order in that
> customer's purchase history, so every screen in the CRM agrees.

---

## Demo 1 — The loop, in 5 minutes (use the built-in tour)

Click **Take the demo tour**. It moves the app for you, one step at a time.

1. **The customer journey board.** "Every tag and list is an audience, and
   every audience already has a campaign." Walk left to right: Just started →
   Growing → Sell more of what they need → At risk → Gone quiet → Programs.
2. **A finished campaign: Win them back** (Quiet 90d, 21 customers).
3. **Did it work?** 5 of 21 placed an order (24%). Without the campaign
   we'd expect 0%, so it brought in **+$9.3k** on about $500 of cost.
   *Talking point:* we measure by purchases, not opens. Live, a 10% hold-out
   group gives the "would have bought anyway" number.
4. **Who bought.** For each buyer: what they bought, when, and which touch came
   right before the sale. The dots are that customer's journey.
5. **Close the loop.** One click makes the non-buyers into a tag. That tag
   gets its own follow-up campaign.
6. **Launch a new one: Switch & save to Milwaukee** (DeWalt shops that have
   never bought Milwaukee). Show the journey and the email preview. Switch to
   "Preview as" another customer: the name, rep and shop change.
7. **Launch.** 12 rep visit tasks land on the reps' lists.
8. **Fast-forward 30 days.** 3 of 12 shops switch, bringing in +$2.3k.

## Demo 2 — "Your list becomes a campaign"

1. In the search bar, type a list request, for example
   *"contractors within 10 miles who bought generators"*, and save it as a list.
2. Open **Marketing**. The new list is already on the journey board with a
   matching campaign (here, *Season check-up: generators*).
3. Open it, switch a step off, preview the text message, and launch.
4. On the list's own page, the **Campaign** button shows it's running.

## Demo 3 — Marketing and sales on the same page

1. Launch **Save the account** (the *Shrinking A/B* tag). Its first step is
   a rep call on day 0.
2. Open **Today** or **Impact 10**: the calls are there, due today, with the
   talk track.
3. Open any customer in the campaign. Their profile has a **Campaigns**
   section showing each campaign they were in, how far they got, and what they
   bought.

---

**Ideas this borrows from what marketing teams already run:** welcome
journeys, win-back with an offer, replenishment ("time to restock?") nudges,
new-product launches to existing brand buyers, competitive switch with
trade-in, VIP thank-you with an event invite, seasonal service check-ups, and
"save the account" plays that start with a human call. The playbooks live in
`src/campaigns.js`.
