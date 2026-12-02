#!/usr/bin/env python3
"""
BlockCore: generates the example programs of the menu "Examples" (blockcore.js) -> <output dir>/index.json and one .xml per example.

Every example tests one sensor: the robot configuration contains only this sensor, the program prints all its values with a label to the
serial monitor twice per second (robot -> Serial Monitor). The pins are free on an Arduino Uno / Nano with the L293D motor shield
(2, 9, 10, A0-A3; I2C on A4 / A5), so that the motor shield can stay on.

Usage: generate.py <output dir>       (called by common.sh while building; python 3, standard library only)
"""

import json
import os
import sys
from xml.sax.saxutils import escape

NS = 'http://de.fhg.iais.roberta.blockly'

# id, configuration block, its fields (NAME first), the sensor block (robSensors_<sensor>_getSample), the values to print
# (mode, label de, label en), title de / en, wiring de / en
EXAMPLES = [
    {
        'id': 'ultrasonic',
        'conf': ('robConf_ultrasonic', [('NAME', 'U'), ('TRIG', '9'), ('ECHO', '10')]),
        'sensor': 'ultrasonic',
        'values': [('DISTANCE', 'Abstand (cm)', 'Distance (cm)')],
        'title': ('Ultraschallsensor (HC-SR04)', 'Ultrasonic sensor (HC-SR04)'),
        'wiring': ('Trig → 9, Echo → 10, VCC → 5V, GND → GND. Am Motor-Shield: SERVO_2 = 9, SER1 = 10. 400 cm = kein Echo.',
                   'Trig → 9, echo → 10, VCC → 5V, GND → GND. On the motor shield: SERVO_2 = 9, SER1 = 10. 400 cm = no echo.'),
    },
    {
        'id': 'colour',
        'conf': ('robConf_tcs34725', [('NAME', 'F'), ('TCS34725_BLACK', '2.7'), ('TCS34725_WHITE', '2.7')]),
        'sensor': 'tcs34725',
        'colour': True,
        'values': [('LIGHT', 'Helligkeit (%)', 'Light (%)'), ('REDCHANNEL', 'Rot (%)', 'Red (%)'), ('GREENCHANNEL', 'Grün (%)', 'Green (%)'),
                   ('BLUECHANNEL', 'Blau (%)', 'Blue (%)')],
        'title': ('Farbsensor (TCS34725)', 'Colour sensor (TCS34725)'),
        'wiring': ('SDA → A4, SCL → A5, VIN → 5V, GND → GND. Etwa 1 cm über dem Untergrund, die LED muss leuchten.',
                   'SDA → A4, SCL → A5, VIN → 5V, GND → GND. About 1 cm above the surface, the LED must be on.'),
    },
    {
        'id': 'gyro',
        'conf': ('robConf_mpu6050', [('NAME', 'G')]),
        'sensor': 'mpu6050',
        'values': [('ROLL', 'Neigung seitlich (°)', 'Roll (°)'), ('PITCH', 'Neigung vor/zurück (°)', 'Pitch (°)'),
                   ('GYRO_X', 'Drehung X (°/s)', 'Rotation X (°/s)'), ('GYRO_Y', 'Drehung Y (°/s)', 'Rotation Y (°/s)'),
                   ('GYRO_Z', 'Drehung Z (°/s)', 'Rotation Z (°/s)'), ('ACCEL_X', 'Beschleunigung X (g)', 'Acceleration X (g)'),
                   ('ACCEL_Y', 'Beschleunigung Y (g)', 'Acceleration Y (g)'), ('ACCEL_Z', 'Beschleunigung Z (g)', 'Acceleration Z (g)'),
                   ('TEMPERATURE', 'Temperatur Chip (°C)', 'Chip temperature (°C)')],
        'title': ('Gyro- und Beschleunigungssensor (MPU6050)', 'Gyro and acceleration sensor (MPU6050)'),
        'wiring': ('SDA → A4, SCL → A5, VCC → 5V, GND → GND. Beim Start still liegen lassen (Kalibrierung).',
                   'SDA → A4, SCL → A5, VCC → 5V, GND → GND. Keep it still while the program starts (calibration).'),
    },
    {
        'id': 'joystick',
        'conf': ('robConf_analogjoystick', [('NAME', 'J'), ('VRX', 'A0'), ('VRY', 'A1'), ('SW', '2')]),
        'sensor': 'analogjoystick',
        'values': [('X', 'X (%)', 'X (%)'), ('Y', 'Y (%)', 'Y (%)'), ('PRESSED', 'Gedrückt', 'Pressed')],
        'title': ('Joystick (analog)', 'Joystick (analog)'),
        'wiring': ('VRx → A0, VRy → A1, SW → 2, +5V → 5V, GND → GND.', 'VRx → A0, VRy → A1, SW → 2, +5V → 5V, GND → GND.'),
    },
    {
        'id': 'ds18b20',
        'conf': ('robConf_ds18b20', [('NAME', 'T'), ('INPUT', '2')]),
        'sensor': 'ds18b20',
        'values': [('TEMPERATURE', 'Temperatur (°C)', 'Temperature (°C)')],
        'title': ('Temperaturfühler (DS18B20)', 'Temperature probe (DS18B20)'),
        'wiring': ('Daten (gelb) → 2, rot → 5V, schwarz → GND, 4,7 kΩ zwischen Daten und 5V.',
                   'Data (yellow) → 2, red → 5V, black → GND, 4.7 kΩ between data and 5V.'),
    },
    {
        'id': 'infrared',
        'conf': ('robConf_infrared', [('NAME', 'I'), ('OUTPUT', '2')]),
        'sensor': 'infrared',
        'values': [('VALUE', 'Wert', 'Value'), ('PRESENCE', 'Erkannt', 'Detected')],
        'title': ('Infrarot-Sensor (Linie / Hindernis)', 'Infrared sensor (line / obstacle)'),
        'wiring': ('OUT → 2, VCC → 5V, GND → GND. Die Empfindlichkeit stellst du am Poti des Moduls ein.',
                   'OUT → 2, VCC → 5V, GND → GND. Set the sensitivity with the potentiometer on the module.'),
    },
    {
        'id': 'pins',
        'conf': [('robConf_digitalout', [('NAME', 'D'), ('PIN_PULL', 'PIN_PULL_NONE'), ('OUTPUT', '2')]),
                 ('robConf_analogout', [('NAME', 'A'), ('OUTPUT', 'A0')])],
        'reads': [('out', 'D', 'DIGITAL', 'Pin 2 (digital)', 'Pin 2 (digital)'), ('out', 'A', 'ANALOG', 'Pin A0 (analog)', 'Pin A0 (analog)')],
        'title': ('Pins auslesen (digital 2, analog A0)', 'Read pins (digital 2, analog A0)'),
        'wiring': ('Beliebiger Sensor mit digitalem Ausgang an 2, mit analogem Ausgang an A0. Digital: 0 oder 1, analog: 0 … 1023.',
                   'Any sensor with a digital output on 2, with an analog output on A0. Digital: 0 or 1, analog: 0 … 1023.'),
    },
    {
        'id': 'key',
        'conf': ('robConf_key', [('NAME', 'T'), ('PIN1', '2')]),
        'sensor': 'key',
        'values': [('PRESSED', 'Gedrückt', 'Pressed')],
        'title': ('Taster', 'Push button'),
        'wiring': ('Ein Beinchen → 2, das andere → 5V, 10 kΩ von 2 nach GND (oder ein Taster-Modul: S → 2).',
                   'One leg → 2, the other → 5V, 10 kΩ from 2 to GND (or a button module: S → 2).'),
    },
    {
        'id': 'potentiometer',
        'conf': ('robConf_potentiometer', [('NAME', 'P'), ('OUTPUT', 'A0')]),
        'sensor': 'potentiometer',
        'values': [('VALUE', 'Wert', 'Value')],
        'title': ('Potentiometer (Drehregler)', 'Potentiometer'),
        'wiring': ('Mitte → A0, außen → 5V und GND.', 'Middle → A0, outer pins → 5V and GND.'),
    },
    {
        'id': 'light',
        'conf': ('robConf_light', [('NAME', 'L'), ('OUTPUT', 'A0')]),
        'sensor': 'light',
        'values': [('LIGHT', 'Helligkeit', 'Light')],
        'title': ('Lichtsensor (Fotowiderstand)', 'Light sensor (photo resistor)'),
        'wiring': ('S → A0, + → 5V, - → GND.', 'S → A0, + → 5V, - → GND.'),
    },
    {
        'id': 'humidity',
        'conf': ('robConf_humidity', [('NAME', 'H'), ('OUTPUT', '2')]),
        'sensor': 'humidity',
        'values': [('HUMIDITY', 'Luftfeuchtigkeit (%)', 'Humidity (%)'), ('TEMPERATURE', 'Temperatur (°C)', 'Temperature (°C)')],
        'title': ('Luftfeuchtigkeit und Temperatur (DHT11)', 'Humidity and temperature (DHT11)'),
        'wiring': ('S / DATA → 2, + → 5V, - → GND.', 'S / DATA → 2, + → 5V, - → GND.'),
    },
    {
        'id': 'temperature',
        'conf': ('robConf_temperature', [('NAME', 'T'), ('OUTPUT', 'A0')]),
        'sensor': 'temperature',
        'values': [('VALUE', 'Temperatur', 'Temperature')],
        'title': ('Temperatursensor (analog)', 'Temperature sensor (analog)'),
        'wiring': ('S → A0, + → 5V, - → GND.', 'S → A0, + → 5V, - → GND.'),
    },
    {
        'id': 'moisture',
        'conf': ('robConf_moisture', [('NAME', 'M'), ('S', 'A0')]),
        'sensor': 'moisture',
        'values': [('VALUE', 'Bodenfeuchtigkeit', 'Soil moisture')],
        'title': ('Bodenfeuchtigkeit', 'Soil moisture'),
        'wiring': ('S / AO → A0, + → 5V, - → GND.', 'S / AO → A0, + → 5V, - → GND.'),
    },
    {
        'id': 'motion',
        'conf': ('robConf_motion', [('NAME', 'B'), ('OUTPUT', '2')]),
        'sensor': 'motion',
        'values': [('PRESENCE', 'Bewegung erkannt', 'Motion detected')],
        'title': ('Bewegungsmelder (PIR)', 'Motion sensor (PIR)'),
        'wiring': ('OUT → 2, VCC → 5V, GND → GND. Nach dem Einschalten etwa 1 Minute warten.',
                   'OUT → 2, VCC → 5V, GND → GND. Wait about 1 minute after switching on.'),
    },
    {
        'id': 'drop',
        'conf': ('robConf_drop', [('NAME', 'R'), ('S', 'A0')]),
        'sensor': 'drop',
        'values': [('VALUE', 'Regen / Wasser', 'Rain / water')],
        'title': ('Regensensor', 'Rain sensor'),
        'wiring': ('AO → A0, + → 5V, - → GND.', 'AO → A0, + → 5V, - → GND.'),
    },
    {
        'id': 'pulse',
        'conf': ('robConf_pulse', [('NAME', 'P'), ('S', 'A0')]),
        'sensor': 'pulse',
        'values': [('VALUE', 'Puls-Signal', 'Pulse signal')],
        'title': ('Pulssensor', 'Pulse sensor'),
        'wiring': ('S → A0, + → 5V, - → GND.', 'S → A0, + → 5V, - → GND.'),
    },
    {
        'id': 'rfid',
        'conf': ('robConf_rfid', [('NAME', 'R'), ('RST', '9'), ('SDA', '10')]),
        'sensor': 'rfid',
        'values': [('PRESENCE', 'Karte da', 'Card present'), ('IDONE', 'Karten-ID', 'Card ID')],
        'title': ('RFID-Leser (RC522)', 'RFID reader (RC522)'),
        'wiring': ('SDA → 10, SCK → 13, MOSI → 11, MISO → 12, RST → 9, 3.3V → 3.3V, GND → GND. Nicht zusammen mit dem Motor-Shield (Pins 11, 12).',
                   'SDA → 10, SCK → 13, MOSI → 11, MISO → 12, RST → 9, 3.3V → 3.3V, GND → GND. Not together with the motor shield (pins 11, 12).'),
    },
]

