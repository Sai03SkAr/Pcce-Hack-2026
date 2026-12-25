# Taking Pedhi live

How to put Pedhi on the internet, get real shops using it, and learn whether the market wants it. Written 25 December 2026, after a full test of the app.

## The short version

1. **Start with 3 to 5 shops you know**, not a public launch. Run them for four weeks.
2. **One small server in Bangalore is enough.** About **$12 a month** (roughly ₹1,100 at ₹90 to the dollar; check today's rate), plus a domain name.
3. **Launch without real WhatsApp first.** Billing, stock, udhaar, books and the in-app WhatsApp screen all work without it. Reminders open in the shop's own WhatsApp with one tap, for free.
4. **A chartered accountant must check the GST and books before any shop files a return from Pedhi.** This has not happened yet.
5. Open sign-ups to strangers only after the pilot, once mobile numbers are verified by OTP.

---

## 1. Is Pedhi ready?

**Ready for a small pilot with shops you support personally. Not ready for open sign-up or for filing GST returns unchecked.**

### What was tested on 25 December 2026

| Check | Result |
|---|---|
| Automated tests of the rules (stock, udhaar, GST, books, permissions) | All 38 pass |
| Every screen opened as all five roles, on a laptop and a phone size | 526 page loads, no errors |
| A new grocery shop in Pune, from sign-up to day close, in a real browser | All 23 steps work |
| The Naik Traders demo story, with four people signed in at once | All 16 steps work |
| The AI (Groq): questions, a Hinglish message, the morning brief | Works |
| Back up a running server, restore it, sign in | Works |

Not tested: a real phone, real WhatsApp messages (Meta's token has expired), importing the files into real TallyPrime, and the server commands in section 4 on a real server.

### Problems found and fixed in this test

These did not show in the demo, but would have hurt real shops.

| Problem | Now |
|---|---|
| Any shop owner could download **every** shop's data | A backup holds only their own shop |
| Restoring a backup, or resetting the demo, wiped **every** shop | Restore is refused when other shops share the server. A live server has no demo and no reset |
| A shop outside Goa charged the wrong GST type (IGST) to local customers | Uses the shop's own state |
| Demo cement and new items used 28% and 12% GST, which ended in September 2025 | 0, 5, 18 and 40% |
| After cancelling a bill, a later bill could repeat an old number | Numbers are never reused |
| Typing 10.50 saved ₹1,050 | Saves ₹11 (Pedhi works in whole rupees) |
| A new shop's stock purchase could land in the demo's branch | Always the shop's own branch |
| Item prices, GSTIN and UPI ID could not be changed after setup | Editable (Stock → item → Prices, and People) |
| Someone who left the job could not be removed | People → Remove; they are signed out at once |
| UPI bills failed in a shop with no bank account | A clear message says what to add |

### What Pedhi can't do yet

Choose first shops that don't need these.

| Limit | What it means |
|---|---|
| **Whole quantities only** | No 1.5 kg or 2.25 metres. Loose grocery, cloth by the metre and vegetables don't fit |
| **Whole rupees only** | No ₹10.50 prices |
| No barcode scanner or thermal-printer layout | Bills print on normal paper from the browser |
| No e-invoice or e-way bill | Shops with yearly turnover of ₹5 crore or more must issue e-invoices |
| No composition-scheme bills | Regular GST shops, or shops without GST, only |
| No OTP | Pedhi can't prove a mobile number belongs to the person signing up |
| Needs internet | No offline billing |
| One shop can't be restored alone | A restore brings back the whole server |

**Good first shops:** hardware, building materials, electricals, paint, and wholesalers who sell by the bag, box or carton.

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

Connect a proper WhatsApp number (section 6). Start charging. Publish a privacy policy and terms (section 7).

### Stage 3: Open sign-up

Needs OTP, a limit on how many sign-ups one person can make, a person answering support, and the decimal quantities above if you want grocery and cloth shops.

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

Do this once, in order. The commands are standard, but **they have not been run on a real server yet**, so do a full rehearsal before the first shop. Replace `pedhi.example.in` with your domain everywhere.

### Step 1. Make new keys

The Groq key, Meta app secret and Twilio tokens were pasted into a chat during the hackathon. Treat them as leaked: create new ones on each website and delete the old ones. They were never saved in GitHub (checked).

### Step 2. Put the latest code on GitHub

All work since 14 November, 11:54 is only on Sai's Mac. Nothing below works until it is pushed.

### Step 3. Create the server

In DigitalOcean: **Create → Droplet → Bangalore → Ubuntu 24.04 → Basic, 2 GB**. Sign in with an SSH key, not a password. Turn on two-step login for DigitalOcean, GitHub, Cloudflare and the domain company.

At the domain company, add an **A record** pointing your domain to the server's IP address.

### Step 4. Install what Pedhi needs

Connect with `ssh root@SERVER_IP`, then:

```bash
apt update && apt -y upgrade
apt -y install git caddy sqlite3 rclone unattended-upgrades
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt -y install nodejs
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
adduser --system --group --home /var/lib/pedhi pedhi
```

### Step 5. Download Pedhi

The code is private, so give the server a read-only key:

```bash
ssh-keygen -t ed25519 -f /root/.ssh/id_ed25519 -N ""
cat /root/.ssh/id_ed25519.pub
```

Copy the line it prints into GitHub: **repo → Settings → Deploy keys → Add** (leave "write access" off). Then:

```bash
git clone git@github.com:Sai03SkAr/Pcce-Hack-2026.git /opt/pedhi
cd /opt/pedhi/pedhi && npm ci && npm run build
chown -R pedhi:pedhi /opt/pedhi/pedhi/.next
```

### Step 6. Settings

Create `/etc/pedhi.env` with `nano /etc/pedhi.env`:

```ini
PEDHI_DEMO=off
DATABASE_URL=file:/var/lib/pedhi/pedhi.db
PUBLIC_URL=https://pedhi.example.in
GROQ_API_KEY=your-new-key
CRON_SECRET=a-long-random-text
```

Run `openssl rand -hex 32` to get the random text. Then lock the file: `chmod 600 /etc/pedhi.env`.

> **`PEDHI_DEMO=off` is the most important line.** Without it, the server creates the Naik Traders demo, whose passwords are printed in our documents, and shows a reset button that erases every shop.

### Step 7. Keep it running

Create `/etc/systemd/system/pedhi.service`:

```ini
[Unit]
Description=Pedhi
After=network-online.target

[Service]
User=pedhi
WorkingDirectory=/opt/pedhi/pedhi
EnvironmentFile=/etc/pedhi.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/npx next start -H 127.0.0.1 -p 3100
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload && systemctl enable --now pedhi
systemctl status pedhi
```

### Step 8. Turn on https

Replace everything in `/etc/caddy/Caddyfile` with:

```
pedhi.example.in {
    reverse_proxy 127.0.0.1:3100
}
```

Run `systemctl reload caddy`. Caddy gets and renews the certificate itself. Sign-in only works over https on a live server, so don't skip this.

### Step 9. Back up every hour, off the server

In Cloudflare: **R2 → Create bucket** `pedhi-backups`, then create an API token with read and write access to that bucket only. On the server:

```bash
rclone config create r2 s3 provider=Cloudflare access_key_id=KEY secret_access_key=SECRET endpoint=https://ACCOUNT_ID.r2.cloudflarestorage.com no_check_bucket=true
```

Create `/usr/local/bin/pedhi-backup`:

```bash
#!/bin/bash
set -euo pipefail
mkdir -p /var/backups/pedhi && cd /var/backups/pedhi
f=pedhi-$(date -u +%Y%m%d-%H%M).db
sqlite3 /var/lib/pedhi/pedhi.db ".backup '$f'"
[ "$(sqlite3 "$f" 'pragma integrity_check')" = ok ]
gzip "$f"
rclone copy "$f.gz" r2:pedhi-backups
find . -name '*.gz' -mtime +7 -delete
```

Run `chmod 700 /usr/local/bin/pedhi-backup`, then `pedhi-backup` once by hand, and check the file appears in R2. In the bucket's settings, add a lifecycle rule that deletes files after 90 days. Then run `crontab -e` and add:

```
5 * * * * /usr/local/bin/pedhi-backup
30 4 * * * . /etc/pedhi.env; curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3100/api/cron/reminders
```

The second line runs automatic udhaar reminders at 10:00 am India time. Leave it out until real WhatsApp works.

**Restore drill.** A backup you have never restored is only a hope. Do this once now, and once a month:

```bash
rclone copy r2:pedhi-backups/FILE.db.gz /tmp/ && gunzip /tmp/FILE.db.gz
systemctl stop pedhi
mv /var/lib/pedhi/pedhi.db /var/lib/pedhi/before-restore.db
rm -f /var/lib/pedhi/pedhi.db-*
install -o pedhi -g pedhi -m 600 /tmp/FILE.db /var/lib/pedhi/pedhi.db
systemctl start pedhi
```

### Step 10. Check before any shop touches it

- [ ] `https://your-domain/login` opens with a padlock and shows **no** Naik Traders people.
- [ ] Set up a test shop, make a bill, print it, cancel it, and close the day.
- [ ] Sign in on an Android phone and an iPhone, and add Pedhi to the home screen.
- [ ] Restart the server with `reboot`. Pedhi comes back by itself with the data intact.
- [ ] The restore drill worked.
- [ ] A free uptime monitor is watching the address and messages you when it's down.
- [ ] Delete the test data: stop Pedhi, delete `/var/lib/pedhi/pedhi.db`, start Pedhi.

### Updating Pedhi later

Do it at night. Try the change on your Mac first, with `npm test`.

```bash
pedhi-backup
cd /opt/pedhi && git pull && cd pedhi && npm ci && npm run build
chown -R pedhi:pedhi .next && systemctl restart pedhi
```

If the update breaks something: `git checkout PREVIOUS_COMMIT`, then build and restart again.

### Showing the demo to a new customer

Use the laptop, never the live server. Keep WhatsApp keys **off** there: the demo customers' mobile numbers are made up and may belong to real people, so "Remind all" would message strangers.

---

## 5. Starting a shop

Sit with the owner. It goes much better than sending a link.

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
| Days with bills, per shop, per week | Sales | 6 of 6 |
| Share of real bills entered | Ask the owner | Nearly all by week 2 |
| People using it, not only the owner | Activity | 2 or more |
| Cash difference at day close | Day close | Small, and explained |
| Udhaar collected after reminders | Udhaar | Rising |

Each week ask: *What did you go back to paper for? What would you miss if I took Pedhi away?* The first answer is your to-do list. The second is what you're really selling.

---

## 6. Real WhatsApp (stage 2)

**What works without it:** the Remind button opens the shop's own WhatsApp with the message and payment link ready. Free, and nothing to set up.

**What real WhatsApp adds:** staff bill by messaging Pedhi's number, and the 7 am brief arrives by itself.

1. In Meta Business, verify the business and add **a new phone number that isn't already used on WhatsApp**.
2. Create a **permanent** access token (System user). The hackathon token expired after 24 hours.
3. Add these to `/etc/pedhi.env` and restart: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`.
4. In Meta, set the webhook to `https://your-domain/api/whatsapp` and subscribe to **messages**.

**Needs building first: message templates.** WhatsApp only allows ordinary text within 24 hours of the person's last message to you. The 7 am brief and automatic reminders usually fall outside that, so they need templates approved by Meta, and Pedhi doesn't send templates yet. Until then, leave automatic reminders off.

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
- [ ] Ask about the edit log. Pedhi records who did what under Activity, but a cancelled bill is deleted, not kept as "cancelled". Companies must use software with a full edit log, so keep to proprietors and small partnerships for now, and ask your CA what GST expects of them.

**Privacy.** Pedhi holds customers' names, mobile numbers and debts. India's data-protection rules were notified in November 2025, and the main duties (clear notice, consent, security, reporting a leak within 72 hours) apply from May 2027. Do these now:
- [ ] A one-page privacy policy: what you keep, why, where, and how to get it deleted.
- [ ] Say plainly that typed questions and messages go to Groq, an outside AI company, and may contain customer names. A shop that objects needs a server without the AI key.
- [ ] A short agreement with each pilot shop: free trial, their data is theirs, they keep their old books, no promise that nothing will go wrong.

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
| Daily | Check that today's backups are in R2. Read shops' messages |
| Weekly | `journalctl -u pedhi --since "7 days ago" \| grep -i error` |
| Monthly | Restore drill. `apt update && apt upgrade`, then reboot at night |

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
3. **Cancelled bills kept as "cancelled"** instead of deleted.
4. **Decimal quantities and paise**, which open up grocery, cloth and pharmacy.
5. **A thermal-printer bill**, the size most counters use.
6. **Restore one shop** without touching the others.

Let the pilot reorder this list.

---

## Your first week

- [ ] Make new Groq, Meta and Twilio keys; delete the old ones.
- [ ] Push the code to GitHub.
- [ ] Buy the domain and create the server.
- [ ] Do section 4 from start to finish, including the restore drill.
- [ ] Book an hour with a CA.
- [ ] List 10 shops you know that sell by the bag, box or piece. Visit 5.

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
