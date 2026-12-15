// One resistor per LED. A0–A3 work as digital outputs here.
// Pins below are in segment order a, b, c, d, e, f, g, decimal point.
const byte segment[] = {3, 2, A2, A1, A0, 4, 5, A3};
const byte glyph[] = {
  0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07,
  0x7F, 0x6F, 0x77, 0x7C, 0x39, 0x5E, 0x79, 0x71
};
const byte dial = A4, commonSense = A5, pointSwitch = 6;

void setup() {
  pinMode(pointSwitch, INPUT_PULLUP);
  pinMode(commonSense, INPUT);
  for (byte pin : segment) {
    digitalWrite(pin, digitalRead(commonSense));
    pinMode(pin, OUTPUT);
  }
  Serial.begin(115200);
}

void loop() {
  // 1024 ADC codes / 16 digits = 64 codes per digit.
  byte digit = analogRead(dial) >> 6;
  bool point = !digitalRead(pointSwitch);
  bool anode = digitalRead(commonSense);
  byte mask = glyph[digit] | (point ? 0x80 : 0);
  static int previous = -1;
  int state = mask | (anode ? 0x100 : 0);
  if (state != previous) {
    previous = state;
    for (byte i = 0; i < 8; ++i)
      digitalWrite(segment[i], bitRead(mask, i) ^ anode);
    // Report intent, not the physical result. An open LED still looks
    // like a good write to this program.
    Serial.print(anode ? "CA " : "CC ");
    Serial.print(digit, HEX);
    if (point) Serial.print('.');
    Serial.print(" mask ");
    if (mask < 16) Serial.print('0');
    Serial.println(mask, HEX);
  }
  delay(20);
}
