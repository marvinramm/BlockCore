# Examples

Programs for BlockCore, each one `.xml` file with the program and its robot configuration.

**Open one:** copy the file into **Documents\BlockCore** (Linux: `~/Documents/BlockCore`); it appears under *my programs*.

## MiboRobotLinefollower.xml

Line follower for an Arduino with an L293D motor shield.

| Part | Name in the program | Connection |
|---|---|---|
| Left motor | `ML` | M1 |
| Right motor | `MR` | M2 |
| Line sensor, left outer | `SL_A` | A0 |
| Line sensor, left inner | `SL_I` | A1 |
| Line sensor, right inner | `SR_I` | A2 |
| Line sensor, right outer | `SR_A` | A3 |
| Ultrasonic sensor | `U` | trig 9, echo 10 |
| TCS34725 colour sensor | `F` | SDA A4, SCL A5 |

What it does:

- both inner sensors on the line: drive straight on; the longer the line is straight, the faster (40 up to 60)
- only one inner sensor on the line: steer back towards it
- an outer sensor on the line (and the other outer one not): sharp turn, until the inner sensor finds the line again (at most 2 s)
- red under the colour sensor: stop for 5 seconds, then drive on

The procedure `print` (not called in the main loop) sends all sensor values to the serial monitor – useful to check the sensors.
