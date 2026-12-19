# The Salt Bill: for the judges

Everything you need in one place: what to open, how it works, how to run it, what is new, and what is real.

| | |
|---|---|
| **Live app** | https://leah6767.github.io/salt-bill/ (press **Open the demo farm**, or sign in with `demo@saltbill.farm` / `demo1234`) |
| **Demo video** (real tester, 2:45) | https://drive.google.com/file/d/19M98q7S117dziXFMwlN4Tss4UVTzkf3n/view |
| **Farm survey** (14 responses) | https://leah6767.github.io/salt-bill/research/ |
| **Tests** | `node test.js`: 24 automated tests |
| **Partnership** | None. We have not worked with an Al Dhafra entity, so we claim no bonus. |

## 1. Try it in 2 minutes

1. Open the live app and press **Open the demo farm**. You land on the latest **salt bill**: kilograms of salt poured onto the farm, how much was avoidable (yellow sacks), and tomorrow's instruction.
2. Go to **Today**. Change a pump's minutes (try `420` on pump 1). The live preview turns that water into kilograms of salt as you type. Switch **Minutes / Litres** to enter litres from a flow meter instead.
3. Press **Calculate tonight's bill**. The bill updates, and the plan for tomorrow puts the freshest well first, after sunset only.
4. Open **Stats** (salt saved since the bills started) and **History** (every day, edit or remove, CSV export, probe CSV import).
5. Press the green **WhatsApp** button. Each person gets their own message: the owner's bill in English or Arabic, and each worker's instruction in his language (Urdu, Malayalam…). **Send on WhatsApp** opens WhatsApp with the message filled in, and the app ticks it off as sent.
6. Optional: **Create an account** and set up your own farm (wells, salinity, pump flow, recipients) in 3 steps.

## 2. How it works

### Data flow

```mermaid
flowchart LR
  subgraph Inputs
    A[Pump minutes or litres<br/>per well, per day]
    B[Well salinity EC<br/>dS/m]
    C[Farm settings<br/>palms, method, target yield]
    P[(Probe CSV<br/>date,well,minutes,litres,ec,start)]
  end
  A --> D[assessDay<br/>salt.js]
  B --> D
  C --> D
  P -->|parseCSV| D
  D -->|kg of salt, litres needed,<br/>% over, avoidable kg| E[Tonight's bill]
  D --> F[planTomorrow<br/>freshest well first]
  F --> G[Worker instruction<br/>workerNote, 6 languages]
  E --> H[Owner message<br/>ownerBill, EN / AR]
  H --> W[WhatsApp link<br/>wa.me, one tap per person]
  G --> W
  D --> S[Stats and history<br/>weekScore, toCSV]
```

### The maths (in `salt.js`, one place)

1. **Water:** litres = litres measured, or minutes × the pump's flow (L/min).
2. **Salt:** salt (kg) = litres × EC × 0.64 ÷ 1000. The 0.64 is the standard FAO factor from conductivity to dissolved salt, and it can be calibrated per well.
3. **What the palms needed:** daily water per palm ÷ (1 − leaching fraction). The leaching fraction is the extra water needed to wash salt below the roots. It comes from FAO Irrigation and Drainage Paper 29 and the date palm's salt tolerance (ECe 4.0 / 6.8 / 10.9 / 17.9 dS/m for 100 / 90 / 75 / 50 % yield):
   - bubbler or flood: ECw ÷ (5·ECe − ECw)
   - drip: ECw ÷ (2·32)
4. **Avoidable salt:** salt in the water pumped above that need.
5. **Tomorrow's plan:** meet the need from the freshest wells first, in 5-minute steps, up to a maximum per well. The salinity of the blend changes the need, so the plan is recalculated until it settles. Watering is in the evening, with no afternoon cycle.

### How the data is stored

The app runs entirely in the browser; there is no server. Each account is saved in the browser's `localStorage` (falling back to memory if storage is blocked). The password is hashed with SHA-256 (`crypto.subtle`) before it is saved. This is a local demo login, not a secure account system.

```text
user
├── name, email, pass (SHA-256 hash, never the password itself)
├── farm      { name, location, palms, method, targetYield, cropNeedL, eveningStart,
│               wells: [{ id, label, name, ec, flowLpm }] }
├── recipients [{ id, name, role: owner|worker, lang, phone }]
├── days      [{ date, runs: [{ well, minutes | litres, ec?, start }], billed, sample }]
└── sent      { date: { recipientId: time } }
```

## 3. Technical notes

