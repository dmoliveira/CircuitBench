void setup() {
  pinMode(8, OUTPUT);
  pinMode(2, INPUT_PULLUP);
  Serial.begin(9600);
  Serial.println("READY");
}

void loop() {
  static unsigned long changed;
  static bool raw, stable;
  bool next = digitalRead(2) == LOW;
  if (next != raw) {
    changed = millis();
    raw = next;
  }
  if (raw != stable && millis() - changed >= 20) {
    stable = raw;
    digitalWrite(8, stable);
    Serial.println(stable ? "DOWN" : "UP");
  }
}
