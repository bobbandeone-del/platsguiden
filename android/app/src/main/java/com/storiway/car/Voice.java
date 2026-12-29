package com.storiway.car;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Gör text till en ljudfil. Med en egen nyckel används Googles naturliga molnröst, annars den bästa
 * rösten som finns i telefonen. Får inte anropas på huvudtråden.
 */
class Voice {
    static final String PREFS = "storiway", KEY = "google-key", KEY_ERROR = "google-key-error";

    private final Context ctx;
    private final Net net;
    private final SharedPreferences prefs;
    private final Map<String, String> cloudVoices = new HashMap<>();
    private final Map<String, CountDownLatch> waiting = new ConcurrentHashMap<>();
    private final Map<String, Boolean> done = new ConcurrentHashMap<>();
    private final CountDownLatch ready = new CountDownLatch(1);
    private volatile boolean ttsOk;
    private final TextToSpeech tts;

    Voice(Context ctx, Net net) {
        this.ctx = ctx;
        this.net = net;
        prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        // Ljud som blivit kvar sedan förra gången behövs inte.
        File[] old = ctx.getCacheDir().listFiles((d, n) -> n.startsWith("tal-"));
        if (old != null) for (File f : old) f.delete();
        tts = new TextToSpeech(ctx, status -> { ttsOk = status == TextToSpeech.SUCCESS; ready.countDown(); });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { finish(id, true); }
            @Override public void onError(String id) { finish(id, false); }
        });
    }

    private void finish(String id, boolean ok) {
        done.put(id, ok);
        CountDownLatch l = waiting.get(id);
        if (l != null) l.countDown();
    }

    void close() { tts.shutdown(); }

    File synthesize(String text, String lang) throws IOException, InterruptedException {
        String key = prefs.getString(KEY, "");
        if (!key.isEmpty()) {
            try {
                File f = cloud(text, lang, key);
                if (prefs.contains(KEY_ERROR)) prefs.edit().remove(KEY_ERROR).apply();
                return f;
            } catch (Exception e) {
                if (e instanceof InterruptedException) throw (InterruptedException) e;
                prefs.edit().putString(KEY_ERROR, String.valueOf(e.getMessage())).apply();
            }
        }
        return device(text, lang);
    }

    private Map<String, String> headers(String key) {
        Map<String, String> h = new HashMap<>();
        h.put("Content-Type", "application/json; charset=utf-8");
        h.put("X-Goog-Api-Key", key);
        // Gör att nyckeln kan låsas till just den här appen i Google Cloud.
        h.put("X-Android-Package", ctx.getPackageName());
        h.put("X-Android-Cert", certSha1(ctx));
        return h;
    }

    private File cloud(String text, String lang, String key) throws Exception {
        String code = lang.equals("sv") ? "sv-SE" : "en-GB", name;
        synchronized (cloudVoices) {
            name = cloudVoices.get(code);
            if (name == null) {
                JSONArray v = new JSONObject(net.call("https://texttospeech.googleapis.com/v1/voices?languageCode=" + code, null, headers(key), 8000)).optJSONArray("voices");
                int best = 9;
                name = "";
                for (int i = 0; v != null && i < v.length(); i++) {
                    String n = v.getJSONObject(i).getString("name");
                    int r = n.contains("Chirp3-HD") ? 0 : n.contains("Chirp") ? 1 : n.contains("Neural2") || n.contains("Studio") ? 2 : n.contains("Wavenet") ? 3 : 4;
                    if (n.startsWith(code) && (r < best || r == best && n.compareTo(name) < 0)) { best = r; name = n; }
                }
                cloudVoices.put(code, name);
            }
        }
        JSONObject voice = new JSONObject().put("languageCode", code);
        if (!name.isEmpty()) voice.put("name", name);
        String body = new JSONObject().put("input", new JSONObject().put("text", text)).put("voice", voice)
                .put("audioConfig", new JSONObject().put("audioEncoding", "MP3")).toString();
        byte[] mp3 = Base64.decode(new JSONObject(net.call("https://texttospeech.googleapis.com/v1/text:synthesize", body, headers(key), 12000)).getString("audioContent"), Base64.DEFAULT);
        File f = File.createTempFile("tal-", ".mp3", ctx.getCacheDir());
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(mp3); }
        return f;
    }

    private synchronized File device(String text, String lang) throws IOException, InterruptedException {
        if (!ready.await(10, TimeUnit.SECONDS) || !ttsOk) throw new IOException("Telefonen har ingen röst installerad");
        Locale loc = lang.equals("sv") ? new Locale("sv", "SE") : Locale.UK;
        if (tts.setLanguage(loc) < TextToSpeech.LANG_AVAILABLE) throw new IOException("Telefonen saknar en röst på " + loc.getDisplayLanguage(new Locale("sv")));
        android.speech.tts.Voice best = null;
        try {
            for (android.speech.tts.Voice v : tts.getVoices()) {
                if (!v.getLocale().getLanguage().equals(loc.getLanguage()) || v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (best == null || score(v) > score(best)) best = v;
            }
        } catch (RuntimeException e) { /* vissa telefoner kan inte lista röster */ }
        File f = render(text, best);
        // Nätrösten låter bäst men kan falla bort där täckningen är dålig. Då tar den vanliga rösten över.
        if (f == null) { tts.setLanguage(loc); f = render(text, null); }
        if (f == null) throw new IOException("Telefonens röst svarade inte");
        return f;
    }

    private static int score(android.speech.tts.Voice v) { return v.getQuality() * 2 + (v.isNetworkConnectionRequired() ? 1 : 0); }

    private File render(String text, android.speech.tts.Voice v) throws IOException, InterruptedException {
        if (v != null) tts.setVoice(v);
        String id = UUID.randomUUID().toString();
        CountDownLatch l = new CountDownLatch(1);
        waiting.put(id, l);
        File f = File.createTempFile("tal-", ".wav", ctx.getCacheDir());
        try {
            boolean ok = tts.synthesizeToFile(text, new Bundle(), f, id) == TextToSpeech.SUCCESS
                    && l.await(12, TimeUnit.SECONDS) && Boolean.TRUE.equals(done.get(id)) && f.length() > 44;
            if (ok) return f;
            tts.stop();
            f.delete();
            return null;
        } finally {
            waiting.remove(id);
            done.remove(id);
        }
    }

    /** Appens fingeravtryck. Behövs när nyckeln ska låsas till appen. */
    @SuppressWarnings("deprecation")
    static String certSha1(Context ctx) {
        try {
            PackageInfo p = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
            StringBuilder b = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-1").digest(p.signatures[0].toByteArray())) b.append(String.format(Locale.ROOT, "%02X", x));
            return b.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
