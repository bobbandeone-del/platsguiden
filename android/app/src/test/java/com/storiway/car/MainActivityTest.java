package com.storiway.car;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

import java.io.File;
import java.io.FileOutputStream;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "sv-w412dp-h900dp-xhdpi")
public class MainActivityTest {
    /** Ritar sidan till build/telefonen.png, så att den går att titta på. */
    @Test public void sidanGarAttRita() throws Exception {
        MainActivity a = Robolectric.buildActivity(MainActivity.class).create().get();
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(android.Manifest.permission.ACCESS_FINE_LOCATION);
        a.showPermission();
        a.showKey();
        shadowOf(android.os.Looper.getMainLooper()).idle();
        View v = a.findViewById(android.R.id.content);
        v.measure(View.MeasureSpec.makeMeasureSpec(824, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(1800, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, 824, 1800);
        assertTrue(v.getWidth() > 0);
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        try (FileOutputStream out = new FileOutputStream(new File("build/telefonen.png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
    }
}
