# The Salt Bill

Every farm gets a daily bill for the salt it pours on its own date palms.

**Tatweer Hackathon Edition 2 · Track 1: Environment · Status: final submission (working prototype).**

> **Judges:** start with [`JUDGES.md`](JUDGES.md): how to try it, a data-flow diagram, technical notes, what is new, and what is real versus simulated.

## Try it

- **Live app:** https://leah6767.github.io/salt-bill/
- Press **Open the demo farm**, or sign in with `demo@saltbill.farm` / `demo1234`. You can also create your own account and farm.
- Suggested path: read the latest bill, go to **Today** and change a pump's minutes, press **Calculate tonight's bill**, then open **Stats**, **History**, and the green WhatsApp button.
- **Demo video:** a real tester (Glory Maina, BSc Agriculture, Agronomy) using the app, with her feedback at the end: https://drive.google.com/file/d/19M98q7S117dziXFMwlN4Tss4UVTzkf3n/view?usp=sharing

## The problem

EAD reports that 79% of Abu Dhabi's groundwater is highly saline, 18% brackish and only 3% fresh. Every litre pumped from a salty well leaves its salt behind in the soil. Farmers see water, not salt, and many farms water far more than the palms use, so the damage stays invisible until the soil and the palms decline.

## Who it is for

- **Date farm owners in Al Dhafra** (Liwa and the western region) who irrigate from salty wells and pay for the damage later, in poorer soil and lower yields.
- **The worker at the pump**, usually from South Asia, who needs one clear instruction in his own language, on the app he already uses (WhatsApp).

## How the whole project works

1. A low-cost probe on the well outlet (ESP32 + salinity (EC) sensor + flow sensor, or a pump-runtime logger) records how much water each pump delivers and how salty it is.
2. The system turns that into **kilograms of salt poured onto the farm today**, and compares it with what the palms actually needed.
3. At 8 pm the **owner** gets a WhatsApp "salt bill". The **worker at the pump** gets a short voice note in his own language (Urdu, Hindi, Bengali, Malayalam, Arabic or English) with one instruction for tomorrow.
4. Each week the owner sees a "salt saved" score against the baseline week.

The bill does not just say "use less water". Salty water needs some extra water to flush salt below the roots. The app calculates that flushing share and tells the farm to use the **right** amount, from the **freshest** well, in the **evening**.

## What works today

The Salt Bill is now a working web app:

- **Sign in / create account.** Accounts and farm data are saved in the browser (no server yet). "Open the demo farm" signs in to a farm with two weeks of history.
- **First-time setup in 3 steps:** the farm (name, area, palms, irrigation, palm water use, yield target), the wells (salinity and pump flow, up to 4), and who gets the messages (owner and workers, phone number and language). New farms start with two weeks of sample history, marked "Sample".
- **Today:** enter each pump run as minutes or litres, start time and the day's EC. The bill builds live as you type; "Calculate tonight's bill" saves the day.
- **Bill:** kg of salt, water pumped vs needed (with flushing water), % over, avoidable salt, a pile of 50 kg sacks, and tomorrow's instruction.
- **WhatsApp:** a floating WhatsApp button on every screen opens tonight's messages for every recipient: the owner's bill (English or Arabic) and each worker's instruction in his language. "Send on WhatsApp" opens WhatsApp with the message written, one recipient at a time, and the app ticks off who has been sent.
- **Stats:** salt per day before and with bills, % saved, kg kept off the soil each week, a chart (tap a bar to open that bill), overwatering before and after, best day.
- **History:** every day logged, with Bill, Edit and Remove, CSV download, and probe-log CSV import.
- **Settings:** farm, wells, recipients and account.
- **Salt model (`salt.js`):** salt (kg) = litres x EC (dS/m) x 0.64 / 1000; need = palm use / (1 - leaching fraction) from FAO Irrigation and Drainage Paper 29 and date palm salt tolerance; tomorrow's plan uses the freshest well first, after sunset, no afternoon cycle. 24 automated tests (`node test.js`).
- **Probe firmware draft** for ESP32 in `firmware/salt_probe.ino`, writing the same CSV the app imports.

## Changes since Milestone 3

- Rebuilt the single-page calculator into a full app: sign-up and sign-in, 3-step farm setup, daily entry by minutes **or** litres with a live preview, tonight's bill, results, history (edit, remove, CSV export, probe import) and settings.
- WhatsApp is now built in: one message per recipient (owner's bill, each worker's instruction in his language), opened in WhatsApp with one tap and ticked off when sent.
- Tested again with a real user, recorded on video (see `TESTING.md`).

## Farm survey (14 responses)

We surveyed 14 date palm farm owners, managers, workers and irrigation technicians about irrigation and salinity. **13 of 14** rated The Salt Bill useful (4 or 5 out of 5), **11 of 14** would test it on their farm, and **10 of 14** have had soil salinity problems while only 4 check their water's salinity regularly.

- **Results and charts:** https://leah6767.github.io/salt-bill/research/
- Questionnaire, raw answers and notes: [`research/`](research/)

## Tested with real users

- **Round 2 (19 December):** Glory Maina, BSc Agriculture (Agronomy), used the live app unaided, from sign-up to sending the worker's instruction on WhatsApp. Her words: *"Seeing the water turn into kilograms of salt really surprised me … I really highly recommend to use this, as it simplifies work."*
- **Round 1 (Milestone 3):** five student testers used the live link and found it easy to use and visually appealing.
- **What we learned:** turning water into kilograms of salt is the moment that lands; the flow from entry to bill to WhatsApp needed no explanation; sending through WhatsApp means the message reaches the worker in the app he already uses. Full notes in `TESTING.md`.

## Who runs it, what it costs, who benefits

- **Who runs it:** the farm owner or manager sets it up once (farm, wells, who gets messages). After that, the daily entry takes under a minute, or happens automatically once a probe is on the well.
- **What it costs:** the app runs in any browser and is hosted free on GitHub Pages. Messages go through the farm's own WhatsApp, so there is no messaging fee. The probe uses off-the-shelf parts (ESP32 board, EC sensor, flow sensor); its cost per well is still to be confirmed in a field trial.
- **Who benefits:** the owner (less salt in the soil, less pumping, healthier palms), the worker (one clear instruction in his language), and the region's groundwater (less pumped water wasted).

## What is simulated or not built yet

- **Accounts are stored in the browser**, not on a server. Messages open in WhatsApp for the user to press send; sending automatically at 8 pm needs the WhatsApp Business API.
- **The sample history is simulated.** The demo replays 14 days for a 300-palm farm with two wells (EC 6.5 and 9.5 dS/m): 7 days of normal habits (about 2.2 times the need), then 7 days of bills where the worker follows the instruction on about 70% of days. These are assumptions, not results.
- **Placeholders, measured per farm:** palm water use (120 L/day default; it changes by season), pump flows and the evening start time.
- **Draft translations:** every non-English line must be checked by a native speaker.
- **Not built:** the probe on a real well (firmware drafted, not yet flashed or calibrated), automatic WhatsApp sending, and a server that receives probe data.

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
| `TESTING.md` | Real user tests and what we learned |

## Sources

- Environment Agency Abu Dhabi, groundwater feature (February 2021).
- FAO Irrigation and Drainage Paper 29 Rev. 1, *Water quality for agriculture* (Ayers and Westcot, 1985): leaching requirement and crop salt tolerance.
- FAO, *Date palm cultivation* (Zaid and Klein): date palm salt tolerance.
