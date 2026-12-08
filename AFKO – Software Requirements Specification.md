# AFKO – Software Requirements Specification

Multi-Source Seismic & Volcanic Monitoring for Mount Cameroon · Version 1.2 (hackathon prototype, as built) · Dec 8, 2026 · @Agile Developer

## 1. Introduction

AFKO is a free, offline-first platform that combines seismic station data, seismoscope readings and public reports into verified events with confidence scores for Mount Cameroon. It gives the public a simple way to report and stay informed, and gives the organisations in charge one portal to analyse, decide and communicate.

### 1.1 Purpose

This document specifies what AFKO must do for the hackathon prototype (15 hours, zero budget) and what it should do in later phases. It is written for the AFKO team, mentors and judges. Sections 1 to 9 are the requirements; section 10 describes the system as it is actually built, with test results, so the team can read how each part works.

### 1.2 Scope

Every requirement carries one of two tags:

- **\[P\] Prototype:** built and demonstrated within the hackathon.
- **\[F\] Future:** designed and described, built after the hackathon.

In scope: ingesting the three required data sources, grouping evidence by time and place, locating events, confidence scoring, filtering false reports, a public app, an organisation portal, SMS/USSD access and offline operation.

AFKO does **not** predict eruptions and never issues a public warning without approval from an authorised organisation.

### 1.3 Product summary

| Side | Who uses it | What they do |
| --- | --- | --- |
| Public app | Residents, farmers, hikers, anyone outside the organisations | Report events by text, voice note, photo, SMS or USSD. See the current status, each organisation's findings and verdict, and an official news feed for checking rumours. |
| Organisation portal | Observatory, University of Buea, civil protection, councils and other approved bodies | Analyse combined data, review events, approve alerts, publish news and verdicts. |
| Super admin | AFKO operators | Create organisations, assign roles and manage the system. |

### 1.4 Definitions

| Term | Meaning in this document |
| --- | --- |
| Event | One earthquake, tremor or volcanic episode, built from all the evidence linked to it |
| Evidence | One record from any source: a station pick, a seismoscope reading, a public report or a phone shaking summary |
| Seismic station | A digital instrument that records ground motion with precise timing |
| Seismoscope | A low-cost or mechanical instrument that records peak ground movement and direction, often without a time |
| P-wave arrival | The moment the first earthquake wave reaches a station |
| Epicentre | The point on the surface above where the earthquake started |
| Confidence score | A number from 0 to 1 showing how sure AFKO is that an event is real |
| Mercalli intensity (MMI) | A 1 to 12 scale of how strongly shaking was felt; AFKO derives it from plain questions |
| Relay box | A phone or small computer at a school or council office that collects reports by local Wi-Fi and forwards them when it gets internet |
| Adapter | A small module that converts one data source into AFKO's common evidence format |
| Verdict | An organisation's official judgement on an event or rumour, published to the public |

### 1.5 Team

| Name | Role | Main responsibility |
| --- | --- | --- |
| Ndeme Eugene | Lead engineer | Architecture, data fusion engine, backend |
| Nyongbella Chris | Developer | Public app, organisation portal, map |
| Njong Kluvert | Researcher and designer | Simulator data, SMS/USSD flows, user interface design, pitch |

### 1.6 References

- Hackathon challenge brief: Multi-Source Seismic & Volcanic Monitoring for Mount Cameroon.
- Team research notes on drones, enterprise users and offline-first design. Facts from these notes (population figures, eruption history, drone regulation) must be checked before they are quoted in the pitch.

## 2. Overall description

AFKO serves two groups with one set of data: the public reports and stays informed without logging in, and approved organisations log in to analyse, judge and communicate.

### 2.1 Problem

The brief names three problems that AFKO must solve:

1. **Fragmented data:** seismic station data, seismoscope records and public observations sit in separate places.
2. **Blind spots:** few sensors make it hard to locate shallow tremors or confirm how strongly they were felt across heights and neighbourhoods.
3. **Slow verification:** telling background noise from a felt event needs instrument triggers checked against reports from the ground.

A further local problem: rumours spread faster than official information, and residents have no single place to check what each responsible organisation has said.

### 2.2 Users and roles

| Role | Login | What they can do |
| --- | --- | --- |
| Public user | None | Report a case, see the status, see reported cases on a map, read each organisation's findings and verdicts, read news and rumour checks, submit a rumour to be checked |
| SMS/USSD user | None | Report by SMS or USSD, ask for the current status by SMS, receive alerts by SMS |
| Seismoscope custodian | Organisation account | Enter seismoscope readings for the instruments at their site |
| Analyst | Organisation account | See all combined data their organisation is allowed to see, review events, prepare verdicts |
| Approver | Organisation account | Approve or hold a proposed public alert level |
| Communications officer | Organisation account | Publish news posts, verdicts and rumour checks under their organisation's name |
| Organisation admin | Organisation account | Manage their own organisation's members and roles |
| Super admin | AFKO operator account | Create and suspend organisations, issue first accounts, set permissions, view audit logs, change system settings |

Only the super admin can create an organisation. There is no public sign-up.

### 2.3 What the public sees

The public app is simple to use but full of information. It has six areas:

| Area | Content |
| --- | --- |
| Status | The current alert level as colour, icon and word together, a plain message, the areas affected, the organisation that approved it and the time it was last updated |
| Recent events | Each event's time, area, felt intensity, number of reports, status and confidence shown as a word and a bar |
| Organisation findings | One card per organisation with its name, logo and verified badge, its public charts (for example reports in the last 24 hours, intensity by area) and its verdict on each event |
| Reported cases | A map of reports grouped by neighbourhood, filtered by time and type, with no exact locations or identities |
| News and rumour check | Posts from organisations, each showing which organisation posted it. Rumour checks show the rumour, a verdict label (True, False, Misleading, Under review) and the explanation |
| Report a case | The report form, with clear sync status, plus safety guidance and emergency contacts that work offline |

### 2.4 Operating environment

- Public app: web browsers on low-cost Android phones, installable as a web app (PWA), on 2G, 3G or 4G with frequent drop-outs.
- Basic phones: SMS and USSD through a mobile network, with no internet data.
- Organisation portal: laptop or desktop browsers, with a responder view that works on phones.
- Power cuts are common, so devices may be offline for hours.

### 2.5 Constraints

