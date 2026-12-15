// Software I2C: a low output sinks current; an input releases the line.
// R1 and R2 pull A4 (SDA) and A5 (SCL) up to 5 V. Never drive a high.
// DS1.1 chooses the controller's address. DS1.2 selects the ID register.
const byte addressPin = 2, registerPin = 3;
bool clockOK;

void line(byte pin, bool release) {
  pinMode(pin, release ? INPUT : OUTPUT);
  delayMicroseconds(4);
}

void clockHigh() {
  line(SCL, true);
  if (!digitalRead(SCL)) clockOK = false;
}

bool startBus() {
  line(SDA, true);
  clockHigh();
  if (!clockOK || !digitalRead(SDA)) return false;
  line(SDA, false);  // START: SDA falls while SCL is high
  line(SCL, false);
  return true;
}

void stopBus() {
  line(SDA, false);
  clockHigh();
  line(SDA, true);
}

bool bitTime(bool release) {
  line(SDA, release);
  clockHigh();
  bool value = digitalRead(SDA);
  line(SCL, false);
  return value;
}

bool writeByte(byte value) {
  for (byte mask = 0x80; mask; mask >>= 1) bitTime(value & mask);
  return !bitTime(true);  // the receiver may pull the ninth bit low
}

byte readByte() {
  byte value = 0;
  for (byte i = 0; i < 8; ++i) value = (value << 1) | bitTime(true);
  bitTime(true);  // controller NACK: the last byte is complete
  return value;
}

void setup() {
  digitalWrite(SCL, LOW);
  digitalWrite(SDA, LOW);
  pinMode(addressPin, INPUT_PULLUP);
  pinMode(registerPin, INPUT_PULLUP);
  Serial.begin(115200);
}

void loop() {
  byte address = digitalRead(addressPin) ? 0x48 : 0x49;
  byte reg = digitalRead(registerPin) ? 0 : 1;
  clockOK = true;
  bool idle = startBus();
  bool ack = false;
  byte reading = 0;
  if (idle) {
    ack = writeByte(address << 1) && writeByte(reg) &&
          startBus() && writeByte((address << 1) | 1);
    if (ack) reading = readByte();
    stopBus();
  }
  Serial.print("0x");
  Serial.print(address, HEX);
  if (!idle || !clockOK || !digitalRead(SDA)) Serial.println(" BUS LOW");
  else if (!ack) Serial.println(" NACK");
  else if (reg == 1) {
    Serial.print(" ID ");
    Serial.println(reading, HEX);
  } else if (reading == 0x80) Serial.println(" WAIT");
  else {
    Serial.print(" TEMP ");
    Serial.print((int)(int8_t)reading);
    Serial.println(" C");
  }
  delay(25);
}
