void setup() {
  Serial.begin(115200);
  Serial.println("CB32:BEGIN");
  Serial.print("é");
  Serial.print("💡");
  Serial.println();
  Serial.println("é💡");
  Serial.print("灯\t\"Ω\" // \\;");
  Serial.write(10);
  Serial.print(65);
  Serial.write(65);
  Serial.write(13);
  Serial.write(10);
  Serial.write(0);
  Serial.write(127);
  Serial.write(255);
  Serial.write(195);
  Serial.write(169);
  Serial.println();
  Serial.println("CB32:END");
}

void loop() {
  delay(1000);
}
