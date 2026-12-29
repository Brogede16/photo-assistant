# Fotohjælper · Photo Assistant 0.34.1

Prøv **Juleaften → Barn → Leger → Uden blitz**. Tryk på et tal for at se, hvad det styrer. Åbn guiden for at se knapperne på 80D. Vælg **For mørkt**, **Grynet** eller et af de andre problemer efter prøvebilledet. Tilføj **Løber** eller **Blitz** for at ændre situationen.

Photo Assistant er en dansk, mobile-first PWA til at hjælpe med konkrete kameraindstillinger, 80D-betjening, astro, fejlfinding og egne presets.

Projektet er bevidst bygget uden AI-afhængighed og uden direkte Canon API/SDK-kamerastyring. Appen skal fungere offline til kernefunktioner: søgning, udstyrsvalg, anbefalinger, Canon EOS 80D-guides, astro-beregninger, EXIF-læsning og lokale presets.

## Funktioner

- Dansk mobile-first PWA med skarpt, feltvenligt interface og lyst/mørkt tema.
- Lokalt genereret gradientfelt med synlig bevægelse, ny komposition ved hver åbning og en husket pause/play-kontakt.
- Rød nattetilstand slukker gradienten automatisk for at beskytte nattesynet.
- Serviceworkeren gemmer kode, udstyr, data og 3D sammen. Åbn appen med forbindelse første gang. Luk alle gamle faner efter opdatering, og åbn appen igen.
- Transparente glasflader og et editorialt serif/sans-serif-hierarki lader gradienten leve gennem hele appen.
- En monokrom ultramarin gradient og linjebaserede resultater holder farvesproget roligt og reducerer antallet af synlige kasser.
- Den bevægelige baggrund samles i én stor ultramarin lyskugle; glaslaget kan slås fra og holdes meget let, når FX er aktiv.
- Lysfeltet har et koncentreret centrum, fader til den rene temabaggrund og vandrer synligt hen over skærmen.
- Gradientlaget dækker hele dokumentfladen, følger med scroll og bevæger sig ad tilfældige, bløde ruter.
- Modulær arkitektur: data, søgning, anbefalinger, astro, EXIF og UI holdes adskilt.
- Canon EOS 80D som første fuldt understøttede kamera.
- Roterbar 3D-model af kamerahuset under "Mit udstyr" med klikbare kontrolpunkter, der genbruger de samme forklaringer som listen nedenunder. En forenklet, selvbygget model i Three.js — ikke en CAD-scanning, og uden objektiv.
- Brugerens udstyr forudindlæst:
  - Sigma 18-35mm f/1.8 DC HSM Art
  - Canon EF-S 18-55mm f/3.5-5.6 IS STM
  - Canon EF 55-200mm f/4.5-5.6 II USM
  - Canon EF 70-300mm f/4-5.6 IS USM
  - Canon Speedlite 430EX II
- Søgning på tværs af motiver, lys, bevægelse, afstand, problemer, teknikker og udstyr.
- Ét levende tagsystem for motiv, handling, afstand, sted, vejr, tidspunkt, lys og stil.
- Scenariemotoren vælger mellem Canon-programmerne P, Av, Tv, M og Bulb ud fra den ønskede kontrol.
- 288 grundscenarier fordelt på 25 familier, blandt andet standardportrætter, baggrundstyper, biler, strand, vand, børn, indendørs hverdag, natur, biograf, arkitektur, festival, panorering og lysspor. Antallet holdes i sync med data af `tests/data.test.mjs`.
- Vandfald med blødt vand skelner mellem svagt lys uden ND-filter og dagslys med ND-filter.
- Natklub og børn indendørs er justeret til realistiske available-light-indstillinger på EOS 80D.
- Gruppeportræt indendørs skelner mellem vindueslys/rumlys og bounce Speedlite.
- Koncert i scenelys skelner mellem Sigma tæt på scenen og tele fra afstand, uden blandede værdier i samme felt.
- Profiler med minimumslukkertid bruger struktureret data i stedet for tekst som indstillingsværdi.
- Dyreliv skelner mellem landjord, skov, fugle i luften, dyr på havet og sæl/søløve i eller uden for vandet.
- Astro som central tagfamilie med stjerner, Mælkevejen, nordlys og måne.
- Astro-guides med stjerner, Mælkevejen og meteorregn viser en indbygget beregner til at anslå en lukkertid på EOS 80D.
- Stjerner og Mælkevejen bruger samme forsigtige starttid ved 18 mm, f/2.2 for renere hjørner og ISO som lysbuffer.
- Lange astroserier bruger EOS 80D's indbyggede intervaltimer og advarer mod Long exposure noise reduction i serier.
- Objektivvalg kan forklares med et konkret alternativ fra brugerens kit.
- Lange aften- og Astro-forløb med lukkertid pr. billede, samlet optagetid, startvindue og Bulb-alternativ.
- Presets viser 101 brugssituationer i 16 grundopsætninger. Søgningen viser relevante startpresets med de samme tags.
- Lokale presets kan bruges som gennemsigtigt udgangspunkt for matchende guides.
- Billedimport til lokal EXIF-læsning og "gem som mit preset".
- Egne presets markeres tydeligt som `MIT PRESET`.
- Appen beder ikke om placering. Lys, vejr, tidspunkt, bylys og måne vælges som tags/scenarier.
- Konkrete indstillingsværdier kan forklares direkte i appen, og Lær-fanen har en lille eksponeringstræner for lukkertid, blænde og ISO.

## Kør lokalt

Fra projektets rod med Python 3 (svarer til `npm run serve`)

```bash
python3 -m http.server 8186 --bind 127.0.0.1
```

Åbn [Fotohjælper lokalt](http://127.0.0.1:8186/). Brug en separat browserprofil ved test. Stop med Ctrl+C. Der er ingen pakker at installere til appen.

Enkeltfilen kan åbnes direkte i en moderne browser med JavaScript og import maps. Den har egne lagernøgler, alle data og Three.js indbygget. Serviceworker og skærmlås er udeladt. Filvisere og privatlivsindstillinger kan begrænse scripts og lagring. Brug i så fald den lokale server.

```bash
node tests/standalone.mjs ../Fotohjaelper-80D.html
```

## Test

```bash
npm test
node tests/eos80d.test.mjs --audit > ../Scenarier.csv
```

Automatiske kontroller kræver nyere Node.js. Browsertesten kræver Python 3 med Playwright, Pillow og Chromium. Den bruger midlertidige mapper og syntetiske fotos. Angiv en udpakket kopi af 0.32.1 som argument for samtidig at afprøve migration fra `93e53243b5f9630cc7a5b6aab902014c7a7898aa`.

```bash
python3 tests/browser.py
python3 tests/browser.py ../baseline
```

[Validering](docs/SETTING_VALIDATION.md) beskriver grænserne for testene. En anbefaling er et startpunkt, og det lokale lys skal stadig vurderes på et prøvebillede.

## Dokumentation

- [Produktspecifikation](docs/SPEC.md)
- [Milepælsplan](docs/ROADMAP.md)
- [Datamodel](docs/DATA_MODEL.md)
- [Søgetaksonomi](docs/SEARCH_TAXONOMY.md)
- [Kamerafakta, kilder og egne anbefalinger](research/README.md)

- [Faglig krydskontrol og før/efter](docs/FAGLIG_AUDIT.md)

- [Ændringer og fotokilder i 0.34.1](docs/KANDIDAT-0341.md)
- [Tidligere kildearbejde og review i 0.34.0](docs/KANDIDAT-0340.md)