- 15 hours of build time and 3 team members.
- Zero budget: free tiers and open-source tools only.
- Stack fixed by the team: Next.js with TypeScript, Supabase for database, authentication, storage and realtime updates.
- Authentication only for organisation accounts created through the super admin.
- No access to live seismic station feeds or real seismoscope hardware during the hackathon, so a simulator supplies realistic data.
- AFKO does not predict eruptions and issues no public warning without an authorised organisation's approval.

### 2.6 Assumptions and dependencies

- The Africa's Talking sandbox and its simulator are free to use for SMS and USSD in the demo.
- Vercel's free plan hosts the Next.js app and Supabase's free plan holds the data; both have storage and usage limits that the demo must stay under.
- Map data comes from OpenStreetMap and is packed into a single offline map file for Fako.
- Organisation names, logos and verdicts in the demo are placeholders until real organisations agree to take part.

## 3. System architecture

AFKO is one Next.js application on Vercel with Supabase behind it; every source enters through its own adapter, and the fusion engine runs each time new evidence arrives.

&#91;embedded content: AFKO architecture · 6 sources, 1 evidence store, 3 outputs\]

The fusion engine reads and writes the same store, so late evidence re-scores an existing event instead of creating a new one.

### 3.1 Free tool stack

| Layer | Tool | Cost |
| --- | --- | --- |
| Web app and API routes | Next.js (App Router) with TypeScript, hosted on Vercel's free plan | Free |
| Database, sign-in, file storage, live updates | Supabase free plan: Postgres with row-level security, Auth, Storage, Realtime | Free |
| Fusion engine | TypeScript module called by the ingestion routes on each new evidence, so no paid background jobs are needed | Free |
| Maps | MapLibre GL through react-map-gl, with its built-in heatmap layer | Free, open source |
| Offline map | OpenStreetMap data packed into one PMTiles file (`public/maps/fako.pmtiles`), styled with Protomaps basemaps | Free |
| Offline app | A small hand-written service worker (`public/sw.js`); report outbox in IndexedDB | Free, open source |
| Charts | Small hand-written SVG charts, to keep pages light | Free |
| SMS and USSD | Africa's Talking sandbox and its phone simulator | Free |
| Simulator | Node script (`scripts/simulate.mjs`) that sends scenario data to the ingestion API | Free |
| Elevation | SRTM 90 m grid of Fako, pre-processed once into a 10 KB file (`src/lib/map/elevation-grid.json`) | Free (OpenTopoData) |
| Scheduled clean-up | Vercel cron, once a day (`vercel.json`) | Free |
| Code and deployment | GitHub repository connected to Vercel | Free |

## 4. Functional requirements

AFKO has 9 groups of functional requirements. Each has an ID and a tag: \[P\] is built in the prototype, \[F\] is a future phase.

### 4.1 Data ingestion

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-ING-01 | Accept seismic station picks through an API: station ID, phase (P or S), arrival time in UTC, amplitude and frequency. All five are required; a pick missing one is rejected with a message naming the field | P |
| FR-ING-02 | Receive a simulated station stream from the scenario simulator through the same API | P |
| FR-ING-03 | Accept raw waveform files and pick arrival times automatically | F |
| FR-ING-04 | Let a seismoscope custodian enter a reading in the portal: instrument ID, time read, time of the previous reading, peak displacement in mm, direction in degrees, optional photo | P |
| FR-ING-05 | Accept seismoscope readings as a CSV upload | P |
| FR-ING-06 | Accept summaries from digital seismoscope gateways: peak displacement, direction, timestamp, clock source, battery level, data quality | P (simulated) |
| FR-ING-07 | Let any public user report a case without logging in: event type, three plain shaking questions, sounds, visible signs (gas, ash, rockfall), when it happened, location by GPS or a list of quarters, optional text, photo and voice note | P |
| FR-ING-08 | Accept reports by SMS and USSD (see 4.9) | P |
| FR-ING-09 | Record a short shaking summary from the phone's motion sensor while the app is open: time, approximate location, peak acceleration, duration, confidence | P |
| FR-ING-10 | Record phone shaking in the background through a native Android app | F |
| FR-ING-11 | Import a file of queued reports collected by a relay box | P |
| FR-ING-12 | Convert every input into the common evidence format (section 5) through one adapter per source | P |
| FR-ING-13 | Include a fourth adapter for satellite fire alerts (NASA FIRMS) as a working stub, to show that sources can be added | P |
| FR-ING-14 | Offer a phone number that basic-phone users can call to leave a voice report | F |

### 4.2 Data fusion and location

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-FUS-01 | Group evidence into one event when their time windows overlap and they lie within the zone radius (default 15 km) | P |
| FR-FUS-02 | Locate the epicentre when 3 or more stations have P-wave picks, by testing grid points every 500 m and choosing the one whose predicted arrival times best match the real ones (wave speed default 6 km/s) | P |
| FR-FUS-03 | Show the located point with an uncertainty oval covering the grid points that fit almost as well | P |
| FR-FUS-04 | When fewer than 3 stations work, estimate the zone as the weighted centre of the strongest seismoscope readings and reports, draw a larger circle and label it "Lower precision" | P |
| FR-FUS-05 | Estimate an indicative magnitude from station amplitudes, labelled "indicative" | P |
| FR-FUS-06 | Compute the expected felt intensity at each report's distance from the event and flag reports far from it | P |
| FR-FUS-07 | Attach elevation to every sensor and report from a pre-processed elevation grid of Fako, and summarise intensity by elevation band | P |
| FR-FUS-08 | Compute a confidence score per event, with its breakdown by source (section 5) | P |
| FR-FUS-09 | Re-score an event when late evidence arrives, keep every version and mark the event "Updated" | P |
| FR-FUS-10 | Accept late evidence into an event for up to 1 hour (stations), 24 hours (reports) and 72 hours (manual seismoscope readings) | P |
| FR-FUS-11 | List which sensors were offline during an event and explain how that lowered confidence | P |
| FR-FUS-12 | Keep a rolling 7-day baseline of activity and flag activity clearly above it | P |
| FR-FUS-13 | Classify each event as earthquake or noise | P |
| FR-FUS-14 | Recognise continuous volcanic tremor and locate it from amplitude differences between stations | F |

