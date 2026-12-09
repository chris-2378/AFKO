# AFKO – How the System Works

*A plain guide for the team: who uses AFKO, what each person can do, how the data is collected, scored and turned into warnings, how it works without internet, and how every test is run. Read it next to the live site, https://afko-rouge.vercel.app, and the SRS (`AFKO – Software Requirements Specification.md`), which holds the formal requirement IDs quoted here.*

Version 1.0 · December 8, 2026

---

## 1. What AFKO is, in one minute

AFKO collects signs of earthquakes and volcanic activity around Mount Cameroon (Fako) from three kinds of source:

1. **Instruments:** seismic stations that pick the P-wave, and seismoscopes kept by trained custodians in schools and councils.
2. **People:** reports from the website, the light (2G) page, SMS, USSD, and community relays who collect reports on paper.
3. **Phones:** a phone left lying still can measure shaking and send a short summary.

A **fusion engine** joins all of this into **events**. For each event it estimates where it happened, how strongly it was felt, and how sure we are (the **confidence score**). It also filters out pranks and noise.

When an event is serious, AFKO **proposes** a public alert level. **A person from an authorised organisation must approve it.** AFKO never publishes a warning on its own. Once approved, the alert goes out at the same moment through:

- the public website
- a phone notification (Web Push)
- SMS to subscribers
- SMS to community relays

**What AFKO does not do** (these rules hold everywhere in the app):

- It does **not predict** eruptions or earthquakes. It reports what has already been measured or felt.
- It never issues a **public warning without an approver** from an organisation that has the "Approve alerts" permission.
- It does **not fly drones** or give flight plans. It only issues a survey *card* (section 9).
- It shows **emergency numbers only as "Pending official approval"** until an authority confirms them.
- It makes **no claim of live partner feeds or signed agreements.** The organisations, logos, stations and data in the demo are **placeholders and simulations**, and they are labelled that way.

---

## 2. The people who use AFKO, and the rules for each

### 2.1 Public users (no account)

| Who | What they can do | Rules |
|---|---|---|
| **Resident with a smartphone** | Report what they felt or saw on `/report`. See the map and events on `/cases`. Read news, verdicts and rumour checks on `/news`. Turn on alerts on this phone. Save the offline map. | No account and no name. One report per phone every 10 minutes: a second report within that time *corrects* the first instead of counting twice. Exact locations are never shown publicly; reports are grouped by quarter. |
| **Resident on 2G / a slow phone** | Use `/lite`: about 6 KB, no JavaScript, the same report form, the current status and rumour checks. Phones on 2G or with data saver are offered it automatically. | Same limits as above. |
| **Resident with no data (any phone)** | Send an **SMS** report, subscribe to SMS alerts, ask for the status, reply OK to confirm an alert, or report a rumour. Or use the **USSD** menu. | Phone numbers are stored only **hashed and masked** (e.g. `+2376•••••12`), never in plain text in reports. Send STOP to leave. |
| **Community relay** | A trusted person (teacher, chief, nurse) registered as a relay for a quarter. They receive every alert for their quarter by SMS, and **every Danger alert anywhere**. They pass it on by voice, church or market announcements. They collect paper reports offline; an analyst imports them as a relay file. | Relays reply OK so the approver can see the alert reached them. |

**SMS commands** (English or French; "AFKO" at the start is optional):

| Send | What happens |
|---|---|
| `AFKO SHAKING BUEA STRONG RUMBLE` | A report: type (SHAKING / GAS / ASH / ROCKFALL), place (a quarter or town), strength (WEAK, LIGHT, MODERATE, STRONG, VERY STRONG) and sounds (RUMBLE, BANG). French works too: `SECOUSSE MOLYKO FORTE`. |
| `AFKO JOIN MOLYKO` | Subscribe to alerts for Molyko (or a whole town, e.g. `JOIN BUEA`). |
| `AFKO STATUS LIMBE` | Get the current level for that place. |
| `OK` | Confirm you received the last alert. |
| `AFKO RUMOUR <text>` | Send a rumour you heard; a communications officer will check it. |
| `STOP` | Stop all alerts. |
| `HELP` | The list of commands. |

**USSD menu** (any phone, no data): choose language → 1 Report something (type → 3 short questions → town → quarter → when → confirm) · 2 Current status · 3 Get alerts by SMS · 4 Stop alerts. `0` goes back. Every screen stays under 182 characters.

### 2.2 Organisation members (portal accounts)

Organisations are, for example, MINAT / Civil Protection, IRGM, the University of Buea and councils. In the demo they are **placeholders**. Every member signs in at `/portal`. A member can do something only when **both** of these hold:

