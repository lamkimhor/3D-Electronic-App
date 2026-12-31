// Your own projects. Each one shows in the project list of the lab, under "My own projects".
//
// To add one: build it in the lab, press "Save / load", then "Copy for GitHub".
// Paste it on the empty line below, and change 'New project' to the name you want.
var MY_PROJECTS = [
  // PASTE NEW PROJECTS BELOW THIS LINE

  { name: 'My first project: blink', project: {"parts":[{"id":"bb","type":"board","x":0,"y":0,"rot":0,"props":{}},{"id":"esp","type":"esp32","x":1,"y":4,"rot":0,"props":{}},{"id":"r1","type":"resistor","x":19,"y":7,"rot":0,"props":{"r":220}},{"id":"led","type":"led","x":23,"y":5,"rot":0,"props":{"color":"red"}}],"wires":[{"id":"w0","a":["bb","a2"],"b":["bb","T+2"],"color":"#d3302f"},{"id":"w1","a":["bb","a3"],"b":["bb","T-3"],"color":"#23262a"},{"id":"w2","a":["bb","j2"],"b":["bb","B+2"],"color":"#d3302f"},{"id":"w3","a":["bb","j3"],"b":["bb","B-3"],"color":"#23262a"},{"id":"w4","a":["bb","a4"],"b":["bb","a20"],"color":"#e8b800"},{"id":"w5","a":["bb","a25"],"b":["bb","T-25"],"color":"#23262a"}],"code":"// My first project: change me!\n#define LED_PIN 13\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(LED_PIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_PIN, HIGH);\n  Serial.println(\"on\");\n  delay(500);\n  digitalWrite(LED_PIN, LOW);\n  Serial.println(\"off\");\n  delay(500);\n}\n"} },
];
