# Taking Pedhi live

How to put Pedhi on the internet, get real shops using it, and learn whether the market wants it. Updated 26 December 2026, after a full test of the app and a practice install on a blank Ubuntu server.

## The short version

1. **Start with 3 to 5 shops you know**, not a public launch. Run them for four weeks.
2. **One small server in Bangalore is enough.** About **$12 a month** (roughly ₹1,100 at ₹90 to the dollar; check today's rate), plus a domain name.
3. **Launch without real WhatsApp first.** Billing, stock, udhaar and books all work without it. Bills and reminders open in the shop's own WhatsApp with one tap, for free.
4. **A chartered accountant must check the GST and books before any shop files a return from Pedhi.** This has not happened yet.
5. **Only people with your invite code can sign up.** Open it to everyone after the pilot, once mobile numbers are checked by OTP.

---

## 1. Is Pedhi ready?

**Ready for a small pilot with shops you support personally. Not ready for open sign-up or for filing GST returns unchecked.**

### What was tested

| Check | Result |
|---|---|
| Automated tests of the rules (stock, udhaar, GST, books, permissions) | All 41 pass |
| Every screen opened as all five roles, on a laptop and a phone size | 318 page loads, no errors |
| Five new shops at the same time (grocery, cloth, hardware, pharmacy, wholesale), in four states | All 55 steps work |
| A Pune shop from sign-up to day close, and a second shop trying to see its data | All 23 steps work |
| The Naik Traders demo story, four people signed in at once | All 16 steps work |
| 60 people billing at the same moment | 600 bills in one second, stock exact, no bill number repeated |
| The server set-up in section 4, on a blank Ubuntu 24.04 machine | Works, including a reboot, a restore, an update, and a broken update that undid itself |
| The AI (Groq): questions, a Hinglish message, the morning brief | Works |

Not tested: a real phone, a real receipt printer, real WhatsApp messages (Meta's token has expired), importing into real TallyPrime, a real domain name, and Cloudflare R2.

### Problems found and fixed in this test

These did not show in the demo, but would have hurt real shops.

| Problem | Now |
|---|---|
| Any shop owner could download **every** shop's data | A backup holds only their own shop |
| Restoring a backup, or resetting the demo, wiped **every** shop | Restore is refused when other shops share the server. A live server has no demo and no reset |
| A shop outside Goa charged the wrong GST type (IGST) to local customers | Uses the shop's own state |
| Demo cement and new items used 28% and 12% GST, which ended in September 2025 | 0, 5, 18 and 40% |
| After cancelling a bill, a later bill could repeat an old number | Numbers are never reused |
| Typing 10.50 saved ₹1,050 | Prices can have paise; the line on the bill rounds to a whole rupee |
| A new shop's stock purchase could land in the demo's branch | Always the shop's own branch |
| Item prices, GSTIN and UPI ID could not be changed after setup | Editable (Stock → item → Prices, and People) |
| Someone who left the job could not be removed | People → Remove; they are signed out at once |
| UPI bills failed in a shop with no bank account | A clear message says what to add |
| No 1.5 kg or 2.25 metres | Works for goods sold by weight, length or volume; "dedh kilo" and "500 gram" too |
| A cancelled bill vanished | It stays listed under Sales → Cancelled, with who cancelled it |
| On some dates the demo lost its main story | The demo is the same on every date |
| A fresh server install failed while building | Fixed, and checked on a blank machine |

### Added for the pilot

- **Send a bill on WhatsApp** from the shop's own number, and **print it on an 80 or 58 mm receipt roll**.
- Edit a customer's name, number or GSTIN. Add a branch later.
- **Tell us what to improve**, in every shop's menu: a face and a few words.
- **Pilot shops**, a page only you can open: bills per day for each shop, who is using it, and everything they said, with a Reply button. It shows counts only, never their money.
- An invite code, a privacy page, a terms page, and a tick-box for both at sign-up.

### What Pedhi can't do yet

Choose first shops that don't need these.

| Limit | What it means |
|---|---|
| Bill totals are in whole rupees | A ₹10.50 item sold alone bills as ₹11 |
| No barcode scanner | Items are found by typing, tapping or speaking |
| No e-invoice or e-way bill | Shops with yearly turnover of ₹5 crore or more must issue e-invoices |
| No composition-scheme bills | Regular GST shops, or shops without GST, only |
| No OTP | Pedhi can't prove a mobile number belongs to the person signing up |
| Needs internet | No offline billing |
| One shop can't be restored alone | A restore brings back the whole server |

**Good first shops:** hardware, building materials, electricals, paint, cloth, grocery, and wholesalers.

---

## 2. The plan in three stages

### Stage 1: Private pilot (3 to 5 shops, 4 weeks)

You set up each shop yourself. No real WhatsApp and no charge. Move on only when:

- [ ] At least 3 shops still bill on Pedhi every working day in week 4.
- [ ] Day close matches the cash drawer, or the difference is explained, on most days.
- [ ] No shop has lost any data.
- [ ] A CA has checked one shop's month and is happy with it.
- [ ] At least 2 owners say they would pay, and how much.

### Stage 2: Real WhatsApp, and first payments (10 to 20 shops)

Connect a proper WhatsApp number (section 6). Start charging. Have a lawyer read the privacy and terms pages (section 7).

### Stage 3: Open sign-up

Needs OTP, a limit on how many sign-ups one person can make, and a person answering support.

---

## 3. What you need, and what it costs

| Item | Why | Cost |
|---|---|---|
| Server: DigitalOcean Basic, 2 GB, Bangalore | Runs Pedhi. India keeps it fast and the data in the country | $12 a month |
| Domain name, e.g. `pedhi-something.in` | The address people type. Check the name is free to use | Yearly; see the registrar |
| Cloudflare R2 | Keeps backups away from the server | Free up to 10 GB |
| Groq (paid plan) | The AI. Pedhi still works without it, using fixed rules | Pay per use: $0.33 in and $0.71 out per million tokens |
| WhatsApp (stage 2) | Real messages | Section 6 |
| A CA's review | Must be done | Ask your CA |

AWS Lightsail in Mumbai has the same 2 GB size for the same $12.

**Why not Vercel's free plan?** Pedhi sends the 7 am brief itself, writes to one database file, and counts wrong passwords in memory. All three need a single server that is always on.

---

## 4. Put it on a server

Five steps, once. This was practised on a blank Ubuntu machine, where the install itself took about 2 and a half minutes.

### Step 1. Make new keys

The Groq key, Meta app secret and Twilio tokens were pasted into a chat during the hackathon. Treat them as leaked: create new ones and delete the old ones. They were never saved in GitHub (checked). For the pilot you only need Groq.

### Step 2. Create the server and point your domain at it

1. In DigitalOcean: **Create → Droplet → Bangalore → Ubuntu 24.04 → Basic, 2 GB**. Choose an SSH key, not a password.
2. At the company where you bought the domain, add an **A record** with the server's IP address.
3. Turn on two-step login for DigitalOcean, GitHub, Cloudflare and the domain company.

### Step 3. Let the server read the code

The code is private, so give the server a read-only key. Connect with `ssh root@SERVER_IP`, then:

```bash
ssh-keygen -q -t ed25519 -f /root/.ssh/id_ed25519 -N "" && cat /root/.ssh/id_ed25519.pub
```

Copy the line it prints into GitHub: **repo → Settings → Deploy keys → Add** (leave "write access" off).

### Step 4. Install Pedhi

Put your own domain in the last line:

```bash
git clone -b go-live git@github.com:Sai03SkAr/Pcce-Hack-2026.git /opt/pedhi
bash /opt/pedhi/deploy/setup.sh pedhi.example.in
```

It asks three things: **your mobile number** (it opens the Pilot shops page), **a number shops can call**, and **the Groq key**. Then it installs everything, opens only the web ports, turns on https, starts Pedhi now and after every reboot, and begins hourly backups. At the end it prints your address and your **invite code**.

Now open the address, set up your own shop with that same mobile number, and check that **Pilot shops** is in the menu.

> The set-up writes `PEDHI_DEMO=off` in `/etc/pedhi.env`. Never remove it. Without it the server loads the Naik Traders demo, whose passwords are in our documents.

### Step 5. Send backups off the server

Until you do this, a lost server means lost data. In Cloudflare: **R2 → Create bucket** named `pedhi-backups`, add a lifecycle rule that deletes files after 90 days, and create an API token with read and write access to that bucket only. On the server, with your own values:

```bash
rclone config create r2 s3 provider=Cloudflare access_key_id=KEY secret_access_key=SECRET endpoint=https://ACCOUNT_ID.r2.cloudflarestorage.com no_check_bucket=true
pedhi-backup
```

It should say "saved here and in R2".

### Check before any shop touches it

- [ ] The address opens with a padlock, and shows **no** Naik Traders people.
- [ ] Make a bill, send it on WhatsApp, print it, cancel it, close the day.
- [ ] Sign in on an Android phone and an iPhone, and add Pedhi to the home screen.
- [ ] Run `pedhi-restore latest`. Your data is still there.
- [ ] A free uptime monitor is watching the address and messages you when it's down.

### Commands you'll use later

| To do this | Run |
|---|---|
| Get the newest version. If it doesn't start, it goes back to the old one by itself | `pedhi-update` |
| Back up now (it also runs every hour) | `pedhi-backup` |
| Put back the last backup. Today's data is set aside, not deleted | `pedhi-restore latest` |
| Change a setting | `nano /etc/pedhi.env`, then `systemctl restart pedhi` |

### Showing the demo to a new customer

Use the laptop, never the live server. Keep WhatsApp keys **off** there: the demo customers' mobile numbers are made up and may belong to real people, so "Remind all" would message strangers.

---

## 5. Starting a shop

Give each owner [TRY_PEDHI.pdf](TRY_PEDHI.pdf), and sit with them for the first hour. It goes much better than only sending a link.

1. **Set up your business:** type of shop, state, GSTIN, branches. The state can't be changed later, because it decides the tax on every bill.
2. **People:** add the UPI ID, then each person with their own mobile number and role. No shared logins.
3. **Books → Bank account:** needed before the first UPI bill.
4. **Items:** import their Excel sheet (name, price, cost, stock, GST, HSN). Check the GST rates with their CA.
5. **Udhaar:** import customers with old balances from their khata or Excel.
6. **Count the cash drawer** and enter it as opening money (Books → Owner money).
7. **Bill together for an hour**, then close the day together.
8. **Run both systems for two weeks.** They keep their old book or Tally, and you compare totals each evening.

Give them one phone number for help, and visit or call every day in week 1.

### What to measure

| Number | Where | Good sign |
|---|---|---|
| Days with bills, per shop, per week | Pilot shops | 6 of 6 |
| Share of real bills entered | Ask the owner | Nearly all by week 2 |
| People using it, not only the owner | Pilot shops | 2 or more |
| Cash difference at day close | Day close | Small, and explained |
| Udhaar collected after reminders | Udhaar | Rising |

Each week ask: *What did you go back to paper for? What would you miss if I took Pedhi away?* The first answer is your to-do list. The second is what you're really selling.

---

## 6. Real WhatsApp (stage 2)

**What works without it:** bills and reminders open in the shop's own WhatsApp, with the text and payment link ready. Free, and nothing to set up.

**What real WhatsApp adds:** staff bill by messaging Pedhi's number, and the 7 am brief arrives by itself.

1. In Meta Business, verify the business and add **a new phone number that isn't already used on WhatsApp**.
2. Create a **permanent** access token (System user). The hackathon token expired after 24 hours.
3. Add these to `/etc/pedhi.env` and restart: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`.
4. In Meta, set the webhook to `https://your-domain/api/whatsapp` and subscribe to **messages**.

**Needs building first: message templates.** WhatsApp only allows ordinary text within 24 hours of the person's last message to you. The 7 am brief and automatic reminders usually fall outside that, so they need templates approved by Meta, and Pedhi doesn't send templates yet. Until then, leave automatic reminders off. Once templates work, add this line to `/etc/cron.d/pedhi` to send them at 10:00 am: `30 4 * * * root . /etc/pedhi.env; curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3100/api/cron/reminders`

**Cost.** Since 1 October 2026 Meta charges for ordinary replies too, after 1,000 free ones a month per number. News reports put India's rate at about ₹0.115 a message, for replies and for utility templates like reminders. Check Meta's rate card before you set prices. Every WhatsApp bill takes at least two replies, so a busy shop uses the free thousand quickly.

Customers must have agreed to get messages from the shop. Ask when adding them.

---

## 7. Rules and paperwork

This is a checklist to take to a CA and a lawyer, not legal advice.

**With a CA, before any shop files from Pedhi**
- [ ] Check a bill, a return, a purchase and an inter-state sale, line by line.
- [ ] Compare one month's GST summary and Profit & Loss with the shop's own figures.
- [ ] Import the Tally files into a **copy** of a company in TallyPrime. This has never been tried with real Tally.
- [ ] Confirm the bill has everything GST needs: number, date, GSTINs, HSN, tax split.
- [ ] Ask whether tax rounded to whole rupees is acceptable for the shop.
- [ ] Ask about the edit log. Pedhi records who did what under Activity and keeps every cancelled bill. Companies must use software with a full edit log, so keep to proprietors and small partnerships for now, and ask your CA whether this is enough for them.

**Privacy.** Pedhi holds customers' names, mobile numbers and debts. India's data-protection rules were notified in November 2025, and the main duties (clear notice, consent, security, reporting a leak within 72 hours) apply from May 2027. Do these now:
- [ ] Read the **privacy** and **terms** pages at `/privacy` and `/terms`. They are first drafts in plain words. Check that you can keep each promise in them, such as deleting a shop's data within 30 days, and have a lawyer read them before you charge.
- [ ] Tell each shop in person that messages and questions go to Groq, an outside AI company, and can contain customer names. A shop that objects needs a server without the AI key.

**Your own business**
- [ ] Decide who owns Pedhi among the team, and check the hackathon's rules on ownership.
- [ ] Register a business before charging. Ask the CA which kind, and whether you need GST yourself.
- [ ] Check that the name "Pedhi" is free to use as a brand.

---

## 8. Pricing

The pitch prices are free for one shop, ₹499 a month for books, GST and WhatsApp, ₹299 per extra branch and ₹299 for AI. Nobody has paid these yet.

- **Don't build a payment system for the pilot.** Take UPI by hand.
- **Ask for money in week 4**, even a small amount. "I'd pay" and paying are different answers.
- **Leave ads for later.** They need many shops, and they cost trust.
- The server costs about the same for 1 shop or 20, so three paying shops at ₹499 would cover it.

---

## 9. Day to day, once live

| When | Do |
|---|---|
| Daily | Open **Pilot shops**: who billed, what they said. Check today's backups are in R2 |
| Weekly | `journalctl -u pedhi --since "7 days ago" \| grep -i error` |
| Monthly | `pedhi-restore latest` at night. `apt update && apt upgrade`, then reboot |

| Problem | Do |
|---|---|
| The site is down | `systemctl status pedhi caddy`, then `systemctl restart pedhi` |
| Why did it stop? | `journalctl -u pedhi -n 100` |
| Disk full | `df -h`, then clear old files in `/var/backups/pedhi` |
| **Owner forgot the password** | Call them on that number to be sure it's them, then run the command below |
| Staff forgot the password | The owner sets a new one under People |
| Someone left the shop | The owner presses Remove under People |
| Wrong data entered | Cancel the bill, or take a return. Don't edit the database |

```bash
cd /opt/pedhi/pedhi && set -a && . /etc/pedhi.env && set +a && npm run reset-password -- 9822012345
```

---

## 10. What to build next, in order

1. **WhatsApp templates**, so the brief and reminders reach people.
2. **OTP on sign-up and password reset**, needed before open sign-up.
3. **Barcode scanning** with the phone camera.
4. **Restore one shop** without touching the others.
5. **Offline billing**, if shops lose internet often.

Let the pilot reorder this list.

---

## Your first week

- [ ] Make a new Groq key; delete the old Groq, Meta and Twilio ones.
- [ ] Buy a domain and create the server (section 4, step 2).
- [ ] Do steps 3 to 5, then the checklist.
- [ ] Send five shops the address, the invite code and TRY_PEDHI.pdf.
- [ ] Book an hour with a CA.

---

## Sources

Checked on 25 December 2026. Prices change, so look again before you pay.

- Server: [DigitalOcean prices](https://www.digitalocean.com/pricing/droplets), [regions](https://docs.digitalocean.com/platform/regional-availability/), [AWS Lightsail](https://aws.amazon.com/lightsail/pricing/)
- Backups: [Cloudflare R2 prices](https://developers.cloudflare.com/r2/pricing/)
- AI: [Groq models and prices](https://console.groq.com/docs/models)
- WhatsApp: [Meta's pricing page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), and [Goodreturns on the India rate](https://www.goodreturns.in/news/whatsapp-business-new-rules-from-october-1-service-messages-to-become-chargeable-check-india-rates-1538179.html) (news report, not Meta)
- GST rates: [PIB on the 2025 changes, including cement](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/sep/doc2025919640701.pdf), [Tally on cement](https://tallysolutions.com/gst/gst-on-cement-tax-rate-applicability/)
- GST bills: [CBIC, Rule 46](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html). E-invoice limit: [Taxaj](https://www.taxaj.com/learn/gst-invoice-format-mandatory-fields/)
- Edit log: [ICAI journal](https://cajournal.icai.org/article-details/audit-trail-requirements-responsibilities), [Taxguru](https://taxguru.in/company-law/audit-trail-compliance-rule-3-1-rule-11-practitioners-guide.html)
- Data protection: [PIB on the rules](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), [Bar and Bench on the timeline](https://www.barandbench.com/law-firms/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025)