### 4.3 Noise and false-report filtering

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-FIL-01 | Ignore a report already received with the same report ID and device | P |
| FR-FIL-02 | Accept at most one report per phone number or device per 10 minutes; later ones update the first | P |
| FR-FIL-03 | Limit the number of reports counted from one small area per 10 minutes | P |
| FR-FIL-04 | Weight each reporter by trust (section 5); nobody is blocked from reporting | P |
| FR-FIL-05 | Hold a burst of reports whose intensities do not fall with distance from the event as "Suspected prank" | P |
| FR-FIL-06 | Treat a trigger at a single station with no other support as "Noise" | P |
| FR-FIL-07 | Never allow reports alone to raise a public alert; an unverified cluster may only request seismoscope readings and notify analysts | P |
| FR-FIL-08 | Set each event's status by the rules in section 5 | P |

### 4.4 Alerts and approval

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-ALR-01 | Propose an alert level (Green, Yellow or Red) from each event's status, confidence and intensity | P |
| FR-ALR-02 | Publish a level only when an approver taps "Approve and send"; "Hold" requires a reason | P |
| FR-ALR-03 | Until approval, show the public "Expert review required. Official warning not issued." | P |
| FR-ALR-04 | Deliver an approved level to the public app, as a phone notification (Web Push) to phones that turned alerts on for an affected quarter, by SMS to subscribers and to chiefs and community relays, who reply to confirm receipt | P |
| FR-ALR-05 | Record every proposal, approval, hold and change in an audit log | P |
| FR-ALR-06 | Propose a drone survey task only for a Confirmed event, or an Unverified one supported by a seismoscope | P (task card only) |
| FR-ALR-07 | Plan, track and log drone flights through licensed partners | F |
| FR-ALR-08 | Staff alerts: the AFKO operator, or an analyst or admin of an organisation that sees combined data, sends a reasoned notification to chosen portal members (`/portal/notifications`). It reaches every device they turned on, even with the app closed, and goes by SMS to their backup number when no device can be reached. Each send is logged with delivery and "seen" status | P |
| FR-MAP-SUMMIT | Every map shows the Mount Cameroon summit with one fixed symbol (small fuchsia badge, white peak) that is always in the map key; off screen, the key points to it and brings it into view | P |
| FR-OFF-01a | Installable app: an *Install AFKO* button (system prompt on Android, Chrome and Edge; Safari steps on iPhone); the AFKO logo and name on the home screen and the launch screen | P |

### 4.5 Public app (no login)

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-PUB-01 | Show a status panel: alert level as colour, icon and word together, a plain message, areas affected, the approving organisation and the time last updated | P |
| FR-PUB-02 | List recent events: time, area, felt intensity, number of reports, status (Confirmed, Under review, Not confirmed) and confidence as a word and a bar | P |
| FR-PUB-03 | Show one findings card per organisation: name, logo, verified badge, the charts that organisation has chosen to make public (such as reports over 24 hours and 7 days, intensity by area, events this week) and its verdict on each event | P |
| FR-PUB-04 | Show every organisation's verdict on an event side by side, so the public can see where they agree or differ, with the approved alert level marked as the official one | P |
| FR-PUB-05 | Show reported cases on a map grouped by neighbourhood, filtered by time and event type, without exact locations or identities | P |
| FR-PUB-06 | Show a news feed where every post displays the posting organisation's name, logo and verified badge, the time and a category (Update, Advisory, Event, Rumour check); filter by organisation | P |
| FR-PUB-07 | Show rumour checks with the rumour in plain words, a verdict label (True, False, Misleading, Under review), the explanation and the organisation that checked it; searchable | P |
| FR-PUB-08 | Put "Heard something? Check it here" on the home screen, linking to the rumour checks | P |
| FR-PUB-09 | Let the public submit a rumour they heard, for organisations to check | P |
| FR-PUB-10 | Provide the report form (FR-ING-07) with a visible sync status for each report | P |
| FR-PUB-11 | Show safety guidance and emergency contacts, stored for offline use and marked "pending official approval" until an organisation approves them | P |
| FR-PUB-12 | Offer English and French, switchable on every screen | P |
| FR-PUB-13 | Add Cameroonian Pidgin | F |
| FR-PUB-14 | Never show raw sensor data, exact reporter locations, phone numbers or names to the public | P |

### 4.6 Organisation portal (login)

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-ORG-01 | Sign in with Supabase Auth by email and password; accounts exist only through the super admin or an organisation admin, never public sign-up | P |
| FR-ORG-02 | Give each member one or more roles: organisation admin, analyst, approver, communications officer, seismoscope custodian | P |
| FR-ORG-03 | Show an analyst map: stations, seismoscopes, coverage gaps (offline sensors greyed with "offline since"), event points with uncertainty ovals, exact report heatmap, elevation bands | P |
| FR-ORG-04 | Show an event page: evidence timeline, arrival times and fit error, confidence breakdown by source, version history, offline sensors | P |
| FR-ORG-05 | Offer a responder view: a large status card (where, how bad, how sure, what to do, last updated) and affected neighbourhoods; usable on a phone | P |
| FR-ORG-06 | Show an accuracy panel in simulation mode: location error in km, timing error in seconds, prank-rejection rate | P |
| FR-ORG-07 | Let an analyst publish the organisation's verdict on an event, which appears on the public findings card | P |
| FR-ORG-08 | Let a communications officer publish news posts and rumour checks, always under their own organisation's name; posting as another organisation is impossible | P |
| FR-ORG-09 | Show a trending-rumours queue built from public rumour submissions and sudden SMS keyword spikes | P |
| FR-ORG-10 | Let an organisation choose which of its charts appear on its public findings card | P |
| FR-ORG-11 | Let an organisation admin invite and remove members of their own organisation only | P |
| FR-ORG-12 | Let organisations register stations and seismoscopes and assign custodians | P |
| FR-ORG-13 | Show proposed drone survey tasks | P |
| FR-ORG-14 | Let enterprises define site areas and receive site alerts | F |

### 4.7 Super admin

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-SA-01 | Create, edit and suspend organisations with name, logo and verified badge | P |
| FR-SA-02 | Create the first admin account for each organisation | P |
| FR-SA-03 | Set what each organisation may see and do: view combined data, approve alerts, publish news | P |
| FR-SA-04 | View the audit log of logins, approvals, posts and setting changes | P |
| FR-SA-05 | Edit system settings in one configuration: wave speed, grid spacing, zone radius, time windows, thresholds, quarters list, map area | P |
| FR-SA-06 | Add another volcano by adding a new configuration, with no code change | F |

