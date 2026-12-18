package kg.lifeos.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/** Небольшое хранилище: расписание от веб-части и очередь событий для неё. */
final class Store {
    private Store() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("lifeos", Context.MODE_PRIVATE);
    }

    static String get(Context c, String key, String def) {
        return prefs(c).getString(key, def);
    }

    static void put(Context c, String key, String value) {
        prefs(c).edit().putString(key, value).apply();
    }

    static synchronized void addEvent(Context c, JSONObject e) {
        try {
            JSONArray a = new JSONArray(get(c, "events", "[]"));
            a.put(e);
            prefs(c).edit().putString("events", a.toString()).commit();
        } catch (Exception ignored) { }
    }

    static synchronized String takeEvents(Context c) {
        String s = get(c, "events", "[]");
        prefs(c).edit().putString("events", "[]").commit();
        return s;
    }
}