1. **their role** gives the right, **and**
2. **their organisation** has the matching permission, set by the super admin: View combined data, Approve alerts, Publish news, Verified badge.

A suspended organisation loses everything at once.

| Role | What they do | Where |
|---|---|---|
| **Analyst** | Watches the combined map: stations, seismoscopes, events, heat map, elevation, coverage gaps, drone task area. Opens each event to see the confidence working, the evidence list, photos and voice notes. Publishes a verdict on an event. Imports relay files. | `/portal/map`, `/portal/events/[id]`, `/portal/findings`, `/portal/relay` |
| **Approver** | The only person who can make a warning public. Sees proposed alerts and either **Approves**, **Holds** (a reason is required) or **Ends** the alert in force. Sees whether SMS deliveries were sent and confirmed. | `/portal/alerts`, `/portal/sms` |
| **Communications officer** | Publishes news, verdicts and **rumour checks** (True / False / Misleading / Unconfirmed), answering rumours sent by SMS or the web. | `/portal/news`, `/portal/findings` |
| **Seismoscope custodian** | Enters the readings of the seismoscope at their site (peak in mm, direction, time, battery). | `/portal/sensors` |
| **Responder** | Opens a simple field view: the current level, affected quarters, recent events, refreshed automatically. | `/portal/responder` |
| **Field team** | Shares their location while on a field task. | portal |
| **Organisation admin** | Adds and removes members of their own organisation and sets their roles. Chooses which charts appear on the organisation's public findings card. Manages its sensors. | `/portal/members`, `/portal/sensors` |

### 2.3 The AFKO operator (super admin)

The super admin **runs the system but never speaks for an organisation**. They can:

- create, verify and suspend organisations and set their permissions
- see the audit log of every important action
- change the scoring settings (section 4.7)

They **cannot** approve alerts or publish verdicts or news. Every change they make is written to the audit log. Page: `/portal/admin`.

---

## 3. How the data is collected

Every input becomes one **evidence record** with the same fields (SRS 5.1):

- source and channel
- time, plus an "earliest possible time" for vague answers like "about 1 hour ago"
- place, with an uncertainty in metres
- elevation, taken from a height map of Fako
- quarter
- measurement (what was felt, or what the instrument read)
- a trust weight
- a quality flag with a reason
- a hashed reporter or device ID

| Source | How it arrives | What is checked on arrival |
|---|---|---|
| **Web report** (`/report`) | Saved on the phone first (in an "outbox"), then sent. Choose what happened (shaking, gas, ash, rockfall, other) and answer 3 quick questions (how strong, did things move or fall, hard to stand). Choose when, and where: GPS, a point on the map, or "my quarter". Optional sounds, signs, a note, photos and voice notes. | Same report ID twice gives one record. A second report from the same phone within 10 minutes corrects the first. Per-connection rate limit. Places outside the monitored area are rejected. |
| **Light page** (`/lite`) | A plain HTML form, no JavaScript. | Same rules; a cookie stands in for the device ID. |
| **SMS** | Through Africa's Talking (sandbox in the demo). Parsed by keywords in English or French. | The phone number is hashed; the place must be a known quarter or town. |
| **USSD** | Step-by-step menu. | Same as SMS. |
| **Relay file** | An analyst uploads the CSV a relay typed from paper reports. | Reports already received (same ID) are skipped. |
| **Phone shaking sensor** (on `/report`) | The phone must lie still for 3 seconds (calm) before it arms. Shaking above 0.15 m/s² for at least 1 second makes one short summary: peak, duration and confidence. Peak ground acceleration is turned into intensity with the Wald (1999) formula. No raw recording leaves the phone. | One summary per phone per 10 minutes, with a 60-second cooldown. Battery saver pauses it. |
| **Seismic station pick** | Pushed to `/api/ingest` with a secret key, from a station's software (simulated in the demo). | Required fields: station code, P or S phase, time, amplitude (µm, positive) and frequency (0–100 Hz). Unknown stations and missing fields are rejected with a clear error. |
| **Seismoscope reading** | A custodian enters it in the portal, or a digital seismoscope sends a CSV summary (with clock source, battery and quality). | Required fields; peak displacement and direction. |
| **Fire alert (stub)** | A satellite fire-alert format (FIRMS-style) is accepted. | Stored as evidence but **never fused as shaking**. It is there to show the input exists. |

**Trust weights** (how much one report counts):

