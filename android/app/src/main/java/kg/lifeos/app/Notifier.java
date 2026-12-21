package kg.lifeos.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationCompat;

/** Уведомления о задачах и общий канал для звонка будильника. */
final class Notifier {
    static final String CH_TASKS = "tasks";
    static final String CH_ALARM = "alarm";

    private Notifier() {}

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel t = new NotificationChannel(CH_TASKS, "Напоминания о задачах", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(t);
        NotificationChannel a = new NotificationChannel(CH_ALARM, "Будильник", NotificationManager.IMPORTANCE_HIGH);
        a.setSound(null, null);
        a.enableVibration(false);
        a.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(a);
    }

    static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Конец фокуса или перерыва. Номер зависит от времени окончания: один и тот же конец звучит один раз. */
    static void pomo(Context c, String endAt, String text) {
        try {
            channels(c);
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_TASKS)
                    .setSmallIcon(R.drawable.ic_stat_alarm)
                    .setContentTitle(text == null || text.isEmpty() ? "Время вышло" : text)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setOnlyAlertOnce(true)
                    .setTimeoutAfter(30 * 60 * 1000L)
                    .setAutoCancel(true)
                    .setContentIntent(open(c));
            nm.notify(Scheduler.code("n:pomo:" + endAt), b.build());
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "pomo notification", e);
        }
    }

    static void task(Context c, String id, String title, String time) {
        try {
            channels(c);
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_TASKS)
                    .setSmallIcon(R.drawable.ic_stat_alarm)
                    .setContentTitle("Пора: " + (title == null || title.isEmpty() ? "задача" : title))
                    .setContentText(time == null ? "" : time)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setAutoCancel(true)
                    .setContentIntent(open(c));
            nm.notify(Scheduler.code("n:" + id), b.build());
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "task notification", e);
        }
    }
}
