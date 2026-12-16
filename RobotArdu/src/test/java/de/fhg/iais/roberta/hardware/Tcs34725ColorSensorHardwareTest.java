package de.fhg.iais.roberta.hardware;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;

import org.junit.Test;

import de.fhg.iais.roberta.syntax.configuration.ConfigurationComponent;
import de.fhg.iais.roberta.util.syntax.SC;

public class Tcs34725ColorSensorHardwareTest {
    @Test
    public void i2cPinsAreReserved() {
        assertEquals(new HashSet<>(Arrays.asList("A4", "A5")), Tcs34725ColorSensorHardware.getI2cPins());
    }

    @Test
    public void configuredThresholdsAreUsed() {
        ConfigurationComponent sensor = sensorWithThresholds("3", "15.5");
        assertEquals("3.0", Tcs34725ColorSensorHardware.getBlackThreshold(sensor));
        assertEquals("15.5", Tcs34725ColorSensorHardware.getWhiteThreshold(sensor));
    }

    @Test
    public void commaIsAcceptedAsDecimalSeparator() {
        ConfigurationComponent sensor = sensorWithThresholds("1,5", "12");
        assertEquals("1.5", Tcs34725ColorSensorHardware.getBlackThreshold(sensor));
    }

    @Test
    public void invalidOrMissingThresholdsFallBackToDefaults() {
        ConfigurationComponent sensor = sensorWithThresholds("abc", "200");
        assertEquals(Tcs34725ColorSensorHardware.DEFAULT_BLACK_PERCENT, Tcs34725ColorSensorHardware.getBlackThreshold(sensor));
        assertEquals(Tcs34725ColorSensorHardware.DEFAULT_WHITE_PERCENT, Tcs34725ColorSensorHardware.getWhiteThreshold(sensor));

        ConfigurationComponent sensorWithoutThresholds = new ConfigurationComponent(SC.TCS34725, "CONFIGURATION_SENSOR", "F", "F", new HashMap<>());
        assertEquals(Tcs34725ColorSensorHardware.DEFAULT_BLACK_PERCENT, Tcs34725ColorSensorHardware.getBlackThreshold(sensorWithoutThresholds));
    }

    @Test
    public void thresholdValidation() {
        assertTrue(Tcs34725ColorSensorHardware.isValidThreshold("0"));
        assertTrue(Tcs34725ColorSensorHardware.isValidThreshold("100"));
        assertTrue(Tcs34725ColorSensorHardware.isValidThreshold(" 2,5 "));
        assertFalse(Tcs34725ColorSensorHardware.isValidThreshold("-1"));
        assertFalse(Tcs34725ColorSensorHardware.isValidThreshold("101"));
        assertFalse(Tcs34725ColorSensorHardware.isValidThreshold("1); evil();"));
        assertFalse(Tcs34725ColorSensorHardware.isValidThreshold(null));
    }

    @Test
    public void defaultSettingsKeepTheOldConstructor() {
        ConfigurationComponent sensor = sensorWithThresholds("2.7", "2.7");
        assertEquals("2.7, 2.7", Tcs34725ColorSensorHardware.getConstructorArguments(sensor, "_tcs34725_F_ral"));
        Map<String, String> properties = new HashMap<>(sensor.getComponentProperties());
        properties.put(Tcs34725ColorSensorHardware.TIME_PROPERTY, "154");
        properties.put(Tcs34725ColorSensorHardware.GAIN_PROPERTY, "0");
        properties.put(Tcs34725ColorSensorHardware.SAMPLES_PROPERTY, "1");
        properties.put(Tcs34725ColorSensorHardware.WHITE_REFERENCE_PROPERTY, "0");
        properties.put(Tcs34725ColorSensorHardware.TOLERANCE_PROPERTY, "30");
        properties.put(Tcs34725ColorSensorHardware.RAL_PROPERTY, "");
        sensor = sensorWith(properties);
        assertEquals("2.7, 2.7", Tcs34725ColorSensorHardware.getConstructorArguments(sensor, "_tcs34725_F_ral"));
    }

    @Test
    public void settingsAndRalColoursAreGenerated() {
        ConfigurationComponent sensor = sensorWithThresholds("2.7", "4");
        Map<String, String> properties = new HashMap<>(sensor.getComponentProperties());
        properties.put(Tcs34725ColorSensorHardware.TIME_PROPERTY, "307");
        properties.put(Tcs34725ColorSensorHardware.GAIN_PROPERTY, "16");
        properties.put(Tcs34725ColorSensorHardware.SAMPLES_PROPERTY, "4");
        properties.put(Tcs34725ColorSensorHardware.WHITE_REFERENCE_PROPERTY, "5,5");
        properties.put(Tcs34725ColorSensorHardware.TOLERANCE_PROPERTY, "25");
        properties.put(Tcs34725ColorSensorHardware.RAL_PROPERTY, "RAL 3020, 6018 9010;9005 3020");
        sensor = sensorWith(properties);
        assertEquals("2.7, 4.0, 307, 16, 4, 5.5, 25, _tcs34725_F_ral, 4", Tcs34725ColorSensorHardware.getConstructorArguments(sensor, "_tcs34725_F_ral"));
        assertEquals("3020, 6018, 9010, 9005", Tcs34725ColorSensorHardware.getRalArrayValues(sensor));
    }

    @Test
    public void ralListValidation() {
        assertTrue(Tcs34725ColorSensorHardware.isValidRalList(null));
        assertTrue(Tcs34725ColorSensorHardware.isValidRalList(" "));
        assertTrue(Tcs34725ColorSensorHardware.isValidRalList("3020 6018"));
        assertTrue(Tcs34725ColorSensorHardware.isValidRalList("RAL 2017"));
        assertFalse(Tcs34725ColorSensorHardware.isValidRalList("3020 1234"));
        assertFalse(Tcs34725ColorSensorHardware.isValidRalList("99999999999"));
    }

    private static ConfigurationComponent sensorWithThresholds(String black, String white) {
        Map<String, String> properties = new HashMap<>();
        properties.put(Tcs34725ColorSensorHardware.BLACK_PROPERTY, black);
        properties.put(Tcs34725ColorSensorHardware.WHITE_PROPERTY, white);
        return sensorWith(properties);
    }

    private static ConfigurationComponent sensorWith(Map<String, String> properties) {
        return new ConfigurationComponent(SC.TCS34725, "CONFIGURATION_SENSOR", "F", "F", properties);
    }
}