- Every person starts at **1.0**.
- Someone whose past reports were part of a **Confirmed** event earns **1.3**.
- Someone whose past reports were part of a **held prank** drops to **0.3**, and that counts more than any earlier good record.
- Only history older than 24 hours is used, so a current burst cannot raise its own trust.
- A phone sensor summary weighs **0.4 + 0.5 × its own confidence**.

---

## 4. How the data is processed (the fusion engine)

The engine runs after every new piece of evidence, plus a daily safety run. It looks at a time window, groups evidence into events, scores each one and saves it. The engine itself scores **1,000 records in 42–96 ms**. On the live site a whole run, including reading and writing the database, takes **1.4–2.0 seconds**.

### 4.1 Grouping into events

- **Station picks** that arrive within **20 s** of each other belong to one trigger.
- **Reports, seismoscope readings and phone summaries** join an event when their time fits and they are inside the **15 km** zone around it. Reports 25 km away at the same moment are **not** merged.
- **Late evidence is still accepted:**

  | Source | Accepted up to |
  |---|---|
  | Station | 1 hour late |
  | Report | 24 hours late |
  | Seismoscope | 72 hours late |

  When late evidence arrives, the same event is **re-scored** and gets a new version, shown publicly as "Updated". Every version is kept.

### 4.2 Finding the location

With **3 or more stations**, AFKO tests every point of a **500 m grid** over the area. For each point it asks: if the earthquake started here, at a wave speed of **6 km/s** and a depth of 5 km, how well would the predicted arrival times match the real ones? The best point is the epicentre. The spread of good points becomes the **uncertainty oval** drawn on the map.

With **2 stations** the event is still located, but marked **"Lower precision"**. With no stations, the felt reports, weighted by intensity and trust, give the location.

The magnitude comes from station amplitudes when there are any, or is estimated from how strongly people felt it at different distances.

### 4.3 The confidence score

**C = 0.5 × S + 0.2 × K + 0.3 × P**, from 0 to 1.

| Part | What it measures | How it is computed |
|---|---|---|
| **S: stations (50%)** | Did the instruments see it? | Stations that triggered ÷ stations working at that time. It needs **at least 2** triggered stations; one alone gives S = 0, because one station alone can be a truck or noise. |
| **K: seismoscopes (20%)** | Do the seismoscopes agree? | Agreeing readings ÷ readings. A reading "agrees" if its peak is **at least 0.8 mm**. If it is far from the epicentre, it must also point along the line to the source, within 45°. |
| **P: people (30%)** | Is it credible that people felt it? | (sum of trust ÷ 10, capped at 1) × spread × consistency. Spread is 1 if reports come from **2 or more quarters**, otherwise 0.5. Consistency is the share of reports whose intensity is within 1.5 of what the event should cause at that distance. |

**Confidence bands:**

| Band | Score |
|---|---|
| High | 0.75 and above |
| Medium | 0.45 to 0.74 |
| Low | below 0.45 |

The event page shows S, K and P separately, so an analyst can see *why* a score is what it is.

### 4.4 Filtering: pranks and noise

- **Area cap:** at most **10 reports per quarter per 10 minutes** count. A flood from one place cannot push the score up; the extra reports are kept but marked low quality.
- **Distance check:** a report of strong shaking far from the event, where only weak shaking is expected, is marked "far from event".
- **Falls with distance:** with 5 or more reports spread over at least 3 km, felt intensity must fall as distance grows. If it does not, the people part is not trusted.
- **Reports alone never produce an alert,** however many there are.

### 4.5 Event status (what the event is called)

The rules are checked in order; the first that matches wins.

| Status | When | Shown to the public? |
|---|---|---|
| **Confirmed felt event** | 2+ stations triggered **and** people's reports are consistent | Yes, "Confirmed" |
| **Detected, not felt** | 2+ stations, but no consistent felt reports | Yes, "Confirmed" |
| **Unverified felt report, seismoscope supported** | No stations, but a seismoscope agrees and the reports are consistent | Yes, "Under review" |
| **Unverified felt report: readings requested** | No instruments, but trusted reports (trust sum ≥ 10) from 2+ quarters agree. Custodians are asked to check their seismoscopes. | Yes, "Under review" |
| **Suspected prank: held** | Reports that do not meet the rules above | **Hidden**; the reporters' trust drops |
| **Noise** | One station alone, nothing else | **Hidden** |
| **Unverified: instruments only** | Other instrument-only cases | **Hidden** |

### 4.6 The proposed alert level

The engine **proposes** a level, and only for a **Confirmed felt event**. It is based on the felt intensity (MMI, the 90th percentile of the consistent reports):

