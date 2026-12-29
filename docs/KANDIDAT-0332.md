# Fotohjælper 0.33.2 · lokal kandidat

Udgangspunktet er det udgivne commit `7a12cccf38a92224877203de3e4bff8b2122285b`. Afprøv enkeltfilen lokalt. Den bruger separate lagernøgler til prøvepresets. Ved åbning via lokal server virker service worker og cache. Brug en testbrowserprofil til ændringer i egne presets.

## Hvad var galt?

Jeg trykkede Børn, valgte Indendørs og tastede »inden« i begge versioner. Før rettelsen vandt en stavegætning fra »inden« til »ilden« over den kendte begyndelse på »indenfor«. Det tilføjede Ild som motiv, så kombinationen blev tom. Samtidig var tagforslag mindre stramt kontekstfiltreret, mens der stod tekst i feltet.

I kandidaten behandles kendte ordstarter som ufærdig tekst. Synonymerne for Indenfor og Indendørs samles ved valg. Forslag om steder udenfor vises ikke til en indendørs situation. Børn + Indendørs giver et barneportræt og en særskilt mulighed for leg. Løber, Leger, Vindueslys og Lavt lys gør det let at præcisere. Fritekst som »børneportræt« og »i løb« vælger de tilsigtede tags. »Uden at bruge Speedlite« og varianter af »uden blitz« bevarer fravalget. Uforenelige stedvalg giver en forklaring. Et objektiv alene spørger efter motiv.

## Indbyggede presets og egne presets

Presets-fanen i 0.33.1 viste brugerens gemte presets og EXIF-import. Der var ingen særskilt indbygget samling. Søgning og forsiden havde 219 faste scenarieprofiler, herunder fire fremhævede guider.

Kandidaten har 224 scenarieprofiler og 24 indbyggede startpresets i fem grupper. Der er nye guider til mennesker i bevægelse indendørs, rejser i dagslys, rejser om aftenen, indirekte blitz til én person og arkitektur i et kirkerum. De 24 presets bruger samme motor som guiderne, men et personligt preset påvirker ikke et indbygget preset. Åbn en guide og vælg Gem som mit preset, hvis du vil have din egen kopi. CSV-oversigten angiver objektiv, brændvidde, program, tid, blænde, ISO, fokus, blitz og hvornår hver opskrift er relevant. Fremgangsmåderne på kameraet vises i den enkelte guide.

## Fra indstilling til første billede

- I **M** taster du tid og blænde selv. Med Auto ISO kan kameraet hæve ISO inden for den valgte grænse. Er du ved loftet, skal motivet have mere lys, blænden åbnes hvis muligt, eller tiden forlænges på et roligere motiv.
- I **Av** taster du blænden. Den viste tid er et mål, som du skal aflæse ved et halvt tryk. Minimumstid kan bruges med Auto ISO, og 80D kan gå under den, når ISO-loftet nås.
- I **Tv** taster du tiden. Kameraet vælger blænden. Et blinkende lavt f-tal kan advare om for lidt lys.
- Ved **430EX II** foreslår appen M og fast ISO, normal synk højst 1/250 og E-TTL. Vælg en neutral, nær refleksionsflade. Tjek klarlampe og ansigter.
- Afprøv **For mørkt**, **Grynet**, **Uskarpt** og **Forkert fokus** efter første billede. Fjern fokus fra baggrunden og tjek øjet med forstørrelse. Hvis det er bevægelsen, der slører, hjælper en kortere tid eller et roligere øjeblik. Mere lys hjælper både mod underbelysning og støj.

Appen viser et tydeligt regneeksempel ved svagt lys. Ved illustrativ EV 4 kræver 1/500 og f/1.8 omkring ISO 10.125. Med f/3.5 ved 18 mm kræver det omkring ISO 38.281. 80D har normalt maksimalt ISO 16.000. Ved samme lys kræver f/4 og 1/125 til en gruppe omkring ISO 12.500. På en scene ved EV 5 kræver f/5.6 og 1/250 omkring ISO 24.500. Beregningen bruger `ISO = 100 × f² / (t × 2^EV)`. Værdierne er betingede eksempler. Lys, motiv og afstanden i det virkelige billede afgør, om et forslag kan bruges.

Kamerabetjeningen følger EOS 80D-manualens afsnit om fokus, Auto ISO, M og blitz. Optikkens dokumenterede grænser anvendes for hver valgt model. For variable zoomobjektiver bruger motoren den sikre største åbning ved zoomområdets lange reference eller den dokumenterede åbning ved 18 mm, når hele udsnittet justeres til den korte ende. Regler som 1/250 for leg og f/5.6 for flere rækker er fotografiske startpunkter. [Canon AF](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=116) · [Canon ISO og minimumstid](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=152) · [Canon M og Auto ISO](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=197) · [Canon blitzsynk](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=233) · [Speedlite 430EX II](https://downloads.canon.com/cpr/software/camera/Speedlite-430EXII.pdf#page=19).

Optikkilder. [Sigma 18–35 A013](https://www.sigma-global.com/en/lenses/a013_18_35_18/?tab=specification) · [Canon 18–55 STM](https://global.canon/en/c-museum/product/ef427.html) · [Canon 55–200 II](https://global.canon/en/c-museum/product/ef375.html) · [Canon 70–300 IS USM](https://global.canon/en/c-museum/product/ef388.html). Se også readme under research for kilder til koncert, dybdeskarphed, indirekte blitz og astro.

## Verifikation

- `npm test` kontrollerer de tidligere 50 feltcases og 34 nye, plus anbefalinger og udstyrsgrænser på tværs af profilerne. De faktiske output for 24 presets eksporteres med `node tests/candidate-0332.mjs ../Startindstillinger-80D-0.33.2.csv`.
- `tests/candidate-browser.py` bruger de samme 84 situationer i browseren. Den taster og trykker, kontrollerer første resultat og prøvepresets, åbner fejlfindingsknapperne og afprøver appen ved 320, 390 og 1440 px. Indtastede fraser og aktive klik er begge dækket. De 84 situationer er repræsentative prøver, ikke alle mulige danske formuleringer.
- `tests/update-0332.py` starter fra den foregående version og tester opgraderingen i samme browserlager. Den nye opdateringsknap prøves med en simuleret efterfølgende udgave. Søgetekst, valgte tags og et gemt testpreset bevares. Den allerede åbnede 0.33.1 har endnu ingen opdateringsknap. Kør første overgang ved at lukke de gamle faner efter genindlæsning.
- Chromium 141 og Linux WebKit 26.5 bruges lokalt. Se PDF-rapporten for de gennemførte kombinationer. Appen er prøvet offline via HTTP i Chromium samt i Linux WebKit med den lokale server stoppet. WebKits offline-emulering kan afbryde selve navigationen. Mobilvisningen er prøvet i browsermotoren. Safari på fysisk iPhone og den installerede iOS-app er endnu ikke afprøvet. Kamerahus, autofokus i det virkelige lys og Mads’ billeder er ikke afprøvet.

Start med Python 3 fra den udpakkede projektmappe.

```sh
cd Fotohjaelper-80D
python3 -m http.server 8186 --bind 127.0.0.1
```

Åbn [localhost:8186](http://127.0.0.1:8186/). Ved direkte åbning af HTML-filen er der ingen service worker, fordi alle appfiler allerede ligger i dokumentet.
