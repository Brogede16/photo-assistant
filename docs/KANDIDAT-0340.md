
# Fotohjælper 0.34.0 · Kandidat til gennemgang

Den lokale kandidat bygger på 0.33.3, commit `76335f65f1d37a5a0ae488e56ec9e4d1dbcf5d21`. Den indeholder 281 tags i 15 facetter, 101 situationspresets fordelt på 16 grundopsætninger og 278 faste guider. Alle 247 tidligere guide-id’er og alle 70 tidligere preset-id’er er bevaret. 31 guider og presets er tilføjet, og 12 indbyggede presets er revideret. Søgemotor, presetvalg, udstyr og kameraindstillinger gælder det samlede katalog.

## Før og efter

- **Børn, vindueslys og bevægelse.** Nu findes særskilte svar til roligt modlys, sovende baby, leg tæt ved et vindue og familie i blandet lys. Ved leg i et lyst felt er 1/320 og f/2.2 et startpunkt med Sigma. Auto ISO koster ca. ISO 2.420 ved illustrativ EV 6 og ca. 9.680 ved EV 4. Ved løb kan du vælge 1/500 og åbne til f/1.8, hvis motivets fokusdybde tillader det.
- **Mad, vindue og modlys kan kombineres.** I 0.33.3 lå vindueslys og modlys i samme eksklusive gruppe. Nu beskriver de henholdsvis lyskilde og retning. Mad ved vinduet kan derfor foreslå Modlys, og begge tags bevares.
- **Flere rækker i vinduets sidelys.** f/5.6 og 1/125 kræver ca. ISO 24.500 ved illustrativ EV 4. Vælg mere lys og tættere rækker. En enkelt række er et særskilt valg, hvor f/4 kan være mere realistisk.
- **Gennem glas.** Akvariefisk i svagt lys kræver tid til motivets bevægelse og fokus på fisken. Til en stille museumsgenstand kan der bruges længere tid håndholdt med IS på 18–55 STM. Forslagene respekterer Uden blitz og Uden stativ.
- **LED på scenen.** Sigma tæt på og tele på afstand har hver sit lysbudget. Ved f/5.6, 1/250 og EV 5 ville tele kræve omkring ISO 24.500. Afvent lys på artisten, gå tættere hvis du må, eller prøv 1/125 til rolig gestik. Anti-flicker udjævner ikke alle LED-frekvenser. Kontrollér de enkelte farvekanaler.
- **Sne, fly og tog.** Frys eller vis bevægelse, alt efter motivet. Ved 1/1000 og f/5.6 er ISO-behovet omkring 770 ved EV 12. Det er et regneeksempel. Et tog, der kommer mod kameraet, og et tog tæt på på tværs kræver forskellig tid.
- **Efter hvert klik.** Et nyt tag skal give en anvendelig første guide med alle eksisterende tags. Modstridende eller utilstrækkeligt understøttede tilføjelser skjules. Når der findes et reelt alternativ til et aktivt udstyrsvalg, står der **Skift til**. Fritekst kan ikke ophæve et aktivt Uden blitz, Uden ND eller Uden stativ ved blot at nævne udstyret. Brugerens egne presets forbliver i samme lokale lager.

[Gap-register med konkrete cases](GAP-REGISTER-0340.md)

## Fotoeksempler og overførsel til EOS 80D

117 fotoobservationer har offentliggjort tid, blænde og ISO. 34 bruger Canon EOS 80D. To er fotografens offentliggjorte EXIF med Sigma 18–35 mm f/1.8, begge fra samme fotograf. Fravær af EXIF på andre links er registreret som ukendt. Fire CC-billeder er visuelt gennemgået i offentlig miniature. De øvrige poster bygger på fotografens billedtekst, filnavn eller offentlige metadata. Ingen kildefotos ligger i appen.

