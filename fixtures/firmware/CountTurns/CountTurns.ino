// CB-Q24: A to D2, B to D3, common to GND. The two pull-ups hold
// the released contacts HIGH. Viewed from above, A closes first for CW.
const byte lamp = 8;
const unsigned long quietUs = 1000;
byte rawPhase, stablePhase;
unsigned long changedAt;
int quarters;
long clicks;

byte phase() {
  // Sample both contacts at once. Index = B:A, since PD2 is the low bit.
  // A:B levels in clockwise order: 11 -> 01 -> 00 -> 10 -> 11.
  const byte order[] = {2, 3, 1, 0};
  return order[(PIND >> 2) & 3];
}

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(3, INPUT_PULLUP);
  pinMode(lamp, OUTPUT);
  rawPhase = stablePhase = phase();
  Serial.begin(115200);
  Serial.println("READY 0");
}

void loop() {
  byte next = phase();
  if (next != rawPhase) {
    rawPhase = next;
    changedAt = micros();
  }
  if (rawPhase == stablePhase || micros() - changedAt < quietUs) return;

  byte delta = (rawPhase + 4 - stablePhase) & 3;
  stablePhase = rawPhase;
  if (delta == 2) {
    // Both bits changed: we cannot tell which one moved first.
    quarters = 0;
    Serial.println("SKIP");
    return;
  }
  quarters += delta == 1 ? 1 : -1;
  if (quarters == 4 || quarters == -4) {
    clicks += quarters / 4;
    digitalWrite(lamp, (clicks & 1) ? HIGH : LOW);
    Serial.print(quarters > 0 ? "CW " : "CCW ");
    Serial.println(clicks);
    quarters = 0;
  }
}