| Felt intensity | Proposed level |
|---|---|
| below 3.5 | Green: Normal (no proposal needed) |
| 3.5 to 5.4 | **Yellow: Watch** |
| 5.5 and above | **Red: Danger** |

**7-day baseline:** AFKO compares the real events in the last 24 hours with the daily average of the 7 days before. If there are **at least 3 events and at least 3 times the usual rate**, a confirmed event is proposed **Yellow at least**, even if it was felt only lightly. The event page explains this as "activity above the 7-day baseline".

**Proposals expire:** a proposal is about what to tell people *now*. Once an event is **6 hours old**, its open proposal is withdrawn automatically. This is logged.

### 4.7 Settings (super admin only)

These values can be changed in `/portal/admin` and are audited:

- wave speed (6 km/s)
- grid spacing (500 m)
- zone radius (15 km)
- depth (5 km)
- late windows (1 / 24 / 72 h)
- confidence bands (0.75 / 0.45)
- area cap (10 per 10 min)
- seismoscope agreement threshold (0.8 mm)
- per-device report limit (10 min)
- the monitored map area

---

## 5. How the output is sent: warnings

### 5.1 The approval step (always a person)

1. The engine proposes Yellow or Red for an event. The proposal appears in `/portal/alerts` with the event, its confidence and the affected quarters.
2. An **approver** from an organisation allowed to approve alerts reads it and decides:
   - **Approve:** the level becomes public. **Only one level is in force at a time**; a new approval replaces the old one.
   - **Hold:** a reason is required; nothing is published.
   - **End:** the alert in force ends, the level returns to Normal, and everyone who received it is told.
3. Every decision is written to the audit log with the person's name and organisation.

### 5.2 Delivery: all channels at once

The moment an alert is approved, the system sends it through every channel in parallel:

| Channel | Who receives it | Needs |
|---|---|---|
| **Public website** (`/cases`, `/news`, `/lite`) | Anyone who opens the site. The level badge, affected quarters and the approving organisation are shown. Live in about 3 seconds. | Data, or the saved page offline |
| **Phone notification (Web Push)** | Everyone who pressed **"Turn on"** under *Alerts on this phone* and chose an affected quarter. Arrives **with AFKO closed**, about 4 seconds after approval. Red alerts go to **every** quarter, vibrate longer and stay on screen until dismissed. | A little data; no account and no phone number |
| **SMS to subscribers** | Every number subscribed to an affected quarter (JOIN). Each phone gets **one** SMS even if it follows several quarters. English or French, per subscriber. | **No data at all**, any phone |
| **SMS to community relays** | The relays of the affected quarters, and **all relays for a Red alert**. They pass the message on by voice in places with no phones. | No data |
| **USSD / SMS STATUS** | Anyone can ask for the current level at any time. | No data |

**Example SMS:** "AFKO WATCH (YELLOW) for Molyko, Buea Town. Shaking felt near Great Soppo, Buea. Stay alert and follow official updates. Approved by MINAT. Reply OK to confirm."

For Red, the advice is: "Move away from steep slopes and damaged buildings. Follow instructions from the authorities."

**Confirmation:** recipients reply **OK**. In `/portal/sms`, the approver sees each delivery as sent, delivered, confirmed or failed. That shows which relays and areas the message has not reached yet.

**When the alert ends,** the same people get an "alert ended, level NORMAL" message on every channel.

### 5.3 A very bad situation, step by step (Red, confirmed by an authority)

1. Stations, seismoscopes and many consistent reports produce a **Confirmed felt event** with strong intensity. The engine proposes **Red**.
2. The approver (e.g. Civil Protection) checks the event page and approves.
3. Within seconds, at the same moment:
   - the public site shows **Danger** for the affected quarters;
   - **every** phone with AFKO alerts on gets a loud, persistent notification, whatever quarter it chose;
   - every SMS subscriber in the affected quarters gets the SMS;
   - **every community relay in Fako** gets the SMS, to spread the word by voice.
4. People with no data can still dial USSD or send `STATUS` to learn the level.
5. The responders' view refreshes automatically. The analyst map shows the event and the **drone task card** (section 9).
6. The approver follows confirmations in `/portal/sms` and ends the alert when the authorities say it is over.

### 5.4 Staff alerts: telling the right people directly

Public warnings go to residents. **Staff alerts** go to named people in partner organisations, for example a MINAT responder who should check a road, or an organisation that could send a licensed drone.

