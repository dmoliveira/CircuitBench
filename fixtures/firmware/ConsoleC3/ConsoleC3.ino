void setup() {
  Serial.begin(115200);
  Serial.println("CB01-C3:READY");
}
void loop() {
  if (Serial.available() && Serial.read() == '?') Serial.println("CB01-C3:OK");
  delay(1);
}
