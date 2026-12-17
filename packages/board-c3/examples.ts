import { dialSource, ledcSource, printSource, pwmSource, spiSource } from '.'

// These are actual interpreter inputs, also executed by the teaching tests.
// Each example keeps its own lesson's wiring and changes only the program.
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

export const spiSketches = [
  {
    name: 'MSB first',
    question: 'Which wire carries the reply?',
    tryIt: 'Open both switches. Step 1 ms. Compare MISO at IO5 with Serial hex in the SPI guide.',
    explain:
      'With mode 0 the C3 reads IO5 at rising edges of IO4. U1 sends its preload 96 first, then echoes A6 and 3D one byte later. Serial.write sends those three raw bytes.',
    source: spiSource,
  },
  {
    name: 'LSB first',
    question: 'Why does only the first reply reverse?',
    tryIt: 'Keep both switches open. Step 1 ms and choose the sketch order in the SPI guide.',
    explain:
      'U1 always shifts its preload out the same way. The C3 now calls the first bit bit 0, giving 69. It reverses subsequent bytes once on the way out and again on the way back.',
    source: spiSource.replace('MSBFIRST', 'LSBFIRST'),
  },
  {
    name: 'Mode 3',
    question: 'Can two modes use the same sample edge?',
    tryIt:
      'Close DS1.1 and DS1.2, step 1 ms and choose the sketch order. Compare ticks per bit with mode 0.',
    explain:
      'Mode 3 idles high and samples on the second edge, also rising. The 200 kHz clock halves the spacing inside each byte. The Serial waits still separate the bytes.',
    source: spiSource.replace('SPI_MODE0', 'SPI_MODE3').replace('100000', '200000'),
  },
]

export const printSketches = [
  {
    name: 'Split message',
    question: 'Can three calls and one call print exactly the same bytes?',
    tryIt:
      'Step 1 ms. Open the byte guide and compare both lines. Inspect a byte of the bulb in Timing.',
    explain:
      'Each line has six message bytes and two ending bytes. The first uses three teaching events; the second uses one. These ticks measure call order, not UART transmission.',
    source: printSource,
  },
  {
    name: 'Line endings',
    question: 'Which line has one extra byte?',
    tryIt: 'Step 1 ms. Compare the last two bytes on each line. Find decimal 10 and 13 in Timing.',
    explain:
      '灯 uses three UTF-8 bytes. The raw write adds LF. The second line uses println, which adds CR then LF.',
    source: `void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.print("灯");
  Serial.write(10);
  Serial.println("灯");
  delay(10);
}`,
  },
  {
    name: 'Text vs byte',
    question: 'Why does 65 appear as the letter A?',
    tryIt: 'Step 1 ms. Compare the two payloads in Hex. Try 97 in both calls.',
    explain:
      'println converts the number to two decimal digits: 0x36 and 0x35. write sends a single byte, 0x41, the ASCII code for A. Both lines end in CRLF.',
    source: `void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.println(65);
  Serial.write(65);
  Serial.println();
  delay(10);
}`,
  },
]

export const dialSketches = [
  {
    name: 'Raw code',
    question: 'Where does the dial stop changing the code?',
    tryIt: 'Choose 75%, 76% and 100%. Step 12 ms each time. Compare the ADC and Serial.',
    explain:
      'The ADC returns a raw integer. The 3.3 V dial can exceed the 2.5 V input range, so different voltages can produce the same code.',
    source: dialSource,
  },
  {
    name: 'Sample only',
    question: 'Does reading a pin print its value?',
    tryIt: 'Step 12 ms, then compare ADC samples with Serial monitor. Look at the sample ticks.',
    explain:
      'analogRead(0) still samples IO0. Removing the print also removes its simulated wait. The interval includes the read statement and the 10 ms delay.',
    source: `void setup() {
  pinMode(0, INPUT);
}

void loop() {
  analogRead(0);
  delay(10);
}`,
  },
  {
    name: 'Raw and bit',
    question: 'Can 1.65 V give two different digital readings?',
    tryIt:
      'Run. Set 0%, then 50%. Repeat from 100%. Serial prints the raw code followed by a digital bit. Let each setting settle.',
    explain:
      'Between the digital thresholds the bit is X. This model holds the last definite bit, initially 0. The ADC still measures the voltage. The two reads are sequential.',
    source: `void setup() {
  pinMode(0, INPUT);
}

void loop() {
  Serial.println(analogRead(0));
  Serial.println(digitalRead(0));
  delay(10);
}`,
  },
]

export const pwmSketches = [
  {
    name: 'Half duty',
    question: 'When is half of 3.3 V visible?',
    tryIt: 'Step 8 ms. Compare the instantaneous reading on IO4 with the mean of one complete cycle.',
    explain:
      'IO4 alternates between low and high. Its high voltage is a little below 3.3 V under load, so the mean is a little below 1.65 V.',
    source: pwmSource,
  },
  {
    name: 'Fast pulses',
    question: 'Can a smaller code give the same duty?',
    tryIt: 'Step 8 ms. Compare code 8 at 4 bits and 2000 Hz with code 128 at 8 bits and 1000 Hz.',
    explain:
      'Both codes select half of the timer counts. The period and high time halve together. The mean current stays the same.',
    source: ledcSource(8, 2000, 4),
  },
  {
    name: 'Two levels',
    question: 'When does the next pulse width take effect?',
    tryIt: 'Step 8 ms twice. Log each cycle. Compare the 25% and 75% pulses at the same frequency.',
    explain:
      'The timer keeps running while loop waits. A write takes effect at the next rollover. It does not cut a high pulse short.',
    source: `void setup() {
  ledcAttach(4, 1000, 8);
}

void loop() {
  ledcWrite(4, 64);
  delay(10);
  ledcWrite(4, 192);
  delay(10);
}`,
  },
]
