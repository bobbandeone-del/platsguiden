package com.storiway.car;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.browse.MediaBrowser.MediaItem;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.service.media.MediaBrowserService;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** Det Android Auto pratar med: listan på bilskärmen, uppspelningen och reseguiden som berättar av sig själv. */
public class StoryService extends MediaBrowserService {
    static final String ROOT = "root", TELL = "tell", NEAR = "near", WHERE = "where", GUIDE = "guide", PLACE = "place:", SEARCH = "search:";
    static final String ACTION_PAUSE = "pause", ACTION_PLAY = "play", ACTION_NEXT = "next";
    private static final String TOLD = "told";
    private static final long QUIET_MS = 12000, FRESH_MS = 60000;
    // Bara bilen och telefonens egna mediekontroller får läsa listan, eftersom den visar var du är.
    private static final Set<String> CLIENTS = new HashSet<>(Arrays.asList(
            "com.google.android.projection.gearhead", "com.google.android.googlequicksearchbox", "com.google.android.carassistant",
            "com.android.systemui", "com.android.bluetooth", "com.google.android.bluetooth", "com.google.android.autosimulator"));

    /** Byts ut i testerna. */
    static Net net = new Net.Http();

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor(), speech = Executors.newSingleThreadExecutor(), pictures = Executors.newSingleThreadExecutor();
    private final Map<String, Spot> listed = new HashMap<>();
    private MediaSession session;
    private AudioManager audio;
    private LocationManager locations;
    private AudioFocusRequest focus;
    private SharedPreferences prefs;
    private Guide guide;
    private Voice voice;
    private Bitmap cover;
    /** Fotot av platsen som läses upp just nu. */
    Bitmap photo;

    private Location here;
    private boolean guiding, guideAfterPause, starting, tracking, busy, foreground, resumeOnGain, noisyOn;
    private long quietAt, retryAt;
    private Location searchedAt, listedAt;
    /** Så långt måste du flytta dig innan guiden letar igen. */
    private double stepKm = 0.3;
    /** Höjs varje gång något nytt ska spelas, så att sena svar från nätet kastas. */
    private int run;
    private MediaPlayer player;
    private Guide.Story story;
    private final Deque<Future<File>> queue = new ArrayDeque<>();
    int state = PlaybackState.STATE_NONE;
    String shownTitle, shownError;

