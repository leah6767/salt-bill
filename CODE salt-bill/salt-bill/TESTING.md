# Testing The Salt Bill

## Round 2: recorded user test (19 December 2026)

**Tester:** Glory Maina, BSc Agriculture with a specialisation in Agronomy (outside the team).
**How:** in person, on her own laptop, from the live link. She was not shown the app first.

**What she did, unaided:**
1. Created an account, then signed in to the demo farm (demo@saltbill.farm / demo1234).
2. Read the latest salt bill.
3. On Today, entered the pump minutes for both wells (420 and 180), watched the live preview turn water into kilograms of salt, and tried the minutes/litres switch.
4. Calculated tonight's bill: 374 kg of salt, 54% more water than needed, 131 kg avoidable (shown as yellow sacks).
5. Opened Results (salt cut by 32%), History and Settings.
6. Opened tonight's messages and sent the worker's instruction on WhatsApp. It arrived as a normal WhatsApp message in WhatsApp Web, and the app marked it as sent.

**Her feedback, word for word:**
> "Seeing the water turn into kilograms of salt really surprised me, because the whole process made the instructor to follow the whole procedure very well. And I really highly recommend to use this, as it simplifies work and equivalent data will be sent using the right form of communication."

**What we learned**
- Turning water into kilograms of salt is the moment that lands: it surprised an agronomy student.
- The flow from entry to bill to WhatsApp needed no explanation.
- Sending on WhatsApp opens WhatsApp itself, so the message reaches the worker in the app he already uses.

## Round 1: Milestone 3 (15 December 2026)

Five student testers outside the team used the app from the live link and gave written feedback (recorded in the Milestone 3 submission). They found it easy to use and visually appealing.

## What is still simulated

- The two weeks of history on the demo farm and the probe readings. An ESP32 probe sketch that writes the same CSV is in `firmware/`.
- Palm water use, pump flows and evening start times are placeholders to be measured per farm.
- The non-English worker messages are draft translations to be checked by native speakers.
