package com.storiway.car;

import java.io.IOException;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Svarar i stället för nätet. Regeln som läggs till först och matchar adressen används. */
class FakeNet implements Net {
    final Map<String, String> rules = new LinkedHashMap<>();
    final List<String> calls = new ArrayList<>();
    boolean down;

    FakeNet on(String part, String answer) { rules.put(part, answer.replace('\'', '"')); return this; }

    @Override
    public synchronized String call(String url, String body, Map<String, String> headers, int timeoutMs) throws IOException {
        String u = URLDecoder.decode(url, "UTF-8");
        calls.add(u);
        if (down) throw new IOException("HTTP 503");
        for (Map.Entry<String, String> r : rules.entrySet()) if (u.contains(r.getKey())) return r.getValue();
        return "{}";
    }

    @Override
    public byte[] bytes(String url) {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        android.graphics.Bitmap.createBitmap(500, 300, android.graphics.Bitmap.Config.ARGB_8888).compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, o);
        return o.toByteArray();
    }

    /** Riddersvik i Hässelby: udden finns bara i kartan, och texten står i artikeln om gården. */
    static FakeNet riddersvik() {
        return new FakeNet()
                .on("nominatim", "{'address':{'road':'Riddersviksvägen','suburb':'Hässelby','city':'Stockholm','county':'Stockholms län','country_code':'se','country':'Sverige'}}")
                .on("overpass-api", "{'elements':[{'type':'node','lat':59.4302,'lon':17.8202,'tags':{'name':'Tempeludden','place':'locality'}}]}")
                .on("generator=geosearch", "{'query':{'pages':["
                        + "{'title':'Riddersvik','description':'herrgård i Stockholm','coordinates':[{'lat':59.4330,'lon':17.8250}]},"
                        + "{'title':'Hässelby skola','description':'skola i Stockholm','coordinates':[{'lat':59.4301,'lon':17.8201}]},"
                        + "{'title':'Långt bort','description':'slott','coordinates':[{'lat':59.4900,'lon':17.8201}]}]}}")
                .on("list=search", "{'query':{'search':[{'title':'Riddersvik'}]}}")
                .on("exintro=1&titles=Riddersvik", "{'query':{'pages':[{'title':'Riddersvik','thumbnail':{'source':'https://thumb.wikimedia.org/r.jpg?utm_source=x'},'extract':'Riddersvik ( ) är en herrgård vid Mälaren. Den byggdes på 1700-talet.'}]}}")
                .on("titles=Riddersvik", "{'query':{'pages':[{'title':'Riddersvik','extract':'Riddersvik är en herrgård vid Mälaren.\\n\\n== Parken ==\\nI parken finns flera uddar, bland annat Tempeludden som sticker ut i sjön. På udden stod ett tempel.\\n\\n== Referenser ==\\nTempeludden i en källa som inte ska läsas upp alls.'}]}}")
                .on("titles=Stockholm", "{'query':{'pages':[{'title':'Stockholm','coordinates':[{'lat':59.33,'lon':18.06}],'extract':'Stockholm är Sveriges huvudstad. Staden grundades 1252.'}]}}");
    }
}
