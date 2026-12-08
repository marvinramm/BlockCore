# Examples / Beispiele

Programs for BlockCore, each one `.xml` file with the program and its robot configuration.
**Open one:** copy the file into **Documents\BlockCore** (Linux: `~/Documents/BlockCore`); it appears under *my programs*.

Programme für BlockCore, jeweils eine `.xml`-Datei mit Programm und Roboterkonfiguration.
**Öffnen:** Datei nach **Dokumente\BlockCore** (Linux: `~/Documents/BlockCore`) kopieren; sie erscheint unter *meine Programme*.

The test programs for every single sensor are in BlockCore itself: **Examples** in the menu bar. /
Testprogramme für jeden einzelnen Sensor gibt es direkt in BlockCore: **Beispiele** in der Menüleiste.

- [Simple line follower (English)](#simple-line-follower-for-the-mibo-robot)
- [Einfacher Linienfolger (Deutsch)](#einfacher-linienfolger-für-den-mibo-roboter)
- [Full version with colour sensor and ultrasonic / Vollversion mit Farb- und Ultraschallsensor](#full-version--vollversion-miborobotlinefollowerxml)
- [Improved version: smoother, avoids obstacles / Verbesserte Version: ruhiger, weicht Hindernissen aus](#improved-version--verbesserte-version-miborobotlinefollowerplusxml)

---

## Simple line follower for the MiBo robot

**File:** [`MiboRobotLinefollowerSimple.xml`](MiboRobotLinefollowerSimple.xml)

Made for the [MiBo Educational Line Following Robot Kit](https://www.robotics-rosslight.de/shop/education-kits-robots-33/educational-line-following-robot-kit-2507)
(rosslight robotics / MikroMINT e.V.): a Funduino UNO R3 (Arduino Uno compatible), an L293D motor driver, **4 infrared line sensors
TCRT5000**, 2 DC gear motors and a caster wheel. The program only uses these parts.

![The program](images/linefollower-program.jpg)

### Wiring

![The robot configuration](images/linefollower-config.jpg)

Seen from behind, in driving direction, the four sensors sit in a row: **SL_A – SL_I – SR_I – SR_A**
(**S** = sensor, **L/R** = left/right, **A** = outer (*außen*), **I** = inner).

| Part | Name in the program | Pin |
|---|---|---|
| Left motor | `ML` | M1 |
| Right motor | `MR` | M2 |
| Line sensor left, outer | `SL_A` | A0 |
| Line sensor left, inner | `SL_I` | A1 |
| Line sensor right, inner | `SR_I` | A2 |
| Line sensor right, outer | `SR_A` | A3 |

If your robot is wired differently, change the pins in **ROBOT CONFIGURATION** – the program stays the same.

### How a line sensor works

The TCRT5000 sends invisible infrared light down to the floor and measures how much comes back.
A white floor reflects a lot → the sensor reports **1**. The black line swallows the light → the sensor reports **0**.
Each sensor has a small blue potentiometer: turn it until the LED on the sensor switches exactly when the sensor crosses the edge of the
line.

### The idea

The line should run **between the two inner sensors**. Then both inner sensors see the line and the robot drives straight on. If the
robot drifts away, one inner sensor loses the line and the robot steers back. In a sharp curve the line wanders all the way to an outer
sensor – then the robot turns on the spot.

### The rules

The loop checks the rules **from top to bottom, again and again**. The **first** rule that fits is done, the others are skipped
(*if … else if …*).

| # | Sensors | What it means | `drive` left / right | Movement |
|---|---|---|---|---|
| 1 | `SL_I` = 0 **and** `SR_I` = 0 | robot is on the line | 45 / 45 | straight on |
| 2 | `SL_A` = 0 | line is far left (sharp curve) | −40 / 40 | turn left on the spot |
| 3 | `SR_A` = 0 | line is far right | 40 / −40 | turn right on the spot |
| 4 | `SL_I` = 0 | line is a bit left | 0 / 45 | gently left |
| 5 | `SR_I` = 0 | line is a bit right | 45 / 0 | gently right |
| – | no sensor sees the line | – | – | **keeps the last movement** |

The last row is a trick: no rule fits, so nothing changes – the motors keep running as before. A robot that has just turned left keeps
turning left and finds the line again.

**Why this order?** At a crossing, both inner sensors see black: rule 1 comes first, so the robot drives straight across. The sharp turns
(2, 3) come before the gentle ones (4, 5): in a sharp curve the outer sensor is the more important one.

### The procedure `drive`

`drive left … right …` sets the speed of both motors in percent: **100** = full speed forwards, **0** = stop, **negative** = backwards.
A curve is just a speed difference: if the right wheel is faster than the left one, the robot turns left.

### Tasks

1. Drive faster: change all 45 to 60. What happens in the curves?
2. Swap rule 2 and rule 4. Does the robot still manage the sharp curves? Why not?
3. Finish line: add a rule at the very top – if **all four** sensors see black, `drive 0 / 0`.
4. Extension: with an ultrasonic sensor (trig 9, echo 10) the robot can stop in front of an obstacle – see the full version below.

### If something goes wrong

| Problem | Solution |
|---|---|
| The robot does not start | Put it on the line so that both inner sensors see it. |
| It only turns on the spot | An outer sensor always reports 0: adjust its potentiometer, check the cable (A0 / A3). |
| It turns the wrong way | A motor is connected the other way round: swap its two wires at M1 / M2. |
| It hardly moves | Battery low or speed too small: charge the battery or use 50–60 instead of 40–45. |
| It loses the line in curves | Drive slower (35) or make the curves wider. |

To see what the sensors report, copy the procedure `print` from the full version below into your program, call it in the loop and
open **robot → Serial Monitor**: it shows all four line sensors (0 = line, 1 = floor).

---

## Einfacher Linienfolger für den MiBo-Roboter

**Datei:** [`MiboRobotLinefollowerSimple.xml`](MiboRobotLinefollowerSimple.xml)

Gemacht für das [MiBo Educational Line Following Robot Kit](https://www.robotics-rosslight.de/shop/education-kits-robots-33/educational-line-following-robot-kit-2507)
(rosslight robotics / MikroMINT e.V.): ein Funduino UNO R3 (kompatibel zum Arduino Uno), ein L293D-Motortreiber, **4 Infrarot-
Liniensensoren TCRT5000**, 2 Getriebemotoren und ein Stützrad. Das Programm benutzt nur diese Teile.

![Das Programm](images/linefollower-program.jpg)

### Anschlüsse

![Die Roboterkonfiguration](images/linefollower-config.jpg)

Von hinten in Fahrtrichtung gesehen sitzen die vier Sensoren in einer Reihe: **SL_A – SL_I – SR_I – SR_A**
(**S** = Sensor, **L/R** = links/rechts, **A** = außen, **I** = innen).

| Teil | Name im Programm | Pin |
|---|---|---|
| Motor links | `ML` | M1 |
| Motor rechts | `MR` | M2 |
| Liniensensor links außen | `SL_A` | A0 |
| Liniensensor links innen | `SL_I` | A1 |
| Liniensensor rechts innen | `SR_I` | A2 |
| Liniensensor rechts außen | `SR_A` | A3 |

Ist dein Roboter anders verkabelt, ändere die Pins in der **ROBOTERKONFIGURATION** – das Programm bleibt gleich.

### So funktioniert ein Liniensensor

Der TCRT5000 schickt unsichtbares Infrarotlicht auf den Boden und misst, wie viel zurückkommt.
Weißer Boden wirft viel zurück → der Sensor meldet **1**. Die schwarze Linie schluckt das Licht → der Sensor meldet **0**.
Jeder Sensor hat ein kleines blaues Poti: Dreh daran, bis die LED am Sensor genau dann umschaltet, wenn der Sensor über den Rand der
Linie fährt.

### Die Idee

Die Linie soll **zwischen den beiden inneren Sensoren** liegen. Dann sehen beide inneren Sensoren die Linie und der Roboter fährt
geradeaus. Kommt er von der Linie ab, verliert ein innerer Sensor die Linie und der Roboter lenkt zurück. In einer engen Kurve wandert
die Linie bis zu einem äußeren Sensor – dann dreht sich der Roboter auf der Stelle.

### Die Regeln

Die Schleife prüft die Regeln **von oben nach unten, immer wieder**. Die **erste** Regel, die passt, wird ausgeführt, die anderen
werden übersprungen (*wenn … sonst wenn …*).

| # | Sensoren | Bedeutung | `drive` links / rechts | Bewegung |
|---|---|---|---|---|
| 1 | `SL_I` = 0 **und** `SR_I` = 0 | Roboter ist auf der Linie | 45 / 45 | geradeaus |
| 2 | `SL_A` = 0 | Linie ist weit links (enge Kurve) | −40 / 40 | auf der Stelle nach links drehen |
| 3 | `SR_A` = 0 | Linie ist weit rechts | 40 / −40 | auf der Stelle nach rechts drehen |
| 4 | `SL_I` = 0 | Linie ist etwas links | 0 / 45 | leicht nach links |
| 5 | `SR_I` = 0 | Linie ist etwas rechts | 45 / 0 | leicht nach rechts |
| – | kein Sensor sieht die Linie | – | – | **macht weiter wie zuletzt** |

Die letzte Zeile ist ein Trick: Keine Regel passt, also ändert sich nichts – die Motoren laufen weiter wie vorher. Ein Roboter, der
gerade nach links gedreht hat, dreht weiter nach links und findet die Linie wieder.

**Warum diese Reihenfolge?** An einer Kreuzung sehen beide inneren Sensoren Schwarz: Regel 1 kommt zuerst, also fährt der Roboter
geradeaus darüber. Die scharfen Kurven (2, 3) kommen vor den leichten (4, 5): In einer engen Kurve ist der äußere Sensor wichtiger.

### Die Funktion `drive`

`drive left … right …` stellt die Geschwindigkeit beider Motoren in Prozent ein: **100** = volle Fahrt vorwärts, **0** = Stopp,
**negativ** = rückwärts. Eine Kurve ist einfach ein Unterschied in der Geschwindigkeit: Dreht das rechte Rad schneller als das linke,
fährt der Roboter nach links.

### Aufgaben

1. Schneller fahren: Ändere alle 45 auf 60. Was passiert in den Kurven?
2. Tausche Regel 2 und Regel 4. Schafft der Roboter die engen Kurven noch? Warum nicht?
3. Ziellinie: Füge ganz oben eine Regel ein – wenn **alle vier** Sensoren Schwarz sehen, `drive 0 / 0`.
4. Erweiterung: Mit einem Ultraschallsensor (Trig 9, Echo 10) kann der Roboter vor einem Hindernis anhalten – siehe Vollversion unten.

### Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Der Roboter fährt nicht los | Stell ihn so auf die Linie, dass beide inneren Sensoren sie sehen. |
| Er dreht sich nur auf der Stelle | Ein äußerer Sensor meldet immer 0: Poti nachstellen, Kabel prüfen (A0 / A3). |
| Er dreht in die falsche Richtung | Ein Motor ist verkehrt herum angeschlossen: seine beiden Kabel an M1 / M2 tauschen. |
| Er bewegt sich kaum | Akku leer oder Geschwindigkeit zu klein: Akku laden oder 50–60 statt 40–45 nehmen. |
| Er verliert die Linie in Kurven | Langsamer fahren (35) oder die Kurven weiter machen. |

Was die Sensoren melden, siehst du so: Kopiere die Funktion `print` aus der Vollversion unten in dein Programm, ruf sie in der Schleife
auf und öffne **Roboter → Serial Monitor**: Sie zeigt alle vier Liniensensoren (0 = Linie, 1 = Boden).

---

## Full version / Vollversion: MiboRobotLinefollower.xml

**File / Datei:** [`MiboRobotLinefollower.xml`](MiboRobotLinefollower.xml) – for the MiBo robot with two extensions /
für den MiBo-Roboter mit zwei Erweiterungen (TCS34725 colour sensor / Farbsensor, HC-SR04 ultrasonic / Ultraschall).

| Part / Teil | Name | Pin |
|---|---|---|
| Left motor / Motor links | `ML` | M1 |
| Right motor / Motor rechts | `MR` | M2 |
| Line sensors / Liniensensoren | `SL_A`, `SL_I`, `SR_I`, `SR_A` | A0, A1, A2, A3 |
| Ultrasonic / Ultraschall | `U` | trig 9, echo 10 |
| TCS34725 colour sensor / Farbsensor | `F` | SDA A4, SCL A5 |

- Both inner sensors on the line: straight on; the longer the line is straight, the faster (40 up to 60, with a timer). /
  Beide inneren Sensoren auf der Linie: geradeaus; je länger die Linie gerade ist, desto schneller (40 bis 60, mit einem Timer).
- One inner sensor: steer back. / Ein innerer Sensor: zurücklenken.
- An outer sensor: sharp turn until the inner sensor finds the line again (at most 2 s). /
  Ein äußerer Sensor: scharfe Kurve, bis der innere Sensor die Linie wieder findet (höchstens 2 s).
- Red under the colour sensor: stop for 5 seconds, then drive on. / Rot unter dem Farbsensor: 5 Sekunden anhalten, dann weiterfahren.
- The procedure `print` (not called in the loop) sends all sensor values to the serial monitor. /
  Die Funktion `print` (nicht in der Schleife aufgerufen) schickt alle Sensorwerte an den Serial Monitor.

---

## Improved version / Verbesserte Version: MiboRobotLinefollowerPlus.xml

**File / Datei:** [`MiboRobotLinefollowerPlus.xml`](MiboRobotLinefollowerPlus.xml) – same robot and wiring as the full version /
gleicher Roboter und gleiche Anschlüsse wie die Vollversion.

What is different / Was anders ist:

- **Smoother:** when one inner sensor loses the line, the inner wheel keeps turning slowly (`steerSlow` = 15) instead of stopping. The
  robot steers back without swinging over the middle. /
  **Ruhiger:** Verliert ein innerer Sensor die Linie, dreht das innere Rad langsam weiter (`steerSlow` = 15) statt anzuhalten. Der
  Roboter lenkt zurück, ohne über die Mitte hinauszuschwingen.
- **Obstacles:** closer than `obstacleCm` (5 cm): back off, turn right, drive around the obstacle in an arc to the left, and at the
  line turn right until the robot points along it. Both wheels of the arc run well above stalling speed, so the arc is the same every
  time. The ultrasonic sensor is only read while the robot is centred on the line (a measurement makes the robot blind for up to 30 ms). /
  **Hindernisse:** näher als `obstacleCm` (5 cm): zurücksetzen, nach rechts drehen, im Bogen links um das Hindernis fahren und an der
  Linie nach rechts drehen, bis der Roboter längs auf ihr steht. Beide Räder laufen im Bogen deutlich schneller als die Anlaufgrenze der
  Motoren, so wird der Bogen jedes Mal gleich. Der Ultraschallsensor wird nur gelesen, wenn der Roboter mittig auf der Linie fährt (eine
  Messung macht ihn bis zu 30 ms blind).
- **Sharp corners, also below 90°:** in a corner sharper than 90° the inner sensor has already lost the line when the outer one finds
  the new one. Only then the robot backs up a bit (`cornerBackMs`) before it turns on the spot; otherwise the turn would miss the new
  line and the robot would turn all the way round. In normal curves it only brakes briefly, as in the full version. /
  **Enge Ecken, auch unter 90°:** In einer Ecke unter 90° hat der innere Sensor die Linie schon verloren, wenn der äußere die neue
  findet. Nur dann setzt der Roboter vor der Drehung ein Stück zurück (`cornerBackMs`); sonst würde die Drehung die neue Linie verpassen
  und er würde sich ganz umdrehen. In normalen Kurven bremst er nur kurz, wie in der Vollversion.
- **Settings at the start / Einstellungen am Anfang:**

| Variable | Value / Wert | Meaning / Bedeutung |
|---|---|---|
| `LINE` | 0 | what a line sensor reports on the black line / was ein Liniensensor auf der schwarzen Linie meldet |
| `speed` | 40 | speed on the line / Tempo auf der Linie |
| `maxSpeed` | 60 | speed on long straight lines / Tempo auf langen Geraden |
| `steerFast` | 45 | steering back: outer wheel / Zurücklenken: äußeres Rad |
| `steerSlow` | 15 | steering back: inner wheel (higher = smoother, lower = sharper) / Zurücklenken: inneres Rad (höher = ruhiger, niedriger = schärfer) |
| `obstacleCm` | 5 | distance to an obstacle in cm / Abstand zum Hindernis in cm |
| `cornerBackMs` | 150 | corner below 90°: back up first (more for very sharp corners) / Ecke unter 90°: erst zurücksetzen (mehr bei sehr spitzen Ecken) |
| `avoidTurnMs` | 450 | obstacle: turn right on the spot / Hindernis: auf der Stelle nach rechts drehen |
| `arcInner`, `arcOuter` | 25, 55 | obstacle: arc around it, left / right wheel (closer together = wider arc) / Hindernis: Bogen, linkes / rechtes Rad (näher beieinander = weiterer Bogen) |
| `rejoinMs` | 60 | obstacle: line found, drive on this long before turning onto it / Hindernis: Linie gefunden, so lange weiterfahren, dann auf die Linie drehen |

Red stop and the procedure `print` are the same as in the full version. /
Rot-Stopp und die Funktion `print` sind wie in der Vollversion.
