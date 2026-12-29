package com.storiway.car;

import static org.junit.Assert.*;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

import java.io.IOException;
import java.util.List;

@RunWith(RobolectricTestRunner.class)
public class GuideTest {
    private static final double LAT = 59.4300, LON = 17.8200;

    @Test public void narmastForstAvenSmaPlatser() throws Exception {
        List<Spot> l = new Guide(FakeNet.riddersvik()).shortList(LAT, LON);
        assertEquals(2, l.size()); // skolan och det som ligger långt bort är inte med
        assertEquals("Tempeludden", l.get(0).name);
        assertEquals("Riddersvik", l.get(1).name);
    }

    @Test public void berattarOmPlatsenOchDetNarmaste() throws Exception {
        String t = new Guide(FakeNet.riddersvik()).whereAmI(LAT, LON).all();
        assertTrue(t, t.startsWith("Du är vid Riddersviksvägen, i Hässelby i Stockholm, Stockholms län."));
        assertTrue(t, t.contains("Precis där du är: Tempeludden. I parken finns flera uddar"));
        assertTrue(t, t.contains("Staden grundades 1252."));
        assertTrue(t, t.contains("I närheten finns Riddersvik."));
        assertFalse(t, t.contains("källa som inte"));
    }

    @Test public void berattarAldrigSammaSakTvaGanger() throws Exception {
        Guide g = new Guide(FakeNet.riddersvik());
        g.whereAmI(LAT, LON);
        Guide.Story s = g.next(LAT, LON);
        assertEquals("Riddersvik", s.title);
        assertEquals("Riddersvik, ungefär 400 meter bort. Riddersvik är en herrgård vid Mälaren. Den byggdes på 1700-talet.", s.all());
        assertNull(g.next(LAT, LON));
    }

    @Test public void engelskTextSagsTillOchLasesPaEngelska() throws Exception {
        FakeNet n = new FakeNet()
                .on("sv.wikipedia.org", "{}")
                .on("overpass-api", "{'elements':[]}")
                .on("generator=geosearch", "{'query':{'pages':[{'title':'Old Mill','description':'mill in Kent','coordinates':[{'lat':51.0,'lon':1.0}]}]}}")
                .on("titles=Old Mill", "{'query':{'pages':[{'title':'Old Mill','extract':'Old Mill is a mill.'}]}}");
        Guide.Story s = new Guide(n).next(51.0, 1.0);
        assertEquals("sv", s.parts.get(0).lang);
        assertTrue(s.parts.get(0).text.contains("bara en engelsk text"));
        assertEquals("en", s.parts.get(1).lang);
    }

    @Test public void natfelBlirFelOchKanForsokasIgen() throws Exception {
        FakeNet n = FakeNet.riddersvik();
        Guide g = new Guide(n);
        n.down = true;
        assertThrows(IOException.class, () -> g.next(LAT, LON));
        assertThrows(IOException.class, () -> g.whereAmI(LAT, LON));
        n.down = false;
        assertEquals("Tempeludden", g.next(LAT, LON).title);
    }

    @Test public void upptagetWikipediaArEttFel() {
        FakeNet n = new FakeNet().on("wikipedia", "{'error':{'code':'cirrussearch-too-busy-error'}}").on("overpass", "nej");
        assertThrows(IOException.class, () -> new Guide(n).nearby(LAT, LON));
    }

    @Test public void meningar() {
        assertEquals(2, Texts.sentences("Den är 1,5 km lång, ca. 3 m bred, t.ex. vid S:t Eriks bro. Sedan 1901 är den stängd.").size());
        assertEquals("Amesbury är en stad.", Texts.clean("Amesbury (engelskt uttal: [ˈeɪmzbəri]) är en stad."));
        assertEquals("ungefär 1,5 kilometer bort", Texts.distance(1.6));
    }

    @Test public void sokningenMissarMenArtikelnIntillLases() throws Exception {
        FakeNet n = FakeNet.riddersvik().on("list=search", "{'query':{'search':[]}}");
        assertTrue(new Guide(n).next(LAT, LON).all().contains("I parken finns flera uddar"));
    }

    @Test public void kortaArtiklarOmSmasjoarHoppasOver() throws Exception {
        FakeNet n = new FakeNet().on("overpass-api", "{'elements':[]}").on("generator=geosearch", "{'query':{'pages':["
                + "{'title':'Laggaren','length':3000,'description':'sjö i Östergötland','coordinates':[{'lat':58.2,'lon':15.2}]},"
                + "{'title':'Boterydsjön','length':3000,'coordinates':[{'lat':58.2,'lon':15.2}]},"
                + "{'title':'Vättern','length':40000,'description':'sjö i Sverige','coordinates':[{'lat':58.2,'lon':15.2}]}]}}");
        List<Spot> l = new Guide(n).shortList(58.2, 15.2);
        assertEquals(1, l.size());
        assertEquals("Vättern", l.get(0).name);
    }

    @Test public void decimaltalLasesMedKomma() {
        assertEquals("ungefär 1 komma 5 kilometer bort", Texts.spoken(Texts.distance(1.6), "sv"));
        assertEquals("Åren 1901, 1905 och 11 komma 25 meter.", Texts.spoken("Åren 1901, 1905 och 11,25 meter.", "sv"));
        assertEquals("12,676 people", Texts.spoken("12,676 people", "en"));
    }
}
