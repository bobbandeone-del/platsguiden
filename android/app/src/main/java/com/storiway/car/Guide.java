package com.storiway.car;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Tar reda på var du är och vad som finns att berätta. Samma källor och regler som webbappen:
 * det som ligger närmast kommer först, även små platser, och svenska går före engelska.
 * Anropen väntar på nätet och får inte göras på huvudtråden.
 */
final class Guide {
    static final String LANG = "sv";
    static final double NEAR_KM = 3, SPOT_KM = 1.5, TOWN_STEP_KM = 2.5;
    static final int LIST_MAX = 10;

    /** Ett stycke text och språket det ska läsas på. */
    static final class Part {
        final String text, lang;
        Part(String text, String lang) { this.text = text; this.lang = lang; }
    }

    static final class Story {
        final String title, subtitle;
        /** Adressen till en bild av platsen, eller null. */
        String image;
        final List<Part> parts = new ArrayList<>();
        Story(String title, String subtitle) { this.title = title; this.subtitle = subtitle; }
        Story add(String text) { return add(text, LANG); }
        Story add(String text, String lang) { if (!text.trim().isEmpty()) parts.add(new Part(text.trim(), lang)); return this; }
        String all() { StringBuilder b = new StringBuilder(); for (Part p : parts) b.append(p.text).append(' '); return b.toString().trim(); }
    }