| File | What it does | Key functions |
|---|---|---|
| `salt.js` | The model engine, with no user interface. Runs in the browser (`window.Salt`) and in Node (`require('./salt.js')`). Every estimate or placeholder is named at the top. | `leachingFraction` (line 32), `needPerPalm` (41), `assessDay` (54), `planTomorrow` (81), `ownerBill` (111), `workerNote` (152), `weekScore` (164), `simulate` (175), `parseCSV` (197), `toCSV` (215) |
| `app.js` | The app: sign-up and sign-in, 3-step farm setup, Today / Bill / Stats / History / Settings, the WhatsApp drawer. Routing with `#hash`. | `assessAll`, `renderToday`, `paintPreview`, `renderBill`, `drawChart`, `renderHistory`, `openDrawer`, `waLink` (489) |
| `index.html` | Layout and styles. Font: Archivo (OFL), bundled in `fonts/`. Photos of Al Dhafra in `images/`. | |
| `test.js` | 24 automated tests: the salt formula, leaching, the plan (freshest well first, 5-minute steps, limits), messages in every language, CSV round trip, the weekly score. | |
| `firmware/salt_probe.ino` | ESP32 probe sketch (draft): EC sensor with temperature compensation and a flow sensor, logging the same CSV the app imports. | |
| `build_single.py` | Builds `dist/salt-bill.html`, the whole app in one file that works offline. | |
| `research/` | Farm survey: questionnaire, raw answers (`responses.csv`), results page. | |

**Run it yourself:**

```bash
git clone https://github.com/leah6767/salt-bill.git && cd salt-bill
node test.js                       # 24 tests, needs Node 16+
python3 -m http.server 8000        # then open http://localhost:8000
python3 build_single.py            # optional: rebuild dist/salt-bill.html
```

No install and no build step: it is plain HTML, CSS and JavaScript with no frameworks or dependencies.

## 4. What is new

- **A bill, not a dashboard.** Existing irrigation tools show water, moisture or sensor graphs. The Salt Bill turns a day's pumping into **one number people feel: kilograms of salt poured onto their own palms**, drawn as 50 kg sacks, with the avoidable part in yellow. See `assessDay` in `salt.js` and the sack pile in `renderBill` in `app.js`.
- **It speaks to the person at the valve.** The owner gets the bill; the worker gets one instruction in his own language (Urdu, Hindi, Bengali, Malayalam, Arabic or English) on the app he already uses, WhatsApp. One tap per person, no app to install for them. See `workerNote` in `salt.js` and `openDrawer` / `waLink` in `app.js`.
- **Salt-aware watering, not just less watering.** The plan includes the flushing water salty wells need (FAO 29 leaching) and puts the freshest well first, so it can cut salt without starving the palms. See `leachingFraction` and `planTomorrow`.
- **Works with what a farm already has.** Minutes from the pump timer are enough; litres from a meter or a probe CSV make it more exact.

## 5. What is real and what is not

| Part | Status |
|---|---|
| The app: sign-up, setup, daily entry, bill, plan, stats, history, CSV import and export, settings | **Live and working** at the link above |
| Salt, leaching and plan maths | **Real formulas** (FAO factor 0.64, FAO Paper 29 leaching, date palm salt tolerance) and **tested** (24 tests) |
| WhatsApp messages | **Real:** they open WhatsApp with the message filled in, and the user presses send. Automatic sending at 8 pm would need the WhatsApp Business API (not built). |
| Translations (Urdu, Hindi, Bengali, Malayalam, Arabic) | **Drafts,** to be checked by native speakers |
| Demo farm and its first two weeks of history | **Sample data,** marked "sample" in the app. Any day you enter is real. |
| Palm water use (120 L per palm per day), pump flows, the 6 pm start | **Placeholders,** editable in Settings, to confirm with a farm adviser |
| Probe on a real well | **Not built yet.** The firmware is drafted, not flashed or calibrated, so there are no hardware photos. |
| User testing | **Real:** Glory Maina (BSc Agriculture, Agronomy) used it unaided on video; 5 students tested it at Milestone 3 (`TESTING.md`) |
| Farm survey | **Real:** 14 anonymous responses from farm owners, managers, workers and technicians (`research/`) |

## 6. History of the work

The repository history shows the project growing from Check-in 2 (the plan and first page) through Milestone 3 (engine, tests, CSV, firmware draft) to the final app (accounts, daily entry, WhatsApp drawer, user test, farm survey). See the README section **Changes since Milestone 3**.
