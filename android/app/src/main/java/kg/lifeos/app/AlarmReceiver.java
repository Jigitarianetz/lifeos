package kg.lifeos.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/** Срабатывание в назначенное время: будильник запускает звонок, задача — уведомление. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String kind = i.getStringExtra("kind");
        String id = i.getStringExtra("id");
        if ("task".equals(kind)) {
            Notifier.note(c, id, "Пора: " + i.getStringExtra("label"), i.getStringExtra("time"));
        } else if ("note".equals(kind)) {
            Notifier.note(c, id, i.getStringExtra("label"), i.getStringExtra("text"));
        } else if ("pomo".equals(kind)) {
            Notifier.pomo(c, id, i.getStringExtra("label"));
        } else if (id != null) {
            boolean oneShot = i.getBooleanExtra("oneShot", false);
            if (i.getBooleanExtra("isSnooze", false)) {
                Store.put(c, "snooze", "{}");
            } else {
                if (oneShot) Scheduler.markDone(c, id);
                try {
                    Store.addEvent(c, new JSONObject().put("type", "alarmFired").put("id", id)
                            .put("oneShot", oneShot).put("at", System.currentTimeMillis()));
                } catch (Exception ignored) { }
            }
            Intent s = new Intent(c, AlarmService.class).setAction(AlarmService.START);
            if (i.getExtras() != null) s.putExtras(i.getExtras());
            try {
                ContextCompat.startForegroundService(c, s);
            } catch (Exception e) {
                Notifier.note(c, id, "Будильник", i.getStringExtra("label"));
            }
        }
        Scheduler.scheduleAll(c);
    }
}
