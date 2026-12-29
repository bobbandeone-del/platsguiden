package com.storiway.car;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** Enkla nätanrop. Ett gränssnitt, så att testerna kan svara i stället för nätet. */
interface Net {
    /** body == null ger GET, annars POST. Kastar IOException om svaret inte är 200. */
    String call(String url, String body, Map<String, String> headers, int timeoutMs) throws IOException;

    /** En bild. */
    default byte[] bytes(String url) throws IOException { throw new IOException("Ingen bild"); }

    class Http implements Net {
        @Override
        public byte[] bytes(String url) throws IOException { return read(url, null, Map.of(), 12000); }

        @Override
        public String call(String url, String body, Map<String, String> headers, int timeoutMs) throws IOException {
            return new String(read(url, body, headers, timeoutMs), StandardCharsets.UTF_8);
        }

        private static byte[] read(String url, String body, Map<String, String> headers, int timeoutMs) throws IOException {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            try {
                c.setConnectTimeout(Math.min(timeoutMs, 8000));
                c.setReadTimeout(timeoutMs);
                c.setRequestProperty("User-Agent", "Storiway/0.1 (Android)");
                for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
                if (body != null) {
                    c.setDoOutput(true);
                    c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
                }
                int code = c.getResponseCode();
                // Adressen kan innehålla en nyckel och får därför aldrig stå i felet.
                if (code != 200) throw new IOException("HTTP " + code);
                try (InputStream in = c.getInputStream()) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                    return out.toByteArray();
                }
            } finally {
                c.disconnect();
            }
        }
    }
}