| Who | What they do | Where |
|---|---|---|
| **Any portal member** | Turns on alerts for each phone or computer they use (*Turn on alerts on this device*), and can add a backup phone number for SMS (stored encrypted). *Send me a test* checks that the device works. | `/portal/notifications` |
| **Sender**: the AFKO operator, or an analyst or admin of an organisation allowed to see combined data | Ticks one or more people (grouped by organisation; each shows how many devices they turned on and whether they have an SMS number), chooses what it is about (situation, drone survey request, alert follow-up, test), links an event if useful, and writes **why** they are sending it. | `/portal/notifications`; the drone task card on the analyst map has a *Send to a responder* link that pre-fills the request |

**Rules**

1. The message is shown as a phone notification on **every device** the person turned on, **even when AFKO is closed**. It stays on screen until tapped.
2. Tapping it opens the message in AFKO; the sender then sees **"Seen"** next to it.
3. If **no device** can be reached (none turned on, or all failed), the message goes by **SMS** to the backup number. The sender can also tick *Also send by SMS* to send both.
4. Today SMS goes through Africa's Talking (sandbox). In production, a mobile network partner such as MTN would carry it.
5. Every send is recorded (who, to whom, why, how it was delivered, when it was seen) and written to the audit log. Members of suspended organisations receive nothing.

---

## 6. Working offline

AFKO is built for poor or no connection:

| Need | How AFKO handles it |
|---|---|
| **Open the site with no internet** | On the first visit, a service worker saves every public page (home, Report, Cases, News, light page, Privacy, Terms) **in English and in French**, with the scripts, styles and pictures they need, so they work offline even if never opened. Pages are refreshed once a day when online. Offline, the saved copy opens in the visitor's language, with a banner saying the information is from the last time online. Switching language offline opens the saved copy in the other language. Portal pages are never stored on the phone. |
| **Maps offline** | The map code (cases map and the "pick on the map" screen) is loaded in advance, so both open offline with the saved Fako map, including the mountain marker. |
| **GPS offline** | "Use my location" works without internet (GPS needs no data); offline the phone is given up to 45 s for a first fix. |
| **Light page offline** | It cannot send with no connection; instead of an error, it explains this and links to the full form (which keeps the report on the phone) and to SMS. |
| **Offline map** | On `/cases`, **"Save"** under *Offline map of Fako* downloads one map file of Fako (about 7 MB, from OpenStreetMap). With no connection, every AFKO map switches to it automatically. |
| **Report offline** | Every report is saved on the phone first ("Saved on phone" → "Waiting to send"). It is sent automatically when the connection returns, **from any AFKO page**, not only the report page. The app retries every 30 s (every 2 min on battery saver). Resending is safe: the server ignores duplicates. Photos and voice notes follow after the text. |
| **Phone sensor offline** | Shaking summaries queue on the phone and are sent later, **from any AFKO page**. Late data is still fused (24-hour window for people). |
| **Last alert offline** | A phone with alerts on keeps the last alert it received. It stays in the notification tray, and the *Alerts on this phone* card shows "Last alert received …" even with no connection. |
| **No data at all** | SMS and USSD work on any phone. Relays carry alerts to people without phones. |
| **Install as an app** | Every page shows an **Install AFKO** button at the bottom (Android, Chrome, Edge: one tap opens the install prompt; iPhone: it shows the two Safari steps, *Share* then *Add to Home Screen*). The installed app has the AFKO mountain logo and the name **AFKO** on the home screen, opens full screen, and starts on a dark screen with the logo and "AFKO" under it. "Not now" hides the button for 3 days. Inside the installed app the button never shows. |
| **Slow network (2G)** | AFKO suggests the light page `/lite` (about 6 KB). The footer always links to it. |
| **Low battery** | The battery saver slows refreshes and pauses the phone sensor. |

---

## 7. The public pages, briefly

- **`/` Home:** what AFKO is, the current level, how to report.
- **`/report`:**
  - the report form
  - the phone shaking sensor
  - safety advice (emergency numbers marked "Pending official approval")
  - *Alerts on this phone*
  - the list of the phone's own saved reports and their state
- **Every map** marks the **Mount Cameroon summit (4,040 m)** with the same small fuchsia badge with a white peak, a colour and shape no other map mark uses. It is always in the map key. When the summit is off screen, the key shows an arrow pointing to it; tapping the key brings it into view.
- **`/cases`:**
  - the public map (quarters, not exact points) and the level in force
  - recent events with confidence and status
  - "by neighbourhood" counts
  - save the offline map
  - *Alerts on this phone*
- **`/news`:**
  - news posts
  - rumour checks with their verdict
  - each organisation's findings card: its chosen charts (reports per hour or day, events per day, intensity by area or by elevation) and its verdicts on recent events
