package de.fhg.iais.roberta.hardware;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import de.fhg.iais.roberta.syntax.configuration.ConfigurationComponent;

/**
 * Hardware description for the TCS34725 colour sensor.
 *
 * The sensor is connected via I2C. On the Arduino Uno and Nano the I2C pins are A4 (SDA) and A5 (SCL), so these pins must not be used by
 * other configuration components. The configuration block sets the thresholds for black and white (in percent of the maximal brightness),
 * the integration time, the gain and the averaging of the measurements, and for the RAL colours the brightness of white paper, the
 * tolerance and the RAL colours to choose from (see TCS34725.h).
 */
public final class Tcs34725ColorSensorHardware {
    public static final String BLACK_PROPERTY = "TCS34725_BLACK";
    public static final String WHITE_PROPERTY = "TCS34725_WHITE";
    public static final String TIME_PROPERTY = "TCS34725_TIME";
    public static final String GAIN_PROPERTY = "TCS34725_GAIN";
    public static final String SAMPLES_PROPERTY = "TCS34725_SAMPLES";
    public static final String WHITE_REFERENCE_PROPERTY = "TCS34725_WHITEREF";
    public static final String TOLERANCE_PROPERTY = "TCS34725_TOLERANCE";
    public static final String RAL_PROPERTY = "TCS34725_RAL";
    public static final String DEFAULT_BLACK_PERCENT = "2.7";
    public static final String DEFAULT_WHITE_PERCENT = "2.7";
    private static final int DEFAULT_TIME = 154;
    private static final int DEFAULT_GAIN = 0;
    private static final int DEFAULT_SAMPLES = 1;
    private static final double DEFAULT_WHITE_REFERENCE = 0;
    private static final double DEFAULT_TOLERANCE = 30;
    /** the RAL colours a configuration may list: the array in TCS34725.h takes at most 255 */
    private static final int MAX_RAL_CODES = 255;

    public static final String RED = "RGB(0xCC, 0x00, 0x00)";
    public static final String GREEN = "RGB(0x33, 0xCC, 0x00)";
    public static final String WHITE = "RGB(0xFF, 0xFF, 0xFF)";
    public static final String BLACK = "RGB(0x00, 0x00, 0x00)";
    public static final String NONE = "RGB(0x99, 0x99, 0x99)";

    private static final List<Integer> TIMES = Arrays.asList(24, 50, 101, 154, 307, 614);
    private static final List<Integer> GAINS = Arrays.asList(0, 1, 4, 16, 60);
    private static final List<Integer> SAMPLES = Arrays.asList(1, 2, 4, 8);

