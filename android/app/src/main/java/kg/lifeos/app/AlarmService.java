package kg.lifeos.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Звонит, пока человек не выключит или не отложит будильник. Работает при закрытом приложении. */
public class AlarmService extends Service {
    static final String START = "kg.lifeos.app.ALARM_START";
    static final String STOP = "kg.lifeos.app.ALARM_STOP";
    static final String SNOOZE = "kg.lifeos.app.ALARM_SNOOZE";
    static final String DONE = "kg.lifeos.app.ALARM_DONE";
    static final int NID = 4201;
    static final long SNOOZE_MS = 5 * 60 * 1000L;
    static final long AUTO_MS = 3 * 60 * 1000L;

    static volatile boolean ringing = false;
    static volatile String curLabel = "";

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wake;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String id = "";
    private String label = "";
    private String track = "";
    private boolean test;
    private boolean oneShot;
    private int snoozes;

    private final Runnable auto = () -> {
        // никто не отреагировал: откладываем, а после трёх раз выключаем
        if (snoozes < 3) snooze(); else stop(false);
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        String action = in == null ? null : in.getAction();
        if (START.equals(action)) {
            id = str(in.getStringExtra("id"));
            label = str(in.getStringExtra("label"));
            oneShot = in.getBooleanExtra("oneShot", false);
            snoozes = in.getIntExtra("snoozes", 0);
            track = str(in.getStringExtra("sound"));
            test = in.getBooleanExtra("test", false);
            begin();
        } else if (SNOOZE.equals(action)) {
            if (ringing) snooze(); else stopSelf();
        } else {
            if (ringing) stop(true); else stopSelf();
        }
        return START_NOT_STICKY;
    }

    private static String str(String s) {
        return s == null ? "" : s;
    }

    private void begin() {
        Notifier.channels(this);
        ringing = true;
        curLabel = label;
        Notification n = notification();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "startForeground", e);
        }
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lifeos:alarm");
            wake.acquire(AUTO_MS + 30000);
        } catch (Exception ignored) { }
        releasePlayer();
        sound();
        handler.removeCallbacks(auto);
        handler.postDelayed(auto, AUTO_MS);
    }

    private PendingIntent svc(String action, int code) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification notification() {
        Intent full = new Intent(this, AlarmActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("label", label);
        PendingIntent fullPi = PendingIntent.getActivity(this, 3, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String time = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
        return new NotificationCompat.Builder(this, Notifier.CH_ALARM)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setContentTitle(label.isEmpty() ? "Будильник" : label)
                .setContentText(time + " · нажми, чтобы открыть")
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true)
                .addAction(0, "Отложить на 5 минут", svc(SNOOZE, 11))
                .addAction(0, "Выключить", svc(STOP, 12))
                .build();
    }

    private MediaPlayer newPlayer() {
        MediaPlayer p = new MediaPlayer();
        p.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        return p;
    }

    private void releasePlayer() {
        MediaPlayer p = player;
        player = null;
        if (p == null) return;
        try { p.setOnErrorListener(null); p.stop(); } catch (Exception ignored) { }
        try { p.release(); } catch (Exception ignored) { }
    }

    /** Своя песня. Если файла нет или он не играет — false, и звонит мелодия телефона. */
    private boolean ownTrack() {
        File f = Tracks.file(this, track);
        if (f == null || !f.isFile()) return false;
        try {
            player = newPlayer();
            player.setOnErrorListener((p, what, extra) -> { releasePlayer(); if (ringing) systemSound(); return true; });
            player.setDataSource(f.getAbsolutePath());
            player.setLooping(true);
            player.prepare();
            player.start();
            return true;
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "own track", e);
            releasePlayer();
            return false;
        }
    }

    private void systemSound() {
        try {
            Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            player = newPlayer();
            player.setDataSource(this, u);
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "alarm sound", e);
        }
    }

    private void sound() {
        if (!ownTrack()) systemSound();
        try {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator != null) vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0, 700, 600}, 0));
        } catch (Exception ignored) { }
    }

    private void quiet() {
        handler.removeCallbacks(auto);
        releasePlayer();
        try { if (vibrator != null) vibrator.cancel(); } catch (Exception ignored) { }
        try { if (wake != null && wake.isHeld()) wake.release(); } catch (Exception ignored) { }
        ringing = false;
        sendBroadcast(new Intent(DONE).setPackage(getPackageName()));
        stopForeground(true);
    }

    private void snooze() {
        if (test) { stop(false); return; }
        try {
            Store.put(this, "snooze", new JSONObject().put("id", id).put("label", label).put("sound", track)
                    .put("oneShot", oneShot).put("count", snoozes + 1)
                    .put("at", System.currentTimeMillis() + SNOOZE_MS).toString());
        } catch (Exception ignored) { }
        Scheduler.scheduleAll(this);
        quiet();
        stopSelf();
    }

    private void stop(boolean byUser) {
        if (test) { quiet(); stopSelf(); return; }
        try {
            Store.addEvent(this, new JSONObject().put("type", "alarmStopped").put("id", id)
                    .put("snoozes", snoozes).put("byUser", byUser).put("at", System.currentTimeMillis()));
        } catch (Exception ignored) { }
        Store.put(this, "snooze", "{}");
        Scheduler.scheduleAll(this);
        quiet();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (ringing) quiet();
        super.onDestroy();
    }
}
