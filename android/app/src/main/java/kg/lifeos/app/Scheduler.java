package kg.lifeos.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Iterator;

/** Ставит системные будильники и напоминания по данным, которые прислала веб-часть. */
final class Scheduler {
    static final String ACTION_FIRE = "kg.lifeos.app.FIRE";

    private Scheduler() {}

    static int code(String s) {
        return s.hashCode() & 0x7fffffff;
    }

    private static PendingIntent fireIntent(Context c, int code, Intent i, int flags) {
        return PendingIntent.getBroadcast(c, code, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Intent base(Context c) {
        return new Intent(c, AlarmReceiver.class).setAction(ACTION_FIRE);
    }

    static synchronized void scheduleAll(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            // снимаем всё, что ставили раньше
            JSONArray old = new JSONArray(Store.get(c, "scheduled", "[]"));
            for (int i = 0; i < old.length(); i++) {
                PendingIntent pi = fireIntent(c, old.getInt(i), base(c), PendingIntent.FLAG_NO_CREATE);
                if (pi != null) { am.cancel(pi); pi.cancel(); }
            }

            JSONArray set = new JSONArray();
            JSONObject data = new JSONObject(Store.get(c, "data", "{}"));
            JSONObject done = new JSONObject(Store.get(c, "done", "{}"));
            JSONObject keepDone = new JSONObject();
            long now = System.currentTimeMillis();

            JSONArray alarms = data.optJSONArray("alarms");
            if (alarms != null) {
                for (int i = 0; i < alarms.length(); i++) {
                    JSONObject a = alarms.getJSONObject(i);
                    String id = a.optString("id");
                    if (!a.optBoolean("on")) continue;
                    JSONArray days = a.optJSONArray("days");
                    boolean oneShot = days == null || days.length() == 0;
                    if (oneShot && done.has(id)) { keepDone.put(id, true); continue; }
                    long at = next(a.optString("time"), days, now);
                    if (at <= 0) continue;
                    int code = code("a:" + id);
                    Intent in = base(c).putExtra("kind", "alarm").putExtra("id", id)
                            .putExtra("label", a.optString("label")).putExtra("sound", a.optString("sound"))
                            .putExtra("oneShot", oneShot).putExtra("snoozes", 0);
                    setClock(c, am, code, at, in);
                    set.put(code);
                }
            }

            // отложенный будильник
            JSONObject sn = new JSONObject(Store.get(c, "snooze", "{}"));
            if (sn.optLong("at") > now) {
                int code = code("s:" + sn.optString("id"));
                Intent in = base(c).putExtra("kind", "alarm").putExtra("id", sn.optString("id"))
                        .putExtra("label", sn.optString("label")).putExtra("oneShot", sn.optBoolean("oneShot"))
                        .putExtra("sound", sn.optString("sound")).putExtra("snoozes", sn.optInt("count")).putExtra("isSnooze", true);
                setClock(c, am, code, sn.optLong("at"), in);
                set.put(code);
            }

            // конец фокуса или перерыва
            JSONObject pomo = data.optJSONObject("pomo");
            if (pomo != null && pomo.optLong("endAt") > now) {
                int code = code("pomo");
                Intent in = base(c).putExtra("kind", "pomo").putExtra("id", String.valueOf(pomo.optLong("endAt")))
                        .putExtra("label", pomo.optString("text"));
                exact(c, am, code, pomo.optLong("endAt"), in);
                set.put(code);
            }

            // напоминания: задачи, привычки, платежи
            JSONArray rem = data.optJSONArray("reminders");
            if (rem != null) {
                for (int i = 0; i < rem.length(); i++) {
                    JSONObject r = rem.getJSONObject(i);
                    long at = at(r.optString("date"), r.optString("time"));
                    if (at <= now) continue;
                    int code = code("r:" + r.optString("id"));
                    Intent in = base(c).putExtra("kind", "note").putExtra("id", r.optString("id"))
                            .putExtra("label", r.optString("title")).putExtra("text", r.optString("text"));
                    exact(c, am, code, at, in);
                    set.put(code);
                }
            }

            // данные прошлой версии: до первого открытия после обновления
            JSONArray tasks = data.optJSONArray("tasks");
            if (tasks != null) {
                for (int i = 0; i < tasks.length(); i++) {
                    JSONObject t = tasks.getJSONObject(i);
                    long at = at(t.optString("date"), t.optString("time"));
                    if (at <= now) continue;
                    int code = code("t:" + t.optString("id"));
                    Intent in = base(c).putExtra("kind", "task").putExtra("id", t.optString("id"))
                            .putExtra("label", t.optString("title")).putExtra("time", t.optString("time"));
                    exact(c, am, code, at, in);
                    set.put(code);
                }
            }

            Store.put(c, "scheduled", set.toString());
            Store.put(c, "done", keepDone.toString());
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "scheduleAll", e);
        }
    }

