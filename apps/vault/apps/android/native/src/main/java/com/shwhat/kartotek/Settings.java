package com.shwhat.kartotek;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import com.getcapacitor.JSObject;

/** The server address, device sign-in and notification choices, kept in encrypted app storage. */
final class Settings {
    private static Settings instance;
    private final SharedPreferences store;

    private Settings(Context context) {
        SharedPreferences opened;
        try {
            MasterKey key = new MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
            opened = EncryptedSharedPreferences.create(context, "kartotek_settings", key,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
        } catch (Exception error) {
            throw new IllegalStateException("Encrypted storage unavailable", error);
        }
        store = opened;
    }

    static synchronized Settings get(Context context) {
        if (instance == null) instance = new Settings(context.getApplicationContext());
        return instance;
    }

    String server() { return store.getString("server", ""); }
    String token() { return store.getString("token", ""); }
    String user() { return store.getString("user", ""); }
    int userId() { return store.getInt("userId", 0); }
    boolean notifications() { return store.getBoolean("notifications", false); }
    boolean wifiOnly() { return store.getBoolean("wifiOnly", false); }
    String lastOffer() { return store.getString("lastOffer", ""); }

    void setLastOffer(String value) {
        store.edit().putString("lastOffer", value).apply();
    }

    /** The last opening a Start scanning notification was shown for (0.18.0). */
    String lastOpening() { return store.getString("lastOpening", ""); }

    void setLastOpening(String value) {
        store.edit().putString("lastOpening", value == null ? "" : value).apply();
    }

    /** Changes made on the phone that wait for the server, as the JSON list the app sends to /api/sync (0.17.0). */
    String pendingSync() { return store.getString("pendingSync", "[]"); }

    synchronized void setPendingSync(String value) {
        store.edit().putString("pendingSync", value == null || value.isEmpty() ? "[]" : value).apply();
    }

    record Session(String server, String token, int userId) {}

    synchronized Session session() {
        return new Session(server(), token(), userId());
    }

    /** The sign-in for a server address, or an empty text when the phone is signed in to another server or none. */
    synchronized String tokenFor(String address) {
        return !address.isEmpty() && address.equals(server()) ? token() : "";
    }

    synchronized void update(JSObject change) {
        SharedPreferences.Editor editor = store.edit();
        if ((change.has("server") && !server().equals(change.getString("server", "")))
            || (change.has("token") && !token().equals(change.getString("token", "")))
            || (change.has("userId") && userId() != change.getInteger("userId", 0))) {
            editor.remove("pendingSync").remove("lastOffer").remove("lastOpening");
        }
        for (String key : new String[] { "server", "token", "user" }) {
            if (change.has(key)) editor.putString(key, change.getString(key, ""));
        }
        if (change.has("userId")) editor.putInt("userId", change.getInteger("userId", 0));
        // the opening the app already knows about: no Start scanning notification for it
        if (change.has("lastOpening")) editor.putString("lastOpening", change.getString("lastOpening", ""));
        for (String key : new String[] { "notifications", "wifiOnly" }) {
            if (change.has(key)) editor.putBoolean(key, Boolean.TRUE.equals(change.getBoolean(key, false)));
        }
        editor.apply();
    }

    synchronized void clear() {
        store.edit().clear().apply();
    }
}