### 4.8 Offline and low connectivity

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-OFF-01 | Make the public app installable (PWA) and let the report form work with no connection | P |
| FR-OFF-02 | Save each new report on the phone first, with a unique ID and UTC time, in an outbox that is never emptied until upload succeeds | P |
| FR-OFF-03 | Show each report's state: Saved on phone, Waiting to send, Sent, Could not send, Already received | P |
| FR-OFF-04 | Send text and location first; send photos (compressed to 200 KB or less) and voice notes (60 seconds or less) afterwards | P |
| FR-OFF-05 | Keep the last status, events, findings, news, rumour checks and safety guidance on the phone, and show a banner such as "Offline: showing information from 06:12. New reports are saved and will send automatically." | P |
| FR-OFF-06 | Show an offline map of Fako from one map file built from OpenStreetMap data | P |
| FR-OFF-07 | Let a relay box (a phone or small computer on a local Wi-Fi hotspot) collect reports from nearby phones and export them as a file for import | P |
| FR-OFF-08 | Reduce background work when the battery is below 20% | P |
| FR-OFF-09 | Offer a light mode whose pages load under 200 KB | P |
| FR-OFF-10 | Run a local copy of the portal at the observatory that keeps working without internet and syncs later | F |
| FR-OFF-11 | Transfer reports between phones by Bluetooth | F |

### 4.9 SMS and USSD

| ID | Requirement | Tag |
| --- | --- | --- |
| FR-SMS-01 | Receive SMS reports through the Africa's Talking sandbox, for example "AFKO SHAKING BUEA STRONG RUMBLE" | P |
| FR-SMS-02 | Understand English and French keywords and tolerate spelling variations | P |
| FR-SMS-03 | Reply to every report with what was understood, in the sender's language, and let the sender correct it | P |
| FR-SMS-04 | Offer a USSD menu: event type (1 Shaking, 2 Gas, 3 Ash, 4 Rockfall, 5 Other), three shaking questions, quarter from a list, when it happened | P |
| FR-SMS-05 | Reply to "STATUS BUEA" with the current level, the approving organisation and the time | P |
| FR-SMS-06 | Let users subscribe to alerts for a quarter by SMS, for example "JOIN BUEA", and unsubscribe with "STOP" | P |
| FR-SMS-07 | Send approved alerts by SMS to subscribers and community relays | P |

## 5. Data requirements

Every source becomes one common evidence record, and every event is scored by one explainable formula.

### 5.1 Common evidence record

| Field | Type | Meaning |
| --- | --- | --- |
| id | UUID | Unique ID, created on the device or adapter |
| source | text | station, seismoscope, report, phone\_shake, fire (stub) |
| source\_ref | text | Station or instrument ID, report ID or SMS session |
| lat, lon | number | Location in degrees |
| location\_uncertainty\_m | number | GPS accuracy, or the size of the chosen quarter |
| elevation\_m | number | From the Fako elevation grid |
| t\_earliest, t\_latest | timestamp (UTC) | Window in which the observation happened: about 1 s for stations, the time between readings for manual seismoscopes, 5 to 15 minutes for reports |
| clock\_source | text | gps, network, device, manual |
| intensity\_mmi | number | Felt intensity 1 to 12, derived from answers or from measured motion |
| measurement | JSON | Source details: arrival time and phase, peak displacement and direction, answers, sounds, visible signs |
| trust | number | Reporter or sensor trust weight |
| quality | text | ok, low, rejected, with a reason |
| received\_at | timestamp | When AFKO received it, which can be hours after it happened |
| event\_id | UUID | The event it belongs to, if any |

Records are append-only. A correction creates a new record that points to the old one.

### 5.2 Main tables

| Table | Holds |
| --- | --- |
| organisations | Name, logo, verified badge, permissions |
| profiles | Organisation members and their roles (linked to Supabase Auth) |
| sensors | Stations and seismoscopes: location, elevation, custodian, last data time |
| evidence | All evidence records (5.1) |
| events | Current state of each event: location, uncertainty, magnitude, status, confidence, proposed and approved level |
| event\_versions | Every earlier state of each event |
| verdicts | Each organisation's judgement on an event |
| posts | News posts and rumour checks, with organisation, category and verdict label |
| rumour\_submissions | Rumours sent in by the public or detected from SMS |
| alerts | Proposed and approved alert levels |
| alert\_deliveries | One row per SMS, relay or app delivery of an approved alert, with its status |
| sms\_messages | Incoming and outgoing SMS, with the number hashed and masked only |
| report\_media | Photos and voice notes attached to reports (files in a private storage bucket) |
| public\_map\_updates | A tiny change signal (no data) that public and portal pages listen to for live refresh |
| quarters, settings | The quarters list and the system settings (FR-SA-05) |
| sms\_subscribers | Hashed phone numbers and subscribed quarters |
| audit\_log | Every sign-in, approval, hold, post and setting change |

Access to every table is enforced by Supabase row-level security, based on the user's organisation and role.

### 5.3 Confidence score

```latex
C = 0.5\,S + 0.2\,K + 0.3\,P
```

- **S (stations):** stations that triggered ÷ stations working at the time. Zero unless at least 2 triggered.
- **K (seismoscopes):** seismoscopes in range whose readings agree ÷ seismoscopes in range with a reading.
- **P (people):** min(1, sum of reporter trust ÷ 10) × spread × consistency. Spread is 1 when reports come from 2 or more quarters, otherwise 0.5. Consistency is the share of reports whose intensity matches the expected intensity for their distance.

The score is shown as a number and as a word: High (0.75 or above), Medium (0.45 to 0.74), Low (below 0.45). The event page lists any offline sensors next to the score.

### 5.4 Reporter trust weights

| Reporter | Weight |
| --- | --- |
| Seismoscope custodian or organisation staff | 1.5 |
| Reporter with earlier reports that were confirmed | 1.3 |
| Anonymous reporter | 1.0 |
| Reporter linked to rejected bursts | 0.3 |

### 5.5 Event status rules

| Stations | Seismoscopes | People | Status |
| --- | --- | --- | --- |
| 2 or more triggered | Any | Consistent reports | Confirmed felt event |
| 2 or more triggered | Any | None | Detected, not felt |
| Fewer than 2 | At least 1 agrees | Consistent reports | Unverified felt report, seismoscope supported |
| Fewer than 2 | None | 10 or more trusted reports from 2 or more quarters | Unverified felt report: readings requested |
| Fewer than 2 | None | Few reports, one area, or inconsistent with distance | Suspected prank: held |
| Exactly 1 triggered | None | None | Noise |

