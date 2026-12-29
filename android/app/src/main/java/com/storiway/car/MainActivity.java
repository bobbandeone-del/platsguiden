package com.storiway.car;

import android.Manifest;
import android.app.Activity;
import android.app.SearchManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadata;
import android.media.browse.MediaBrowser;
import android.media.session.MediaController;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Appens enda sida på telefonen: tillstånd, provknappar och röstnyckel. Resten sköts från bilskärmen. */
public class MainActivity extends Activity {
    private static final int TEAL = Color.rgb(15, 118, 110), INK = Color.rgb(23, 49, 46);
    private LinearLayout page;
    private TextView title, sub, permit, keyInfo;
    private MediaBrowser browser;
    private MediaController controller;

    private final MediaController.Callback changes = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata m) { showNow(); }
        @Override public void onPlaybackStateChanged(PlaybackState s) { showNow(); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(20), dp(20), dp(20), dp(32));
        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.setBackgroundColor(Color.rgb(243, 250, 249));
        scroll.addView(page);
        setContentView(scroll);

        text("Storiway i bilen", 28, true);
        text("Koppla telefonen till bilen och öppna Storiway på bilskärmen. Här kan du prova först.", 16, false);
        permit = button("", v -> askPermission(), true);

        title = text("", 20, true);
        sub = text("", 15, false);
        button("Berätta medan jag kör", v -> send(StoryService.GUIDE), true);
        button("Var är jag?", v -> send(StoryService.WHERE), false);
        button("Nästa", v -> send(StoryService.ACTION_NEXT), false);
        button("Pausa", v -> { if (controller != null) controller.getTransportControls().pause(); }, false);

        text("Röst", 20, true);
        text("Utan nyckel används den bästa rösten som finns i telefonen. Med en egen nyckel från Google låter det mer mänskligt. Nyckeln sparas bara i den här telefonen.", 15, false);
        SharedPreferences prefs = getSharedPreferences(Voice.PREFS, MODE_PRIVATE);
        EditText key = new EditText(this);
        key.setHint("Röstnyckel (behövs inte)");
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        page.addView(key);
        button("Spara nyckeln", v -> {
            prefs.edit().putString(Voice.KEY, key.getText().toString().trim()).remove(Voice.KEY_ERROR).apply();
            key.setText("");
            showKey();
        }, false);
        keyInfo = text("", 14, false);
        TextView cert = text("Appens fingeravtryck, om nyckeln ska låsas till appen:\n" + getPackageName() + "\n" + Voice.certSha1(this).replaceAll("(..)(?!$)", "$1:"), 12, false);
        cert.setTextIsSelectable(true);

        // "Spela Tempeludden på Storiway" till telefonens assistent.
        if (b == null && MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH.equals(getIntent().getAction())) {
            String q = getIntent().getStringExtra(SearchManager.QUERY);
            send(StoryService.SEARCH + (q == null ? "" : q));
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        browser = new MediaBrowser(this, new ComponentName(this, StoryService.class), new MediaBrowser.ConnectionCallback() {
            @Override public void onConnected() {
                controller = new MediaController(MainActivity.this, browser.getSessionToken());
                controller.registerCallback(changes);
                showNow();
            }
        }, null);
        browser.connect();
    }

    @Override
    protected void onResume() {
        super.onResume();
        showPermission();
        showKey();
        showNow();
    }

    @Override
    protected void onStop() {
        if (controller != null) controller.unregisterCallback(changes);
        controller = null;
        browser.disconnect();
        super.onStop();
    }

    private void send(String action) {
        if (!has(Manifest.permission.ACCESS_FINE_LOCATION) && !has(Manifest.permission.ACCESS_COARSE_LOCATION)) { askPermission(); return; }
        startForegroundService(new Intent(this, StoryService.class).setAction(action));
    }

    // ---------- Tillstånd ----------

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    private void askPermission() {
        if (!has(Manifest.permission.ACCESS_FINE_LOCATION)) {
            List<String> ask = new ArrayList<>();
            ask.add(Manifest.permission.ACCESS_FINE_LOCATION);
            ask.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            if (Build.VERSION.SDK_INT >= 33) ask.add(Manifest.permission.POST_NOTIFICATIONS);
            requestPermissions(ask.toArray(new String[0]), 1);
        } else if (Build.VERSION.SDK_INT >= 29) {
            // Android visar det här som ett val på appens inställningssida.
            requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, 2);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        // Säger telefonen nej utan att fråga måste det ändras i inställningarna.
        boolean denied = r.length > 0 && r[0] != PackageManager.PERMISSION_GRANTED;
        if (denied && !shouldShowRequestPermissionRationale(p[0])) {
            startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", getPackageName(), null)));
        }
        showPermission();
    }

    void showPermission() {
        boolean fine = has(Manifest.permission.ACCESS_FINE_LOCATION);
        boolean always = Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACCESS_BACKGROUND_LOCATION);
        permit.setText(!fine ? "1. Tillåt plats" : "2. Välj Tillåt hela tiden för plats");
        permit.setVisibility(fine && always ? View.GONE : View.VISIBLE);
    }

    // ---------- Det som syns ----------

    private void showNow() {
        MediaMetadata m = controller == null ? null : controller.getMetadata();
        PlaybackState s = controller == null ? null : controller.getPlaybackState();
        boolean error = s != null && s.getState() == PlaybackState.STATE_ERROR;
        title.setText(error ? "Det gick inte" : m == null ? "" : m.getString(MediaMetadata.METADATA_KEY_TITLE));
        sub.setText(error ? s.getErrorMessage() : m == null ? "" : m.getString(MediaMetadata.METADATA_KEY_ARTIST));
    }

    void showKey() {
        SharedPreferences p = getSharedPreferences(Voice.PREFS, MODE_PRIVATE);
        String err = p.getString(Voice.KEY_ERROR, "");
        keyInfo.setText(p.getString(Voice.KEY, "").isEmpty() ? "Ingen nyckel sparad. Telefonens röst används."
                : err.isEmpty() ? "Nyckeln är sparad. Spara en tom ruta för att ta bort den."
                : "Nyckeln fungerade inte senast (" + err + "), så telefonens röst användes.");
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private LinearLayout.LayoutParams row(int top) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2);
        l.topMargin = dp(top);
        return l;
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(INK);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        page.addView(t, row(bold ? 20 : 6));
        return t;
    }

    private TextView button(String s, View.OnClickListener l, boolean strong) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(18);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(56));
        t.setTextColor(strong ? Color.WHITE : TEAL);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(16));
        g.setColor(strong ? TEAL : Color.WHITE);
        g.setStroke(dp(2), TEAL);
        t.setBackground(g);
        t.setClickable(true);
        t.setFocusable(true);
        t.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View v, android.view.accessibility.AccessibilityNodeInfo i) {
                super.onInitializeAccessibilityNodeInfo(v, i);
                i.setClassName("android.widget.Button");
            }
        });
        t.setOnClickListener(l);
        page.addView(t, row(12));
        return t;
    }
}
