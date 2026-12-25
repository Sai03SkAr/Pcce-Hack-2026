# Pedhi live demo: 1 laptop + 2 phones

The story: **Naik Traders**, a family hardware business with three branches in Goa (Margao, Ponda, Mapusa), with 90 days of history. All three devices share one set of books, so whatever happens on one shows up on the others within about 8 seconds. The screen flashes green when it refreshes. That is the "live" moment to point at.

## The three devices

| Device | Open | Sign in as | Who they are in the story |
|---|---|---|---|
| **Laptop** (projector) | the 8 tabs below, on `http://localhost:3100` | **Suresh Naik**, owner · `suresh123` | The owner's control room |
| **Phone 1** | the phone link | **Raju Gawde**, staff at Ponda · `raju123` | The counter boy |
| **Phone 2** | the phone link | **Rohan Naik**, son, runs Mapusa · `rohan123` | The branch manager on WhatsApp |

**Phone link (both phones):** https://centers-larry-indices-radar.trycloudflare.com

- The link is kept alive by `pedhi/scripts/meta-link.sh`. If the link dies, the script starts a new one and prints it as `link: https://…`. Open the new one on the phones.
- Fallback without internet: put both phones on the laptop's hotspot and open `http://<laptop IP>:3100`. Get the IP with `ipconfig getifaddr en0`.
- On each phone, open the link in Chrome, sign in, and use **Add to Home screen** so it opens full-screen like an app.

## Laptop tabs, left to right

| # | Tab | Opens |
|---|---|---|
| 1 | **Today** | `/` |
| 2 | **Stock** | `/inventory` |
| 3 | **Sales** | `/sales` |
| 4 | **Stock plan** | `/inventory/plan` |
| 5 | **Udhaar** | `/customers` |
| 6 | **Ask Pedhi** | `/ask` |
| 7 | **Books** | `/books` (its own sub-tabs: Day Book, Ledgers, P&L · Balance Sheet, GST, Bank reco, CA pack) |
| 8 | **Day close** | `/closing` |

## 10 minutes before

1. Laptop: Pedhi running on 3100, and `./scripts/meta-link.sh` running in another terminal.
2. The current data is ready as it is. Only if you rehearsed (and so already did the transfer, bills, etc.), press **Reset demo data** at the bottom of the left sidebar, then sign in again and reload the tabs.
3. Phone 1: sign in as Raju. Phone 2: sign in as Rohan, keep it on **Today**.
4. On every device, tap **EN** at the top so the whole app is in English (Raju and Suresh start in Hindi). The laptop is already switched.
5. Zoom the laptop browser so the back row can read it.

---

## The run (about 9 minutes)

Each step: **where**, **what to do**, **what to say**.

### 1. One login per person · Laptop, sign-in screen (30 s)
**Do:** show the person list before signing in: owner, family, manager, staff, CA.
**Say:** "Everyone in the family business has their own login and password. Staff see only their branch and never see profit. The CA can read the books but can't enter bills."

### 2. The morning brief · Laptop tab 1, Today (45 s)
**Do:** read the brief card at the top. Point at the **EN / हिं** switch: the same brief also comes in Hindi for family members who prefer it.
**Say:** "Every morning at 7 the owner gets this on WhatsApp. Yesterday's sales against a normal day, then the problems ranked by rupees at stake. Here: Mapusa sales are down because ACC cement ran out there, while Ponda is sitting on 46 days of it."

### 3. One tap fixes it: the stock hand-off, live · Laptop → Phone 1 → Phone 2 → Laptop (1 min 30 s) 🔴 LIVE
**Do:**
1. Laptop, Today: press **Transfer 337 bag from Ponda**. ("Asked. The sending branch has been told.")
2. Phone 1 (Raju, Ponda): within seconds a gold banner appears on every screen, **"Send 337 bag ACC Cement to Mapusa. Asked by Suresh Naik"**, and the bell shows 1. It is also in his WhatsApp. When the truck leaves, press **Sent**. Ponda's cement drops by 337.
3. Phone 2 (Rohan, Mapusa): the banner says **"337 bag ACC Cement is coming from Ponda"**. When it arrives, press **Received**. Mapusa now has 337 bags.
4. Laptop: the bell lights up: **"✅ Done: Mapusa received 337 bag ACC Cement from Ponda (checked by Rohan Naik)"**. Click the bell to show the full trail: asked → sent → received, with who and when.
**Say:** "The owner decides in one tap. Pedhi tells the right person at Ponda, the stock leaves only when they say it left, arrives only when Mapusa confirms it, and the owner hears back. No phone calls, and no stock that disappears on the way."

### 4. A counter bill, live · Phone 1 → Laptop tab 3, Sales (1 min) 🔴 LIVE
**Do:** Phone 1: **New bill** → customer Dhavalikar → 10 bag ACC cement → udhaar → Save. (In a quiet room, tap the mic and say it instead.) Laptop: switch to **Sales**; the bill appears with "Raju · Ponda".
**Say:** "Raju bills at the counter, on his phone. The owner sees it in seconds, and the customer's udhaar, the stock and the accounts all moved together."
**Then the trust rules:** on Phone 1, try a bill above a customer's credit limit, or more stock than Ponda has. Pedhi refuses and explains why. "Rules the owner sets, enforced at every counter."

### 5. Billing on WhatsApp, with approval · Phone 2 → Laptop tab 3, Sales (1 min) 🔴 LIVE
**Do:** Phone 2 (Rohan): open **WhatsApp** from the menu and type **Kamat ko 5 bori ACC cement udhaar**. (Mapusa can sell cement again because of step 3.) Pedhi reads it back and asks to confirm. Reply **haan**. Laptop **Sales** shows the bill. Then type **undo** on Phone 2 and watch it disappear from Sales.
**Say:** "Families already run the shop on WhatsApp. Pedhi reads a loose Hinglish message, shows it back, and saves only when the person says yes. Undo takes it back."

