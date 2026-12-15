# Milestone 3 submission draft: The Salt Bill

Due: Tuesday 15 December 2026, 23:59 UAE time. Pass or fail.
Fill every [BRACKET] with real information before submitting. Do not submit placeholders or invented testers.

## 1. GitHub repository
https://github.com/leah6767/salt-bill

## 2. What works and who tested it

**What the working core does today**

The Salt Bill turns a farm's pump readings into a daily bill for the salt it pours onto its own date palms. For each pump run it takes the litres (or the minutes multiplied by the pump's flow) and the water's salinity (EC), and calculates kilograms of salt: litres × EC × 0.64 ÷ 1000. It then works out what the palms actually needed, including the extra water that flushes salt below the roots, using the FAO Irrigation and Drainage Paper 29 leaching formula and the date palm's salt tolerance. From that it writes tomorrow's plan: the freshest well first, the right number of minutes per pump, after sunset only, and no afternoon cycle. The owner gets a WhatsApp-style bill (English or Arabic) showing kg of salt, % more water than needed and avoidable salt. The worker gets a voice-note instruction in Urdu, Hindi, Bengali, Malayalam, Arabic or English. A weekly score compares the bill week with the baseline week. The app accepts a real probe log as CSV and exports the daily log. 24 automated tests cover the maths, the plan, the messages and the CSV handling. An ESP32 probe sketch that writes the same CSV is drafted.

**What is simulated:** the probe readings. Until a probe is on a real well, the app replays 14 days for a 300-palm farm with two wells (EC 6.5 and 9.5 dS/m): one baseline week at about 2.2 times the need, then one bill week where the worker follows the instruction on about 70% of days. Palm water use (120 L/day), pump flows and the evening start time are placeholders to be measured per farm. The non-English messages are draft translations to be checked by native speakers. WhatsApp sending and the probe hardware are not live yet.

**Who tested it** (replace with your real log from TESTING.md)

| # | Role | How | Result |
|---|---|---|---|
| 1 | [ROLE] | [in person / video call / live link] | [what they did and said] |
| 2 | [ROLE] | [in person / video call / live link] | [what they did and said] |

**What we learned** (write from the real results)
- [LEARNING 1, e.g. whether "kg of salt" landed, or confused them]
- [LEARNING 2, e.g. what a native speaker said about the voice note]
- [WHAT WE CHANGED OR WILL CHANGE]

## 3. Link that shows it working
https://leah6767.github.io/salt-bill/

## Pre-submit checklist
- [ ] Repo is public and contains the new code (salt.js, app.js, index.html, test.js, firmware/)
- [ ] At least 2 testers outside the team, each recorded by role
- [ ] The simulation, placeholders and draft translations are stated plainly
- [ ] The link opens in a private window and shows the new version (not the old calculator)
- [ ] Submitted on the Track 1 form, with this repo
