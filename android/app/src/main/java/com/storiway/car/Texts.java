package com.storiway.car;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Textregler. Samma regler som i webbappens app.js (passageAbout, cleanIntro, cloudChunks). */
final class Texts {
    private Texts() { }

    private static final int CI = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    /** En mening slutar vid .!? följt av blanksteg och stor bokstav, så att "1,5" och "t.ex. en" hålls ihop. */
    private static final Pattern END = Pattern.compile("(?<=[.!?][\"”»)]?)\\s+(?=[\\p{Lu}\\d\"”»])");
    private static final Pattern ABBR = Pattern.compile("(^|\\s)(\\p{L}|ca|bl\\.a|t\\.ex|f\\.d|s:t|st|dr|kl|nr|resp|jfr|dvs|m\\.fl|o\\.s\\.v)\\.$", CI);
    private static final Pattern NO_PROSE = Pattern.compile("^=+\\s*(referenser|noter|källor|litteratur|se även|externa länkar|vidare läsning|bilder|galleri|references|notes|sources|see also|external links|further reading|gallery).*", CI);
    private static final Pattern PRONOUN = Pattern.compile("^(den|det|de|dessa|denna|detta|han|hon|här|där|it|they|this|these|he|she|there)\\s", CI);
    private static final Pattern TERRAIN = Pattern.compile("^(\\p{L}{5,}?)(udden?|näset|holmen?|kullen?|backen?|höjden|berget|viken|klippan)$", CI);

    static List<String> sentences(String text) {
        List<String> out = new ArrayList<>();
        for (String s : END.split(text.replaceAll("\\s+", " ").trim())) {
            int last = out.size() - 1;
            if (last >= 0 && ABBR.matcher(out.get(last)).find()) out.set(last, out.get(last) + " " + s);
            else if (!s.isEmpty()) out.add(s);
        }
        return out;
    }

    static String first(String text, int n) {
        List<String> s = sentences(text);
        return String.join(" ", s.subList(0, Math.min(n, s.size())));
    }

    static String clean(String t) {
        return t.replaceAll("^(?:(?:För|For) [^\\n]*(?:, se |, see )[^\\n]*\\n+)+", "")
                // Uttal i ljudskrift går inte att läsa upp.
                .replaceAll("\\s*\\([^()]*(?:uttal|IPA|\\[)[^()]*\\)", "")
                .replaceAll("\\s*\\(\\s*[,;:]?\\s*\\)", "")
                .replaceAll("\\s*\\((\\d{4})\\)", ", år $1")
                .replaceAll("\\s+", " ").trim();
    }

    private static Pattern word(String w) {
        return Pattern.compile("(^|[^\\p{L}])(" + Pattern.quote(w) + ")($|[^\\p{L}])", CI);
    }

    /** Stycket i en artikel som handlar om en mindre plats, till exempel Tempeludden i artikeln om Riddersvik. */
    static String passageAbout(String article, String name) {
        List<List<String>> paras = new ArrayList<>();
        for (String line : article.split("\n")) {
            if (NO_PROSE.matcher(line).matches()) break;
            if (line.startsWith("=") || line.trim().length() < 40) continue;
            paras.add(sentences(line));
        }
        List<String> hit = find(paras, word(name));
        if (hit == null) return "";
        Matcher m = TERRAIN.matcher(name);
        if (m.matches()) {
            List<String> better = find(paras, word(m.group(1)));
            if (better != null && better.size() > 1) hit = better;
        }
        return clean(String.join(" ", hit));
    }

    private static List<String> find(List<List<String>> paras, Pattern re) {
        for (List<String> p : paras) {
            for (int i = 0; i < p.size(); i++) {
                if (!re.matcher(p.get(i)).find()) continue;
                int from = i > 0 && PRONOUN.matcher(p.get(i)).find() ? i - 1 : i;
                return p.subList(from, Math.min(p.size(), from + 4));
            }
        }
        return null;
    }

    /** Delar upp texten så att rösten kommer igång snabbt: korta bitar först, sedan längre. */
    static List<String> chunks(String text) {
        List<String> out = new ArrayList<>();
        for (String s : sentences(text)) {
            int last = out.size() - 1;
            if (last >= 0 && (out.get(last) + s).length() < (last == 0 ? 160 : 600)) out.set(last, out.get(last) + " " + s);
            else out.add(s);
        }
        return out;
    }

    /** Svenska röster läser "1,7" som "1 7". Skrivs om precis före uppläsningen, så att skärmen visar det vanliga. */
    static String spoken(String text, String lang) {
        return lang.equals("sv") ? text.replaceAll("(?<![\\d,])(\\d+),(\\d+)(?![\\d,])", "$1 komma $2") : text;
    }

    static String distance(double km) {
        if (km < 0.1) return "precis här";
        if (km < 0.95) return "ungefär " + Math.max(1, Math.round(km * 10)) * 100 + " meter bort";
        double r = Math.round(km * 2) / 2.0;
        return "ungefär " + (r == Math.rint(r) ? String.valueOf((long) r) : String.format(Locale.ROOT, "%.1f", r).replace('.', ',')) + " kilometer bort";
    }

    static String shortDistance(double km) {
        return km < 0.95 ? Math.round(km * 20) * 50 + " m" : String.format(Locale.ROOT, "%.1f", km).replace('.', ',') + " km";
    }

    static String cap(String s) { return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(Locale.ROOT) + s.substring(1); }
}
