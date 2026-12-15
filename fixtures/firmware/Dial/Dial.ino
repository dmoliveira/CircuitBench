void setup() {
  Serial.begin(9600);
  pinMode(9, OUTPUT);
}

void loop() {
  int sample = analogRead(A0);
  analogWrite(9, sample / 4);
  Serial.println(sample);
  delay(50);
}