    /** the 215 RAL Classic colours known to TCS34725.h */
    private static final Set<Integer> RAL_CODES = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList(
        1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020, 1021, 1023,
        1024, 1026, 1027, 1028, 1032, 1033, 1034, 1035, 1036, 1037, 2000, 2001, 2002, 2003, 2004, 2005, 2007, 2008, 2009, 2010,
        2011, 2012, 2013, 2017, 3000, 3001, 3002, 3003, 3004, 3005, 3007, 3009, 3011, 3012, 3013, 3014, 3015, 3016, 3017, 3018,
        3020, 3022, 3024, 3026, 3027, 3028, 3031, 3032, 3033, 4001, 4002, 4003, 4004, 4005, 4006, 4007, 4008, 4009, 4010, 4011,
        4012, 5000, 5001, 5002, 5003, 5004, 5005, 5007, 5008, 5009, 5010, 5011, 5012, 5013, 5014, 5015, 5017, 5018, 5019, 5020,
        5021, 5022, 5023, 5024, 5025, 5026, 6000, 6001, 6002, 6003, 6004, 6005, 6006, 6007, 6008, 6009, 6010, 6011, 6012, 6013,
        6014, 6015, 6016, 6017, 6018, 6019, 6020, 6021, 6022, 6024, 6025, 6026, 6027, 6028, 6029, 6032, 6033, 6034, 6035, 6036,
        6037, 6038, 7000, 7001, 7002, 7003, 7004, 7005, 7006, 7008, 7009, 7010, 7011, 7012, 7013, 7015, 7016, 7021, 7022, 7023,
        7024, 7026, 7030, 7031, 7032, 7033, 7034, 7035, 7036, 7037, 7038, 7039, 7040, 7042, 7043, 7044, 7045, 7046, 7047, 7048,
        8000, 8001, 8002, 8003, 8004, 8007, 8008, 8011, 8012, 8014, 8015, 8016, 8017, 8019, 8022, 8023, 8024, 8025, 8028, 8029,
        9001, 9002, 9003, 9004, 9005, 9006, 9007, 9010, 9011, 9012, 9016, 9017, 9018, 9022, 9023)));

    private static final Set<String> I2C_PINS = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList("A4", "A5")));

    private Tcs34725ColorSensorHardware() {
    }

    public static Set<String> getI2cPins() {
        return I2C_PINS;
    }

    public static String getBlackThreshold(ConfigurationComponent component) {
        return getThreshold(component, BLACK_PROPERTY, DEFAULT_BLACK_PERCENT);
    }

    public static String getWhiteThreshold(ConfigurationComponent component) {
        return getThreshold(component, WHITE_PROPERTY, DEFAULT_WHITE_PERCENT);
    }

    public static boolean isValidThreshold(String value) {
        return parse(value) != null;
    }

    /** true, if the value is empty (no list) or a list of known RAL colours, e.g. "3020, 6018 RAL 9010" */
    public static boolean isValidRalList(String value) {
        return parseRalCodes(value) != null;
    }

    /** the RAL colours of the configuration, empty: all */
    public static List<Integer> getRalCodes(ConfigurationComponent component) {
        List<Integer> codes = parseRalCodes(component.getOptProperty(RAL_PROPERTY));
        return codes == null ? Collections.emptyList() : codes;
    }

    /**
     * the arguments of the constructor of TCS34725 (TCS34725.h). With the default settings and without RAL colours only the thresholds, so
     * that the code of existing programs stays the same.
     *
     * @param ralArrayName name of the array with the RAL colours (declared by the caller if {@link #getRalCodes} is not empty)
     */
    public static String getConstructorArguments(ConfigurationComponent component, String ralArrayName) {
        String thresholds = getBlackThreshold(component) + ", " + getWhiteThreshold(component);
        int time = getChoice(component, TIME_PROPERTY, TIMES, DEFAULT_TIME);
        int gain = getChoice(component, GAIN_PROPERTY, GAINS, DEFAULT_GAIN);
        int samples = getChoice(component, SAMPLES_PROPERTY, SAMPLES, DEFAULT_SAMPLES);
        double whiteReference = getNumber(component, WHITE_REFERENCE_PROPERTY, DEFAULT_WHITE_REFERENCE, 0, 100);
        double tolerance = getNumber(component, TOLERANCE_PROPERTY, DEFAULT_TOLERANCE, 1, 100);
        List<Integer> ral = getRalCodes(component);
        boolean defaults = time == DEFAULT_TIME && gain == DEFAULT_GAIN && samples == DEFAULT_SAMPLES && whiteReference == DEFAULT_WHITE_REFERENCE
            && tolerance == DEFAULT_TOLERANCE && ral.isEmpty();
        if ( defaults ) {
            return thresholds;
        }
        return String.format(Locale.ROOT, "%s, %d, %d, %d, %s, %s, %s, %d", thresholds, time, gain, samples, format(whiteReference), format(tolerance),
            ral.isEmpty() ? "nullptr" : ralArrayName, ral.size());
    }

    /** "3020, 6018" for the declaration of the array */
    public static String getRalArrayValues(ConfigurationComponent component) {
        return getRalCodes(component).stream().map(String::valueOf).collect(Collectors.joining(", "));
    }

    private static List<Integer> parseRalCodes(String value) {
        List<Integer> codes = new ArrayList<>();
        if ( value == null || value.trim().isEmpty() ) {
            return codes;
        }
        for ( String part : value.split("[^0-9]+") ) {
            if ( part.isEmpty() ) {
                continue;
            }
            int code;
            try {
                code = Integer.parseInt(part);
            } catch ( NumberFormatException e ) {
                return null;
            }
            if ( !RAL_CODES.contains(code) ) {
                return null;
            }
            if ( !codes.contains(code) ) {
                codes.add(code);
            }
        }
        return codes.size() > MAX_RAL_CODES ? null : codes;
    }

    private static int getChoice(ConfigurationComponent component, String property, List<Integer> allowed, int defaultValue) {
        String value = component.getOptProperty(property);
        if ( value == null ) {
            return defaultValue;
        }
        try {
            int parsed = Integer.parseInt(value.trim());
            return allowed.contains(parsed) ? parsed : defaultValue;
        } catch ( NumberFormatException e ) {
            return defaultValue;
        }
    }

    private static double getNumber(ConfigurationComponent component, String property, double defaultValue, double min, double max) {
        Double value = parse(component.getOptProperty(property));
        return value == null || value < min || value > max ? defaultValue : value;
    }

    /** "30" instead of "30.0", "5.5" stays */
    private static String format(double value) {
        return value == Math.rint(value) ? String.valueOf((long) value) : String.format(Locale.ROOT, "%s", value);
    }

    private static String getThreshold(ConfigurationComponent component, String property, String defaultValue) {
        Double value = parse(component.getOptProperty(property));
        if ( value == null ) {
            return defaultValue;
        }
        return String.format(Locale.ROOT, "%s", value);
    }

    private static Double parse(String value) {
        if ( value == null ) {
            return null;
        }
        try {
            double parsed = Double.parseDouble(value.trim().replace(',', '.'));
            if ( Double.isNaN(parsed) || parsed < 0 || parsed > 100 ) {
                return null;
            }
            return parsed;
        } catch ( NumberFormatException e ) {
            return null;
        }
    }
}