- **`/lite`:** the 2G version.
- **Contact** (a section of the home page): contact details, placeholders until the team gives real ones. `/privacy` and `/terms` explain data use.

---

## 8. Privacy and security rules

- Public pages never show exact locations, names or phone numbers. Reports are grouped by quarter.
- Phone numbers are hashed for matching and masked for display. The number needed to send SMS is stored **encrypted**, and only the server can read it.
- Photos and voice notes are in private storage. Analysts see them through links that expire after **15 minutes**.
- Push subscriptions hold no personal data; the server alone can read them.
- Database row-level security checks every portal action again, so a member cannot act beyond their role, even by calling the server directly.
- Ingest keys, the SMS key and the push keys live only in environment settings (Vercel / Supabase), never in the code.
- Old phone hashes are cleaned up daily.

---

## 9. Drone task card (future feature, for the pitch)

**The idea:** after a serious event, the responding organisations need to see the slopes, roads and villages quickly. Some places are dangerous or too slow to reach on foot. A drone can reach them in minutes, take photos and video of cracks, rockfall and damage, and show which roads are open. That shortens the delay before teams know where to go.

**What AFKO does:** AFKO **issues a drone task card**. It does **not** fly drones, does not give flight plans, and does not employ pilots.

- **When it appears:**
  - with a **Watch or Danger alert**: "ready if the alert is approved" while proposed, "issued with the alert" once approved;
  - or for a confirmed felt event, as a suggestion.
- **What it contains:**
  - the area to survey: the event's uncertainty oval, drawn on the analyst map as "Drone task area (suggestion)"
  - why it was issued (alert level, confidence)
  - what to look for (fresh rockfall, ground cracks, damage, blocked roads)
  - a "Show area on map" button
- **Who uses it:** the responding organisation decides. If it has a licensed drone partner, it can pass the card on. If not, nothing happens; the card is optional.
- **Conditions shown on every card** (Cameroon, Order 157/PM):
  - a certified drone operator
  - a licensed remote pilot
  - valid insurance
  - **48 hours' notice** to the local authority
- **Today:** the card is live in the analyst map (`/portal/map`). The partner is shown as "Licensed drone partner (to be assigned)".

**In the pitch:** "When a Watch or Danger alert goes out, AFKO hands the responding organisation a ready-made survey card: where to look and what to look for. Their licensed drone partner can reach places teams cannot, faster and more safely. AFKO never flies; it makes the decision quicker."

**Later:**
- photos from the survey uploaded back to the event as evidence
- drones carrying **gas sensors** (SO₂, CO₂) to measure volcanic gas near vents and in valleys
- thermal cameras for hot spots
- the same card format for landslides and floods

---

## 10. How everything is tested

The demo uses **simulated data**: a script plays stations, seismoscopes, phones and crowds of reporters. Every simulated record is marked, so it can be removed. Demo accounts exist for each role; their passwords are in `demo-accounts.local.md`, which is kept out of Git.

### 10.1 Preparing clean demo data

**Who:** a developer or the operator, before a demo.

| Step | Command | Result |
|---|---|---|
| 1 | `node scripts/simulate.mjs reset --yes` | Removes all simulated evidence and the events made only from it; real data stays. |
| 2 | `node scripts/simulate.mjs history --url https://afko-rouge.vercel.app` | Creates a week of small events (busier in the last 24 h), so the baseline and charts have data. |
| 3 | `node scripts/simulate.mjs 1 2 3 4 6 --url https://afko-rouge.vercel.app` | Runs the scenarios below and prints PASS/FAIL. |
| 4 | `npm run seed:content` | Adds demo news, rumour checks and verdicts, marked "(demo)". `--reset` removes them. |

### 10.2 The six scenarios

| # | Who / what is simulated | Purpose | What happens | Expected result (latest live run) |
|---|---|---|---|---|
| **1** | 4 of 5 stations, 50 people in Buea and Mutengene, 3 seismoscopes, 5 phones | A real felt earthquake, all sources together | The script sends everything through the same APIs a real source would use | **Confirmed felt event**, confidence **0.93 (High)**, location within **0.65 km** of the true point, Yellow proposed. **Pass** |
| **2** | 15 SMS from Down Beach, Limbe; no instruments | A prank or panic burst | SMS reports arrive with no instrument support | **"Suspected prank: held"**, hidden, **no alert**. **Pass** |
| **3** | One station (EKN) triggers alone | Instrument noise | A single pick | **Noise**, hidden, no alert. **Pass** |
| **4** | A relay file with 8 paper reports (1 already received), then a late seismoscope reading | Offline collection and late data | Analyst-style import; one reading arrives late | The duplicate is skipped; the same event is re-scored **0.55 → 0.88**, version 2 → 4, shown as "Updated". **Pass** |
| **5** | The approver and a communications officer, **in a real browser** | The human side: approval and communication | The approver signs in and approves the Yellow proposal; the officer publishes a verdict and answers a rumour | Public site shows "Watch" **3.3 s** after approval; SMS sent to **4 subscribers and 4 relays**; push notification received **4.1 s** after approval; rumour check public **4.8 s** after publishing. **Pass** |
| **6** | Only 2 stations, a seismoscope and some reports | Fallback when stations are down | Two picks only | Located, marked **"Lower precision"**, confidence 0.75. **Pass** |