    // Artiklar som har en position men inte är något att titta på (GUIDE_DULL i app.js).
    private static final Pattern DULL = Pattern.compile("(tingslag|domsag|församling\\b|distrikt\\b|kontrakt\\b|\\bpastorat|valkrets|ambassad|station\\b|skolan?\\b|skolor\\b|gymnasi|universitet|institut|sjukhus|klinik|företag|bolag|förlag|tidning|förening|förbund|organisation|myndighet|stiftelse|handelskammare|kommun\\b|stadsdel|huvudstad|tätort|småort|socken\\b|\\bort\\b|bostadsområde|motorväg|tunneln?\\b|köpcentrum|studios?\\b|parish|district|embassy|school|university|hospital|company|municipality|suburb|neighbou?rhood|village)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern STUB = Pattern.compile("^(in)?(sjö|tjärn|göl|plats|vattendrag|å|bäck|ö)$", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern LAKE = Pattern.compile("(sjön|gölen|tjärnen|tjärn|göl|bäcken|viken)(,.*| \\(.*)?$", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern ART = Pattern.compile("staty|skulptur|byst|konstverk|relief|fontän|minnesm|minnessten|monument", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final String[] OVERPASS = {"https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"};

    private final Net net;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    final Set<String> told = Collections.synchronizedSet(new HashSet<>());

    private List<Spot> spots = new ArrayList<>();
    private double spotsLat, spotsLon;
    private boolean spotsOk;
    /** Den senaste sökningen efter en text fick inget svar från nätet. */
    private boolean textError;
    private String town, townImage;
    private double townLat, townLon;

    Guide(Net net) { this.net = net; }

    void close() { pool.shutdownNow(); }

    static double km(double lat1, double lon1, double lat2, double lon2) {
        double r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2), b = Math.sin((lon2 - lon1) * r / 2);
        double h = a * a + Math.cos(lat1 * r) * Math.cos(lat2 * r) * b * b;
        return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
    }

    // ---------- Berättelser ----------

    /** "Var är jag?": adressen, det som ligger närmast och något om orten. */
    synchronized Story whereAmI(double lat, double lon) throws IOException {
        Future<JSONObject> addr = pool.submit(() -> address(lat, lon, 18));
        IOException spotsError = null;
        List<Spot> near = Collections.emptyList();
        try { near = nearby(lat, lon); } catch (IOException e) { spotsError = e; }
        JSONObject a = null;
        try { a = addr.get(15, TimeUnit.SECONDS); } catch (Exception e) { if (spotsError != null) throw spotsError; }
        if (a == null) a = new JSONObject();

        String place = townOf(a);
        Story s = new Story(place.isEmpty() ? "Här är du" : place, "Var är jag?");
        s.add(where(a, place));
        if (!place.isEmpty()) { town = place; townLat = lat; townLon = lon; }

        textError = false;
        Spot c = firstWithText(near, 6, false);
        if (c != null) { told.add(c.key()); tell(s, c, c.km < 0.1 ? "Precis där du är: " : "Närmast dig: "); }
        if (!place.isEmpty() && told.add("ort:" + place)) s.add(aboutTown(place, 3));
        if (s.image == null) s.image = townImage;

        List<String> names = new ArrayList<>();
        for (Spot x : near) if (x != c && !told.contains(x.key()) && names.size() < 3) names.add(x.name);
        if (!names.isEmpty()) s.add("I närheten finns " + join(names) + ".");
        if (c == null && (spotsError != null || textError)) {
            if (s.parts.isEmpty()) throw new IOException("Inget svar");
            s.add("Jag får inget svar från Wikipedia just nu, så mer än så kan jag inte berätta än.");
        }
        if (s.parts.isEmpty()) {
            s.add("Jag hittade inget att berätta om just här.");
        }
        return s;
    }

    /** Nästa sak att berätta medan du kör, eller null om det inte finns något nytt här. */
    synchronized Story next(double lat, double lon) throws IOException {
        if (town == null || km(townLat, townLon, lat, lon) > TOWN_STEP_KM) {
            JSONObject a = null;
            try { a = address(lat, lon, 12); } catch (IOException e) { /* orten är inte viktigast */ }
            if (a != null) {
                String old = town, now = townOf(a);
                townLat = lat; townLon = lon;
                town = now;
                if (old != null && !now.isEmpty() && !now.equals(old) && told.add("ort:" + now)) {
                    Story s = new Story(now, "Ny ort").add("Nu kommer du till " + now + ".").add(aboutTown(now, 2));
                    s.image = townImage;
                    return s;
                }
            }
        }
        List<Spot> fresh = new ArrayList<>();
        for (Spot s : nearby(lat, lon)) if (!told.contains(s.key())) fresh.add(s);
        Spot c = firstWithText(fresh, 8, true);
        return c == null ? null : about(c);
    }

    /** Berättar om en vald plats. */
    synchronized Story about(Spot x) throws IOException {
        if (x.text == null) describe(x);
        Story s = new Story(x.name, x.kind.isEmpty() ? Texts.shortDistance(x.km) : x.kind + " · " + Texts.shortDistance(x.km));
        told.add(x.key());
        if (x.text.isEmpty()) return s.add(x.name + ", " + Texts.distance(x.km) + ". Jag hittade ingen text om den här platsen.");
        tell(s, x, "");
        return s;
    }

    private static void tell(Story s, Spot x, String lead) {
        s.image = x.image;
        String intro = lead + x.name + (x.km < 0.1 ? "" : ", " + Texts.distance(x.km)) + ".";
        if (x.textLang.equals(LANG)) s.add(intro + " " + x.text);
        else s.add(intro + " Det finns bara en engelsk text om det här, så den läses på engelska.").add(x.text, x.textLang);
    }

    private static String where(JSONObject a, String place) {
        String road = pick(a, "road", "square", "pedestrian", "neighbourhood");
        String part = pick(a, "suburb", "city_district");
        String muni = a.optString("municipality");
        StringBuilder b = new StringBuilder();
        if (!road.isEmpty()) b.append("vid ").append(road);
        if (!place.isEmpty()) b.append(b.length() > 0 ? ", i " : "i ").append(!part.isEmpty() && !part.equals(place) ? part + " i " + place : place);
        else if (!muni.isEmpty()) b.append(b.length() > 0 ? ", i " : "i ").append(muni);
        String region = pick(a, "county", "state"), country = "se".equals(a.optString("country_code")) ? "" : a.optString("country");
        for (String x : new String[]{region, country}) if (!x.isEmpty() && b.length() > 0) b.append(", ").append(x);
        return b.length() == 0 ? "" : "Du är " + b + ".";
    }

    private static String townOf(JSONObject a) { return pick(a, "city", "town", "village", "hamlet"); }

    private static String pick(JSONObject o, String... keys) {
        for (String k : keys) if (!o.optString(k).isEmpty()) return o.optString(k);
        return "";
    }

    private static String join(List<String> l) {
        return l.size() < 2 ? String.join("", l) : String.join(", ", l.subList(0, l.size() - 1)) + " och " + l.get(l.size() - 1);
    }

    /** Något om orten. Artikeln måste ligga nära, så att en annan ort med samma namn aldrig läses upp. */
    private String aboutTown(String name, int n) {
        townImage = null;
        try {
            JSONArray p = pages(wiki(LANG, "action=query&redirects=1&prop=extracts|coordinates|pageimages&piprop=thumbnail&pithumbsize=500&exintro=1&explaintext=1&titles=" + enc(name)));
            if (p.length() == 0) return "";
            JSONArray c = p.getJSONObject(0).optJSONArray("coordinates");
            if (c == null || km(c.getJSONObject(0).getDouble("lat"), c.getJSONObject(0).getDouble("lon"), townLat, townLon) > 25) return "";
            townImage = image(p.getJSONObject(0));
            return Texts.first(Texts.clean(p.getJSONObject(0).optString("extract")), n);
        } catch (IOException | JSONException e) {
            return "";
        }
    }

    /** Den närmaste platsen som det finns något att berätta om. Går det inte att nå nätet alls blir det ett fel. */
    private Spot firstWithText(List<Spot> list, int tries, boolean mustAnswer) throws IOException {
        IOException err = null;
        for (Spot x : list) {
            if (x.text == null) {
                if (tries-- <= 0) break;
                try { describe(x); } catch (IOException e) { err = e; continue; }
            }
            if (!x.text.isEmpty()) return x;
        }
        textError = err != null;
        if (err != null && mustAnswer) throw err;
        return null;
    }

    // ---------- Platser ----------

    /** Allt runt dig, det närmaste först. Hämtas på nytt när du har flyttat dig en bit. */
    synchronized List<Spot> nearby(double lat, double lon) throws IOException {
        if (!spotsOk || km(spotsLat, spotsLon, lat, lon) > 0.7) {
            Map<String, Spot> known = new HashMap<>();
            for (Spot s : spots) known.put(s.key(), s);
            Future<List<Spot>> small = pool.submit(() -> smallPlaces(lat, lon));
            IOException wikiError = null;
            List<Spot> all = new ArrayList<>();
            try {
                all.addAll(articles(LANG, lat, lon));
                if (all.isEmpty()) all.addAll(articles("en", lat, lon));
            } catch (IOException e) { wikiError = e; }
            boolean smallOk = true;
            try { all.addAll(small.get(9, TimeUnit.SECONDS)); } catch (Exception e) { smallOk = false; small.cancel(true); }
            if (wikiError != null && !smallOk) throw wikiError;
            Map<String, Spot> merged = new HashMap<>();
            for (Spot s : all) {
                Spot old = known.get(s.key());
                merged.putIfAbsent(s.key(), old != null ? old : s);
            }
            spots = new ArrayList<>(merged.values());
            spotsLat = lat; spotsLon = lon;
            // Svarade bara den ena källan används svaret, men nästa gång hämtas allt igen.
            spotsOk = wikiError == null && smallOk;
        }
        List<Spot> out = new ArrayList<>();
        Set<String> names = new HashSet<>();
        for (Spot s : spots) s.km = km(lat, lon, s.lat, s.lon);
        Collections.sort(spots, (x, y) -> Double.compare(x.km, y.km));
        for (Spot s : spots) if (s.km <= NEAR_KM && names.add(s.name)) out.add(s);
        return out;
    }

    /** Listan på bilskärmen: högst tio, och aldrig något som visat sig sakna text. */
    List<Spot> shortList(double lat, double lon) throws IOException {
        List<Spot> out = new ArrayList<>();
        for (Spot s : nearby(lat, lon)) if (out.size() < LIST_MAX && !"".equals(s.text)) out.add(s);
        return out;
    }

    private List<Spot> articles(String wl, double lat, double lon) throws IOException {
        JSONArray p = pages(wiki(wl, "action=query&generator=geosearch&ggscoord=" + coord(lat) + "%7C" + coord(lon)
                + "&ggsradius=" + Math.round(NEAR_KM * 1000 + 700) + "&ggslimit=500&prop=coordinates|description|info&colimit=max"));
        List<Spot> out = new ArrayList<>();
        for (int i = 0; i < p.length(); i++) {
            JSONObject o = p.optJSONObject(i);
            JSONArray c = o.optJSONArray("coordinates");
            if (c == null) continue;
            Spot s = new Spot();
            s.name = s.wikiTitle = o.optString("title");
            s.wikiLang = wl;
            s.desc = o.optString("description");
            // Bara orden före platsangivelsen räknas: "skulptur i Solna kommun" är en skulptur.
            String kind = s.desc.split(" (?:i|på|vid|in|at|of|utanför|från|som) ")[0];
            if (DULL.matcher(s.name).find() || DULL.matcher(kind).find()) continue;
            // Svenska Wikipedia har tusentals korta artiklar om småsjöar och orter med bara mått och siffror.
            if (o.optInt("length", 9999) < 5000 && (STUB.matcher(kind).find() || s.desc.isEmpty() && LAKE.matcher(s.name).find())) continue;
            s.kind = kind.length() <= 30 ? Texts.cap(kind) : "";
            s.lat = c.optJSONObject(0).optDouble("lat");
            s.lon = c.optJSONObject(0).optDouble("lon");
            out.add(s);
        }
        return out;
    }

    /** Uddar, parker, kyrkor, minnesmärken och annat smått som sällan har en egen artikel. */
    private List<Spot> smallPlaces(double lat, double lon) throws IOException {
        String at = "(around:" + Math.round(SPOT_KM * 1000) + "," + coord(lat) + "," + coord(lon) + ")";
        String q = "[out:json][timeout:8];("
                + "nwr" + at + "[tourism~\"^(attraction|museum|viewpoint|gallery|artwork|zoo|theme_park|aquarium)$\"][name];"
                + "nwr" + at + "[historic][name];"
                + "nwr" + at + "[natural~\"^(cape|cave_entrance|peak|beach|spring|rock|stone|arch)$\"][name];"
                + "nwr" + at + "[waterway=waterfall][name];"
                + "nwr" + at + "[leisure~\"^(park|garden|nature_reserve)$\"][name];"
                + "nwr" + at + "[man_made~\"^(lighthouse|windmill|watermill|tower|obelisk)$\"][name];"
                + "nwr" + at + "[amenity~\"^(place_of_worship|fountain)$\"][name];"
                + "node" + at + "[place~\"^(locality|islet)$\"][name];);out tags center 300;";
        IOException err = null;
        for (String url : OVERPASS) {
            try {
                JSONArray el = json(net.call(url, "data=" + enc(q), Map.of("Content-Type", "application/x-www-form-urlencoded"), 8000)).optJSONArray("elements");
                List<Spot> out = new ArrayList<>();
                for (int i = 0; el != null && i < el.length(); i++) {
                    Spot s = parse(el.optJSONObject(i));
                    if (s != null) out.add(s);
                }
                return out;
            } catch (IOException e) { err = e; }
        }
        throw err;
    }

    private static Spot parse(JSONObject el) {
        JSONObject t = el.optJSONObject("tags"), c = el.has("lat") ? el : el.optJSONObject("center");
        if (t == null || c == null) return null;
        Spot s = new Spot();
        s.name = pick(t, "name:" + LANG, "name");
        s.lat = c.optDouble("lat");
        s.lon = c.optDouble("lon");
        s.kind = kind(t);
        s.desc = t.optString("description:" + LANG);
        if (t.has("wikidata")) s.wikidata = t.optString("wikidata");
        String[] w = t.optString("wikipedia").split(":", 2);
        if (w.length == 2 && w[0].equals(LANG)) { s.wikiLang = LANG; s.wikiTitle = w[1].replace('_', ' '); }
        return s.name.isEmpty() ? null : s;
    }

    private static final String[][] KINDS = {
            {"tourism", "museum", "Museum"}, {"tourism", "viewpoint", "Utsiktsplats"}, {"tourism", "gallery", "Galleri"}, {"tourism", "artwork", "Konstverk"},
            {"tourism", "zoo", "Djurpark"}, {"tourism", "theme_park", "Nöjespark"}, {"tourism", "aquarium", "Akvarium"},
            {"historic", "castle", "Slott"}, {"historic", "manor", "Herrgård"}, {"historic", "monument", "Monument"}, {"historic", "memorial", "Minnesmärke"},
            {"historic", "ruins", "Ruin"}, {"historic", "archaeological_site", "Fornlämning"}, {"historic", "runestone", "Runsten"}, {"historic", "ship", "Historiskt fartyg"},
            {"historic", "", "Historisk plats"}, {"natural", "cape", "Udde"}, {"natural", "cave_entrance", "Grotta"}, {"natural", "peak", "Bergstopp"},
            {"natural", "beach", "Strand"}, {"natural", "spring", "Källa"}, {"natural", "", "Klippa"}, {"waterway", "", "Vattenfall"},
            {"leisure", "park", "Park"}, {"leisure", "garden", "Trädgård"}, {"leisure", "nature_reserve", "Naturreservat"},
            {"man_made", "lighthouse", "Fyr"}, {"man_made", "tower", "Torn"}, {"man_made", "obelisk", "Monument"}, {"man_made", "", "Kvarn"},
            {"amenity", "fountain", "Fontän"}, {"place", "", "Plats"}, {"tourism", "", "Sevärdhet"},
    };

    private static String kind(JSONObject t) {
        for (String[] k : KINDS) if (k[1].isEmpty() ? t.has(k[0]) : k[1].equals(t.optString(k[0]))) return k[2];
        return "christian".equals(t.optString("religion")) ? "Kyrka" : "Plats";
    }

    // ---------- Texter ----------

    /** Fyller i texten: egen artikel, artikeln enligt Wikidata eller stycket i en artikel intill. */
    private void describe(Spot x) throws IOException {
        if (x.wikiTitle == null && x.wikidata != null && x.wikidata.matches("Q\\d+")) {
            JSONObject e = json(net.call("https://www.wikidata.org/w/api.php?action=wbgetentities&ids=" + x.wikidata
                    + "&props=sitelinks%7Cdescriptions&languages=" + LANG + "&format=json", null, Map.of(), 10000));
            JSONObject ent = at(at(e, "entities"), x.wikidata);
            String title = at(at(ent, "sitelinks"), LANG + "wiki").optString("title");
            if (!title.isEmpty()) { x.wikiLang = LANG; x.wikiTitle = title; }
            if (x.desc.isEmpty()) x.desc = at(at(ent, "descriptions"), LANG).optString("value");
        }
        String text = "";
        if (x.wikiTitle != null) {
            JSONObject p = page(x.wikiLang, x.wikiTitle, "&exintro=1" + (x.wikiLang.equals(LANG) ? "" : "&lllang=" + LANG));
            x.image = image(p);
            JSONArray ll = p.optJSONArray("langlinks");
            if (ll != null && ll.length() > 0) {
                String local = ll.optJSONObject(0).optString("title");
                String own = Texts.clean(page(LANG, local, "&exintro=1").optString("extract"));
                if (!own.isEmpty()) { x.wikiLang = LANG; x.name = local; text = own; }
            }
            if (text.isEmpty()) text = Texts.clean(p.optString("extract"));
            text = Texts.first(text, 4);
        }
        String lang = x.wikiLang == null ? LANG : x.wikiLang;
        if (text.isEmpty()) { text = mention(x); lang = LANG; }
        if (text.isEmpty() && x.desc.length() > 20) { text = Texts.cap(x.desc); lang = LANG; }
        x.textLang = lang;
        x.text = text;
    }

    private String mention(Spot x) throws IOException {
        if (x.name.length() < 5) return "";
        JSONObject r = wiki(LANG, "action=query&list=search&srlimit=3&srsearch=" + enc("\"" + x.name.replace("\"", "") + "\" nearcoord:5km," + coord(x.lat) + "," + coord(x.lon)));
        JSONArray hits = at(r, "query").optJSONArray("search");
        List<String> titles = new ArrayList<>();
        for (int i = 0; hits != null && i < hits.length(); i++) titles.add(hits.optJSONObject(i).optString("title"));
        // Sökningen missar ibland. Läs då artiklarna som ligger allra närmast platsen.
        if (titles.isEmpty()) {
            List<Spot> close = new ArrayList<>();
            for (Spot s : spots) if (LANG.equals(s.wikiLang) && !s.name.equals(x.name) && km(x.lat, x.lon, s.lat, s.lon) < 1) close.add(s);
            Collections.sort(close, (p, q) -> Double.compare(km(x.lat, x.lon, p.lat, p.lon), km(x.lat, x.lon, q.lat, q.lon)));
            for (Spot s : close.subList(0, Math.min(3, close.size()))) titles.add(s.wikiTitle);
        }
        for (String title : titles) {
            String full = page(LANG, title, "").optString("extract");
            String text = title.equalsIgnoreCase(x.name) ? Texts.first(Texts.clean(full), 4) : Texts.passageAbout(full, x.name);
            if (text.isEmpty()) continue;
            // En staty heter ofta som en person. Då måste texten handla om själva konstverket.
            if (x.kind.matches("Konstverk|Minnesmärke|Monument") && !ART.matcher(text).find()) continue;
            return text;
        }
        return "";
    }

    // ---------- Nät ----------

    private JSONObject page(String wl, String title, String extra) throws IOException {
        JSONArray p = pages(wiki(wl, "action=query&redirects=1&explaintext=1&piprop=thumbnail&pithumbsize=500&prop=extracts|pageimages" + (extra.contains("lllang") ? "|langlinks" : "") + extra + "&titles=" + enc(title)));
        return p.length() == 0 ? new JSONObject() : p.optJSONObject(0);
    }

    private static String image(JSONObject page) {
        String u = at(page, "thumbnail").optString("source");
        // Kartor, vapen och ritningar säger inget om hur platsen ser ut.
        return u.matches("https://[a-z]+\\.wikimedia\\.org/.*") && !u.toLowerCase(java.util.Locale.ROOT).contains(".svg") ? u : null;
    }

    private JSONObject wiki(String wl, String q) throws IOException {
        JSONObject r = json(net.call("https://" + wl + ".wikipedia.org/w/api.php?format=json&formatversion=2&" + q.replace("|", "%7C"), null, Map.of(), 12000));
        // Wikipedia svarar ibland "för mycket att göra" med status 200. Det är ett fel, inte ett tomt svar.
        if (r.has("error")) throw new IOException("Wikipedia: " + at(r, "error").optString("code"));
        return r;
    }

    private JSONObject address(double lat, double lon, int zoom) throws IOException {
        return at(json(net.call("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=" + zoom
                + "&lat=" + coord(lat) + "&lon=" + coord(lon) + "&accept-language=" + LANG + ",en", null, Map.of(), 10000)), "address");
    }

    private static JSONArray pages(JSONObject r) { JSONArray p = at(r, "query").optJSONArray("pages"); return p == null ? new JSONArray() : p; }

    private static JSONObject at(JSONObject o, String k) { JSONObject x = o.optJSONObject(k); return x == null ? new JSONObject() : x; }

    private static JSONObject json(String s) throws IOException {
        try { return new JSONObject(s); } catch (JSONException e) { throw new IOException("Oväntat svar"); }
    }

    private static String coord(double d) { return String.format(java.util.Locale.ROOT, "%.4f", d); }

    static String enc(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (java.io.UnsupportedEncodingException e) { throw new IllegalStateException(e); }
    }
}