# the colours of the TCS34725 block (the colour picker of the lab), with the text printed for each
COLOURS = [('#cc0000', 'ROT', 'RED'), ('#33cc00', 'GRÜN', 'GREEN'), ('#ffffff', 'WEISS', 'WHITE'), ('#000000', 'SCHWARZ', 'BLACK')]


class Ids:
    def __init__(self, prefix):
        self.prefix = prefix
        self.count = 0

    def __call__(self):
        self.count += 1
        return '%s-%d' % (self.prefix, self.count)


def field(name, value):
    return '<field name="%s">%s</field>' % (name, escape(value))


def text(ids, value):
    return '<block type="text" id="%s" intask="true">%s</block>' % (ids(), field('TEXT', value))


def number(ids, value):
    return '<block type="math_number" id="%s" intask="true">%s</block>' % (ids(), field('NUM', str(value)))


def sensor(ids, kind, port, mode):
    return ('<block type="robSensors_%s_getSample" id="%s" intask="true"><mutation mode="%s"></mutation>%s%s%s</block>'
            % (kind, ids(), mode, field('MODE', mode), field('SENSORPORT', port), field('SLOT', '')))


def serial_print(ids, value):
    return '<block type="robActions_serial_print" id="%s" intask="true"><value name="OUT">%s</value></block>' % (ids(), value)


