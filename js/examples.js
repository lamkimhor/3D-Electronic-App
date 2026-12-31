// Ready-made projects. Wires name board holes such as "a9" or rails such as "B-17".
{
  const Lab = globalThis.Lab;
  let id;
  const P = (type, x, y, props = {}, rot = 0) => ({ id: type + (++id), type, x, y, rot, props });
  const C = { r: '#d3302f', k: '#23262a', y: '#e8b800', g: '#2e9e4f', b: '#2b6fd6', o: '#ee7a1a', w: '#e9e9e4', p: '#8a4fc2' };
  function build(parts, wires, code) {
    const ids = {};
    for (const [k, p] of Object.entries(parts)) { p.id = k; ids[k] = p; }
    return { parts: Object.values(parts), wires: wires.map((w, i) => { const f = s => { const i = s.indexOf('.'); return i < 0 ? ['bb', s] : [s.slice(0, i), s.slice(i + 1)]; }; return { id: 'w' + i, a: f(w[0]), b: f(w[1]), color: C[w[2]] }; }), code: code.trim() + '\n' };
  }
  const base = () => ({ bb: P('board', 0, 0), esp: P('esp32', 1, 4) });
  const power = [['a2', 'T+2', 'r'], ['a3', 'T-3', 'k'], ['j2', 'B+2', 'r'], ['j3', 'B-3', 'k']];
  const lcdWires = [['B-20', 'lcd.GND', 'k'], ['T+20', 'lcd.VCC', 'r'], ['j12', 'lcd.SDA', 'g'], ['j15', 'lcd.SCL', 'y']];

  Lab.EXAMPLES = [
    { name: 'Smart dimmer with OLED', make: () => (id = 0, build({
      ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'blue' }), btn: P('button', 30, 7), pot: P('pot', 39, 12, { pos: 60 }), oled: P('oled', 21, 21),
    }, [...power, ['a9', 'a20', 'b'], ['a25', 'T-25', 'k'], ['j6', 'j31', 'y'], ['j33', 'B-33', 'k'], ['a13', 'g42', 'o'], ['j40', 'B-40', 'k'], ['j44', 'B+44', 'r'],
      ['B-19', 'oled.GND', 'k'], ['B+22', 'oled.VCC', 'r'], ['j15', 'oled.SCL', 'y'], ['j12', 'oled.SDA', 'g']], String.raw`
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define LED_PIN 25
#define BUTTON_PIN 4
#define KNOB_PIN 34

Adafruit_SSD1306 display(128, 64, &Wire, -1);

bool lampOn = true;
int lastButton = HIGH;

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED not found");
    while (true) delay(100);
  }
  Serial.println("Ready. Turn the knob or press the button.");
}

void loop() {
  int button = digitalRead(BUTTON_PIN);
  if (button == LOW && lastButton == HIGH) {
    lampOn = !lampOn;
    Serial.println(lampOn ? "Lamp ON" : "Lamp OFF");
  }
  lastButton = button;

  int raw = analogRead(KNOB_PIN);              // 0 to 4095
  int percent = map(raw, 0, 4095, 0, 100);
  analogWrite(LED_PIN, lampOn ? percent * 255 / 100 : 0);

  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("ESP32 dimmer");
  display.setTextSize(3);
  display.setCursor(0, 18);
  if (lampOn) {
    display.print(percent);
    display.print("%");
  } else {
    display.print("OFF");
  }
  display.drawRect(0, 50, 128, 12, SSD1306_WHITE);
  display.fillRect(2, 52, lampOn ? percent * 124 / 100 : 0, 8, SSD1306_WHITE);
  display.display();
  delay(30);
}`)) },
    { name: 'Blink an LED', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'red' }) },
      [...power, ['a4', 'a20', 'y'], ['a25', 'T-25', 'k']], String.raw`
#define LED_PIN 13

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("on");
  delay(500);
  digitalWrite(LED_PIN, LOW);
  Serial.println("off");
  delay(500);
}`)) },
    { name: 'Traffic light with crossing', make: () => (id = 0, build({ ...base(),
      r1: P('resistor', 19, 7), l1: P('led', 23, 5, { color: 'red' }), r2: P('resistor', 27, 7), l2: P('led', 31, 5, { color: 'yellow' }), r3: P('resistor', 35, 7), l3: P('led', 39, 5, { color: 'green' }), btn: P('button', 47, 7), buz: P('buzzer', 53, 11),
    }, [...power, ['a9', 'a20', 'o'], ['a8', 'a28', 'y'], ['a7', 'a36', 'g'], ['a25', 'T-25', 'k'], ['a33', 'T-33', 'k'], ['a41', 'T-41', 'k'], ['j6', 'j48', 'b'], ['j50', 'B-50', 'k'], ['j9', 'j54', 'p'], ['j57', 'B-57', 'k']], String.raw`
const int RED = 25, YELLOW = 26, GREEN = 27;
const int BUTTON = 4, BUZZER = 5;

volatile bool wantToCross = false;

void IRAM_ATTR onPress() {
  wantToCross = true;
}

void lights(bool r, bool y, bool g) {
  digitalWrite(RED, r);
  digitalWrite(YELLOW, y);
  digitalWrite(GREEN, g);
}

void setup() {
  Serial.begin(115200);
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON), onPress, FALLING);
  Serial.println("Press the button to cross.");
}

void loop() {
  lights(false, false, true);
  if (!wantToCross) {
    delay(50);
    return;
  }

  Serial.println("Cars: slow down");
  lights(false, true, false);
  delay(1500);
  Serial.println("Cars: stop. Walk now");
  lights(true, false, false);
  for (int i = 0; i < 8; i++) {
    tone(BUZZER, i < 6 ? 1000 : 1600, 120);
    delay(400);
  }
  lights(true, true, false);
  delay(800);
  wantToCross = false;
}`)) },
    { name: 'Distance alarm with LCD', make: () => (id = 0, build({ ...base(), sonar: P('sonar', 27, 4, { dist: 25 }), r1: P('resistor', 29, 7, { r: 1000 }), r2: P('resistor', 33, 6, { r: 2200 }), buz: P('buzzer', 47, 11), lcd: P('lcd', 18, 25) },
      [...power, ['a28', 'T+28', 'r'], ['a29', 'a8', 'y'], ['a31', 'T-31', 'k'], ['a34', 'a7', 'b'], ['a38', 'T-38', 'k'], ['j9', 'j48', 'p'], ['j51', 'B-51', 'k'], ...lcdWires], String.raw`
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

#define TRIG 26
#define ECHO 27
#define BUZZER 5

LiquidCrystal_I2C lcd(0x27, 16, 2);

float readDistance() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 30000);
  return us * 0.0343 / 2;                       // speed of sound
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  lcd.init();
  lcd.backlight();
  lcd.print("Distance");
}

void loop() {
  float cm = readDistance();
  char line[17];
  snprintf(line, sizeof(line), "%6.1f cm %s", cm, cm < 15 ? "STOP " : "     ");
  lcd.setCursor(0, 1);
  lcd.print(line);
  Serial.println(cm);

  if (cm < 60) {
    tone(BUZZER, 1200, 50);
    delay(map((int)cm, 0, 60, 60, 600));        // closer means faster beeps
  } else {
    delay(200);
  }
}`)) },
    { name: 'Weather station with servo', make: () => (id = 0, build({ ...base(), dht: P('dht', 27, 4, { temp: 27, hum: 60 }), lcd: P('lcd', 14, 25), servo: P('servo', 54, 22) },
      [...power, ['a28', 'B+28', 'r'], ['a29', 'a7', 'y'], ['a31', 'T-31', 'k'], ...lcdWires, ['B-55', 'servo.GND', 'k'], ['T+56', 'servo.VCC', 'r'], ['a8', 'servo.SIG', 'o']], String.raw`
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <ESP32Servo.h>
#include <DHT.h>

DHT dht(27, DHT22);
Servo needle;
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  Serial.begin(115200);
  dht.begin();
  needle.attach(26);
  lcd.init();
  lcd.backlight();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Sensor error");
    delay(1000);
    return;
  }

  lcd.setCursor(0, 0);
  lcd.print("Temp:  " + String(t, 1) + " C  ");
  lcd.setCursor(0, 1);
  lcd.print("Humid: " + String(h, 0) + " %  ");
  Serial.printf("%.1f C, %.0f %%\n", t, h);

  int angle = map((int)t, 0, 50, 0, 180);       // the servo is a dial
  needle.write(constrain(angle, 0, 180));
  delay(500);
}`)) },
    { name: 'NeoPixel rainbow', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 10, { r: 330 }), pot: P('pot', 39, 12, { pos: 30 }), strip: P('neopixel', 22, 23) },
      [...power, ['j9', 'j20', 'g'], ['j24', 'strip.DIN', 'g'], ['T+22', 'strip.VCC', 'r'], ['B-21', 'strip.GND', 'k'], ['a13', 'g42', 'o'], ['j40', 'B-40', 'k'], ['j44', 'B+44', 'r']], String.raw`
#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel strip(8, 5, NEO_GRB + NEO_KHZ800);
uint16_t hue = 0;

void setup() {
  strip.begin();
  strip.setBrightness(200);
}

void loop() {
  int speed = analogRead(34);                   // the knob sets the speed
  hue += 50 + speed / 3;
  for (int i = 0; i < strip.numPixels(); i++) {
    strip.setPixelColor(i, strip.ColorHSV(hue + i * 65536 / 8));
  }
  strip.show();
  delay(20);
}`)) },
    { name: 'Battery, switch and capacitor (no code)', make: () => (id = 0, build({ bb: P('board', 0, 0), bat: P('battery', -14, 1), sw: P('slide', 9, 5, { on: true }), r1: P('resistor', 11, 7, { r: 47 }), cap: P('cap', 15, 5, { u: 2200 }), r2: P('resistor', 15, 6, { r: 470 }), led: P('led', 19, 4, { color: 'green' }) },
      [['bat.+', 'T+2', 'r'], ['bat.-', 'T-2', 'k'], ['T+11', 'a11', 'r'], ['a17', 'T-17', 'k'], ['a21', 'T-21', 'k']], String.raw`
// This circuit works without a chip.
// Press Run, then click the switch: the capacitor
// keeps the LED glowing for a moment after it is off.
void setup() {}
void loop() {}`)) },
    { name: 'Motor speed with a transistor', make: () => (id = 0, build({
      ...base(), r1: P('resistor', 22, 3, { r: 1000 }), q: P('npn', 29, 7), d1: P('diode', 31, 4), pot: P('pot', 44, 12, { pos: 50 }), m: P('motor', 34, -14),
    }, [...power, ['a9', 'b23', 'y'], ['c27', 'c31', 'b'], ['a30', 'T-29', 'k'], ['m.-', 'c32', 'o'], ['m.+', 'T+35', 'r'], ['a36', 'T+37', 'r'], ['j45', 'B-45', 'k'], ['j49', 'B+49', 'r'], ['f47', 'a13', 'g']], String.raw`
// A GPIO pin gives only 40 mA, but a motor needs about 250 mA.
// The pin switches an NPN transistor through a 1 kOhm resistor,
// and the transistor switches the motor on the 5 V rail.
// The diode across the motor catches the voltage spike when it stops.

#define MOTOR_PIN 25
#define KNOB_PIN 34

void setup() {
  Serial.begin(115200);
  pinMode(MOTOR_PIN, OUTPUT);
}

void loop() {
  int raw = analogRead(KNOB_PIN);          // 0 to 4095
  int speed = map(raw, 0, 4095, 0, 255);   // PWM duty
  analogWrite(MOTOR_PIN, speed);
  Serial.printf("Knob %d%%, PWM %d\n", raw * 100 / 4095, speed);
  delay(300);
}`)) },
    { name: 'Relay switches a lamp', make: () => (id = 0, build({
      ...base(), rel: P('relay', 30, -18), bat: P('battery', 54, -22, { v: 9 }), r1: P('resistor', 44, 3, { r: 470 }), led: P('led', 48, 7, { color: 'yellow' }),
    }, [...power, ['rel.VCC', 'T+31', 'r'], ['rel.GND', 'T-32', 'k'], ['rel.IN', 'a8', 'y'], ['bat.+', 'rel.COM', 'r'], ['rel.NO', 'b45', 'o'], ['a50', 'bat.-', 'k']], String.raw`
// The relay is a switch worked by a coil. GPIO 26 drives its IN pin,
// and the contacts switch a separate 9 V lamp circuit (LED + resistor).
// Listen for the click, and watch the green LED on the relay board.

#define RELAY_PIN 26

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
}

void loop() {
  digitalWrite(RELAY_PIN, HIGH);
  Serial.println("Relay ON: lamp on");
  delay(2000);
  digitalWrite(RELAY_PIN, LOW);
  Serial.println("Relay OFF: lamp off");
  delay(2000);
}`)) },
    { name: 'Stepper motor turns', make: () => (id = 0, build({ ...base(), stp: P('stepper', 6, 24) },
      [...power, ['stp.IN1', 'esp.D19', 'b'], ['stp.IN2', 'esp.D18', 'p'], ['stp.IN3', 'esp.D5', 'y'], ['stp.IN4', 'esp.TX2', 'o'], ['stp.VCC', 'T+22', 'r'], ['stp.GND', 'B-14', 'k']], String.raw`
#include <Stepper.h>

// 28BYJ-48 stepper: 2048 steps make one full turn.
// The Stepper library wants the pins in the order IN1, IN3, IN2, IN4.
const int STEPS = 2048;
Stepper motor(STEPS, 19, 5, 18, 17);

void setup() {
  Serial.begin(115200);
  motor.setSpeed(12);   // turns per minute
}

void loop() {
  Serial.println("One turn forwards");
  motor.step(STEPS);
  delay(500);
  Serial.println("Half a turn back");
  motor.step(-STEPS / 2);
  delay(500);
}`)) },
    { name: 'Keypad door lock with LCD', make: () => (id = 0, build({ ...base(), kp: P('keypad', 30, 24), lcd: P('lcd', 18, -18), servo: P('servo', 54, -12) },
      [...power, ['kp.R1', 'esp.D19', 'b'], ['kp.R2', 'esp.D18', 'b'], ['kp.R3', 'esp.D5', 'b'], ['kp.R4', 'esp.TX2', 'b'], ['kp.C1', 'esp.RX2', 'o'], ['kp.C2', 'esp.D4', 'o'], ['kp.C3', 'esp.D2', 'o'], ['kp.C4', 'esp.D15', 'o'],
        ['T-20', 'lcd.GND', 'k'], ['T+21', 'lcd.VCC', 'r'], ['j12', 'lcd.SDA', 'g'], ['j15', 'lcd.SCL', 'y'], ['T-55', 'servo.GND', 'k'], ['T+56', 'servo.VCC', 'r'], ['a4', 'servo.SIG', 'p']], String.raw`
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Keypad.h>
#include <ESP32Servo.h>

const byte ROWS = 4;
const byte COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[ROWS] = {19, 18, 5, 17};
byte colPins[COLS] = {16, 4, 2, 15};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);
LiquidCrystal_I2C lcd(0x27, 16, 2);
Servo lock;

String secret = "1234";
String typed = "";

void showPrompt() {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Code, then #");
  lcd.setCursor(0, 1);
  for (int i = 0; i < typed.length(); i++) lcd.print("*");
}

void setup() {
  Serial.begin(115200);
  lcd.init();
  lcd.backlight();
  lock.attach(13);
  lock.write(0);
  showPrompt();
  Serial.println("Click the keys. The code is 1234, then #. * clears.");
}

void loop() {
  char key = keypad.getKey();
  if (!key) return;
  Serial.print("Key ");
  Serial.println(key);
  if (key == '#') {
    lcd.clear();
    if (typed == secret) {
      lcd.print("Door open!");
      lock.write(90);
      delay(3000);
      lock.write(0);
    } else {
      lcd.print("Wrong code");
      delay(1500);
    }
    typed = "";
  } else if (key == '*') {
    typed = "";
  } else if (typed.length() < 16) {
    typed += key;
  }
  showPrompt();
}`)) },
    { name: 'Joystick on a 4-digit display', make: () => (id = 0, build({ ...base(), js: P('joystick', 44, 24), tm: P('tm1637', 32, -14) },
      [...power, ['js.GND', 'B-44', 'k'], ['js.VCC', 'B+45', 'r'], ['js.VRX', 'esp.D34', 'g'], ['js.VRY', 'esp.D35', 'b'], ['js.SW', 'esp.D27', 'y'], ['tm.CLK', 'esp.D26', 'o'], ['tm.DIO', 'esp.D25', 'p'], ['tm.VCC', 'T+34', 'r'], ['tm.GND', 'T-35', 'k']], String.raw`
#include <TM1637Display.h>

// Drag the joystick. The display shows X:Y from 00 to 99.
#define X_PIN 34
#define Y_PIN 35
#define SW_PIN 27
TM1637Display display(26, 25);   // CLK, DIO

void setup() {
  Serial.begin(115200);
  pinMode(SW_PIN, INPUT_PULLUP);
  display.setBrightness(5);
}

void loop() {
  int x = map(analogRead(X_PIN), 0, 4095, 0, 99);
  int y = map(analogRead(Y_PIN), 0, 4095, 0, 99);
  display.showNumberDecEx(x * 100 + y, 0b01000000, true);   // colon on
  if (digitalRead(SW_PIN) == LOW) Serial.println("Stick pressed");
  delay(50);
}`)) },
    { name: 'Dice on a 7-segment display', make: () => (id = 0, build({
      ...base(), seg: P('seg7', 39, 5, { kind: 'cathode', color: 'red' }), btn: P('button', 50, 7),
      ra: P('resistor', 17, 4, { r: 220 }), rb: P('resistor', 22, 3, { r: 220 }), rf: P('resistor', 27, 4, { r: 220 }), rg: P('resistor', 32, 3, { r: 220 }), re: P('resistor', 17, 13, { r: 220 }), rd: P('resistor', 22, 12, { r: 220 }), rc: P('resistor', 27, 13, { r: 220 }),
    }, [...power, ['esp.D13', 'a18', 'y'], ['a22', 'a43', 'y'], ['esp.D12', 'b23', 'g'], ['b27', 'a44', 'g'], ['esp.D14', 'a28', 'b'], ['a32', 'a41', 'b'], ['esp.D27', 'b33', 'p'], ['b37', 'a40', 'p'],
      ['esp.D26', 'j18', 'o'], ['j22', 'j40', 'o'], ['esp.D25', 'i23', 'w'], ['i27', 'j41', 'w'], ['esp.D33', 'j28', 'y'], ['j32', 'j43', 'y'], ['a42', 'T-43', 'k'], ['a51', 'esp.D4', 'b'], ['a53', 'T-53', 'k']], String.raw`
// Press the button to roll a dice from 1 to 6.
// Each segment has its own 220 ohm resistor. COM goes to GND.

//                a   b   c   d   e   f   g
const int seg[7] = {13, 12, 33, 25, 26, 14, 27};
const byte digits[10] = {
  0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
  0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111
};
#define BUTTON_PIN 4

void show(int n) {
  for (int i = 0; i < 7; i++) digitalWrite(seg[i], bitRead(digits[n], i));
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 7; i++) pinMode(seg[i], OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  show(0);
  Serial.println("Press the red button to roll");
}

void loop() {
  if (digitalRead(BUTTON_PIN) == LOW) {
    for (int i = 0; i < 12; i++) { show(random(1, 7)); delay(60 + i * 15); }
    int n = random(1, 7);
    show(n);
    Serial.print("You rolled ");
    Serial.println(n);
    while (digitalRead(BUTTON_PIN) == LOW) delay(10);
  }
  delay(10);
}`)) },
    { name: 'Two motors with the L298N', make: () => (id = 0, build({ ...base(), drv: P('l298n', 34, -26), bat: P('battery', 62, -22, { v: 12 }), m1: P('motor', 22, -40), m2: P('motor', 56, -44) },
      [...power, ['bat.+', 'drv.12V', 'r'], ['bat.-', 'drv.GND', 'k'], ['drv.GND', 'T-40', 'k'], ['drv.IN1', 'esp.D26', 'y'], ['drv.IN2', 'esp.D25', 'o'], ['drv.IN3', 'esp.D33', 'g'], ['drv.IN4', 'esp.D32', 'b'],
        ['drv.OUT1', 'm1.+', 'r'], ['drv.OUT2', 'm1.-', 'k'], ['drv.OUT3', 'm2.+', 'r'], ['drv.OUT4', 'm2.-', 'k']], String.raw`
// The L298N lets a 12 V battery drive two motors, forwards or backwards.
// The ESP32 GND is joined to the driver GND.
const int IN1 = 26, IN2 = 25, IN3 = 33, IN4 = 32;

void drive(int a, int b, const char* what) {
  digitalWrite(IN1, a > 0);
  digitalWrite(IN2, a < 0);
  digitalWrite(IN3, b > 0);
  digitalWrite(IN4, b < 0);
  Serial.println(what);
  delay(2000);
}

void setup() {
  Serial.begin(115200);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
}

void loop() {
  drive(1, 1, "Forwards");
  drive(-1, -1, "Backwards");
  drive(1, -1, "Turn on the spot");
  drive(0, 0, "Stop");
}`)) },
    { name: 'Plant watering alarm', make: () => (id = 0, build({ ...base(), soil: P('soil', 34, -8, { wet: 25 }, 2), buz: P('buzzer2', 39, 3) },
      [...power, ['soil.GND', 'B-29', 'k'], ['soil.VCC', 'B+31', 'r'], ['soil.AOUT', 'esp.D34', 'g'], ['esp.D25', 'b40', 'o'], ['b43', 'T-43', 'k']], String.raw`
// Change the soil moisture in the sensor's panel.
// Dry soil gives a high reading, so the buzzer beeps below 30 %.
#define SOIL_PIN 34
#define BUZZER_PIN 25
const int DRY = 3600, WET = 1500;   // analogRead in air and in water

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  delay(500);   // give the sensor time to start
}

void loop() {
  int raw = analogRead(SOIL_PIN);
  int moist = constrain(map(raw, DRY, WET, 0, 100), 0, 100);
  Serial.printf("Soil %d (%d %% wet)\n", raw, moist);
  if (moist < 30) {
    digitalWrite(BUZZER_PIN, HIGH); delay(150);
    digitalWrite(BUZZER_PIN, LOW);
  }
  delay(1000);
}`)) },
    { name: 'Rotary encoder counter', make: () => (id = 0, build({ ...base(), enc: P('encoder', 36, -12), oled: P('oled', 21, 23) },
      [...power, ['enc.GND', 'T-37', 'k'], ['enc.VCC', 'B+50', 'r'], ['enc.CLK', 'esp.D32', 'y'], ['enc.DT', 'esp.D33', 'g'], ['enc.SW', 'esp.D27', 'b'],
        ['B-19', 'oled.GND', 'k'], ['B+22', 'oled.VCC', 'r'], ['j15', 'oled.SCL', 'y'], ['j12', 'oled.SDA', 'g']], String.raw`
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// Drag the encoder knob, or use Turn left / Turn right in its panel.
// Click the knob to reset the count.
#define CLK 32
#define DT 33
#define SW 27
Adafruit_SSD1306 display(128, 64, &Wire, -1);
int count = 0;
int lastClk = HIGH;

void draw() {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("Encoder count");
  display.setTextSize(4);
  display.setCursor(10, 24);
  display.println(count);
  display.display();
}

void setup() {
  Serial.begin(115200);
  pinMode(CLK, INPUT);
  pinMode(DT, INPUT);
  pinMode(SW, INPUT_PULLUP);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  draw();
}

void loop() {
  int clk = digitalRead(CLK);
  if (clk != lastClk && clk == LOW) {
    if (digitalRead(DT) == HIGH) count++; else count--;
    Serial.println(count);
    draw();
  }
  lastClk = clk;
  if (digitalRead(SW) == LOW) { count = 0; draw(); delay(200); }
  delay(1);
}`)) },
    { name: 'Multimeter and voltage divider (no code)', make: () => (id = 0, build({ bb: P('board', 0, 0), bat: P('battery', -14, 1), r1: P('resistor', 9, 4, { r: 10000 }), r2: P('resistor', 13, 6, { r: 4700 }), dmm: P('multimeter', 22, 34, { mode: 'V' }) },
      [['bat.+', 'a10', 'r'], ['bat.-', 'a18', 'k'], ['dmm.V', 'e14', 'r'], ['dmm.COM', 'e18', 'k']], String.raw`
// No code here: press Run to switch the battery on.
// Two resistors split 9 V into a smaller voltage: 9 x 4.7k / (10k + 4.7k) = 2.88 V.
// The multimeter's red lead is on the middle point. Click the meter to
// switch it to current or resistance, or move its leads.
void setup() {}
void loop() {}`)) },
    { name: 'IR remote controls an LED', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'green' }), ir: P('irrecv', 34, 24) },
      [...power, ['a9', 'a20', 'y'], ['a25', 'T-25', 'k'], ['ir.OUT', 'esp.D15', 'b'], ['ir.GND', 'B-35', 'k'], ['ir.VCC', 'B+37', 'r']], String.raw`
#include <IRremote.hpp>

// Click keys on the remote: >|| switches the LED, + and - change its brightness.
#define IR_PIN 15
#define LED_PIN 25
bool on = false;
int level = 120;

void setup() {
  Serial.begin(115200);
  IrReceiver.begin(IR_PIN, ENABLE_LED_FEEDBACK);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Click the remote keys");
}

void loop() {
  if (IrReceiver.decode()) {
    int cmd = IrReceiver.decodedIRData.command;
    Serial.print("Command 0x");
    Serial.println(cmd, HEX);
    if (cmd == 0x43) on = !on;                        // >||
    else if (cmd == 0x15) level = min(255, level + 45); // +
    else if (cmd == 0x07) level = max(10, level - 45);  // -
    analogWrite(LED_PIN, on ? level : 0);
    IrReceiver.resume();
  }
  delay(10);
}`)) },
    { name: 'Clock with the DS3231 and LCD', make: () => (id = 0, build({ ...base(), rtc: P('rtc', 40, 24), lcd: P('lcd', 18, -18) },
      [...power, ['T-20', 'lcd.GND', 'k'], ['T+21', 'lcd.VCC', 'r'], ['j12', 'lcd.SDA', 'g'], ['j15', 'lcd.SCL', 'y'], ['rtc.GND', 'B-40', 'k'], ['rtc.VCC', 'B+41', 'r'], ['rtc.SDA', 'g12', 'g'], ['rtc.SCL', 'g15', 'y']], String.raw`
#include <Wire.h>
#include <RTClib.h>
#include <LiquidCrystal_I2C.h>

RTC_DS3231 rtc;
LiquidCrystal_I2C lcd(0x27, 16, 2);
const char days[7][4] = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

void setup() {
  Serial.begin(115200);
  lcd.init();
  lcd.backlight();
  if (!rtc.begin()) {
    Serial.println("Clock module not found");
    while (true) delay(100);
  }
  // To set the clock to the time this sketch was built:
  // rtc.adjust(DateTime(F(__DATE__), F(__TIME__)));
}

void loop() {
  DateTime now = rtc.now();
  char line[20];
  sprintf(line, "%02d:%02d:%02d   %s", now.hour(), now.minute(), now.second(), days[now.dayOfTheWeek()]);
  lcd.setCursor(0, 0);
  lcd.print(line);
  sprintf(line, "%02d/%02d/%04d %.1fC", now.day(), now.month(), now.year(), rtc.getTemperature());
  lcd.setCursor(0, 1);
  lcd.print(line);
  Serial.println(line);
  delay(1000);
}`)) },
    { name: 'Spirit level with the MPU6050', make: () => (id = 0, build({ ...base(), mpu: P('mpu', 36, -12, { roll: 15, pitch: -10 }), oled: P('oled', 21, 23) },
      [...power, ['B-19', 'oled.GND', 'k'], ['B+22', 'oled.VCC', 'r'], ['j15', 'oled.SCL', 'y'], ['j12', 'oled.SDA', 'g'], ['mpu.VCC', 'T+37', 'r'], ['mpu.GND', 'T-38', 'k'], ['mpu.SCL', 'g15', 'y'], ['mpu.SDA', 'g12', 'g']], String.raw`
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// Click the MPU6050 and move its tilt sliders. The bubble follows.
Adafruit_MPU6050 mpu;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  if (!mpu.begin()) {
    Serial.println("MPU6050 not found");
    while (true) delay(100);
  }
  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
}

void loop() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  float ax = a.acceleration.x, ay = a.acceleration.y, az = a.acceleration.z;
  float roll = atan2(ay, az) * 180 / PI;
  float pitch = atan2(-ax, sqrt(ay * ay + az * az)) * 180 / PI;
  Serial.printf("Roll %.1f  Pitch %.1f  Turning %.0f deg/s\n", roll, pitch, g.gyro.z * 180 / PI);

  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.printf("Roll %d", (int)roll);
  display.setCursor(0, 12);
  display.printf("Pitch %d", (int)pitch);
  display.drawCircle(96, 32, 28, SSD1306_WHITE);
  display.drawLine(68, 32, 124, 32, SSD1306_WHITE);
  display.drawLine(96, 4, 96, 60, SSD1306_WHITE);
  int x = 96 + constrain((int)roll, -60, 60) * 24 / 60;
  int y = 32 + constrain((int)pitch, -60, 60) * 24 / 60;
  display.fillCircle(x, y, 5, SSD1306_WHITE);
  display.display();
  delay(100);
}`)) },
    { name: 'RFID card door access', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'green' }), rfid: P('rfid', 30, 24) },
      [...power, ['a9', 'a20', 'y'], ['a25', 'T-25', 'k'], ['rfid.SDA', 'esp.D5', 'p'], ['rfid.SCK', 'esp.D18', 'y'], ['rfid.MOSI', 'esp.D23', 'b'], ['rfid.MISO', 'esp.D19', 'g'], ['rfid.RST', 'esp.D4', 'o'], ['rfid.GND', 'B-35', 'k'], ['rfid.VCC', 'B+37', 'r']], String.raw`
#include <SPI.h>
#include <MFRC522.h>

// Click the white card or the blue fob to hold it over the reader.
// Only the white card opens the door (lights the LED).
#define SS_PIN 5
#define RST_PIN 4
#define LED_PIN 25
MFRC522 rfid(SS_PIN, RST_PIN);
byte allowed[4] = {0xDE, 0xAD, 0xBE, 0xEF};

void setup() {
  Serial.begin(115200);
  SPI.begin();
  rfid.PCD_Init();
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Hold a card over the reader");
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent()) return;
  if (!rfid.PICC_ReadCardSerial()) return;
  Serial.print("Card UID:");
  bool ok = true;
  for (byte i = 0; i < rfid.uid.size; i++) {
    Serial.print(rfid.uid.uidByte[i] < 0x10 ? " 0" : " ");
    Serial.print(rfid.uid.uidByte[i], HEX);
    if (rfid.uid.uidByte[i] != allowed[i]) ok = false;
  }
  Serial.println();
  if (ok) {
    Serial.println("Access granted");
    digitalWrite(LED_PIN, HIGH);
    delay(2000);
    digitalWrite(LED_PIN, LOW);
  } else {
    Serial.println("Access denied");
  }
  rfid.PICC_HaltA();
}`)) },
    { name: 'Wi-Fi web server lamp', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'yellow' }) },
      [...power, ['a9', 'a20', 'y'], ['a25', 'T-25', 'k']], String.raw`
#include <WiFi.h>
#include <WebServer.h>

// After it joins the Wi-Fi, open the Phone tab and press Go.
const char* ssid = "LabWiFi";
const char* password = "esp32lab";
const int LED_PIN = 25;
WebServer server(80);
bool ledOn = false;

void sendPage() {
  String html = "<html><body style='font-family:sans-serif;text-align:center;padding:20px'>";
  html += "<h1>ESP32 lamp</h1><p>The lamp is <b>";
  html += ledOn ? "ON" : "OFF";
  html += "</b></p><p><a href='/on'>Turn on</a> &nbsp; <a href='/off'>Turn off</a></p></body></html>";
  server.send(200, "text/html", html);
}

void handleOn() {
  ledOn = true;
  digitalWrite(LED_PIN, HIGH);
  sendPage();
}

void handleOff() {
  ledOn = false;
  digitalWrite(LED_PIN, LOW);
  sendPage();
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  WiFi.begin(ssid, password);
  Serial.print("Joining Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Connected. Open http://");
  Serial.println(WiFi.localIP());
  server.on("/", sendPage);
  server.on("/on", handleOn);
  server.on("/off", handleOff);
  server.begin();
}

void loop() {
  server.handleClient();
  delay(2);
}`)) },
    { name: 'Bluetooth chat with the ESP32', make: () => (id = 0, build({ ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'blue' }) },
      [...power, ['a9', 'a20', 'y'], ['a25', 'T-25', 'k']], String.raw`
#include <BluetoothSerial.h>

// Open the Phone tab, choose Bluetooth, connect, then send "on" or "off".
BluetoothSerial SerialBT;
const int LED_PIN = 25;

void setup() {
  Serial.begin(115200);
  SerialBT.begin("ESP32-Lab");
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Bluetooth is ready. Pair with ESP32-Lab");
}

void loop() {
  if (SerialBT.available()) {
    String msg = SerialBT.readStringUntil('\n');
    msg.trim();
    Serial.println("Phone says: " + msg);
    if (msg == "on") {
      digitalWrite(LED_PIN, HIGH);
      SerialBT.println("LED is on");
    } else if (msg == "off") {
      digitalWrite(LED_PIN, LOW);
      SerialBT.println("LED is off");
    } else {
      SerialBT.println("Send on or off");
    }
  }
  delay(20);
}`)) },
    { name: 'Arduino Uno: knob dims an LED', make: () => (id = 0, build({ bb: P('board', 0, 0), uno: P('uno', 4, -26), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'red' }), pot: P('pot', 30, 12, { pos: 40 }) },
      [['uno.D9', 'a20', 'y'], ['a25', 'T-25', 'k'], ['uno.5V', 'T+17', 'r'], ['uno.GND', 'T-19', 'k'], ['T+40', 'B+40', 'r'], ['T-41', 'B-41', 'k'], ['j31', 'B-31', 'k'], ['j35', 'B+35', 'r'], ['f33', 'uno.A0', 'g']], String.raw`
// The Arduino Uno works at 5 V. analogRead gives 0 to 1023,
// and analogWrite works on the pins marked ~ (3, 5, 6, 9, 10, 11).
const int LED = 9;
const int KNOB = A0;

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  int raw = analogRead(KNOB);
  int brightness = map(raw, 0, 1023, 0, 255);
  analogWrite(LED, brightness);
  digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));   // blink the L LED
  Serial.print("Knob ");
  Serial.print(raw);
  Serial.print(" -> brightness ");
  Serial.println(brightness);
  delay(300);
}`)) },
    { name: 'Solar fish feeder with Telegram (Arduino Mega)', phone: 'tg', make: () => (id = 0, build({
      bb: P('mini', 6, 30), mega: P('mega', 0, 0, { usb: false }), node: P('nodemcu', 10, 34), r1: P('resistor', 27, 40, { r: 1000 }), r2: P('resistor', 31, 41, { r: 2000 }),
      sun: P('solar', -56, -6, { sun: 80 }), scc: P('charger', -62, 24), accu: P('accu', -34, 44, { charge: 75 }), step: P('buck', -32, 12, { vout: 5 }),
      sonar: P('sonar', -14, -11), kp: P('keypad', 52, 34), drv: P('bts7960', 46, -6), mot: P('motor755', 64, -18), lcd: P('lcd4', 50, 8), rtc: P('rtc', 6, -13), servo: P('servo', 28, -18, { kind: 'MG996R' }), feed: P('feeder', -36, -24, { food: 80 }),
    }, [['sun.+', 'scc.PV+', 'r'], ['sun.-', 'scc.PV-', 'k'], ['accu.+', 'scc.BAT+', 'r'], ['accu.-', 'scc.BAT-', 'k'], ['scc.LOAD+', 'step.IN+', 'r'], ['scc.LOAD-', 'step.IN-', 'k'],
      ['step.IN+', 'drv.B+', 'r'], ['step.IN-', 'drv.B-', 'k'], ['drv.M+', 'mot.+', 'r'], ['drv.M-', 'mot.-', 'k'],
      ['step.OUT+', 'T+2', 'r'], ['step.OUT-', 'T-2', 'k'], ['mega.5V', 'T+5', 'r'], ['mega.GND', 'T-7', 'k'],
      ['T+19', 'a19', 'r'], ['T-17', 'a14', 'k'], ['mega.D18', 'f22', 'g'], ['h26', 'j16', 'g'], ['j30', 'B-29', 'k'], ['T-29', 'B-28', 'k'], ['mega.D19', 'f17', 'y'],
      ['sonar.VCC', 'mega.5V2', 'r'], ['sonar.GND', 'mega.GND3', 'k'], ['sonar.TRIG', 'mega.D9', 'g'], ['sonar.ECHO', 'mega.D8', 'b'],
      ['drv.RPWM', 'mega.D5', 'p'], ['drv.LPWM', 'mega.D6', 'p'], ['drv.R_EN', 'mega.D7', 'o'], ['drv.L_EN', 'mega.D7', 'o'], ['drv.VCC', 'mega.5V3', 'r'], ['drv.GND', 'mega.GND4', 'k'],
      ...['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'].map((k, i) => ['kp.' + k, 'mega.D' + (22 + 2 * i), i < 4 ? 'w' : 'o']),
      ['lcd.GND', 'mega.GND5', 'k'], ['lcd.VCC', 'T+28', 'r'], ['lcd.SDA', 'mega.D20', 'g'], ['lcd.SCL', 'mega.D21', 'y'],
      ['rtc.GND', 'sonar.GND', 'k'], ['rtc.VCC', 'sonar.VCC', 'r'], ['rtc.SDA', 'mega.D20', 'g'], ['rtc.SCL', 'mega.D21', 'y'],
      ['servo.GND', 'rtc.GND', 'k'], ['servo.VCC', 'rtc.VCC', 'r'], ['servo.SIG', 'mega.D10', 'o']], String.raw`
// Solar fish feeder
// The sun charges a 12 V battery. The battery runs the motor (12 V)
// and, through the LM2596, everything else (5 V).
// Keypad: A = feed now, B = more food, C = set feeding time 3, D = send status
// Telegram (Phone tab): /feed  /status  /amount 300  /time 18:30
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Keypad.h>
#include <RTClib.h>
#include <Servo.h>

const int TRIG_PIN = 9, ECHO_PIN = 8;
const int RPWM = 5, LPWM = 6, MOTOR_EN = 7;
const int SERVO_PIN = 10;

const int TANK_CM = 50;          // distance from full to empty
const int GRAMS_PER_SECOND = 250;

LiquidCrystal_I2C lcd(0x27, 20, 4);
RTC_DS3231 rtc;
Servo gate;

char keys[4][4] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[4] = {22, 24, 26, 28};
byte colPins[4] = {30, 32, 34, 36};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);

int feedTimes[3] = {8 * 60, 12 * 60, 17 * 60};   // minutes after midnight
int grams = 200;                 // food for one feeding
int foodPercent = 0;
int lastFed = -1;                // so one time feeds only once
bool lowSent = false;
String typed = "";               // digits for a new feeding time
bool typing = false;
unsigned long lastUpdate = 0;

String two(int n) {
  return n < 10 ? "0" + String(n) : String(n);
}

String clockText(int minutes) {
  return two(minutes / 60) + ":" + two(minutes % 60);
}

void line(int row, String text) {
  while (text.length() < 20) text += " ";
  lcd.setCursor(0, row);
  lcd.print(text);
}

int readFood() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long time = pulseIn(ECHO_PIN, HIGH, 30000);
  float cm = time / 58.2;
  int percent = round(100 - (cm - 5) * 100 / TANK_CM);
  return constrain(percent, 0, 100);
}

int nextFeeding(int now) {
  int best = -1;
  for (int i = 0; i < 3; i++) {
    if (feedTimes[i] > now && (best < 0 || feedTimes[i] < best)) best = feedTimes[i];
  }
  if (best >= 0) return best;
  best = feedTimes[0];           // nothing left today: the first one tomorrow
  for (int i = 1; i < 3; i++) if (feedTimes[i] < best) best = feedTimes[i];
  return best;
}

void sendStatus() {
  DateTime now = rtc.now();
  int m = now.hour() * 60 + now.minute();
  Serial1.println("Food left: " + String(foodPercent) + "% | Portion: " + String(grams) + " g | Next feeding: " + clockText(nextFeeding(m)));
}

void feed(String why) {
  if (foodPercent < 2) {
    Serial1.println("I cannot feed: the tank is empty. Please fill it.");
    line(3, "TANK IS EMPTY");
    delay(1500);
    return;
  }
  Serial.println("Feeding: " + why);
  line(3, ">> FEEDING " + String(grams) + " g");
  digitalWrite(MOTOR_EN, HIGH);
  analogWrite(LPWM, 0);
  analogWrite(RPWM, 200);        // start the spreader first
  delay(700);
  gate.write(85);                // open the gate under the tank
  delay(grams * 1000L / GRAMS_PER_SECOND);
  gate.write(0);                 // close it
  delay(900);                    // throw out the last food
  analogWrite(RPWM, 0);
  digitalWrite(MOTOR_EN, LOW);
  foodPercent = readFood();
  Serial1.println("Fish fed (" + why + "): " + String(grams) + " g | Food left: " + String(foodPercent) + "%");
}

void setThirdTime(int h, int m) {
  if (h > 23 || m > 59) {
    Serial1.println("That time is not possible. Example: /time 18:30");
    return;
  }
  feedTimes[2] = h * 60 + m;
  Serial1.println("Feeding time 3 is now " + clockText(feedTimes[2]));
}

void readTelegram() {
  if (!Serial1.available()) return;
  String msg = Serial1.readStringUntil('\n');
  msg.trim();
  Serial.println("Telegram: " + msg);
  if (msg == "/feed") feed("Telegram");
  else if (msg == "/status") sendStatus();
  else if (msg.startsWith("/amount ")) {
    grams = constrain(msg.substring(8).toInt(), 50, 1000);
    Serial1.println("Portion is now " + String(grams) + " g");
  } else if (msg.startsWith("/time ")) {
    int colon = msg.indexOf(':');
    setThirdTime(msg.substring(6, colon).toInt(), msg.substring(colon + 1).toInt());
  } else Serial1.println("Commands: /feed | /status | /amount 300 | /time 18:30");
}

void readKeypad() {
  char key = keypad.getKey();
  if (!key) return;
  if (typing && key >= '0' && key <= '9') {
    typed += key;
    if (typed.length() == 4) {
      typing = false;
      setThirdTime(typed.substring(0, 2).toInt(), typed.substring(2).toInt());
    }
  } else if (key == 'A') feed("button");
  else if (key == 'B') grams = grams >= 500 ? 100 : grams + 100;
  else if (key == 'C') { typing = true; typed = ""; }
  else if (key == 'D') sendStatus();
  else typing = false;
  lastUpdate = 0;
}

void setup() {
  Serial.begin(9600);
  Serial1.begin(9600);           // to the NodeMCU: TX1 = 18, RX1 = 19
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(RPWM, OUTPUT);
  pinMode(LPWM, OUTPUT);
  pinMode(MOTOR_EN, OUTPUT);
  gate.attach(SERVO_PIN);
  gate.write(0);
  lcd.init();
  lcd.backlight();
  if (!rtc.begin()) Serial.println("Clock not found");
  foodPercent = readFood();
  Serial.println("Fish feeder ready. Click key A to feed.");
  Serial1.println("Fish feeder is online.");
}

void loop() {
  readTelegram();
  readKeypad();

  DateTime now = rtc.now();
  int minutes = now.hour() * 60 + now.minute();
  for (int i = 0; i < 3; i++) {
    if (minutes == feedTimes[i] && lastFed != minutes) {
      lastFed = minutes;
      feed(clockText(minutes));
    }
  }
  if (minutes != lastFed) lastFed = -1;

  if (millis() - lastUpdate > 500 || lastUpdate == 0) {
    lastUpdate = millis();
    foodPercent = readFood();
    line(0, "FISH FEEDER " + two(now.hour()) + ":" + two(now.minute()) + ":" + two(now.second()));
    line(1, "Food " + String(foodPercent) + "%  Give " + String(grams) + "g");
    line(2, "Next feeding " + clockText(nextFeeding(minutes)));
    line(3, typing ? "Time 3 (HHMM): " + typed : "A=Feed B=g C=Time");
    if (foodPercent < 15 && !lowSent) {
      lowSent = true;
      Serial1.println("Warning: only " + String(foodPercent) + "% food left. Please fill the tank.");
    }
    if (foodPercent > 25) lowSent = false;
  }
  delay(20);
}`)) },
    { name: 'Function generator, oscilloscope and RC filter (no code)', panel: 'scope', make: () => (id = 0, build({
      bb: P('board', 0, 0), fg: P('fgen', 6, -10, { wave: 'square', freq: 1000, vpp: 5, offset: 0, duty: 50, on: true }), sc: P('scope', 32, -10, { tdiv: 2e-4, v1: 2, v2: 2, p1: 2, p2: -2, trig: 0 }),
      r1: P('resistor', 9, 5, { r: 1000 }), c1: P('ceramic', 13, 6, { u: .1 }),
    }, [['fg.OUT', 'a10', 'y'], ['fg.COM', 'T-9', 'k'], ['a16', 'T-16', 'k'], ['sc.CH1', 'b10', 'y'], ['sc.CH2', 'a14', 'b'], ['sc.GND', 'T-27', 'k']], String.raw`
// No code is needed: press Run.
// CH1 (yellow) is the signal from the function generator.
// CH2 (blue) is the same signal after R = 1 kohm and C = 100 nF.
// The capacitor needs time to charge, so the corners become round.
// Try a sine wave and turn the frequency up: above about 1.6 kHz
// (1 / (2 x pi x R x C)) CH2 gets smaller. That is a low-pass filter.
void setup() {}
void loop() {}`)) },
    { name: 'Diode rectifier on the oscilloscope (no code)', panel: 'scope', make: () => (id = 0, build({
      bb: P('board', 0, 0), fg: P('fgen', 6, -10, { wave: 'sine', freq: 50, vpp: 12, offset: 0, duty: 50, on: true }), sc: P('scope', 32, -10, { tdiv: 5e-3, v1: 5, v2: 5, p1: 2, p2: -2, trig: 0 }),
      d1: P('diode', 9, 5), rl: P('resistor', 13, 7, { r: 1000 }),
    }, [['fg.OUT', 'a10', 'y'], ['fg.COM', 'T-9', 'k'], ['a18', 'T-17', 'k'], ['sc.CH1', 'b10', 'y'], ['sc.CH2', 'a14', 'b'], ['sc.GND', 'T-27', 'k']], String.raw`
// No code is needed: press Run.
// CH1 is a 50 Hz sine wave. CH2 is after the diode: only the
// positive half gets through, and about 0.7 V is lost.
// Add a 100 uF capacitor from the resistor to GND to smooth it.
void setup() {}
void loop() {}`)) },
    { name: 'PWM on the oscilloscope', panel: 'scope', make: () => (id = 0, build({
      ...base(), r1: P('resistor', 19, 7, { r: 220 }), led: P('led', 23, 5, { color: 'blue' }), pot: P('pot', 39, 12, { pos: 30 }), sc: P('scope', 26, -10, { tdiv: 5e-4, v1: 1, p1: -1.6, on2: false, trig: 1.6 }),
    }, [...power, ['a9', 'a20', 'b'], ['a25', 'T-25', 'k'], ['a13', 'g42', 'o'], ['j40', 'B-40', 'k'], ['j44', 'B+44', 'r'], ['sc.CH1', 'b20', 'y'], ['sc.GND', 'T-34', 'k']], String.raw`
// analogWrite switches the pin on and off 1000 times a second.
// Turn the blue knob and watch the pulses get wider: the LED
// gets brighter because it is on for more of the time.
const int LED_PIN = 25;
const int KNOB_PIN = 34;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int value = analogRead(KNOB_PIN) / 16;   // 0 to 255
  analogWrite(LED_PIN, value);
  delay(20);
}`)) },
    { name: 'Buck converter 12 V to 5 V (TP3-C)', make: () => (id = 0, build({
      bb: P('board', 0, 0), ps: P('psu', -12, -4, { v: 12, lim: 1 }), fg: P('fgen', 6, -18, { wave: 'square', freq: 50000, vpp: 10, offset: -5, duty: 58, on: true }),
      sc: P('scope', 30, -20, { tdiv: 2e-5, v1: 5, v2: 2, p1: 1.4, p2: -2.5, ac1: false, ac2: false, trig: 6, src: 'CH1', edge: 'rise', cur: 'l1', idiv: .05, pi: -3.8 }),
      q1: P('pmos', 20, 5), r1: P('resistor', 16, 4, { r: 100 }), r2: P('resistor', 20, 3, { r: 10000 }), d1: P('diode', 17, 7, { kind: '1N5819' }),
      l1: P('inductor', 21, 6, { l: 1e-3 }), c1: P('cap', 25, 7, { u: 47 }), rl: P('resistor', 25, 5, { r: 100 }),
    }, [['ps.+', 'T+2', 'r'], ['ps.-', 'T-3', 'k'], ['d23', 'T+23', 'r'], ['b25', 'T+25', 'r'], ['fg.OUT', 'a17', 'y'], ['fg.COM', 'T+19', 'r'], ['a18', 'T-17', 'k'], ['a27', 'T-28', 'k'], ['a30', 'T-29', 'k'],
      ['sc.CH1', 'a22', 'y'], ['sc.CH2', 'b26', 'b'], ['sc.GND', 'T-35', 'k']], String.raw`
// Buck converter: 12 V in, about 5 V out. No code is needed: press Run.
//
// The function generator drives the P-MOSFET gate through R1 (100 ohm).
// Its COM is tied to +12 V, so its square wave swings the gate between
// 2 V (OUT at -10 V: MOSFET on) and 12 V (OUT at 0 V: MOSFET off).
// R2 (10 kohm) holds the gate at the source voltage, so the MOSFET is off
// when the generator is unplugged.
//
// 50 kHz, duty 58 % high, so the MOSFET is on for about 42 % of each period:
// Vout = D x Vin = 0.42 x 12 V = about 5 V. With duty 50 % you get about 5.8 V.
// L1 (1 mH) and C1 (47 uF) smooth the switched voltage, D1 (1N5819) carries
// the inductor current while the MOSFET is off, Rload is 100 ohm.
//
// The circuit runs in slow motion. Click the oscilloscope:
//   CH1 (yellow) = SW node, CH2 (blue) = Vout, pink = inductor current.
//   Set CH2 to AC and 5 mV/div to see the output ripple.
//   Set the time to 5 ms/div to watch Vout settle near 5 V.
void setup() {}
void loop() {}`)) },
  ];
}
