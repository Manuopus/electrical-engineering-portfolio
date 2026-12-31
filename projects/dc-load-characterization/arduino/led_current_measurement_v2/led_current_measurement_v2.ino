// Project 03 – LED current measurement, version 2
// STATUS: tested on the real circuit in setups A and C on 31 December 2026.
// Known gap: a line with a large spread (loose contact) can still say "ok".
// The original program stays unchanged in ../led_current_measurement/
//
// Wiring (same as the original):
//   5V -> R_KNOWN -> node X (A0) -> LED -> GND
//   A1 -> 3V3 pin (reference voltage)

const char  SETUP   = 'A';      // setup being measured: 'A' or 'C'
const float R_KNOWN = 10000.0;  // nominal ohms: 10000 (A) or 20000 (C)
const float V_3V3   = 3.3;      // assumed voltage of the 3V3 pin, not measured
const int   SAMPLES = 20;       // readings averaged per printed line

// Reads a pin twice and keeps the second value, so that nothing is left over
// from the pin that was read before it.
int readSettled(int pin) {
  analogRead(pin);
  return analogRead(pin);
}

// Points out readings that cannot be right (faults seen in Project 02).
const char* checkReading(float vcc, float uLed, float uR) {
  if (vcc < 4.4 || vcc > 5.5) return "CHECK_A1";    // USB cannot deliver this: A1 wire loose?
  if (uR < 0.1)               return "NO_CURRENT";  // node X sits at Vcc: LED path open?
  if (uLed < 1.0)              return "CHECK_A0";    // too low for a lit LED: A0 loose or LED bypassed?
  return "ok";
}

void setup() {
  Serial.begin(9600);
  Serial.println("setup\tR[ohm]\tN_3V3\tN_LED\tspread\tVcc[V]\tU_LED[V]\tU_R[V]\tI[uA]\tcheck");
}

void loop() {
  long sum3v3 = 0;
  long sumLed = 0;
  int  minLed = 1023;
  int  maxLed = 0;

  // A1 and A0 take turns, so both averages cover the same moment.
  for (int i = 0; i < SAMPLES; i++) {
    sum3v3 += readSettled(A1);
    int led = readSettled(A0);
    sumLed += led;
    if (led < minLed) minLed = led;
    if (led > maxLed) maxLed = led;
    delay(2);
  }

  float raw3v3 = sum3v3 / (float)SAMPLES;
  float rawLed = sumLed / (float)SAMPLES;

  // Same formulas as the original; a reading of 0 no longer causes a division by zero.
  float vcc  = raw3v3 > 0 ? V_3V3 * 1023.0 / raw3v3 : 0;
  float uLed = rawLed * vcc / 1023.0;
  float uR   = vcc - uLed;
  float iUa  = uR / R_KNOWN * 1000000.0;  // microamperes, because the currents are small

  Serial.print(SETUP);           Serial.print("\t");
  Serial.print(R_KNOWN, 0);      Serial.print("\t");
  Serial.print(raw3v3, 2);       Serial.print("\t");
  Serial.print(rawLed, 2);       Serial.print("\t");
  Serial.print(maxLed - minLed); Serial.print("\t");
  Serial.print(vcc, 3);          Serial.print("\t");
  Serial.print(uLed, 3);         Serial.print("\t");
  Serial.print(uR, 3);           Serial.print("\t");
  Serial.print(iUa, 1);          Serial.print("\t");
  Serial.println(checkReading(vcc, uLed, uR));

  delay(1000);
}