def join(ids, first, second):
    return ('<block type="robText_join" id="%s" intask="true"><mutation items="2"></mutation><value name="ADD0">%s</value>'
            '<value name="ADD1">%s</value></block>' % (ids(), first, second))


def colour_lines(ids, port, lang):
    """if colour = red: print "Farbe: ROT" else if ... else print "Farbe: UNBEKANNT" """
    word = 'Farbe' if lang == 'de' else 'Colour'
    unknown = 'UNBEKANNT' if lang == 'de' else 'UNKNOWN'
    parts = ['<block type="robControls_ifElse" id="%s" intask="true"><mutation elseif="%d" else="1"></mutation><repetitions>'
             % (ids(), len(COLOURS) - 1)]
    for i, (colour, de, en) in enumerate(COLOURS):
        compare = ('<block type="logic_compare" id="%s" intask="true">%s<value name="A">%s</value><value name="B">'
                   '<block type="robColour_picker" id="%s" intask="true">%s</block></value></block>'
                   % (ids(), field('OP', 'EQ'), sensor(ids, 'tcs34725', port, 'COLOUR'), ids(), field('COLOUR', colour)))
        parts.append('<value name="IF%d">%s</value><statement name="DO%d">%s</statement>'
                     % (i, compare, i, serial_print(ids, text(ids, '%s: %s' % (word, de if lang == 'de' else en)))))
    parts.append('<statement name="ELSE">%s</statement></repetitions></block>' % serial_print(ids, text(ids, '%s: %s' % (word, unknown))))
    return ''.join(parts)


