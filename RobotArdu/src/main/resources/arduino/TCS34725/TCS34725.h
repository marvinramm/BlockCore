#ifndef OPEN_ROBERTA_TCS34725_H
#define OPEN_ROBERTA_TCS34725_H

#include <Arduino.h>
#include <Wire.h>

/**
 * Minimal driver for the TCS34725 colour sensor (I2C address 0x29, SDA = A4, SCL = A5 on the Uno).
 *
 * The sensor measures for 154 ms and adjusts its gain (1x, 4x, 16x, 60x) itself, so that dark and bright surfaces are both measured with
 * a good resolution. Reading never waits: the sensor delivers a new measurement every 154 ms, in between (and while a new gain settles)
 * the last measurement is returned again. So the blocks can be used in a fast loop, e.g. by a line follower. colour() classifies the reading as red, green, white or black; every other reading is reported as "none".
 *
 * Everything brighter than whiteMinPercent is white: white is the brightest surface, and its colour shifts with the room light. Below it the
 * colour channels are compared after a white balance: the sensor sees much more green than red even on white paper (about 31 % red,
 * 45 % green, 39 % blue of the clear channel), so every channel is divided by its share on white first. A clear colour is recognised
 * before black, because a red or green surface may be dark, too.
 *
 * lightPercent() is independent of the gain: 100 % is the largest value the clear channel reaches with 4x gain and 50 ms integration time
 * (the scale of the first version of this driver), so the thresholds for black and white keep their meaning.
 */
class TCS34725 {
  public:
    TCS34725(float blackMaxPercent, float whiteMinPercent)
        : blackMaxPercent(blackMaxPercent), whiteMinPercent(whiteMinPercent), found(false), gainIndex(2), readingGainIndex(2), lastRead(0),
          gainChanged(0), c(0), r(0), g(0), b(0) {
    }

    void begin() {
        Wire.begin();
        write8(REG_ATIME, ATIME_154MS);
        write8(REG_CONTROL, GAIN_SETTINGS[this->gainIndex]);
        write8(REG_ENABLE, ENABLE_PON);
        delay(3);
        write8(REG_ENABLE, ENABLE_PON | ENABLE_AEN);
        delay(INTEGRATION_MS + 10);
        readRaw();
        this->lastRead = millis();
    }

    /**
     * Returns one of the given colour values: red, green, white, black or none (not recognised).
     */
    template <typename T>
    T colour(T red, T green, T white, T black, T none) {
        read();
        if ( !this->found ) {
            return none;
        }
        if ( this->c == 0 ) {
            return black;
        }
        // white first: white is the brightest surface, and its colour depends on the room light (the sensor works without its LED).
        // In warm light white paper looks red after the white balance (red 1.12 x green), so red was reported on white.
        if ( light() > this->whiteMinPercent ) {
            return white;
        }
        // white balanced channels: 1.0 means "as much as on white paper"
        double red_ = this->r / (this->c * WHITE_RED);
        double green_ = this->g / (this->c * WHITE_GREEN);
        double blue_ = this->b / (this->c * WHITE_BLUE);
        if ( light() >= MIN_COLOUR_LIGHT ) {
            if ( red_ > RED_FACTOR * green_ && red_ > RED_FACTOR * blue_ ) {
                return red;
            }
            // green paper reflects much blue, too: green is only a little stronger than blue, but clearly stronger than red.
            // Black has too little red as well, but green and blue are equal there.
            if ( green_ > GREEN_FACTOR * red_ && green_ > GREEN_OVER_BLUE * blue_ ) {
                return green;
            }
        }
        if ( light() < this->blackMaxPercent ) {
            return black;
        }
        return none;
    }

    /** Brightness (clear channel) in percent, see the class comment for the scale. */
    double lightPercent() {
        read();
        return light();
    }

    /** Share of the red channel of the overall light in percent. */
    double redPercent() {
        read();
        return channelPercent(this->r);
    }

    /** Share of the green channel of the overall light in percent. */
    double greenPercent() {
        read();
        return channelPercent(this->g);
    }

    /** Share of the blue channel of the overall light in percent. */
    double bluePercent() {
        read();
        return channelPercent(this->b);
    }