### 5.6 Alert levels

| Level | Icon and word | Proposed when | Public message (example) |
| --- | --- | --- | --- |
| Green | Circle, "Normal" | No confirmed event, or a confirmed event of intensity 3 or less | "Normal activity. No action needed." |
| Yellow | Triangle, "Watch" | Confirmed event of intensity 4 to 5, or activity well above the 7-day baseline | "Shaking felt in Buea. Stay alert and follow official updates." |
| Red | Octagon, "Danger" | Confirmed event of intensity 6 or more, or an organisation's verdict of volcanic danger | "Follow evacuation guidance from civil protection now." |

The system only proposes a level. An approver publishes it.

A proposal is about what to tell people now, so it stays open only while the event is less than 6 hours old. After that the system withdraws it and records the withdrawal in the audit log. An approved alert is never changed by the system; only an approver can end it.

## 6. Non-functional requirements

AFKO must be fast for analysts, light for the public, private for reporters and honest about what it does not know.

### 6.1 Performance

| ID | Requirement | Tag |
| --- | --- | --- |
| NFR-PER-01 | Station evidence appears on the portal map within 10 seconds of arrival | P |
| NFR-PER-02 | An SMS report appears within 60 seconds of the sandbox delivering it | P |
| NFR-PER-03 | Grouping and re-scoring 1,000 evidence records takes under 2 seconds | P |
| NFR-PER-04 | The public home page loads in under 5 seconds on a throttled 3G connection | P |

### 6.2 Offline and resilience

| ID | Requirement | Tag |
| --- | --- | --- |
| NFR-RES-01 | No report is lost when the connection drops; it stays in the outbox until the server confirms it | P |
| NFR-RES-02 | Sending the same report twice never creates two records | P |
| NFR-RES-03 | When sensors go silent, the system keeps working with the fallback location and states the reduced precision | P |
| NFR-RES-04 | Cached information is always labelled with the time it was last updated | P |

### 6.3 Security and privacy

| ID | Requirement | Tag |
| --- | --- | --- |
| NFR-SEC-01 | Row-level security on every table, so each organisation reads and writes only what its permissions allow | P |
| NFR-SEC-02 | Public endpoints accept reports but cannot read raw data | P |
| NFR-SEC-03 | Phone numbers are stored only as salted hashes | P |
| NFR-SEC-04 | Exact reporter locations are visible only to organisations; the public sees neighbourhood totals | P |
| NFR-SEC-05 | Phone hashes older than 90 days are deleted; reports are kept without them | P |
| NFR-SEC-06 | Secret keys stay in environment variables, never in the code repository | P |
| NFR-SEC-07 | Rate limits on public report and SMS endpoints | P |
| NFR-SEC-08 | Relayed files carry a hash and device ID so tampering can be detected; digital signatures later | P / F |
| NFR-SEC-09 | Compliance with Cameroon's personal data protection law (to be confirmed) | F |

### 6.4 Usability

| ID | Requirement | Tag |
| --- | --- | --- |
| NFR-USE-01 | A public user can submit a report in 3 taps or fewer after opening the app | P |
| NFR-USE-02 | Alert levels always use colour, icon and word together, never colour alone | P |
| NFR-USE-03 | Text contrast meets WCAG AA; buttons are at least 48 px tall | P |
| NFR-USE-04 | The public app works on screens 360 px wide | P |
| NFR-USE-05 | Public screens use plain words; technical terms appear only in the portal | P |
| NFR-USE-06 | Every news post, verdict and rumour check shows which organisation published it | P |
| NFR-USE-07 | Each main screen passes a 5-second test: someone outside the team can say what is happening and what to do | P |

### 6.5 Scalability and maintainability

| ID | Requirement | Tag |
| --- | --- | --- |
| NFR-SCA-01 | Each data source is a separate adapter; adding one does not change the fusion engine | P |
| NFR-SCA-02 | Locations, thresholds and areas live in one configuration, not in code | P |
| NFR-SCA-03 | The demo stays inside the free limits of Vercel and Supabase | P |
| NFR-SCA-04 | Organisations can be added without code changes | P |

### 6.6 Honesty and safety

- AFKO never claims to predict eruptions.
- Confidence, precision and data age are always shown next to a result.
- Gas and drone readings, when added, are labelled "indicative, needs expert review".

## 7. Out of scope and future phase

The prototype leaves out anything that needs hardware, money, constant connectivity or a licence the team does not have.

**Out of scope for AFKO at any phase**

- Eruption prediction or automatic public warnings without an organisation's approval.
- Flying drones directly; flights go through licensed partners only.
- Requiring every user to own a smartphone or have mobile data.

**Future phase**

| Item | Why it waits |
| --- | --- |
| Real station feeds and automatic arrival-time picking from waveforms | Needs data access agreements |
| Real seismoscope gateways (ESP32 or Raspberry Pi with solar power) | Needs hardware and field installation |
| Native Android app with background shaking detection | Not possible in a web app; needs extra build time |
| Volcanic tremor location | Needs real waveform data to tune |
| Drone gas and thermal surveys | Needs a licensed operator and calibration |
| Satellite ground deformation (InSAR) as background context | Results arrive days after each pass, so not useful for event checking |
| Pidgin language | Needs reviewed wording |
| Call-in voice reports for basic phones | Voice gateway set-up |
| Bluetooth phone-to-phone relay | Needs native app access |
| Observatory local server mode | Needs on-site set-up |
| Enterprise tier: site areas, site alerts, staff lists, sensor hosting | Business partnerships first |
| Other volcanoes through new configurations | After Fako is proven |

## 8. Demo scenarios and acceptance criteria

Five scripted scenarios run from the simulator prove every judging criterion live; each has a pass condition a judge can see.

| # | Scenario | What the judge sees | Criterion | Pass condition |
| --- | --- | --- | --- | --- |
| 1 | Real event, one station dead | 4 of 5 stations pick the P-wave; seismoscopes agree; about 50 reports from Buea and Mutengene; event located with an oval; status Confirmed | Data Integration | Location error under 3 km and confidence High in the accuracy panel |
| 2 | Prank wave | 15 SMS reports from one part of Limbe with no instrument support | Data Integration, Innovation | Status "Suspected prank: held"; no alert proposed |
| 3 | Single-station noise | One station triggers alone | Data Integration | Status Noise; nothing shown to the public |
| 4 | Offline report and late evidence | Phone in airplane mode submits a report, a relay file and a seismoscope reading arrive hours later | Local Context | Report syncs once, no duplicate; event re-scores and shows "Updated" |
| 5 | Approval, alert and rumour | Approver approves Yellow; SMS alert arrives in the sandbox; UB posts a verdict; a communications officer marks a trending rumour False | Usability, Local Context | Public status, findings card and rumour check show the correct organisation within 10 seconds |

