// Project 02 – LED current measurement with an Arduino Nano
// Wiring: 5V -> R_KNOWN -> node X (A0) -> LED -> GND
//         A1 -> 3V3 pin (known reference voltage)

const float R_KNOWN = 10000.0;
const float V_3V3   = 3.3;
const int   SAMPLES = 20;

float averageRead(int pin) {
  long sum = 0;
  for (int i = 0; i < SAMPLES; i++) {
    sum += analogRead(pin);
    delay(2);
  }
  return sum / (float)SAMPLES;
}

void setup() {
  Serial.begin(9600);
  Serial.println("Vcc[V]\tU_LED[V]\tU_R[V]\tI[mA]");
}

void loop() {
  float raw3v3 = averageRead(A1);
  float rawLed = averageRead(A0);

  float vcc  = V_3V3 * 1023.0 / raw3v3;
  float uLed = rawLed * vcc / 1023.0;
  float uR   = vcc - uLed;
  float iMa  = uR / R_KNOWN * 1000.0;

  Serial.print(vcc, 3);  Serial.print("\t");
  Serial.print(uLed, 3); Serial.print("\t");
  Serial.print(uR, 3);   Serial.print("\t");
  Serial.println(iMa, 3);

  delay(1000);
}