### 10.3 Automated checks (`node scripts/acceptance.mjs --url https://afko-rouge.vercel.app`)

**Who:** a developer, after every change. **Result:** 17 of 17 pass on the live site.

| # | Check |
|---|---|
| 1 | A station pick with a missing field is rejected with a clear error. |
| 2 | A pick from an unknown station is rejected. |
| 3 | Ingest without the secret key is refused. |
| 4 | A digital seismoscope CSV (clock source, battery, quality) is accepted. |
| 5 | A fire alert is accepted but never fused as shaking. |
| 6 | A report becomes one evidence record with every required field. |
| 7 | The public report API gives out no data. |
| 8 | The same report ID twice gives one record. |
| 9 | A second report from one phone within 10 minutes corrects the first. |
| 10 | The report endpoint is rate-limited. |
| 11 | The SMS "AFKO SHAKING BUEA STRONG RUMBLE" becomes a report. |
| 12 | Phone numbers are stored only hashed and masked. |
| 13 | The USSD menu files a shaking report step by step. |
| 14 | A phone motion summary is accepted once per phone per 10 minutes. |
| 15 | Reports 25 km away are not merged into the event. |
| 16 | 10+ trusted reports with no instruments give "readings requested" and **no alert**. |
| 17 | The light page is under 200 KB, has no scripts, and accepts a report. |

### 10.4 Other tests

| Test | Who | How | Result |
|---|---|---|---|
| **Unit tests** (`npm run test:acceptance`) | Developer | Engine rules on fixed inputs | 8 of 8 pass |
| **Speed** (`node scripts/bench-fusion.mjs`) | Developer | Scores 1,000 records | 42–96 ms (target under 2 s) |
| **Offline, end to end** | Developer, with a real browser at phone size | 1. Save the offline map. 2. Cut the connection. 3. Open `/cases` (saved copy, map from the saved file). 4. File a report: it shows "Saved on phone". 5. Go to another page and reconnect. | The report was sent by itself **2.1 s** after reconnecting. **Pass** |
| **Push alerts, end to end** | Developer, with a real browser | Turn on alerts for Molyko, then the approver approves a Watch covering Molyko | Notification "AFKO WATCH (yellow)" shown **4.1 s** after approval, while the page was in the background; *Last alert received* shown on the card. **Pass** (local build) |
| **Staff alerts, end to end** | Developer, with a real browser at phone size | 1. The MINAT responder turns on alerts and sends a test. 2. The responder closes AFKO (no page open). 3. The operator ticks the responder and sends a drone survey request. 4. The responder opens the notification. | Notification "AFKO: drone survey request" with the reason shown **3–8 s** after sending, with AFKO closed; it stays until tapped; opening it marks it **Seen** for the sender. **Pass** (local build) |
| **Installable app** | Developer | Chrome's own installability check on the home page; manifest read | Chrome offers the install prompt; name "AFKO", start page `/`, full screen, 3 icons. **Pass** |
| **Mountain on every map** | Developer | `/cases`, the report location picker and the analyst map at 360 px and 1280 px | The summit marker shows on every map and in its key; when it is off screen the key shows an arrow and a tap brings it into view. **Pass** |
| **Everything offline, end to end** | Developer, real Chrome at 360 px, fresh phone | Online the phone opens only `/report` and `/cases` (and saves the map). Then the connection is cut and 23 checks run: every public page opens (no overflow), notice shown, pictures, menu and links, French and back, map and mountain marker, last alert, safety advice, map picker, GPS, report saved, battery saver, light page message. Back online on `/cases`. | **27 of 27 pass.** The report sent itself **2.1 s** after reconnecting, and the shaking summary too. |
| **Phone layout** | Developer | Every public and portal page at 360 px and 1280 px, checking for content wider than the screen and console errors | None |
| **Roles** | Developer | Sign in as each demo role and open every portal page | Each role sees only its pages (e.g. the approver cannot open the responder view) |

