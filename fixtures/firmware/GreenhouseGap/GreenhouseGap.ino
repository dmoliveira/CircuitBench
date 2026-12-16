// Tiny greenhouse monitor: one digit for light and a point for heat.
// Each divider is 5 V -> sensor -> ADC -> 10 kΩ -> DIP contact -> GND.
const byte segment[] = {3, 2, A2, A1, A0, 4, 5, A3}; // a to g, dp
const byte glyph[] = {
  0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F
};
const byte scanPin = 8;
const unsigned long periodUs = 20000;

// Approximate band boundaries: 2, 5, 10, 20, 50, 100, 200, 500, 1000 lx.
// Several light levels can produce the same 10-bit code.
const int bands[] = {250, 390, 512, 633, 773, 853, 911, 961, 984};

void setup() {
  for (byte pin : segment) pinMode(pin, OUTPUT);
  pinMode(scanPin, OUTPUT);
  Serial.begin(115200);
}

bool nearRail(int code) {
  return code < 16 || code >= 1008;
}

void loop() {
  static unsigned long last = 0;
  unsigned long now = micros();
  if (now - last < periodUs) return;
  last = now;

  int light = analogRead(A4);
  delayMicroseconds(160); // Lab 29 timing control: the only change from Greenhouse.
  int heat = analogRead(A5);
  bool badLight = nearRail(light), badHeat = nearRail(heat);
  static bool hot = false, confirmed = false;
  byte mask;
  char label;
  if (badLight || badHeat) {
    confirmed = false;
    label = 'E'; // Error: a reading is near a rail.
    mask = 0x79;
  } else {
    // Hysteresis: between about 30 and 35 °C remember the last decision.
    if (heat >= 620) hot = true;
    if (heat <= 567) hot = false;
    if (!confirmed) {
      confirmed = true;
      label = 'C'; // Checking: require a second consecutive good pair.
      mask = 0x39;
    } else {
      byte level = 0;
      while (level < 9 && light >= bands[level]) ++level;
      label = '0' + level;
      mask = glyph[level] | (hot ? 0x80 : 0);
    }
  }

  static byte previous = 0;
  for (byte i = 0; i < 8; ++i)
    if (bitRead(mask ^ previous, i)) digitalWrite(segment[i], bitRead(mask, i));
  previous = mask;
  // Toggle after the last output write, even when no segments changed.
  static bool marker = false;
  marker = !marker;
  digitalWrite(scanPin, marker);

  Serial.print("A4=");
  Serial.print(light);
  Serial.print(" A5=");
  Serial.print(heat);
  Serial.print(' ');
  Serial.print(label);
  if (mask & 0x80) Serial.print('.');
  if (badLight) Serial.print(" A4");
  if (badHeat) Serial.print(" A5");
  Serial.println();
}
