package ch.duartesantos.opengym;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/**
 * Health Connect bridge. Reflection keeps the Capacitor shell loadable on devices without the
 * provider while the official connect-client dependency supplies the records on Android builds.
 * Writes run off the UI thread and reject rather than reporting a false success when permissions
 * or a provider are missing.
 */
@CapacitorPlugin(name = "HealthConnect")
public class HealthConnectPlugin extends Plugin {
    private static final String PROVIDER = "com.google.android.apps.healthdata";
    private static final String CLIENT = "androidx.health.connect.client.HealthConnectClient";

    private Object client() throws Exception {
        Class<?> type = Class.forName(CLIENT);
        Method getOrCreate = type.getMethod("getOrCreate", Context.class);
        return getOrCreate.invoke(null, getContext());
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        try {
            Class<?> type = Class.forName(CLIENT);
            Method status = type.getMethod("getSdkStatus", Context.class, String.class);
            int available = type.getField("SDK_AVAILABLE").getInt(null);
            boolean ok = ((Number) status.invoke(null, getContext(), PROVIDER)).intValue() == available;
            JSObject out = new JSObject();
            out.put("available", ok);
            call.resolve(out);
        } catch (Exception error) {
            JSObject out = new JSObject();
            out.put("available", false);
            call.resolve(out);
        }
    }

    @PluginMethod
    public void openHealthConnectSettings(PluginCall call) {
        try {
            Intent intent = new Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS");
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + PROVIDER));
                getContext().startActivity(intent);
                call.resolve();
            } catch (Exception fallback) {
                call.reject("Health Connect is not available", fallback);
            }
        }
    }

    @PluginMethod
    public void syncWorkoutSession(PluginCall call) {
        Long start = call.getLong("startTime");
        Long end = call.getLong("endTime");
        if (start == null || end == null || end <= start) {
            call.reject("startTime and endTime are required");
            return;
        }
        writeAsync(call, () -> exerciseRecord(start, end, call.getString("title", "Strength Training")));
    }

    @PluginMethod
    public void syncBodyWeight(PluginCall call) {
        Double kg = call.getDouble("weightKg");
        Long time = call.getLong("time", System.currentTimeMillis());
        if (kg == null || kg <= 0 || time == null) {
            call.reject("Valid weightKg and time are required");
            return;
        }
        writeAsync(call, () -> weightRecord(kg, time));
    }

    private interface RecordFactory { Object make() throws Exception; }

    private void writeAsync(PluginCall call, RecordFactory factory) {
        new Thread(() -> {
            try {
                Object record = factory.make();
                Object healthClient = client();
                Method insert = null;
                for (Method method : healthClient.getClass().getMethods()) {
                    if (method.getName().equals("insertRecords") && method.getParameterTypes().length == 1) {
                        insert = method;
                        break;
                    }
                }
                if (insert == null) throw new IllegalStateException("Health Connect insertRecords API unavailable");
                List<Object> records = new ArrayList<>();
                records.add(record);
                Object future = insert.invoke(healthClient, records);
                if (future instanceof java.util.concurrent.Future) ((java.util.concurrent.Future<?>) future).get();
                call.resolve(new JSObject().put("success", true));
            } catch (Exception error) {
                call.reject("Health Connect write failed", error);
            }
        }, "opengym-health-connect").start();
    }

    private Object metadata() throws Exception {
        Class<?> type = Class.forName("androidx.health.connect.client.records.Metadata");
        Field empty = type.getField("EMPTY");
        return empty.get(null);
    }

    private Object mass(double kg) throws Exception {
        Class<?> type = Class.forName("androidx.health.connect.client.units.Mass");
        return type.getMethod("fromGrams", long.class).invoke(null, Math.round(kg * 1000));
    }

    private Object buildRecord(String className, Object[] preferred) throws Exception {
        Class<?> builderType = Class.forName(className + "$Builder");
        for (Constructor<?> constructor : builderType.getConstructors()) {
            Class<?>[] types = constructor.getParameterTypes();
            if (types.length != preferred.length) continue;
            try {
                Object builder = constructor.newInstance(preferred);
                return builderType.getMethod("build").invoke(builder);
            } catch (IllegalArgumentException ignored) { }
        }
        throw new IllegalStateException("Health Connect record builder API unavailable: " + className);
    }

    private Object exerciseRecord(long startMs, long endMs, String title) throws Exception {
        Class<?> type = Class.forName("androidx.health.connect.client.records.ExerciseSessionRecord");
        int strength = type.getField("EXERCISE_TYPE_STRENGTH_TRAINING").getInt(null);
        Instant start = Instant.ofEpochMilli(startMs);
        Instant end = Instant.ofEpochMilli(endMs);
        // Current connect-client releases expose this six-argument builder. Keeping construction
        // reflective makes an older provider fail clearly instead of crashing app startup.
        return buildRecord(type.getName(), new Object[]{ metadata(), start, end, strength, title, ZoneOffset.UTC });
    }

    private Object weightRecord(double kg, long timeMs) throws Exception {
        return buildRecord("androidx.health.connect.client.records.WeightRecord",
            new Object[]{ metadata(), Instant.ofEpochMilli(timeMs), mass(kg), ZoneOffset.UTC });
    }
}
