void setup() { pinMode(8, OUTPUT); }

void loop() {
  digitalWrite(8, (millis() / 400) % 2 == 0);
}
