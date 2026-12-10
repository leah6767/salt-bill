# The Salt Bill

**Tatweer Hackathon Edition 2 · Track 1: Environment**

Every farm gets a daily bill for the salt it pours on its own palms.

## The problem
EAD reports that 79% of Abu Dhabi's groundwater is highly saline, 18% brackish and only 3% fresh. Every litre pumped from a salty well leaves its salt in the soil, and many farms overwater heavily. Farmers see water, not salt, so the damage stays invisible until palms and soil decline.

Example (to be measured on a real farm): 300 palms × 300 L/day × ~5 g/L ≈ **450 kg of salt per day**, about nine 50 kg sacks.

## What we build
- **Probe on the well outlet:** ESP32 + EC (salinity) sensor + flow sensor or pump-runtime logger.
- **Model:** salt (kg/day) = volume (L) × EC (mS/cm) × 0.64 / 1000, calibrated against one lab water test.
- **Every evening:**
  - The owner gets a WhatsApp "salt bill": "Today: 412 kg of salt onto your palms. That's 37% more than needed."
  - The pump worker gets a 15-second voice note in his own language (Urdu, Bengali, Malayalam…) with one instruction for tomorrow.
  - Each week the owner sees a "salt saved" score.

## Why it works
It's a bill, not a dashboard, and it speaks to the person holding the valve. Feedback works best on the heaviest users, and over-irrigating farms are exactly that group. It complements EAD's groundwater atlas: EAD measures the aquifer, and we measure one farm's daily decisions.

## What's in this repo (Check-in 2)
`index.html` is a working salt-bill calculator. Enter palms, litres per palm, well EC and water need, and it shows kg of salt per day (as 50 kg sacks), the owner's WhatsApp bill and the worker's voice-note instruction.

## Parts list (estimate, per farm)
| Part | Approx. AED |
|---|---|
| ESP32 dev board | 35 |
| Analog EC sensor kit (K=1 probe) | 120 |
| Hall-effect flow sensor (or current clamp for pump runtime) | 45 |
| Waterproof enclosure, cables, power | 50 |
| **Total** | **~250** |

## Proof plan
- **By 15 Dec:** build the probe and the bill + voice-note pipeline, install it on one farm well and test with the owner and the worker.
- **By 19 Dec:** one week of baseline, then one week of bills. We measure litres/day, kg of salt/day and instruction follow-through, calibrated against one lab water test.
- **Demo day:** a real sack of salt on stage. "This is what one Liwa farm poured onto its palms yesterday. Here's today."

## Risks
- We need one farm willing to let us clip onto its well.
- The EC-to-salt conversion is approximate, so we calibrate it with a lab test.
