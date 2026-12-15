// Fixture for the optional native C3 pad bridge, separate from the teaching language.
void setup() {
  pinMode(5, INPUT_PULLUP);
  pinMode(4, OUTPUT);
  Serial.begin(115200);
  Serial.println("CB01:GPIO");
}
void loop() {
  static int previous = -1;
  int pressed = digitalRead(5) == LOW;
  digitalWrite(4, pressed ? HIGH : LOW);
  if (pressed != previous) {
    Serial.println(pressed ? "DOWN" : "UP");
    previous = pressed;
  }
  delay(2);
}