Metadata fra andre kamerahuse bruges som observation af en bestemt optagelse. Beregneren og guiderne vælger 80D-indstillinger ud fra faktisk optik, dokumenteret f-tal, fokus, motivbevægelse, stabilisering, støtte, lys og blitzvalg. Eksempelvis går et f/2.8-telefoto ikke direkte over på 55–200 eller 70–300 ved fuld zoom. Uoplyst blitzstyrke, afstand, belysning og efterbehandling forbliver ukendt. Feltet `visuallyReviewed` angiver, om et billede blev set. [Kilde- og fotoregister](../research/evidence-0340.csv) · [Presetbeslutninger](../research/preset-decisions-0340.json)

Wikimedia Commons returnerede en midlertidig søgefejl og HTTP 429 ved et stratificeret opslag. Jeg stoppede det opslag. Nogle Flickr- og galleriopslag viste ingen tilstrækkelig EXIF eller gav HTTP 403. De er ikke talt med som verificerede indstillinger. Offentligt viste billedtekster og metadata fra andre fotografer dækkede de relevante kombinationer. Så vidt muligt er gentagne billedtekster og næsten ens serier frasorteret. Der er ikke hentet serier af kildefotos.

## Hvordan tallene skal læses

| Måling | 0.33.3 | 0.34.0, samme 262 tags | 0.34.0, alle 281 tags |
| --- | ---: | ---: | ---: |
| Tagpar | 34.191 | 34.191 | 39.340 |
| Konflikt | 265 | 264 | 282 |
| Direkte match | 6.764 | 6.781 | 7.175 |
| Delvist match | 14.195 | 14.074 | 14.861 |
| Betinget svar | 762 | 764 | 794 |
| Intet match | 12.205 | 12.308 | 16.228 |

Direkte match betyder, at søgeresultatet kan forklare begge tags uden et registreret teknisk forbehold. Betinget svar omfatter eksempelvis en guide, der kræver fast støtte eller et filter. Delvist match betyder, at et eller flere tags mangler direkte dækning. Det er en automatisk kontrol af dækning. Den kan ikke alene fortælle, om en konkret fotoopgave ville lykkes. For de eksisterende tags mistede 20 tidligere direkte par deres guide, fordi kombinationerne udelukkende valgte blitz, teknik eller problem uden et motiv. Den tekniske regel viste før en børneguide til alle 20.

De 25 første holdout-scenarier gav 19 forventede resultater. Fejlene blev gemt, før der blev ændret noget. Genkørsel efter seks rettelser gav 25/25. Den anden måling er en regressionstest på de samme tilfælde. Eksemplet med tog blev først brugt som kilde til togpresettet efter den første måling. Rapporten viser det særskilt.

## Prøvet gennem appens brugerflade

- 191 realistiske feltcases på tværs af de bevarede 123, 43 nye scenarier og 25 holdout-cases. Der er særskilt datavalidering af samtlige guider, optikkens grænser og fotograferingsmatematik.
- 148 søgninger gennem appen i både Chromium og Linux WebKit, inklusive de tidligere 120. Enkeltfilen blev prøvet ved 320, 390 og 1440 px. Ved lokal HTTP blev 390 px prøvet fra cache med serveren stoppet.
- 218 mulige klik i hver browser. Hele sættet af viste aktive tags blev klikket for hver af 17 realistiske stier ved 390 og 1440 px. Testene kontrollerer første guide, at tidligere tags holdes ved tilføjelse, og at et skift kun erstatter ét aktivt valg. De kontrollerer også at fjernelse af Uden blitz åbner relevante valg igen.
- EXIF, WebGL, lokale testpresets, cacheopgradering fra 0.33.3 og bevarelse af søgetekst ved et simuleret nyt build er prøvet i Chromium.

## Lokal åbning

Åbn `Fotohjaelper-80D-0.34.0.html` i en nyere browser. For at afprøve service worker skal du pakke ZIP-filen ud og køre fra mappen `Fotohjaelper-80D`.

```sh
python3 -m http.server 8186 --bind 127.0.0.1
```

Åbn [127.0.0.1:8186](http://127.0.0.1:8186/). Ingen publicering er foretaget. Det er en kandidat til Gemini-gennemgang. Fysisk EOS 80D, iPhone/Safari på enheden og brugerens egne fotos er ikke afprøvet.
