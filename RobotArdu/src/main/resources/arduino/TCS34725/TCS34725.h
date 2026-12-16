#ifndef OPEN_ROBERTA_TCS34725_H
#define OPEN_ROBERTA_TCS34725_H

#include <Arduino.h>
#include <Wire.h>
#include <math.h>
#include <avr/pgmspace.h>

/**
 * Minimal driver for the TCS34725 colour sensor (I2C address 0x29, SDA = A4, SCL = A5 on the Uno).
 *
 * Settings (robot configuration): the integration time (24 ... 614 ms, default 154 ms), the gain (automatic or 1x, 4x, 16x, 60x) and the
 * number of measurements that are averaged (1, 2, 4, 8). With the automatic gain the sensor adjusts it itself, so that dark and bright
 * surfaces are both measured with a good resolution. Reading never waits: the sensor delivers a new measurement after every integration
 * time, in between (and while a new gain settles) the last measurement is returned again. So the blocks can be used in a fast loop, e.g. by
 * a line follower. Averaging smooths the values (exponential average over about n measurements): steadier, but slower to follow.
 *
 * colour() classifies the reading as red, green, white or black; every other reading is reported as "none".
 * Everything brighter than whiteMinPercent is white: white is the brightest surface, and its colour shifts with the room light. Below it the
 * colour channels are compared after a white balance: the sensor sees much more green than red even on white paper (about 31 % red,
 * 45 % green, 39 % blue of the clear channel), so every channel is divided by its share on white first. A clear colour is recognised
 * before black, because a red or green surface may be dark, too.
 *
 * ralCode() recognises any RAL Classic colour: it returns the number of the RAL colour that is nearest to the reading (e.g. 3020 for
 * traffic red), or 0 if none is within the tolerance. The colours to choose from can be given in the robot configuration (e.g. only the
 * colours of a track), otherwise all 215 RAL Classic colours are compared. The reading is white balanced, its brightness is related to
 * the brightness of white paper (whiteRefPercent; 0: estimated from whiteMinPercent) and converted to CIELAB, the colour space of the
 * RAL values. The distance counts differences in lightness half (the brightness depends on the distance of the sensor).
 *
 * lightPercent() is independent of the gain and the integration time: 100 % is the largest value the clear channel reaches with 4x gain
 * and 50 ms integration time (the scale of the first version of this driver), so the thresholds for black and white keep their meaning.
 */
class TCS34725 {
  public:
    /**
     * @param integrationMs 24, 50, 101, 154, 307 or 614 (other values: the next possible one)
     * @param gain 0 = automatic, else 1, 4, 16 or 60
     * @param samples measurements to average: 1 (none), 2, 4 or 8
     * @param whiteRefPercent brightness (lightPercent) of white paper, 0: estimated from whiteMinPercent
     * @param ralTolerance largest colour distance that still counts as the RAL colour
     * @param ralCodes the RAL colours to choose from (in program memory), nullptr: all
     */
    TCS34725(float blackMaxPercent, float whiteMinPercent, uint16_t integrationMs = 154, uint8_t gain = 0, uint8_t samples = 1,
             float whiteRefPercent = 0, float ralTolerance = 30, const uint16_t *ralCodes = nullptr, uint8_t ralCount = 0)
        : blackMaxPercent(blackMaxPercent), whiteMinPercent(whiteMinPercent), whiteRefPercent(whiteRefPercent), ralTolerance(ralTolerance),
          ralCodes(ralCodes), ralCount(ralCount), samples(samples < 1 ? 1 : samples), autoGain(gain == 0), found(false), gainIndex(2),
          readingGainIndex(2), lastRead(0), gainChanged(0), measured(0), c(0), r(0), g(0), b(0) {
        // integration cycles of 2.4 ms
        this->cycles = integrationMs <= 24 ? 10 : integrationMs <= 50 ? 21 : integrationMs <= 101 ? 42 : integrationMs <= 154 ? 64 : integrationMs <= 307 ? 128 : 255;
        this->integrationMs = (uint16_t) (this->cycles * 2.4 + 0.5);
        this->maxCount = this->cycles >= 64 ? 65535.0 : this->cycles * 1024.0;
        if ( !this->autoGain ) {
            this->gainIndex = gain >= 60 ? 3 : gain >= 16 ? 2 : gain >= 4 ? 1 : 0;
            this->readingGainIndex = this->gainIndex;
        }
    }

