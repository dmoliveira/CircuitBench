constexpr uint8_t BUTTON = 2;
constexpr uint8_t LAMP = 8;

void setup() {
  pinMode(LAMP, OUTPUT);
  digitalWrite(LAMP, LOW);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(9600);
  Serial.println("READY");
}

void loop() {
  static int previous = -1;
  int pressed = digitalRead(BUTTON) == LOW;
  digitalWrite(LAMP, pressed ? HIGH : LOW);
  if (pressed != previous) {
    Serial.println(pressed ? "DOWN" : "UP");
    previous = pressed;
  }
}