### 6. Goods it has never seen · Phone 2 → Laptop tab 2, Stock (45 s) 🔴 LIVE
**Do:** Phone 2: **50 bag Dalmia cement aaya exp 03/2027** (quantity first). Pedhi doesn't know Dalmia, so it asks: "*Dalmia Cement* is new… Add it?" and copies GST 18% and the unit from a similar cement. Reply **YES 390 350** (selling price, buying price). It shows the stock-in bill; reply **haan** to save. Laptop **Stock**: search Dalmia, 50 bags at Mapusa with a use-by date.
**Say:** "It never guesses. A new item is only created after a person approves it."

### 7. What to order, what expires, what earns · Laptop tab 4, Stock plan (45 s)
**Do:** walk down the page.
**Say:**
- "**Order now:** what runs out before the supplier can deliver, how much to order, grouped by supplier, with the order message ready to send on WhatsApp."
- "**Expiring:** 13 bags of Birla White at Ponda expire in 6 days. Sell those first."
- "**What sells, what earns:** stars to never run out of, crowd-pullers to negotiate, and stock that hasn't moved in 60 days."

### 8. Getting paid · Laptop tab 5, Udhaar → Phone 2 (1 min)
**Do:** tab 5 **Udhaar**: show who owes what and for how long, then press **Remind all 3 overdue**. Each message carries a UPI link for the exact amount. Then on Phone 2 (Rohan): **Udhaar** → Lobo Contractors (Mapusa's overdue customer) → **Share khata** → open the link. (Do this on the phone: the link uses the address of the device that makes it, and the laptop's is only reachable from the laptop.)
**Say:** "Three contractors owe ₹1.7 lakh, over 45 days old. One tap sends each a reminder with a payment link. And the customer gets a private statement page, only their own bills, no app to install."

### 9. Ask anything, but only what you're allowed · Laptop tab 6 → Phone 1 (45 s)
**Do:** laptop: ask **Which branch made the most profit this month?** It answers from the books and shows the numbers behind it. Phone 1 (Raju): **Ask Pedhi**, the same question.
**Say:** "The owner gets profit by branch. Raju asks the same and gets sales, not profit. The AI never sees what the person isn't allowed to see, and every number comes from the books, not from the AI."

### 10. Books a CA accepts · Laptop tab 7, Books (1 min)
**Do:** in **Tell Pedhi**, tap the example **Goa Cement se 200 bag ACC cement liya udhaar** → Fill → Save. Then click the sub-tabs: **Day Book** (every bill from the counter and WhatsApp is already a voucher), **P&L · Balance Sheet** (including branch P&L), **GST** (what to pay this month).
**Say:** "Plain sentences become Tally-style vouchers. That purchase added stock, claimed GST input credit and recorded what we owe the supplier. Profit, balance sheet and GST are always up to date, not at month end."

### 11. Closing the day · Laptop tab 8, Day close (30 s)
**Do:** enter the counted cash a little less than expected and close.
**Say:** "If the cash is short, it's booked and flagged. Pedhi already caught a pattern: cash short at Ponda on three Tuesdays, same person closing."

### 12. The CA signs off · Laptop tab 7, Books → CA pack (40 s)
**Do:** sign out, sign in as **CA Prakash Kamat** (`prakash123`), go to **Books → CA pack**. Show the Tally XML and Excel downloads, then press **Sign off** for last month. Try to change anything in that month: refused.
**Say:** "The CA downloads everything in Tally format, reviews it, and signs off. That month is then locked for everyone."

### 13. Any business, in 30 seconds · Phone 1 (30 s)
**Do:** Phone 1: sign out → **Set up your business** → Pharmacy → name, owner, mobile, password, branches → done.
**Say:** "It isn't built for one shop. A pharmacy, a kirana, a clothing store sets itself up in under a minute, with its own books and starter items."

**Close:** "Your business already runs on WhatsApp. Now it answers back. Thank you."

---

## If a judge asks

- **"Is the WhatsApp real?"** "The WhatsApp screen runs the exact code the live number uses. Live WhatsApp runs on Meta's WhatsApp Cloud API: it checks Meta's signature on every message and answers only registered staff numbers. Meta's free test number needs a public web link, which isn't reliable on hackathon Wi-Fi, so on stage we show it in-app."
- **"What does the AI do?"** "It reads loose Hinglish and writes the brief in plain words. Every number comes from the books through code, and if the AI is down, the rule-based reading and the brief still work."
- **"Tally?"** "Ledgers follow Tally's groups, and the CA pack exports Tally XML vouchers."
- **"Is the data safe?"** "Passwords are hashed, the sign-in is signed so nobody can pretend to be someone else, five wrong tries lock the account, every change is logged in Activity, and the CA's sign-off locks a period."
- **"How do you make money?"** "Free for one shop, ₹499 a month for books, GST and WhatsApp, ₹299 per extra branch, ₹299 for the AI, plus opt-in offers from cement and paint brands beside the reorder list."

## If something breaks

| Problem | Do this |
|---|---|
| Phones can't open the link | Check the terminal running `meta-link.sh` for a newer `link:` line, or use the hotspot fallback above |
| A screen didn't update | Pull down to refresh. Pedhi checks for changes every 8 seconds |
| A step already happened (e.g. the transfer, in rehearsal) | **Reset demo data** at the bottom of the left sidebar, then reload |
| Someone is locked out | Wait one minute (five wrong passwords) |