### 10.5 Tests that still need people

| Test | Who | How | Pass when |
|---|---|---|---|
| **5-second test** | Someone outside the team | Show the home page for 5 seconds, then ask "What is this, and what would you do if you felt shaking?" | They can say what AFKO is and that they would report it |
| **3G load time** | Team member | Chrome DevTools → Network → "Slow 3G", load the home page | Usable in under about 5 s |
| **Contrast** | Team member | Check text colours with a contrast checker | All text at least 4.5 : 1 |
| **Staff alert on a real phone** | Team member with a portal account | Install AFKO on an Android phone, sign in, `/portal/notifications` → *Turn on alerts on this device*, close the app; the operator sends them a staff alert | Notification arrives with the app closed; the operator sees "Seen" after it is opened |
| **Real phone push** | Team member | On an Android phone, `/cases` → *Alerts on this phone* → Turn on; then have the approver approve a test alert | Notification arrives with the browser closed |
| **SMS on a real phone** | Team member with a sandbox-registered number | Send `AFKO JOIN MOLYKO`, then have an alert approved | SMS received; replying OK marks it confirmed in `/portal/sms` |
| **Free-tier usage** | Operator | Check the Supabase and Vercel dashboards after the demo | Within free limits |

---

## 11. Known limits

- **Demo data:** stations, seismoscopes, phones and partner organisations are simulated or placeholders. There are no live partner feeds or agreements.
- **SMS:** uses the Africa's Talking **sandbox**. Real phones need a production account and sender ID.
- **Phone notifications** need the browser's permission, and on iPhone AFKO must first be added to the home screen. They need some data; SMS covers phones without it.
- **Map shapes:** the elevation outlines on the analyst map are approximate.
- **Contact details** on the home page are placeholders until the team provides real ones.
- **Emergency numbers** stay "Pending official approval" until an authority confirms them.
- **Ndemi** needs the `GEMINI_API_KEY` setting (in `.env.local` and on Vercel). Without it, Ndemi says it is not switched on yet; everything else keeps working.

## 12. Added for the presentation

| Feature | Where | What it does |
|---|---|---|
| **Ndemi, the AFKO assistant** | Button at the bottom right of every public page; section on the home page; "Explain with Ndemi" under alerts, events and rumour checks | Answers questions in simple English or French: what an alert means, how the confidence score was worked out, what to do. It is named after *Mongo ma Ndemi*, the Bakweri name for Mount Cameroon. It only explains; it never raises or changes an alert. Questions are limited per person and checked before they are sent. |
| **Four partners** | Home page partners section | MINAT, IRGM, University of Buea and the Regional Delegation of Scientific Research and Innovation (South West). MINAT is the only organisation with simulated demo content. |
| **Alerts on every phone with the app** | Install bar and *Alerts on this phone* | New default choice: **All of Fako, every alert**. When someone opens the installed app, one tap turns alerts on. |
| **Raise an alert now** | `/portal/alerts` (approvers) | When a trusted body has confirmed a danger, an approver can raise an alert directly, without waiting for an event. It still goes through every channel in section 5.2. |
| **Simpler SMS page** | `/portal/sms` | The test (trigger) phone is at the top with the flow explained; everything else folds away. |
| **Leaner dashboard** | `/portal` | Live status, three key numbers, and the six main tabs; the other sections sit under **More**. |
| **Simulation** | `/portal/simulation` (analysts, admins and approvers of organisations that can see combined data) | Ndemi writes a realistic scenario for the organisation (a felt quake, a prank burst, a small quake nobody felt, and so on), using its earlier runs so each run is different. The real fusion engine scores it, and the page shows the outcome, the sources and how the score adds up. It is a sandbox: **nothing reaches the public**, and every result is labelled as simulated. |
| **Drones and mesh** | `/portal/drones` | A simulated drone flight over Fako. Its readings hop through ground devices (stations, schools, quarters) over radio until one with internet sends them in. Readings with no route are kept on board and sent later; duplicate copies are dropped. Each reading is signed, so a forged one is refused (`/api/mesh`, which also needs a key). This shows how data could still arrive when the phone network is down. |

**Tests run on 9 December 2026 before release:** portal test (overview, More menu, new organisation, two simulations, drones and mesh, gateway API, SMS page, phone and desktop widths, role limits) 33/33; offline test (all public pages in English and French, map, report sent on reconnect) 27/27; acceptance tests 8/8; type check, lint and build clean. Test rows were removed afterwards; the audit log was left untouched.