  private:
    static const uint8_t ADDRESS = 0x29;
    static const uint8_t COMMAND_BIT = 0x80;
    static const uint8_t AUTO_INCREMENT = 0x20;
    static const uint8_t REG_ENABLE = 0x00;
    static const uint8_t REG_ATIME = 0x01;
    static const uint8_t REG_CONTROL = 0x0F;
    static const uint8_t REG_CDATAL = 0x14;
    static const uint8_t ENABLE_PON = 0x01;
    static const uint8_t ENABLE_AEN = 0x02;
    // 64 integration cycles of 2.4 ms: 154 ms, the clear channel reaches 65535
    static const uint8_t ATIME_154MS = 0xC0;
    static const uint16_t INTEGRATION_MS = 154;
    static constexpr double MAX_COUNT = 65535.0;
    // reference of lightPercent(): maximum of the first driver version (4x gain, 50 ms = 21504 counts)
    static constexpr double REFERENCE_COUNT = 21504.0;
    static constexpr double REFERENCE_GAIN = 4.0;
    static constexpr double REFERENCE_MS = 50.0;
    // the gain is changed when the clear channel leaves this range
    static constexpr double LOW_LIMIT = 0.08 * 65535.0;
    static constexpr double HIGH_LIMIT = 0.80 * 65535.0;
    // share of the colour channels in the clear channel on white paper (measured with the sensor's LED)
    static constexpr double WHITE_RED = 0.313;
    static constexpr double WHITE_GREEN = 0.450;
    static constexpr double WHITE_BLUE = 0.386;
    // red: balanced red this much stronger than green and blue; green: balanced green this much stronger than red (and stronger than blue).
    // Checked with 61 readings of a real sensor (22 green, 19 red, 18 black, 2 white): all recognised.
    // Measured green / blue (balanced): green 1.040 - 1.083, black 1.001 - 1.010, white 0.997 - 1.001.
    static constexpr double RED_FACTOR = 1.06;
    static constexpr double GREEN_FACTOR = 1.10;
    static constexpr double GREEN_OVER_BLUE = 1.025;
    // below this brightness (in %) the channels are too noisy to tell colours
    static constexpr double MIN_COLOUR_LIGHT = 0.3;
    static const uint8_t GAIN_SETTINGS[4];
    static const uint8_t GAIN_FACTORS[4];

    const float blackMaxPercent;
    const float whiteMinPercent;
    bool found;
    uint8_t gainIndex;
    // gain of the measurement in c, r, g, b
    uint8_t readingGainIndex;
    unsigned long lastRead;
    unsigned long gainChanged;
    uint16_t c;
    uint16_t r;
    uint16_t g;
    uint16_t b;

    /**
     * reads a new measurement if the sensor has one, without waiting. If it is too dark or too bright, the gain is changed: the
     * measurements of the next two cycles may still use the old gain, so the last measurement is kept until the new gain is in use.
     */
    void read() {
        unsigned long now = millis();
        if ( now - this->gainChanged < 2 * INTEGRATION_MS + 10 || (this->found && now - this->lastRead < INTEGRATION_MS) ) {
            return;
        }
        readRaw();
        this->lastRead = now;
        if ( !this->found ) {
            return;
        }
        uint8_t wanted = this->gainIndex;
        if ( this->c < LOW_LIMIT && wanted < 3 ) {
            wanted++;
        } else if ( this->c > HIGH_LIMIT && wanted > 0 ) {
            wanted--;
        }
        if ( wanted != this->gainIndex ) {
            this->gainIndex = wanted;
            write8(REG_CONTROL, GAIN_SETTINGS[wanted]);
            this->gainChanged = now;
        }
    }

    void readRaw() {
        Wire.beginTransmission(ADDRESS);
        Wire.write(COMMAND_BIT | AUTO_INCREMENT | REG_CDATAL);
        if ( Wire.endTransmission() != 0 || Wire.requestFrom(ADDRESS, (uint8_t) 8) != 8 ) {
            this->found = false;
            this->c = this->r = this->g = this->b = 0;
            return;
        }
        this->found = true;
        this->readingGainIndex = this->gainIndex;
        this->c = read16FromWire();
        this->r = read16FromWire();
        this->g = read16FromWire();
        this->b = read16FromWire();
    }

    double light() const {
        double reference = this->c * (REFERENCE_GAIN / GAIN_FACTORS[this->readingGainIndex]) * (REFERENCE_MS / INTEGRATION_MS);
        double percent = reference * 100.0 / REFERENCE_COUNT;
        return percent > 100.0 ? 100.0 : percent;
    }

    double channelPercent(uint16_t channel) const {
        if ( this->c == 0 ) {
            return 0.0;
        }
        double percent = channel * 100.0 / this->c;
        return percent > 100.0 ? 100.0 : percent;
    }

    static uint16_t read16FromWire() {
        uint16_t low = Wire.read();
        uint16_t high = Wire.read();
        return (high << 8) | low;
    }

    static void write8(uint8_t reg, uint8_t value) {
        Wire.beginTransmission(ADDRESS);
        Wire.write(COMMAND_BIT | reg);
        Wire.write(value);
        Wire.endTransmission();
    }
};

const uint8_t TCS34725::GAIN_SETTINGS[4] = {0x00, 0x01, 0x02, 0x03};
const uint8_t TCS34725::GAIN_FACTORS[4] = {1, 4, 16, 60};

#endif