    void begin() {
        Wire.begin();
        write8(REG_ATIME, (uint8_t) (256 - this->cycles));
        write8(REG_CONTROL, GAIN_SETTINGS[this->gainIndex]);
        write8(REG_ENABLE, ENABLE_PON);
        delay(3);
        write8(REG_ENABLE, ENABLE_PON | ENABLE_AEN);
        delay(this->integrationMs + 10);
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
        if ( this->c <= 0 ) {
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

    /** Number of the nearest RAL Classic colour (e.g. 3020), 0 if no RAL colour is within the tolerance. */
    uint16_t ralCode() {
        read();
        if ( !this->found || this->c <= 0 ) {
            return 0;
        }
        double white = this->whiteRefPercent > 0 ? this->whiteRefPercent : this->whiteMinPercent * 1.25;
        if ( white <= 0 ) {
            return 0;
        }
        // reflectance relative to white paper, per channel: white balanced channels with the lightness of the reading
        double redShare = this->r / (this->c * WHITE_RED);
        double greenShare = this->g / (this->c * WHITE_GREEN);
        double blueShare = this->b / (this->c * WHITE_BLUE);
        double luminance = 0.2126 * redShare + 0.7152 * greenShare + 0.0722 * blueShare;
        if ( luminance <= 0 ) {
            return 0;
        }
        double y = lightUnlimited() / white / luminance;
        double red = redShare * y, green = greenShare * y, blue = blueShare * y;
        // linear sRGB -> CIE XYZ (D65) -> CIELAB
        double fx = labF((0.4124 * red + 0.3576 * green + 0.1805 * blue) / 0.95047);
        double fy = labF(0.2126 * red + 0.7152 * green + 0.0722 * blue);
        double fz = labF((0.0193 * red + 0.1192 * green + 0.9505 * blue) / 1.08883);
        double lightness = 116.0 * fy - 16.0;
        double a = 500.0 * (fx - fy);
        double bValue = 200.0 * (fy - fz);
        uint16_t best = 0;
        double bestDistance = this->ralTolerance * this->ralTolerance;
        for ( uint8_t i = 0; i < RAL_COUNT; i++ ) {
            uint16_t code = pgm_read_word(&RAL_COLOURS[i].code);
            if ( this->ralCodes != nullptr && !isWanted(code) ) {
                continue;
            }
            double dL = (lightness - (int8_t) pgm_read_byte(&RAL_COLOURS[i].lightness)) / 2.0;
            double da = a - (int8_t) pgm_read_byte(&RAL_COLOURS[i].a);
            double db = bValue - (int8_t) pgm_read_byte(&RAL_COLOURS[i].b);
            double distance = dL * dL + da * da + db * db;
            if ( distance <= bestDistance ) {
                bestDistance = distance;
                best = code;
            }
        }
        return best;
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
    struct RalColour {
        uint16_t code;
        int8_t lightness;
        int8_t a;
        int8_t b;
    };
    static const uint8_t RAL_COUNT = 215;
    static const RalColour RAL_COLOURS[RAL_COUNT];

    static const uint8_t ADDRESS = 0x29;
    static const uint8_t COMMAND_BIT = 0x80;
    static const uint8_t AUTO_INCREMENT = 0x20;
    static const uint8_t REG_ENABLE = 0x00;
    static const uint8_t REG_ATIME = 0x01;
    static const uint8_t REG_CONTROL = 0x0F;
    static const uint8_t REG_CDATAL = 0x14;
    static const uint8_t ENABLE_PON = 0x01;
    static const uint8_t ENABLE_AEN = 0x02;
    // reference of lightPercent(): maximum of the first driver version (4x gain, 50 ms = 21504 counts)
    static constexpr double REFERENCE_COUNT = 21504.0;
    static constexpr double REFERENCE_GAIN = 4.0;
    static constexpr double REFERENCE_MS = 50.0;
    // the automatic gain is changed when the clear channel leaves this range (share of the largest count)
    static constexpr double LOW_LIMIT = 0.08;
    static constexpr double HIGH_LIMIT = 0.80;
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
    const float whiteRefPercent;
    const float ralTolerance;
    const uint16_t *ralCodes;
    const uint8_t ralCount;
    const uint8_t samples;
    const bool autoGain;
    uint16_t cycles;
    uint16_t integrationMs;
    double maxCount;
    bool found;
    uint8_t gainIndex;
    // gain of the measurement in c, r, g, b
    uint8_t readingGainIndex;
    unsigned long lastRead;
    unsigned long gainChanged;
    // measurements in the average so far (up to samples)
    uint8_t measured;
    // channels in counts of the reading gain, averaged
    double c;
    double r;
    double g;
    double b;

    /**
     * reads a new measurement if the sensor has one, without waiting. If it is too dark or too bright, the automatic gain is changed: the
     * measurements of the next two cycles may still use the old gain, so the last measurement is kept until the new gain is in use.
     */
    void read() {
        unsigned long now = millis();
        if ( now - this->gainChanged < 2UL * this->integrationMs + 10 || (this->found && now - this->lastRead < this->integrationMs) ) {
            return;
        }
        readRaw();
        this->lastRead = now;
        if ( !this->found || !this->autoGain ) {
            return;
        }
        uint8_t wanted = this->gainIndex;
        if ( this->c < LOW_LIMIT * this->maxCount && wanted < 3 ) {
            wanted++;
        } else if ( this->c > HIGH_LIMIT * this->maxCount && wanted > 0 ) {
            wanted--;
        }
        if ( wanted != this->gainIndex ) {
            this->gainIndex = wanted;
            write8(REG_CONTROL, GAIN_SETTINGS[wanted]);
            this->gainChanged = now;
            // a new gain: the average starts again
            this->measured = 0;
        }
    }

    void readRaw() {
        Wire.beginTransmission(ADDRESS);
        Wire.write(COMMAND_BIT | AUTO_INCREMENT | REG_CDATAL);
        if ( Wire.endTransmission() != 0 || Wire.requestFrom(ADDRESS, (uint8_t) 8) != 8 ) {
            this->found = false;
            this->c = this->r = this->g = this->b = 0;
            this->measured = 0;
            return;
        }
        this->found = true;
        this->readingGainIndex = this->gainIndex;
        double clear = read16FromWire();
        double red = read16FromWire();
        double green = read16FromWire();
        double blue = read16FromWire();
        // exponential average over about "samples" measurements (the first measurement counts fully)
        if ( this->measured < this->samples ) {
            this->measured++;
        }
        double weight = 1.0 / this->measured;
        this->c += (clear - this->c) * weight;
        this->r += (red - this->r) * weight;
        this->g += (green - this->g) * weight;
        this->b += (blue - this->b) * weight;
    }

    double lightUnlimited() const {
        double reference = this->c * (REFERENCE_GAIN / GAIN_FACTORS[this->readingGainIndex]) * (REFERENCE_MS / this->integrationMs);
        return reference * 100.0 / REFERENCE_COUNT;
    }

    double light() const {
        double percent = lightUnlimited();
        return percent > 100.0 ? 100.0 : percent;
    }

    double channelPercent(double channel) const {
        if ( this->c <= 0 ) {
            return 0.0;
        }
        double percent = channel * 100.0 / this->c;
        return percent > 100.0 ? 100.0 : percent;
    }

    bool isWanted(uint16_t code) const {
        for ( uint8_t i = 0; i < this->ralCount; i++ ) {
            if ( pgm_read_word(&this->ralCodes[i]) == code ) {
                return true;
            }
        }
        return false;
    }

    static double labF(double t) {
        return t > 0.008856 ? pow(t, 1.0 / 3.0) : 7.787 * t + 16.0 / 116.0;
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

// RAL Classic colours as CIELAB (D65), rounded: L*, a*, b*. Source: the CIELAB values of the "List of RAL colours" (Wikipedia, from the
// colour data of RAL); RAL 2017 (only sRGB #FA4402 listed) converted from sRGB.
const TCS34725::RalColour TCS34725::RAL_COLOURS[TCS34725::RAL_COUNT] PROGMEM = {
    {1000, 76, 0, 28}, {1001, 74, 6, 27}, {1002, 72, 7, 37}, {1003, 75, 20, 80}, {1004, 70, 16, 79}, {1005, 63, 13, 75},
    {1006, 67, 22, 76}, {1007, 66, 27, 80}, {1011, 57, 13, 33}, {1012, 74, 5, 69}, {1013, 87, 0, 10}, {1014, 80, 3, 24}, {1015, 85, 2, 17},
    {1016, 87, -9, 77}, {1017, 75, 21, 56}, {1018, 83, 3, 76}, {1019, 61, 5, 14}, {1020, 60, 1, 25}, {1021, 78, 11, 95},
    {1023, 78, 11, 94}, {1024, 62, 8, 41}, {1026, 100, -17, 117}, {1027, 56, 6, 58}, {1028, 74, 32, 95}, {1032, 71, 13, 75},
    {1033, 72, 28, 72}, {1034, 71, 23, 50}, {1035, 55, 2, 12}, {1036, 44, 6, 25}, {1037, 69, 28, 75}, {2000, 58, 37, 69},
    {2001, 46, 44, 48}, {2002, 44, 53, 44}, {2003, 64, 44, 62}, {2004, 54, 54, 64}, {2005, 72, 88, 82}, {2007, 89, 53, 98},
    {2008, 60, 47, 61}, {2009, 54, 52, 62}, {2010, 53, 43, 50}, {2011, 59, 41, 65}, {2012, 56, 42, 34}, {2013, 37, 34, 32},
    {2017, 57, 67, 68}, {3000, 38, 50, 37}, {3001, 35, 48, 31}, {3002, 34, 49, 32}, {3003, 29, 45, 24}, {3004, 24, 35, 16},
    {3005, 20, 30, 13}, {3007, 16, 15, 5}, {3009, 27, 25, 17}, {3011, 28, 37, 21}, {3012, 61, 22, 23}, {3013, 35, 43, 31},
    {3014, 58, 35, 14}, {3015, 71, 22, 5}, {3016, 41, 43, 31}, {3017, 52, 48, 19}, {3018, 47, 54, 25}, {3020, 41, 59, 48},
    {3022, 56, 39, 30}, {3024, 61, 83, 65}, {3026, 64, 87, 70}, {3027, 39, 54, 21}, {3028, 45, 61, 44}, {3031, 39, 47, 25},
    {3032, 25, 37, 17}, {3033, 40, 44, 31}, {4001, 45, 20, -14}, {4002, 37, 36, 8}, {4003, 54, 45, -5}, {4004, 24, 34, 1},
    {4005, 47, 17, -25}, {4006, 37, 47, -17}, {4007, 20, 20, -8}, {4008, 41, 33, -21}, {4009, 58, 11, -3}, {4010, 47, 54, -4},
    {4011, 44, 12, -18}, {4012, 46, 4, -11}, {5000, 33, -1, -22}, {5001, 30, -10, -19}, {5002, 24, 11, -43}, {5003, 23, 0, -20},
    {5004, 11, 1, -7}, {5005, 32, -7, -37}, {5007, 43, -7, -24}, {5008, 23, -3, -8}, {5009, 37, -11, -20}, {5010, 31, -7, -33},
    {5011, 17, -1, -13}, {5012, 53, -15, -32}, {5013, 20, 3, -23}, {5014, 51, -3, -17}, {5015, 48, -14, -36}, {5017, 35, -13, -36},
    {5018, 52, -30, -9}, {5019, 37, -11, -28}, {5020, 24, -21, -13}, {5021, 43, -34, -10}, {5022, 20, 11, -28}, {5023, 43, -3, -24},
    {5024, 58, -10, -19}, {5025, 41, -16, -17}, {5026, 19, 2, -24}, {6000, 45, -24, 5}, {6001, 39, -28, 23}, {6002, 34, -25, 24},
    {6003, 34, -5, 13}, {6004, 25, -19, -4}, {6005, 24, -21, 5}, {6006, 24, -1, 7}, {6007, 20, -6, 10}, {6008, 22, -1, 6},
    {6009, 21, -9, 5}, {6010, 43, -23, 26}, {6011, 50, -13, 17}, {6012, 25, -6, 0}, {6013, 49, -2, 16}, {6014, 28, 1, 8},
    {6015, 25, -2, 4}, {6016, 38, -39, 8}, {6017, 49, -25, 30}, {6018, 58, -35, 42}, {6019, 80, -13, 14}, {6020, 26, -8, 10},
    {6021, 61, -12, 16}, {6022, 22, 1, 9}, {6024, 48, -45, 19}, {6025, 44, -15, 26}, {6026, 34, -37, 1}, {6027, 72, -21, -4},
    {6028, 32, -17, 6}, {6029, 40, -47, 19}, {6032, 47, -38, 17}, {6033, 52, -23, -2}, {6034, 67, -17, -5}, {6035, 28, -27, 18},
    {6036, 33, -26, 1}, {6037, 50, -53, 41}, {6038, 62, -84, 58}, {7000, 56, -4, -5}, {7001, 62, -2, -4}, {7002, 51, 0, 13},
    {7003, 50, -1, 8}, {7004, 64, 0, 0}, {7005, 46, -2, 1}, {7006, 46, 2, 9}, {7008, 41, 4, 23}, {7009, 40, -3, 4}, {7010, 38, -2, 3},
    {7011, 37, -2, -3}, {7012, 39, -2, -1}, {7013, 34, 1, 8}, {7015, 35, 0, -4}, {7016, 26, -2, -3}, {7021, 21, -1, -1}, {7022, 31, 0, 4},
    {7023, 53, -2, 5}, {7024, 31, 0, -4}, {7026, 27, -4, -3}, {7030, 59, 0, 5}, {7031, 43, -4, -5}, {7032, 72, -1, 8}, {7033, 54, -4, 7},
    {7034, 57, 0, 15}, {7035, 80, -1, 1}, {7036, 61, 1, 1}, {7037, 51, -1, 1}, {7038, 72, -2, 4}, {7039, 43, 0, 6}, {7040, 65, -2, -2},
    {7042, 60, -2, 0}, {7043, 35, -2, 1}, {7044, 73, 0, 6}, {7045, 60, -1, -2}, {7046, 55, -2, -3}, {7047, 81, 0, 1}, {7048, 52, 1, 5},
    {8000, 47, 8, 29}, {8001, 47, 19, 40}, {8002, 37, 17, 17}, {8003, 37, 19, 30}, {8004, 39, 27, 27}, {8007, 34, 15, 24},
    {8008, 35, 13, 28}, {8011, 27, 13, 17}, {8012, 28, 22, 15}, {8014, 24, 7, 13}, {8015, 25, 21, 15}, {8016, 21, 14, 14},
    {8017, 22, 9, 7}, {8019, 23, 3, 1}, {8022, 8, 2, -1}, {8023, 45, 28, 40}, {8024, 38, 14, 21}, {8025, 40, 10, 14}, {8028, 27, 8, 14},
    {8029, 35, 26, 21}, {9001, 90, 1, 8}, {9002, 85, -1, 5}, {9003, 93, -1, 2}, {9004, 17, 0, -1}, {9005, 4, 0, -1}, {9006, 66, 0, 1},
    {9007, 56, 0, 2}, {9010, 94, 0, 6}, {9011, 17, 0, -2}, {9012, 99, -3, 11}, {9016, 95, -1, 3}, {9017, 17, 1, -1}, {9018, 81, -2, 3},
    {9022, 55, 0, 1}, {9023, 51, -1, 0}
};

#endif
