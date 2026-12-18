package kg.lifeos.app;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;

import androidx.core.content.ContextCompat;

/** Экран звонка: показывается поверх блокировки, две большие кнопки. */
public class AlarmActivity extends Activity {
    private final BroadcastReceiver done = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);

        if (!AlarmService.ringing) { finish(); return; }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#07080C"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView icon = new TextView(this);
        icon.setText("⏰");
        icon.setTextSize(TypedValue.COMPLEX_UNIT_SP, 56);
        icon.setGravity(Gravity.CENTER);
        root.addView(icon);

        TextClock clock = new TextClock(this);
        clock.setFormat24Hour("HH:mm");
        clock.setFormat12Hour("HH:mm");
        clock.setTextSize(TypedValue.COMPLEX_UNIT_SP, 84);
        clock.setTextColor(Color.parseColor("#F2F3F7"));
        clock.setGravity(Gravity.CENTER);
        root.addView(clock);

        TextView label = new TextView(this);
        String text = getIntent().getStringExtra("label");
        if (text == null || text.isEmpty()) text = AlarmService.curLabel;
        label.setText(text == null || text.isEmpty() ? "Пора вставать" : text);
        label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        label.setTextColor(Color.parseColor("#B8BAC6"));
        label.setGravity(Gravity.CENTER);
        label.setPadding(0, dp(6), 0, dp(48));
        root.addView(label);

        root.addView(button("Выключить", "#8B7BFF", "#FFFFFF", v -> {
            startService(new Intent(this, AlarmService.class).setAction(AlarmService.STOP));
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            finish();
        }));
        root.addView(button("Отложить на 5 минут", "#1B1D27", "#F2F3F7", v -> {
            startService(new Intent(this, AlarmService.class).setAction(AlarmService.SNOOZE));
            finish();
        }));

        setContentView(root);
        ContextCompat.registerReceiver(this, done, new IntentFilter(AlarmService.DONE), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private Button button(String text, String bg, String fg, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        b.setTextColor(Color.parseColor(fg));
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(bg));
        d.setCornerRadius(dp(22));
        b.setBackground(d);
        b.setStateListAnimator(null);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(68));
        lp.setMargins(0, dp(8), 0, dp(8));
        b.setLayoutParams(lp);
        b.setOnClickListener(click);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        // «Назад» не выключает будильник случайно
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(done); } catch (Exception ignored) { }
        super.onDestroy();
    }
}
