package com.storiway.car;

/** En plats att berätta om. */
final class Spot {
    String name = "";
    String kind = "";
    String desc = "";
    double lat, lon, km;
    /** Artikel på Wikipedia, om den är känd. */
    String wikiLang, wikiTitle, wikidata;
    /** Texten som ska läsas. null = inte hämtad än, "" = det finns ingen. */
    String text;
    String textLang = Guide.LANG;

    /** Bilden i platsens egen artikel, om det finns en. */
    String image;

    String key() { return wikiTitle != null ? wikiTitle : name; }
}
