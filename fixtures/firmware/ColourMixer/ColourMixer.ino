// Each closed switch brings its input to ground.
const byte switches[] = {2, 3, 4};  // DS1.1, DS1.2, S1
const byte lamps[] = {8, 9, 10};    // red, green, blue

void setup() {
  Serial.begin(9600);
  for (byte i = 0; i < 3; ++i) {
    pinMode(switches[i], INPUT_PULLUP);
    pinMode(lamps[i], OUTPUT);
  }
}

void loop() {
  static byte previous = 255;
  byte colour = 0;
  for (byte i = 0; i < 3; ++i) {
    bool on = digitalRead(switches[i]) == LOW;
    digitalWrite(lamps[i], on ? HIGH : LOW);
    bitWrite(colour, i, on);
  }
  if (colour != previous) {
    Serial.print("R=");
    Serial.print(bitRead(colour, 0));
    Serial.print(" G=");
    Serial.print(bitRead(colour, 1));
    Serial.print(" B=");
    Serial.println(bitRead(colour, 2));
    previous = colour;
  }
}
