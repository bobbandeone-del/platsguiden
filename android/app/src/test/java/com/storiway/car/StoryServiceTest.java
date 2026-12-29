package com.storiway.car;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.Manifest;
import android.content.Context;
import android.location.Location;
import android.location.LocationManager;
import android.media.session.PlaybackState;
import android.os.Looper;
import android.os.SystemClock;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.shadows.ShadowMediaPlayer;

import java.io.File;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;

/** Kör tjänsten som bilen gör: genom listan och mediekontrollerna. */
@RunWith(RobolectricTestRunner.class)
public class StoryServiceTest {
    static final List<String> spoken = Collections.synchronizedList(new ArrayList<>());

    public static class TestService extends StoryService {
        @Override Voice newVoice() {
            return new Voice(this, net) {
                @Override File synthesize(String text, String lang) throws IOException {
                    spoken.add(text);
                    return File.createTempFile("tal-", ".wav", getCacheDir());
                }
            };
        }
    }

    private final FakeNet net = FakeNet.riddersvik();
    private ServiceController<TestService> c;
    private LocationManager lm;

    @Before public void start() {
        spoken.clear();
        StoryService.net = net;
        ShadowMediaPlayer.setMediaInfoProvider(d -> new ShadowMediaPlayer.MediaInfo(500, 0));
        Context app = RuntimeEnvironment.getApplication();
        lm = app.getSystemService(LocationManager.class);
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION);
        shadowOf(lm).setProviderEnabled(LocationManager.GPS_PROVIDER, true);
    }

    private void connect() {
        c = Robolectric.buildService(TestService.class).create();
    }

    @After public void end() { if (c != null) c.destroy(); }

    private void move(double lat, double lon) {
        Location l = new Location(LocationManager.GPS_PROVIDER);
        l.setLatitude(lat); l.setLongitude(lon); l.setAccuracy(5);
        l.setTime(System.currentTimeMillis()); l.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
        shadowOf(lm).simulateLocation(l);
    }

    private static void await(String what, Callable<Boolean> ok) throws Exception {
        for (int i = 0; i < 400; i++) {
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(100));
            if (ok.call()) return;
            Thread.sleep(10);
        }
        fail("Väntade på: " + what);
    }

    private int state() { return c.get().state; }
    private String title() { return c.get().shownTitle; }

    @Test public void ettTryckBerattarOchFortsatterAvSigSjalv() throws Exception {
        connect();
        move(59.4300, 17.8200);
        c.get().buttons.onPlay();
        await("första berättelsen", () -> String.join(" ", spoken).contains("Tempeludden"));
        await("väntar på mer", () -> title().startsWith("Jag säger till"));
        assertEquals(PlaybackState.STATE_PLAYING, state());
        assertFalse(String.join(" ", spoken).contains("herrgård"));
        await("nästa berättelse när bilen har kört en bit", () -> { move(59.4325, 17.8245); return String.join(" ", spoken).contains("herrgård"); });
    }

    @Test public void pausStopparGuiden() throws Exception {
        connect();
        move(59.4300, 17.8200);
        c.get().buttons.onPlay();
        await("spelar", () -> state() == PlaybackState.STATE_PLAYING);
        c.get().buttons.onPause();
        await("pausad", () -> state() == PlaybackState.STATE_PAUSED);
        int n = spoken.size();
        for (int i = 0; i < 60; i++) { move(59.4325, 17.8245); shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1)); }
        assertEquals(n, spoken.size());
        assertEquals(PlaybackState.STATE_PAUSED, state());
        c.get().buttons.onPlay();
        await("spelar igen", () -> state() == PlaybackState.STATE_PLAYING);
    }

    @Test public void guidenGerInteUppNarNatetForsvinner() throws Exception {
        net.down = true;
        connect();
        move(59.4300, 17.8200);
        c.get().buttons.onPlay();
        await("försökt", () -> !net.calls.isEmpty() && title().startsWith("Jag säger till"));
        net.down = false;
        await("berättar när nätet är tillbaka", () -> { move(59.4300, 17.8200); return String.join(" ", spoken).contains("Tempeludden"); });
    }

    @Test public void natfelSynsNarManHarTryckt() throws Exception {
        net.down = true;
        connect();
        move(59.4300, 17.8200);
        c.get().buttons.onPlayFromMediaId(StoryService.WHERE, null);
        await("fel", () -> state() == PlaybackState.STATE_ERROR);
        assertTrue(c.get().shownError.contains("nätet"));
    }

    @Test public void utanTillstandForPlatsSagsDetTill() throws Exception {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION);
        connect();
        c.get().buttons.onPlay();
        await("fel", () -> state() == PlaybackState.STATE_ERROR);
        assertTrue(c.get().shownError.contains("tillåt plats"));
    }

    @Test public void platsMedRostOchBaraBilenFarLasa() throws Exception {
        connect();
        move(59.4300, 17.8200);
        c.get().buttons.onPlayFromSearch("riddersvik", null);
        await("vald plats", () -> title().equals("Riddersvik"));
        await("foto av platsen", () -> c.get().photo != null);
        assertNull(c.get().onGetRoot("com.okand.app", 12345, null));
        assertNotNull(c.get().onGetRoot("com.google.android.projection.gearhead", 12345, null));
    }
}