    private static void exact(Context c, AlarmManager am, int code, long at, Intent in) {
        PendingIntent pi = fireIntent(c, code, in, PendingIntent.FLAG_UPDATE_CURRENT);
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    private static void setClock(Context c, AlarmManager am, int code, long at, Intent in) {
        PendingIntent pi = fireIntent(c, code, in, PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent show = PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /** Ближайшее срабатывание «ЧЧ:ММ» с учётом дней недели (0 = воскресенье, как в веб-части). */
    static long next(String hm, JSONArray days, long now) {
        int[] t = parseHm(hm);
        if (t == null) return 0;
        boolean any = days == null || days.length() == 0;
        for (int d = 0; d <= 7; d++) {
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(now);
            cal.add(Calendar.DAY_OF_YEAR, d);
            cal.set(Calendar.HOUR_OF_DAY, t[0]);
            cal.set(Calendar.MINUTE, t[1]);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            if (cal.getTimeInMillis() <= now + 500) continue;
            if (!any && !has(days, cal.get(Calendar.DAY_OF_WEEK) - 1)) continue;
            return cal.getTimeInMillis();
        }
        return 0;
    }

    static long at(String date, String hm) {
        try {
            String[] p = date.split("-");
            int[] t = parseHm(hm);
            if (p.length != 3 || t == null) return 0;
            Calendar cal = Calendar.getInstance();
            cal.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), t[0], t[1], 0);
            cal.set(Calendar.MILLISECOND, 0);
            return cal.getTimeInMillis();
        } catch (Exception e) {
            return 0;
        }
    }

    private static int[] parseHm(String hm) {
        try {
            String[] p = hm.split(":");
            return new int[]{Integer.parseInt(p[0]), Integer.parseInt(p[1])};
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean has(JSONArray a, int v) {
        for (int i = 0; i < a.length(); i++) if (a.optInt(i, -1) == v) return true;
        return false;
    }

    /** Одноразовый будильник сработал — больше его не ставим, пока веб-часть не включит заново. */
    static synchronized void markDone(Context c, String id) {
        try {
            JSONObject done = new JSONObject(Store.get(c, "done", "{}"));
            done.put(id, true);
            Store.put(c, "done", done.toString());
        } catch (Exception ignored) { }
    }

    /** Веб-часть прислала новые данные: выключенные будильники снова можно включать. */
    static synchronized void acceptData(Context c, String json) {
        try {
            JSONObject data = new JSONObject(json);
            JSONObject done = new JSONObject(Store.get(c, "done", "{}"));
            JSONArray alarms = data.optJSONArray("alarms");
            JSONObject keep = new JSONObject();
            if (alarms != null) {
                for (int i = 0; i < alarms.length(); i++) {
                    JSONObject a = alarms.getJSONObject(i);
                    String id = a.optString("id");
                    if (a.optBoolean("on") && done.has(id)) keep.put(id, true);
                }
            }
            for (Iterator<String> it = done.keys(); it.hasNext(); ) it.next();
            Store.put(c, "done", keep.toString());
            Store.put(c, "data", data.toString());
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "acceptData", e);
        }
    }
}