def program(example, lang):
    ids = Ids(example['id'])
    conf = example['conf'] if isinstance(example['conf'], list) else [example['conf']]
    reads = example.get('reads') or [(example['sensor'], conf[0][1][0][1], mode, de, en) for mode, de, en in example['values']]
    lines = []
    if example.get('colour'):
        lines.append(colour_lines(ids, conf[0][1][0][1], lang))
    for kind, port, mode, de, en in reads:
        lines.append(serial_print(ids, join(ids, text(ids, '%s: ' % (de if lang == 'de' else en)), sensor(ids, kind, port, mode))))
    lines.append(serial_print(ids, text(ids, '')))
    lines.append('<block type="robControls_wait_time" id="%s" intask="true"><value name="WAIT">%s</value></block>' % (ids(), number(ids, 500)))
    block_set = '<block_set xmlns="%s" robottype="arduino" xmlversion="3.1" description="" tags="">' % NS
    prog = ('<instance x="40" y="40"><block type="robControls_start_ardu" id="start" intask="true" deletable="false">'
            '<mutation declare="false"></mutation><field name="DEBUG"></field></block>'
            '<block type="robControls_loopForever_ardu" id="forever" intask="true" deletable="false" movable="false">'
            '<statement name="DO">%s</statement></block></instance>' % ''.join(lines))
    confs = ''
    for i, (block, fields) in enumerate(conf):
        confs += ('<instance x="%d" y="60"><block type="%s" id="%s-conf-%d" intask="true">%s</block></instance>'
                  % (60 + 300 * i, block, example['id'], i, ''.join(field(name, value) for name, value in fields)))
    confs += '<instance x="%d" y="320"><block type="robConf_robot" id="robot" intask="false" deletable="false">%s</block></instance>' % (
        60, field('ROBOT', 'undefined'))
    return ('<export xmlns="%s"><program>%s%s</block_set></program><config>%s%s</block_set></config></export>'
            % (NS, block_set, prog, block_set, confs))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    index = []
    for example in EXAMPLES:
        entry = {'id': example['id'], 'title': {}, 'wiring': {}, 'file': {}}
        for i, lang in enumerate(('de', 'en')):
            name = '%s-%s.xml' % (example['id'], lang)
            with open(os.path.join(out, name), 'w', encoding='utf-8', newline='\n') as f:
                f.write(program(example, lang))
            entry['title'][lang] = example['title'][i]
            entry['wiring'][lang] = example['wiring'][i]
            entry['file'][lang] = name
        index.append(entry)
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('%d examples -> %s' % (len(index), out))


if __name__ == '__main__':
    main()
