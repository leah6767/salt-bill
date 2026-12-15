# The Salt Bill

Every farm gets a daily bill for the salt it pours on its own date palms.

**Tatweer Hackathon Edition 2 · Track 1: Environment · Status: Milestone 3 working core (prototype).**

## The problem

EAD reports that 79% of Abu Dhabi's groundwater is highly saline, 18% brackish and only 3% fresh. Every litre pumped from a salty well leaves its salt behind in the soil. Farmers see water, not salt, and many farms water far more than the palms use, so the damage stays invisible until the soil and the palms decline.

## How the whole project works

1. A low-cost probe on the well outlet (ESP32 + salinity (EC) sensor + flow sensor, or a pump-runtime logger) records how much water each pump delivers and how salty it is.
2. The system turns that into **kilograms of salt poured onto the farm today**, and compares it with what the palms actually needed.
3. At 8 pm the **owner** gets a WhatsApp "salt bill". The **worker at the pump** gets a short voice note in his own language (Urdu, Hindi, Bengali, Malayalam, Arabic or English) with one instruction for tomorrow.
4. Each week the owner sees a "salt saved" score against the baseline week.

The bill does not just say "use less water". Salty water needs some extra water to flush salt below the roots. The app calculates that flushing share and tells the farm to use the **right** amount, from the **freshest** well, in the **evening**.

## What works today

- **Salt model (`salt.js`):** salt (kg) = litres × EC (dS/m) × 0.64 ÷ 1000. Runs can be logged as litres (flow sensor) or minutes (runtime × pump flow). A probe EC reading overrides the well's default EC. The 0.64 factor is calibrated per well against one lab test.
- **What the palms need:** palm water use ÷ (1 − leaching fraction). The leaching fraction comes from FAO Irrigation and Drainage Paper 29: ECw / (5 ECe − ECw) for bubbler or basin irrigation, and ECw / (2 × max ECe) for drip, with date palm ECe 4.0 dS/m (100% yield), 6.8 (90%), 10.9 (75%) and max 32. Water too salty for the chosen yield is flagged rather than producing nonsense.
- **Tomorrow's plan:** meets the need from the freshest well first, caps each pump's minutes, spills over to the next well, rounds to 5 minutes, says "after sunset only", adds "skip the afternoon cycle" if today had an afternoon run, and says when the wells cannot supply the need.
- **Messages:** owner bill in English and Arabic; worker voice-note script in six languages, played with the phone's own speech voices when it has them.
- **Weekly score:** baseline week vs bill week, in kg per day, % saved and kg kept off the soil.
- **Data in and out:** a simulated 14-day probe log (adjustable habit and follow-through), paste a real probe log as CSV, download the daily log as CSV.
- **Tester feedback form** that saves on the device and copies the answers to send to the team.
- **24 automated tests** (`node test.js`).
- **Probe firmware draft** for ESP32 in `firmware/salt_probe.ino`. It writes the same CSV format the app reads.

## What is simulated or not built yet

- **The probe readings are simulated.** The demo replays 14 days for a 300-palm farm with two wells (EC 6.5 and 9.5 dS/m): 7 days of normal habits (about 2.2 times the need), then 7 days of bills where the worker follows the instruction on about 70% of days. These are assumptions, not results.
- **Placeholders, measured per farm:** palm water use (120 L/day default; it changes by season), pump flows and the evening start time.
- **Draft translations:** every non-English line must be checked by a native speaker.
- **Not built:** the probe on a real well (firmware drafted, not yet flashed or calibrated), WhatsApp sending, and a server that receives probe data.

## Run it

No build step and no dependencies.

```
python3 -m http.server 8000      # then visit http://localhost:8000
node test.js                     # 24 automated tests
python3 build_single.py          # writes dist/salt-bill.html (one self-contained file)
```

## Share a live link (GitHub Pages)

1. Push this folder to a GitHub repository.
2. Settings, then Pages, then deploy from the `main` branch, root folder.
3. Send testers the `https://<user>.github.io/<repo>/` link.

## Probe log CSV format

One row per pump run. `minutes` or `litres` is required; `ec` (dS/m) and `start` (HH:MM) are optional.

```
date,well,minutes,litres,ec,start
2026-12-01,A,700,,6.6,13:00
2026-12-04,A,,47000,6.5,18:45
```

## Files

| File | Purpose |
|---|---|
| `salt.js` | Salt model, flushing need, tomorrow's plan, messages, simulation, CSV |
| `app.js`, `index.html` | The web app |
| `test.js` | 24 automated tests |
| `build_single.py` | Builds `dist/salt-bill.html` |
| `firmware/salt_probe.ino` | ESP32 probe sketch (draft) |
| `TESTING.md` | Tester script and results log |
| `SUBMISSION_DRAFT.md` | Draft Milestone 3 text, with blanks for real tester results |

## Sources

- Environment Agency Abu Dhabi, groundwater feature (February 2021).
- FAO Irrigation and Drainage Paper 29 Rev. 1, *Water quality for agriculture* (Ayers and Westcot, 1985): leaching requirement and crop salt tolerance.
- FAO, *Date palm cultivation* (Zaid and Klein): date palm salt tolerance.
