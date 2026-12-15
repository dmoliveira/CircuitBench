// Uno R3 · turn one encoder two ways: poll in loop(), interrupt on CHANGE.
// D2 = A, D3 = B, common = GND. D4 and D5 select foreground work time.
// Both counters use raw changes, deliberately without debouncing.
#include <util/atomic.h>

const byte workMs[] = {18, 1, 8, 12};  // DS1.1 closes D4, DS1.2 closes D5
const byte order[] = {2, 3, 1, 0};     // index B:A; CW visits 11, 01, 00, 10

struct Counter {
  byte phase;
  long steps;
  unsigned long skips;
};

Counter polled;
volatile Counter interrupted;

// Update either counter from ONE port read. Only mark a changed pair.
void observe(volatile Counter &count, byte pins, byte marker, byte lamp) {
  byte next = order[(pins >> 2) & 3];
  byte delta = (next + 4 - count.phase) & 3;
  if (!delta) return;
  PINB = marker;  // On this AVR, writing a 1 toggles just that output.
  count.phase = next;
  if (delta == 2) {
    ++count.skips;  // Both bits changed: do not guess the direction.
    return;
  }
  count.steps += delta == 1 ? 1 : -1;
  // Odd whole clicks from the start, in either direction.
  long position = count.steps;
  if (abs(position) & 4) PORTB |= lamp;
  else PORTB &= ~lamp;
}

void onEdge() {
  observe(interrupted, PIND, _BV(PB3), _BV(PB1));  // D11 marker, D9 LED
}

void setup() {
  for (byte pin = 2; pin <= 5; ++pin) pinMode(pin, INPUT_PULLUP);
  for (byte pin = 8; pin <= 12; ++pin) pinMode(pin, OUTPUT);
  polled.phase = interrupted.phase = order[(PIND >> 2) & 3];
  attachInterrupt(digitalPinToInterrupt(2), onEdge, CHANGE);
  attachInterrupt(digitalPinToInterrupt(3), onEdge, CHANGE);
  Serial.begin(115200);
  Serial.println("P 0 I 0");
}

void loop() {
  static long lastP, lastI;
  static unsigned long lastPX, lastIX;
  long steps;
  unsigned long skips;
  byte pins;
  // Keep the shared port update and multi-byte snapshot indivisible.
  ATOMIC_BLOCK(ATOMIC_RESTORESTATE) {
    pins = PIND;
    PINB = _BV(PB4);  // D12 toggles on EVERY poll, even when nothing moved.
    observe(polled, pins, _BV(PB2), _BV(PB0));  // D10 marker, D8 LED
    steps = interrupted.steps;
    skips = interrupted.skips;
  }
  // Report signed quarter-steps outside the interrupt handler.
  if (polled.steps != lastP || steps != lastI || polled.skips != lastPX || skips != lastIX) {
    Serial.print("P "); Serial.print(polled.steps);
    Serial.print(" I "); Serial.print(steps);
    if (polled.skips || skips) {
      Serial.print(" X "); Serial.print(polled.skips);
      Serial.print('/'); Serial.print(skips);
    }
    Serial.println();
    lastP = polled.steps;
    lastI = steps;
    lastPX = polled.skips;
    lastIX = skips;
  }
  byte switches = (~pins >> 4) & 3;
  delay(workMs[switches]);  // loop() waits; external interrupts can still run.
}