    /** Knapparna på bilskärmen, ratten och telefonen. */
    final MediaSession.Callback buttons = new MediaSession.Callback() {
        @Override public void onPlay() { play(); }
        @Override public void onPause() { pause(); }
        @Override public void onStop() { stop(); }
        @Override public void onSkipToNext() { skip(); }
        @Override public void onSkipToPrevious() { replay(); }
        @Override public void onPlayFromMediaId(String id, Bundle b) { playId(id); }
        // "Spela Tempeludden på Storiway". Utan platsnamn börjar reseguiden.
        @Override public void onPlayFromSearch(String q, Bundle b) { search(q); }
    };

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences(Voice.PREFS, MODE_PRIVATE);
        audio = getSystemService(AudioManager.class);
        locations = getSystemService(LocationManager.class);
        guide = new Guide(net);
        guide.told.addAll(prefs.getStringSet(TOLD, new HashSet<>()));
        voice = newVoice();
        cover = BitmapFactory.decodeResource(getResources(), R.drawable.cover);
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("tal", "Berättelser", NotificationManager.IMPORTANCE_LOW));

        session = new MediaSession(this, "Storiway");
        session.setCallback(buttons, main);
        session.setSessionActivity(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
        setSessionToken(session.getSessionToken());
        show("Storiway", "Tryck på spela, så berättar jag om platsen");
        setState(PlaybackState.STATE_PAUSED, null);
        session.setActive(true);
    }

    /** Byts ut i testerna. */
    Voice newVoice() { return new Voice(this, net); }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        starting = false;
        goForeground();
        String a = i == null ? null : i.getAction();
        if (ACTION_PAUSE.equals(a)) pause();
        else if (ACTION_NEXT.equals(a)) skip();
        else if (ACTION_PLAY.equals(a)) play();
        else if (a != null && a.startsWith(SEARCH)) search(a.substring(SEARCH.length()));
        else if (a != null) playId(a);
        else rest();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        stop();
        main.removeCallbacksAndMessages(null);
        work.shutdownNow();
        speech.shutdownNow();
        pictures.shutdownNow();
        guide.close();
        voice.close();
        getSystemService(NotificationManager.class).cancel(1);
        session.release();
        super.onDestroy();
    }

    // ---------- Listan på bilskärmen ----------

    @Override
    public BrowserRoot onGetRoot(String client, int uid, Bundle hints) {
        if (uid != Process.myUid() && uid != Process.SYSTEM_UID && !CLIENTS.contains(client)) return null;
        return new BrowserRoot(ROOT, null);
    }

    @Override
    public void onLoadChildren(String parent, Result<List<MediaItem>> result) {
        List<MediaItem> out = new ArrayList<>();
        if (ROOT.equals(parent)) {
            out.add(item(TELL, "Berätta", "", R.drawable.ic_guide, MediaItem.FLAG_BROWSABLE));
            out.add(item(NEAR, "Nära dig", "", R.drawable.ic_list, MediaItem.FLAG_BROWSABLE));
            result.sendResult(out);
        } else if (TELL.equals(parent)) {
            out.add(item(GUIDE, "Berätta medan jag kör", "Säger till när något intressant dyker upp", R.drawable.ic_guide, MediaItem.FLAG_PLAYABLE));
            out.add(item(WHERE, "Var är jag?", "Berättar om platsen just nu", R.drawable.ic_pin, MediaItem.FLAG_PLAYABLE));
            result.sendResult(out);
        } else if (NEAR.equals(parent) && !hasLocation()) {
            result.sendResult(out);
        } else if (NEAR.equals(parent)) {
            result.detach();
            track();
            work.execute(() -> {
                List<MediaItem> items = new ArrayList<>();
                try {
                    Location at = position();
                    if (at != null) for (Spot s : guide.shortList(at.getLatitude(), at.getLongitude())) {
                        synchronized (listed) { listed.put(s.key(), s); }
                        items.add(item(PLACE + s.key(), s.name, Texts.shortDistance(s.km) + (s.kind.isEmpty() ? "" : " · " + s.kind), R.drawable.ic_pin, MediaItem.FLAG_PLAYABLE));
                    }
                } catch (Exception e) { /* en tom lista visas, och nästa försök hämtar på nytt */ }
                result.sendResult(items);
                main.post(() -> { listedAt = here; rest(); });
            });
        } else {
            result.sendResult(out);
        }
    }

    private MediaItem item(String id, String title, String sub, int icon, int flag) {
        return new MediaItem(new MediaDescription.Builder().setMediaId(id).setTitle(title).setSubtitle(sub)
                .setIconUri(Uri.parse("android.resource://" + getPackageName() + "/drawable/" + getResources().getResourceEntryName(icon))).build(), flag);
    }

    // ---------- Knapparna ----------

    private void play() {
        if (state == PlaybackState.STATE_PAUSED && player != null) { resume(); return; }
        playId(GUIDE);
    }

    private void playId(String id) {
        if (!begin()) return;
        guiding = GUIDE.equals(id);
        final Spot chosen;
        synchronized (listed) { chosen = id.startsWith(PLACE) ? listed.get(id.substring(PLACE.length())) : null; }
        // Reseguiden börjar med var du är. Sedan berättar den vidare av sig själv.
        fetch(at -> chosen != null ? guide.about(chosen) : guide.whereAmI(at.getLatitude(), at.getLongitude()), true);
    }

    private void search(String q) {
        String want = q == null ? "" : q.trim().toLowerCase(java.util.Locale.ROOT);
        if (want.isEmpty()) { playId(GUIDE); return; }
        if (!begin()) return;
        guiding = false;
        fetch(at -> {
            for (Spot s : guide.nearby(at.getLatitude(), at.getLongitude())) {
                if (s.name.toLowerCase(java.util.Locale.ROOT).contains(want) || want.contains(s.name.toLowerCase(java.util.Locale.ROOT))) return guide.about(s);
            }
            return guide.whereAmI(at.getLatitude(), at.getLongitude());
        }, true);
    }

    /** Nästa: hoppa över det som läses och berätta om det som ligger näst närmast. */
    private void skip() {
        if (!begin()) return;
        fetch(at -> {
            Guide.Story s = guide.next(at.getLatitude(), at.getLongitude());
            return s != null ? s : new Guide.Story("Inget nytt just här", "Storiway").add("Jag har inget mer att berätta just här.");
        }, true);
    }

    private void replay() {
        Guide.Story again = story;
        if (again == null) { playId(WHERE); return; }
        if (begin()) speak(again, run);
    }

    private void pause() {
        resumeOnGain = false;
        guideAfterPause = guiding;
        guiding = false;
        if (player != null) {
            try { player.pause(); } catch (IllegalStateException e) { /* inte igång än */ }
        } else {
            run++;
            clearQueue();
            busy = false;
            show("Storiway", "Tryck på spela, så berättar jag om platsen");
        }
        setState(PlaybackState.STATE_PAUSED, null);
        dropFocus();
        rest();
    }

    private void resume() {
        if (!takeFocus()) return;
        askForeground();
        guiding = guideAfterPause;
        track();
        player.start();
        setState(PlaybackState.STATE_PLAYING, null);
    }

    private void stop() {
        run++;
        guiding = busy = resumeOnGain = false;
        clearQueue();
        dropPlayer();
        dropFocus();
        setState(PlaybackState.STATE_STOPPED, null);
        rest();
    }

    /** Gör klart för en ny berättelse. */
    private boolean begin() {
        if (!hasLocation()) {
            fail("Öppna Storiway på telefonen och tillåt plats, så kan jag berätta.");
            return false;
        }
        run++;
        clearQueue();
        dropPlayer();
        photo = null;
        askForeground();
        track();
        show("Tar reda på var du är", "Storiway");
        setState(PlaybackState.STATE_BUFFERING, null);
        return true;
    }

    private void fail(String text) {
        guiding = busy = false;
        dropFocus();
        setState(PlaybackState.STATE_ERROR, text);
        rest();
    }

    // ---------- Hämta och läsa upp ----------

    private interface Source { Guide.Story get(Location at) throws Exception; }

    private void fetch(Source src, boolean asked) {
        int mine = run;
        busy = true;
        work.execute(() -> {
            Guide.Story got = null;
            String problem = null;
            Location at = null;
            try {
                at = position();
                if (at == null) problem = "Jag hittar inte din position än. Försök igen om en stund.";
                else if (mine == run) got = src.get(at);
            } catch (Exception e) {
                problem = "Jag får inget svar från nätet. Försök igen om en stund.";
            }
            Guide.Story s = got;
            Location where = at;
            String bad = problem;
            main.post(() -> {
                if (mine != run) return;
                busy = false;
                saveTold();
                if (s != null) { searchedAt = where; stepKm = 0.15; speak(s, mine); return; }
                if (bad == null) { searchedAt = where; stepKm = 0.3; return; }
                retryAt = SystemClock.elapsedRealtime() + 15000;
                // Reseguiden försöker igen av sig själv. Bara det du själv har tryckt fram ger ett fel.
                if (guiding) waiting(); else if (asked) fail(bad);
            });
        });
    }

    private void speak(Guide.Story s, int mine) {
        story = s;
        photo = null;
        show(s.title, s.subtitle);
        if (s.image != null) pictures.execute(() -> {
            Bitmap b = null;
            try { byte[] d = net.bytes(s.image); b = BitmapFactory.decodeByteArray(d, 0, d.length); } catch (Exception e) { /* utan bild */ }
            Bitmap got = b;
            main.post(() -> {
                if (got == null || mine != run || story != s) return;
                photo = got;
                show(s.title, s.subtitle + " · Bild: Wikipedia");
            });
        });
        for (Guide.Part p : s.parts) for (String c : Texts.chunks(p.text)) queue.add(speech.submit(() -> voice.synthesize(Texts.spoken(c, p.lang), p.lang)));
        playNext(mine);
    }

    private void playNext(int mine) {
        if (mine != run) return;
        dropPlayer();
        Future<File> f = queue.poll();
        if (f == null) { finished(); return; }
        // Väntar på ljudet utan att låsa skärmen. En egen tråd, eftersom arbetstråden kan vara upptagen.
        new Thread(() -> {
            File file = null;
            String problem = null;
            try { file = f.get(45, TimeUnit.SECONDS); } catch (Exception e) {
                problem = e.getCause() instanceof java.io.IOException ? e.getCause().getMessage() : "Rösten svarade inte";
            }
            File ready = file;
            String bad = problem;
            main.post(() -> {
                if (mine != run) { if (ready != null) ready.delete(); return; }
                if (ready == null) { clearQueue(); fail(bad + "."); return; }
                start(ready, mine);
            });
        }, "ljud").start();
    }

    private void start(File file, int mine) {
        if (!takeFocus()) { file.delete(); clearQueue(); if (guiding) { quietAt = SystemClock.elapsedRealtime(); waiting(); } else pause(); return; }
        MediaPlayer p = new MediaPlayer();
        player = p;
        try {
            p.setAudioAttributes(attributes());
            p.setWakeMode(this, android.os.PowerManager.PARTIAL_WAKE_LOCK);
            p.setDataSource(file.getPath());
            p.setOnCompletionListener(x -> { file.delete(); playNext(mine); });
            p.setOnErrorListener((x, a, b) -> { file.delete(); playNext(mine); return true; });
            p.prepare();
            p.start();
            setState(PlaybackState.STATE_PLAYING, null);
        } catch (Exception e) {
            file.delete();
            playNext(mine);
        }
    }

    private void finished() {
        dropFocus(); // musiken som spelades innan kommer tillbaka
        quietAt = SystemClock.elapsedRealtime();
        if (guiding) { waiting(); return; }
        setState(PlaybackState.STATE_PAUSED, null);
        rest();
    }

    private void waiting() {
        photo = null;
        show("Jag säger till när det finns mer", "Reseguiden är på");
        setState(PlaybackState.STATE_PLAYING, null);
    }

    /** Körs medan reseguiden är på: dags att leta efter något nytt? */
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!guiding) return;
            main.postDelayed(this, 3000);
            long now = SystemClock.elapsedRealtime();
            if (busy || player != null || !queue.isEmpty() || state != PlaybackState.STATE_PLAYING || here == null) return;
            if (now - quietAt < QUIET_MS || now < retryAt) return;
            if (searchedAt != null && searchedAt.distanceTo(here) < stepKm * 1000) return;
            fetch(at -> guide.next(at.getLatitude(), at.getLongitude()), false);
        }
    };

    // ---------- Position ----------

    private final LocationListener listener = new LocationListener() {
        @Override public void onLocationChanged(Location l) {
            // En grov position från nätet får inte ersätta en färsk och noggrann från GPS.
            if (here == null || l.getAccuracy() <= here.getAccuracy() * 2 || age(here) > 20000) here = l;
            if (listedAt != null && listedAt.distanceTo(here) > 500) { listedAt = null; notifyChildrenChanged(NEAR); }
        }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onProviderDisabled(String p) { }
        @Override public void onStatusChanged(String p, int s, Bundle b) { }
    };

    private static long age(Location l) { return (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000; }

    private void track() {
        main.removeCallbacks(tick);
        main.postDelayed(tick, 3000);
        if (tracking) return;
        for (String p : locations.getProviders(true)) {
            if (LocationManager.PASSIVE_PROVIDER.equals(p)) continue;
            try {
                Location last = locations.getLastKnownLocation(p);
                if (last != null && age(last) < FRESH_MS && (here == null || last.getAccuracy() < here.getAccuracy() || age(here) > FRESH_MS)) here = last;
                locations.requestLocationUpdates(p, 4000, 0, listener, Looper.getMainLooper());
                tracking = true;
            } catch (SecurityException e) { /* bara ungefärlig plats tillåten */ }
        }
    }

    /** Senaste positionen. Väntar upp till 20 sekunder på en färsk. */
    private Location position() throws InterruptedException {
        for (int i = 0; i < 100; i++) {
            Location l = here;
            if (l != null && age(l) < FRESH_MS) return l;
            Thread.sleep(200);
        }
        return null;
    }

    /** Släpper GPS:en och förgrunden när inget pågår. */
    private void rest() {
        // Android kräver att en påbörjad start blir klar innan tjänsten stoppas.
        if (starting || guiding || busy || state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING) return;
        main.removeCallbacks(tick);
        if (tracking) { locations.removeUpdates(listener); tracking = false; }
        if (foreground) { stopForeground(STOP_FOREGROUND_DETACH); foreground = false; }
        stopSelf();
    }

    // ---------- Ljud ----------

    private static AudioAttributes attributes() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    }

    private boolean takeFocus() {
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(attributes())
                    .setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(this::onFocus, main).build();
        }
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false;
        if (!noisyOn) { registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); noisyOn = true; }
        return true;
    }

    private void dropFocus() {
        if (focus != null) audio.abandonAudioFocusRequest(focus);
        if (noisyOn) { unregisterReceiver(noisy); noisyOn = false; }
    }

    private void onFocus(int change) {
        if (player == null) return;
        if (change == AudioManager.AUDIOFOCUS_GAIN) {
            if (resumeOnGain) { resumeOnGain = false; player.start(); setState(PlaybackState.STATE_PLAYING, null); }
        } else if (change == AudioManager.AUDIOFOCUS_LOSS) {
            pause();
        } else if (player.isPlaying()) { // navigeringen pratar: vänta och fortsätt sedan
            player.pause();
            resumeOnGain = true;
            setState(PlaybackState.STATE_PAUSED, null);
        }
    }

    private void dropPlayer() {
        resumeOnGain = false;
        if (player != null) { player.release(); player = null; }
    }

    private void clearQueue() {
        for (Future<File> f : queue) f.cancel(true);
        queue.clear();
    }

    // ---------- Det som syns ----------

    private void show(String title, String sub) {
        shownTitle = title;
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title).putString(MediaMetadata.METADATA_KEY_ARTIST, sub)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, title).putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, sub)
                .putBitmap(MediaMetadata.METADATA_KEY_ART, photo != null ? photo : cover).build());
        if (foreground) getSystemService(NotificationManager.class).notify(1, notification());
    }

    private void setState(int s, String error) {
        state = s;
        shownError = error;
        PlaybackState.Builder b = new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID | PlaybackState.ACTION_PLAY_FROM_SEARCH)
                .setState(s, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f);
        if (error != null) b.setErrorMessage(error);
        session.setPlaybackState(b.build());
        if (foreground) getSystemService(NotificationManager.class).notify(1, notification());
    }

    private Notification notification() {
        MediaMetadata m = session.getController().getMetadata();
        boolean on = state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING;
        return new Notification.Builder(this, "tal").setSmallIcon(R.drawable.ic_pin)
                .setContentTitle(m == null ? "Storiway" : m.getString(MediaMetadata.METADATA_KEY_TITLE))
                .setContentText(m == null ? "" : m.getString(MediaMetadata.METADATA_KEY_ARTIST))
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(on)
                .addAction(on ? button(R.drawable.ic_pause, "Pausa", ACTION_PAUSE) : button(R.drawable.ic_play, "Spela", ACTION_PLAY))
                .addAction(button(R.drawable.ic_next, "Nästa", ACTION_NEXT))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1)).build();
    }

    private Notification.Action button(int icon, String label, String action) {
        PendingIntent p = PendingIntent.getForegroundService(this, 0, new Intent(this, StoryService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label, p).build();
    }

    // ---------- Förgrund ----------

    /** Utan det här stängs berättandet av när skärmen släcks. */
    private void askForeground() {
        if (foreground) return;
        try {
            startForegroundService(new Intent(this, StoryService.class));
            starting = true;
        } catch (IllegalStateException | SecurityException e) { /* telefonen säger nej; det går ändå så länge bilen är kopplad */ }
    }

    private void goForeground() {
        foreground = true;
        Notification n = notification();
        if (Build.VERSION.SDK_INT < 29) { startForeground(1, n); return; }
        int media = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        try {
            startForeground(1, n, media | ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } catch (RuntimeException e) {
            // Platsen får inte användas i bakgrunden, men ljudet får spelas.
            try { startForeground(1, n, media); } catch (RuntimeException e2) { foreground = false; }
        }
    }

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void saveTold() {
        LinkedHashSet<String> keep = new LinkedHashSet<>();
        synchronized (guide.told) {
            // Listan får inte växa för evigt. När den är full börjar den om.
            if (guide.told.size() > 2000) guide.told.clear();
            keep.addAll(guide.told);
        }
        prefs.edit().putStringSet(TOLD, keep).apply();
    }
}