**Acceptance checklist** (results from the run on Dec 8, 2026; details in 10.9)

- [x] All three required sources enter through their adapters, plus the fire-alert stub and phone motion summaries
- [x] Events located with uncertainty oval, and fallback works with 2 stations
- [x] Confidence breakdown visible on every event
- [x] Pranks, duplicates and single-station noise filtered
- [x] Public app shows status, events, organisation findings, map, news and rumour checks
- [x] Organisation portal enforces roles; no public sign-up exists
- [x] Report form works offline and syncs without duplicates
- [x] SMS and USSD work through the Africa's Talking webhooks (sending real texts needs the sandbox API key in Vercel)
- [x] Public pages pass the 360 px check; contrast and the 5-second test still need a person outside the team

## 9. 15-hour build plan

The plan has four checkpoints: data flowing end to end by hour 5, features frozen at hour 10, code frozen at hour 13 and demo ready at hour 15.

| Hours | Ndeme Eugene (lead engineer) | Nyongbella Chris (developer) | Njong Kluvert (researcher and designer) |
| --- | --- | --- | --- |
| 0 to 1 | Supabase project, tables, row-level security | Next.js app created and deployed to Vercel | Screen sketches for public app and portal |
| 1 to 5 | Ingestion API and the four adapters | Public app: status, events, findings, news, rumour checks, report form | Simulator scenarios, sensor positions, quarters list, English and French text |
| **5** | **Checkpoint: simulator data reaches the database and appears on screen** |  |  |
| 5 to 8 | Fusion engine: grouping, location, fallback, confidence, status rules | Offline outbox, cached content, offline map | SMS and USSD flows and keyword parser on the Africa's Talking sandbox |
| 8 to 10 | Late evidence, re-scoring, filtering, accuracy panel | Portal: sign-in, analyst map, event page, responder view | Safety guidance, sample rumours, placeholder organisations and logos |
| **10** | **Checkpoint: feature freeze** |  |  |
| 10 to 13 | Alert proposal, approval, SMS delivery, audit log | Verdict and news publishing, trending rumours, super admin pages | Pitch deck and demo script |
| **13** | **Checkpoint: code freeze** |  |  |
| 13 to 15 | Run all five scenarios, fix bugs | 360 px, contrast and offline checks | Rehearse demo, tick the acceptance checklist |

If time runs short, cut in this order: the fire-alert stub, the relay box, the phone motion sensor, the USSD menu (keep SMS). Never cut the fusion engine, the filtering or the simulator, because they carry 30% of the score.

## 10. The system as built

This section is the team's own reference: what each part does, where it lives in the code, and what was tested. Live site: https://afko-rouge.vercel.app. Code: https://github.com/chris-2378/AFKO (branch `main`, deployed automatically by Vercel).

### 10.1 How one piece of evidence travels

1. **It arrives** through one of the entry points in 10.3, for example a phone report on `/api/reports`, an SMS on `/api/sms/inbound` or a station pick from the simulator on `/api/ingest`.
2. **An adapter turns it into one evidence record** (5.1) in `src/lib/ingest/adapters.ts`, `src/lib/report-evidence.ts` or `src/lib/sms/handle.ts`. The adapter checks the fields, sets the time window and attaches elevation from the SRTM grid (`src/lib/map/elevation.ts`). For reports it also sets the felt intensity; for phone shaking summaries it converts peak acceleration to intensity with Wald et al. (1999). Phone numbers and device IDs are only ever stored as salted hashes.
3. **Duplicates stop here.** The same ID twice gives `already_received`. A second report from the same device or number within 10 minutes is stored as a correction of the first (FR-FIL-02).
4. **Fusion runs** (`src/lib/fusion/run.ts`) over the time window around the new evidence, padded by 6 hours, so late evidence lands in its existing event. Runs are queued one at a time, so two arrivals never save at once.
5. **The pure engine** (`src/lib/fusion/engine.ts`, no database) groups, locates, scores and sets the status (10.4).
6. **The results are saved.** An event keeps its ID when most of its evidence is the same. If anything visible changed, the old state is copied to `event_versions` first and the version number goes up; the public sees "Updated". Re-running with no new information creates no new version. Evidence gets its `event_id` and any quality flag (low, rejected, with a reason).
7. **An alert level is proposed** (5.6) and written to `alerts` with status `proposed`, and an audit entry is added. Nothing reaches the public until an approver acts.
8. **Pages refresh.** A database trigger writes a row to `public_map_updates`. The public cases page, the analyst map and the responder view listen through Supabase Realtime and refresh within a couple of seconds; they also check every 20 seconds as a fallback, or every 2 minutes on a low battery.

### 10.2 The fusion engine in detail

| Step | What it does | Settings used |
| --- | --- | --- |
| Station triggers | P picks within 20 s of the first pick form one trigger, with one pick per station | pick window 20 s |
| Location (3+ stations) | Tests grid points every 500 m over the zone and keeps the point whose predicted P arrivals (6 km/s, 5 km depth) fit best. The oval covers points that fit almost as well. Fit error (RMS) is shown | wave speed, grid spacing, depth |
| Fallback (fewer than 3 stations) | Weighted centre of the strongest seismoscope readings and reports, with a larger circle labelled "Lower precision" | |
| Attaching other evidence | Reports, seismoscope readings and phone summaries join the trigger whose time they overlap and whose centre is within the zone radius; each source has its own late window (1 h stations, 24 h reports, 72 h seismoscopes) | zone radius 15 km, late windows |
| Felt-only groups | Evidence with no station trigger is grouped by overlapping time and distance | zone radius |
| Magnitude | Indicative local magnitude from station amplitudes (median), labelled "indicative" | |
| Felt intensity check | Expected intensity at each report's distance; reports far from it are flagged and do not count as consistent | |
| Area cap | At most 10 reports counted per quarter per 10 minutes | area cap |
| Trust | Reporters with confirmed history 1.3, linked to held pranks 0.3, otherwise as stored (anonymous 1.0, phone sensor 0.4–0.9 by sensor confidence) | |
| Confidence | C = 0.5 S + 0.2 K + 0.3 P exactly as in 5.3; the event page shows each part with its working | bands 0.75 / 0.45 |
| Status | The six rules in 5.5. A burst whose intensity does not fall with distance is "Suspected prank: held"; one station alone is "Noise" | |
| Elevation bands | Consistent reports grouped as below 500 m, 500–1,000 m, 1,000–2,000 m, above 2,000 m, with average and highest intensity | SRTM grid |
| 7-day baseline | Counts real events in the 24 hours before each event against the daily average of the 7 days before that; "clearly above" means at least 3 events and at least 3 times the usual rate. A confirmed event during such activity is proposed as Yellow even if its intensity alone would be Green | |
| Offline sensors | Stations with no data in the 30 minutes before the event, or marked offline or in maintenance, are listed on the event with the time they went silent; they do not count as working, which is why S stays honest | |

