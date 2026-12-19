// The Salt Bill: well-outlet probe for ESP32 (Arduino IDE).
// STATUS: draft, not yet flashed to hardware or calibrated. Written for Milestone 3; tested on a real well next.
//
// Parts (estimate): ESP32 dev board, analog EC sensor kit with K=1 probe (e.g. DFRobot Gravity),
// DS18B20 waterproof temperature probe, Hall-effect flow sensor sized for the outlet pipe
// (or a current clamp on the pump cable to log runtime instead), waterproof box, 5 V supply.
//
// Every 5 minutes while the pump runs, it logs one line in the same CSV format the web app reads:
//   date,well,minutes,litres,ec,start
// and (optionally) posts it to a server that builds the evening bill.

#include <WiFi.h>
#include <HTTPClient.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <time.h>

// ---- settings for this farm ----
const char* WIFI_SSID = "FARM_WIFI";          // or a 4G router in the pump room
const char* WIFI_PASS = "CHANGE_ME";
const char* POST_URL  = "";                    // empty = only print to Serial
const char* WELL_ID   = "A";
const float PULSES_PER_LITRE = 0.45;           // from the flow sensor's datasheet, then checked with a bucket test
const float EC_CAL_K = 1.0;                    // calibration factor from the lab water test (ec_lab / ec_probe)

// ---- pins ----
const int PIN_EC   = 34;   // analog in
const int PIN_FLOW = 27;   // interrupt
const int PIN_TEMP = 4;    // DS18B20 data

OneWire oneWire(PIN_TEMP);
DallasTemperature tempSensor(&oneWire);
volatile unsigned long pulses = 0;
void IRAM_ATTR onPulse() { pulses++; }

unsigned long windowStart = 0;
const unsigned long WINDOW_MS = 5UL * 60UL * 1000UL;

float readECmS(float tempC) {
  // Average 30 readings; convert voltage to EC with the sensor kit's formula, then compensate to 25 C.
  long sum = 0;
  for (int i = 0; i < 30; i++) { sum += analogRead(PIN_EC); delay(10); }
  float mv = (sum / 30.0) * 3300.0 / 4095.0;
  float ecRaw = mv / 1000.0 * 10.0 * EC_CAL_K;     // placeholder linear fit: replace with the kit's two-point calibration
  return ecRaw / (1.0 + 0.0185 * (tempC - 25.0)); // standard temperature compensation
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_FLOW, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_FLOW), onPulse, RISING);
  tempSensor.begin();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  for (int i = 0; i < 20 && WiFi.status() != WL_CONNECTED; i++) delay(500);
  configTzTime("<+04>-4", "pool.ntp.org");        // UAE time
  windowStart = millis();
  Serial.println("date,well,minutes,litres,ec,start");
}

void loop() {
  if (millis() - windowStart < WINDOW_MS) { delay(200); return; }
  noInterrupts(); unsigned long p = pulses; pulses = 0; interrupts();
  float litres = p / PULSES_PER_LITRE;
  windowStart = millis();
  if (litres < 1) return;                           // pump off: nothing to log

  tempSensor.requestTemperatures();
  float ec = readECmS(tempSensor.getTempCByIndex(0));

  struct tm t; char date[11] = "1970-01-01", start[6] = "00:00";
  if (getLocalTime(&t)) { strftime(date, sizeof date, "%Y-%m-%d", &t); strftime(start, sizeof start, "%H:%M", &t); }
  String line = String(date) + "," + WELL_ID + ",," + String(litres, 0) + "," + String(ec, 2) + "," + start;
  Serial.println(line);

  if (strlen(POST_URL) && WiFi.status() == WL_CONNECTED) {
    HTTPClient http; http.begin(POST_URL); http.addHeader("Content-Type", "text/csv");
    http.POST(line); http.end();
  }
}
