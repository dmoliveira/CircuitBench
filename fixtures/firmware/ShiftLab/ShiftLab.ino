// Software SPI. The clock, two data wires and chip select are ordinary GPIO.
// DS1.1 = phase, DS1.2 = polarity, S1 = least significant bit first.
const byte selectPin = 10, dataOut = 11, dataIn = 12, clockPin = 13;
const byte phasePin = 2, polarityPin = 3, orderPin = 4;

void setup() {
  digitalWrite(selectPin, HIGH);
  pinMode(selectPin, OUTPUT);
  pinMode(clockPin, OUTPUT);
  pinMode(dataOut, OUTPUT);
  pinMode(dataIn, INPUT_PULLUP);
  pinMode(phasePin, INPUT_PULLUP);
  pinMode(polarityPin, INPUT_PULLUP);
  pinMode(orderPin, INPUT_PULLUP);
  Serial.begin(115200);
}

byte exchange(byte outgoing, bool idle, bool late, bool lsb) {
  byte incoming = 0;
  for (byte i = 0; i < 8; ++i) {
    byte mask = 1 << (lsb ? i : 7 - i);
    // Phase 0 sets up before the leading edge, phase 1 just after it.
    if (late) digitalWrite(clockPin, !idle);
    digitalWrite(dataOut, (outgoing & mask) != 0);
    delayMicroseconds(4);
    digitalWrite(clockPin, late ? idle : !idle);
    if (digitalRead(dataIn)) incoming |= mask;
    delayMicroseconds(4);
    if (!late) digitalWrite(clockPin, idle);
  }
  return incoming;
}

void loop() {
  bool late = !digitalRead(phasePin);
  bool idle = !digitalRead(polarityPin);
  bool lsb = !digitalRead(orderPin);
  digitalWrite(clockPin, idle);
  digitalWrite(selectPin, LOW);
  byte first = exchange(0xA6, idle, late, lsb);
  byte second = exchange(0x3D, idle, late, lsb);
  byte third = exchange(0x00, idle, late, lsb);
  digitalWrite(selectPin, HIGH);

  Serial.print("Mode ");
  Serial.print(2 * idle + late);
  Serial.print(lsb ? " LSB RX " : " MSB RX ");
  Serial.print(first, HEX);
  Serial.print(' ');
  Serial.print(second, HEX);
  Serial.print(' ');
  Serial.println(third, HEX);
  delay(25);
}