All settings in the right-hand column are edited by the super admin on the Organisations page (FR-SA-05) and stored in the `settings` table.

### 10.3 Entry points (APIs)

| Route | Who calls it | Notes |
| --- | --- | --- |
| `POST /api/reports` | Public report form (outbox) | No login. Answers only `received` or `already_received` (NFR-SEC-02). 20 per connection per 10 minutes |
| `POST /api/reports/media` | Outbox, after the text is sent | Photo (200 KB or less, up to 2) or voice note (60 s or less). Checked against the report's device hash. Stored in the private `report-media` bucket; organisations see them through 15-minute links |
| `POST /api/shakes` | Shaking sensor on the report page | Phone motion summary. One per device per 10 minutes |
| `POST /api/rumours` | Public "check a rumour" form | Rate-limited |
| `POST, DELETE /api/push` | *Alerts on this phone* card (cases and report pages) | Saves or removes a browser's Web Push subscription for one quarter (no account, no phone number). Approved alerts are pushed to the subscribed quarters; Danger goes to every quarter, with high urgency, and stays on screen. Needs the VAPID keys |
| `POST /api/ingest` | Partners, gateways, the simulator | Needs `INGEST_API_KEY`. Sources: sensors, station, seismoscope (JSON or CSV), report, phone\_shake, fire, truth (simulator answer key). Up to 2,000 items per call |
| `POST /api/sms/inbound`, `/api/sms/delivery`, `/api/ussd` | Africa's Talking | The URL carries `SMS_WEBHOOK_TOKEN` |
| `GET, POST /lite` | Basic browsers | Light mode: one HTML page with no JavaScript, about 5 KB. The form posts back to the same address |
| `GET /api/cron/maintenance` | Vercel cron, daily at 02:30 | Deletes phone and device hashes older than 90 days (NFR-SEC-05). Needs `CRON_SECRET`; the same clean-up also runs once a day after a report arrives |
| `/auth/callback` | Supabase emails and Google sign-in | Members only; unknown Google accounts are refused |

### 10.4 Public pages

