// These are actual interpreter inputs, also executed by the teaching tests.
// Each example keeps the Lab 16 wiring and changes only the program.
export const sketches = [
  {
    name: 'Constant output',
    risesOnPress: false,
    response: 'IO4 stays high. Pressing the button cannot produce a rising edge.',
    question: 'Can the LED light with IO5 floating?',
    tryIt: 'Step 1 ms. Compare IO4 with the 3.3 V supply. Why is there no number for IO5?',
    explain:
      'IO4 drives the load continuously. There is no pull-up on IO5, so its voltage is undefined until the switch closes.',
    source: `// Constant output
void setup() {
  pinMode(4, OUTPUT);
}

void loop() {
  digitalWrite(4, HIGH);
  delay(1);
}`,
  },
  {
    name: 'Inverted button',
    risesOnPress: false,
    response: 'A press drives IO4 low. Look for light when you release the button.',
    question: 'Which way does the lamp switch now?',
    tryIt: 'Choose Bench, Run, then hold SW1. Try adding ! before digitalRead and compare.',
    explain:
      'Without !, IO4 copies IO5. The pull-up lights the LED at rest. Pressing SW1 pulls IO5 low and turns the LED off.',
    source: `// Inverted button
void setup() {
  pinMode(5, INPUT_PULLUP);
  pinMode(4, OUTPUT);
}

void loop() {
  digitalWrite(4, digitalRead(5));
  delay(1);
}`,
  },
  {
    name: 'Serial messages',
    risesOnPress: true,
    response: 'The 100 ms wait can miss a short tap. Try a long press and watch Serial monitor.',
    question: 'Will a short tap appear in the log?',
    tryIt: 'Choose Bench → Serial monitor → Run. Hold SW1, then try a tap. Pause and select a line.',
    explain:
      'IO5 reads 1 at rest and 0 while held. The 100 ms wait can hide a quick tap. Each print is a teaching event, not a UART frame.',
    source: `// Serial messages
void setup() {
  pinMode(5, INPUT_PULLUP);
  pinMode(4, OUTPUT);
  Serial.println("IO5 · 1 up / 0 down");
}

void loop() {
  digitalWrite(4, !digitalRead(5));
  Serial.println(digitalRead(5));
  delay(100);
}`,
  },
]

// Match only an unmodified example. A comment or the project title alone
// cannot tell us what the loaded program does.
export const teachingExample = (source: string) => sketches.find((s) => s.source === source)