| Page | What is on it |
| --- | --- |
| `/` | Hero with the current status, "Heard something? Check it here", how AFKO works, partners, contact |
| `/report` | The report form: type, three shaking questions, sounds, signs, when, where (GPS, pin or quarter), note, photo or voice note. Each report shows Saved on phone, Waiting to send, Sent, Could not send or Already received. The outbox can be exported as a relay file. Below the form is the optional shaking sensor; beside it, safety guidance and emergency numbers, marked "Pending official approval" |
| `/cases` | Status panel, recent events with confidence, and the cases map grouped by quarter, with time and type filters and offline map download |
| `/news` | Organisation findings cards (each organisation's chosen charts and recent verdicts), verdicts on each event side by side with the official level, the news feed with an organisation filter, and searchable rumour checks |
| `/lite` | Status, recent events, rumour checks and a plain report form, in English or French. Phones on 2G or with data saver are offered it automatically |
| `/privacy`, `/terms` | Privacy policy and terms, in English and French |

Every public page has the English/French switch in the header and an offline banner that shows when the information was last updated.

### 10.5 Portal pages and who can open them

| Page | Roles | What it does |
| --- | --- | --- |
| `/portal` | Every member | Overview of what this member can do |
| `/portal/map` | Analyst, approver, responder, org admin (organisation allowed to view combined data) | Analyst map: stations, seismoscopes, offline sensors greyed, coverage gaps, event ovals, report heatmap, elevation bands, drone task area, accuracy panel. Refreshes live |
| `/portal/events/[id]` | Same as the map | Event page: confidence by source with the working, 7-day baseline, seismoscope readings, intensity by elevation, arrival times and fit, evidence timeline with photos and voice notes, version history, offline sensors |
| `/portal/alerts` | Approver decides; analysts can read | Open proposals with Approve and send or Hold (reason required); approved alerts with End |
| `/portal/responder` | Responder | Large status card (where, how bad, how sure, what to do, last updated), affected neighbourhoods. Refreshes live |
| `/portal/findings` | Analyst, communications officer | Publish or change the organisation's verdict on each recent event |
| `/portal/news` | Communications officer | Publish news, answer trending rumours (grouped public submissions and SMS keyword spikes), dismiss them |
| `/portal/sms` | Approver, org admin (alert-approving organisation) | SMS log (masked numbers), subscribers, relays, delivery results, test phone and USSD tester |
| `/portal/relay` | Analyst, org admin | Import a relay file; its hash is checked before import |
| `/portal/sensors` | Org admin registers; custodians enter readings | Stations and seismoscopes, custodians, manual readings and CSV upload |
| `/portal/members` | Org admin | Invite, change roles and remove members of their own organisation; choose the organisation's public charts and logo |
| `/portal/admin` | Super admin | Organisations and their permissions, suspend, system settings, audit log |

Sign-in is by email and password or Google, for existing members only. There is no sign-up page. The AFKO super admin runs the system but cannot approve alerts or publish verdicts or news for another organisation.

### 10.6 Offline, low bandwidth and low battery

- **Outbox:** each report is saved in IndexedDB with its own ID and UTC time before anything is sent, and retried every 30 seconds and whenever the connection returns, from any AFKO page (not only the report page). Photos and voice notes follow the text and are retried separately.
- **Cached pages:** the service worker keeps the last copy of the public pages; the offline map of Fako can be saved from the cases page.
- **Relay box:** any phone can export its unsent reports as a file that carries a SHA-256 hash and the device ID (NFR-SEC-08); an organisation imports it at `/portal/relay`, and reports already received are skipped.
- **Light mode:** `/lite`, about 5 KB, no JavaScript, works on any browser.
- **Low battery (below 20%, not charging):** the outbox retries every 2 minutes instead of 30 seconds, the shaking sensor switches off, and live pages fall back to refreshing every 2 minutes.
- **Last alert offline:** a phone with alerts turned on keeps the last alert it received; it stays in the notification tray and on the *Alerts on this phone* card with no connection.
- **SMS and USSD** need no data at all (4.9).

### 10.7 Security and privacy as built

- Row-level security is on for every table; public pages read through server code that returns totals and neighbourhood-level zones only.
- Phone numbers are stored as salted hashes and masked text (for example +237 6••••••83), plus an encrypted copy used only to send alerts. Device IDs are hashed. Hashes older than 90 days are deleted daily.
- Report photos and voice notes are in a private bucket, shown to organisations through links that expire after 15 minutes.
- Secrets live only in `.env.local` and in Vercel's environment variables, never in the repository.
- Members cannot change their own roles (database rule); every sign-in, decision, post and setting change goes to the audit log.

### 10.8 Scripts

| Command | What it does |
| --- | --- |
| `npm run sim -- history` | A week of small background events (for the 7-day baseline and charts) |
| `npm run sim -- 1 2 3` (also 4, 6) | The scripted scenarios of section 8; each checks its pass condition and stops on failure. Add `--url https://afko-rouge.vercel.app` to run against the live site |
| `npm run sim -- reset` | Shows which simulated rows would be removed; add `--yes` to remove them. Real data is never touched |
| `npm run seed:accounts` | Demo organisations and member accounts (passwords go to the local `demo-accounts.local.md`, never to git) |
| `npm run seed:sms` | Demo SMS subscribers, relays and rumours |
| `npm run seed:content` | Demo news, rumour checks, verdicts and chosen charts; `--reset` removes them |
| `node scripts/acceptance.mjs --url …` | 17 API checks from the hackathon checklist |
| `node scripts/bench-fusion.mjs 1000` | Times the fusion engine on 1,000 records |
| `npm run db:migrate` | Applies the SQL files in `supabase/migrations` |

### 10.9 Test results (Dec 8, 2026)

**Scenarios** (run with the simulator against the live site, https://afko-rouge.vercel.app):

| # | Result |
| --- | --- |
| 1 | Pass. 4 picks, 50 reports, 3 seismoscope readings and 5 phone summaries, all fused into one event: Confirmed felt event, confidence 0.93 (High), location error 0.65 km (0.19 km on an earlier local run; the simulator adds random timing noise) |
| 2 | Pass. 15 SMS reports from Down Beach: "Suspected prank: held", hidden, no alert proposed |
| 3 | Pass. One station alone: Noise, hidden, no proposal |
| 4 | Pass. The relay file skipped the report already sent; the late seismoscope reading re-scored the same event from 0.55 to 0.88 and it shows "Updated" |
| 5 | Pass, through the real portal in a browser. The approver approved Yellow; the public cases page showed "Watch" 3.3 s after the click. The alert went out by SMS through the Africa's Talking sandbox to the 4 subscriber numbers in the affected quarters (10 subscriptions) and the 4 community relays. UB published a verdict, and a False rumour check appeared on the public news page 4.8 s after the publish click |
| 6 | Pass. Two stations: located, "Lower precision", all three sources in one event |
| History | 10 background events over 7 days; the busy last 24 hours is flagged above the baseline |

**Checklist API checks** (`scripts/acceptance.mjs`), 17 of 17 passed on the live site and on the local build:

- Station picks with a missing field or an unknown station are rejected with a clear message, and ingest without the key is refused.
- The CSV seismoscope summary is stored with clock source, battery and data quality.
- The fire stub is accepted but never fused as shaking.
- A report becomes one record with every field in 5.1, including elevation.
- The public API returns no data.
- The same ID twice gives one record, and a second report within 10 minutes corrects the first.
- The report endpoint is rate-limited.
- SMS "AFKO SHAKING BUEA STRONG RUMBLE" becomes a report (Buea Town, intensity 5.5, rumbling), and the USSD menu works.
- Numbers are stored hashed and masked only.
- Phone summaries are limited to one per device per 10 minutes.
- Reports 25 km away stay out of the event.
- 15 trusted reports from 3 quarters with no instruments give "Unverified felt report: readings requested" and no alert.
- The light page is 4.7 KB with no scripts, and its form submits a report.

**Performance:** the engine scores 1,000 records in 42–96 ms (NFR-PER-03). On the live site a full fusion run, including database reads and writes, takes 1.4–2.0 s, so new station evidence reaches the map well within 10 s (NFR-PER-01). From a laptop running the server locally in Cameroon it took 5–7 s, because each database round trip took 250–900 ms there.

**Unit tests:** `node --test scripts/acceptance.test.mjs`, 8 of 8 passed.

**Screens:** every public page and every portal page for each role was checked at 360 px and 1280 px, with no horizontal overflow and no browser errors.

### 10.10 Known limits and set-up still needed

- **Real SMS sending** works on the live site through the Africa's Talking sandbox (`AT_API_KEY` is set in Vercel). A local copy without the key records deliveries as "Not sent", and nothing else breaks. Moving to real phones needs a production Africa's Talking account and sender ID.
- **Phone notifications** need `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in Vercel. Without them the *Alerts on this phone* card says notifications are not available and points to SMS. On iPhone the site must first be added to the home screen.
- **Drone task card:** issued with a proposed or approved Watch/Danger alert, or for a confirmed event. A suggestion card for licensed partners only (FR-ALR-06); flights stay future work (FR-ALR-07).
- **`CRON_SECRET`** in Vercel enables the daily clean-up route; without it the clean-up still runs once a day when a report arrives.
- **Contact email and phone** on the site are placeholders (`src/lib/constants.ts`).
- **Demo data:** the organisations and their verdicts are demo accounts and placeholders, marked "(demo account)"; no real partner agreement exists. Station positions come from the demo scenario.
- **Analyst map elevation bands:** the outlines on the analyst map are approximate shapes around the summit. The numbers (each record's elevation and intensity by band) come from the real SRTM grid.
- **The shaking sensor** works only while the report page is open; background recording needs the native app (FR-ING-10, future).
- **Still to check by people:** contrast (WCAG AA), the 5-second test with someone outside the team, and home-page load time on throttled 3G in browser developer tools.
