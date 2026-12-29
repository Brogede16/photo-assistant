
# Fotohjælper 0.33.3 · Godkendelsesnotat

Kandidaten bygger på 0.33.2, commit `258b1be63e8fc1ca3539ab7411d7063212e74433`. Åbn den komplette HTML direkte i en nyere browser. Den bruger sit eget lager til testpresets. ZIP-filen indeholder koden og kan også køres som lokal PWA.

## Før og efter

| Situation | 0.33.2 | 0.33.3 |
| --- | --- | --- |
| Presets via fanen og tags | 24 indbyggede presets fordelt på fem emner | 70 startpresets i 16 grundopsætninger. Søgningen viser relevante presets ved siden af guiderne. |
| Børn løber i stuen om aftenen uden blitz | En tid og en blænde med generelt råd om høj ISO | M, 1/500, f/1.8, Auto ISO. Ved EV 3 ville det kræve ca. ISO 20.250. Flyt barnet mod lyset, eller prøv 1/250 i et roligere øjeblik. |
| Flere rækker i dæmpet lys | Appen viser gruppeprofilen | Et regneeksempel viser, hvorfor f/5.6 kan presse ISO. Sæt rækkerne tættere eller stil gruppen i én række, og giv hele gruppen mere lys. |
| Vandfald i sol uden ND | Appen kunne antage ND fra dagslys | Den forklarer, hvorfor den lange tid vil klippe højlys. Du kan vælge **Frys bevægelsen**, **Skygge** eller **ND-filter**. Vælg filteret, hvis du har det med. |
| Stjerner håndholdt | Kunne vise indstillinger, der forudsatte stativ | Appen forklarer behovet for fast støtte. Månen alene har et separat råd til håndholdt ved kort tid. |
| Fugl i flugt | Det indbyggede preset valgte 55–200 som standard | 70–300 når den er til rådighed, 55–200 som alternativ uden IS. AI Servo og 1/2000 som start. Måling på fuglen og histogram styrer korrektionen. |
| Stjernespor | 20 s, f/4, ISO 400, interval 22 s | 25 s, f/2.8, ISO 800 som start under mørk himmel. Slå LENR fra. 28 s er et prøveinterval, som kontrolleres på mindst tre billeder. |

Alle 224 profiler fra 0.33.2 har deres oprindelige id. Nye scenarier bringer kataloget til 247 guider i 25 familier. Indbyggede presets bruger profilens anbefalingsmotor og er adskilt fra egne presets. De strukturerede JSON-filer i leverancen viser konkrete kameraværdier og feltcases. De omfatter fire objektiver og 430EX II.

## Krydskontrol af de 24 tidligere presets

| Presets i auditten | Vurdering og ændring |
| --- | --- |
| #0 barn ved vindue | Ét manuelt valgt AF-punkt på nærmeste øje i den optiske søger. Kameraet vælger ikke øjet automatisk. |
| #1 middag og juleaften | 1/125 i det indbyggede preset. 1/80–1/100 er en mulighed ved stillesiddende ansigter. 1/160 er fortsat et startpunkt ved samtale. |
| #2–3 leg og løb | Samme grundopsætning. 1/250 til moderat leg og 1/500 til løb. f/1.8 er et lysvalg til ét motiv. I en lysere stue kan f/2.2 give mere fokusdybde til leg. |
| #4–5 gruppe | Ca. f/5.6 som start til flere rækker. Vælg mere dybde efter afstand og rækker. Indirekte blitz bruger fast ISO 800 som start. Prøv 1600 eller en nærmere, neutral flade, hvis rækkevidden mangler. |
| #6–8 gaver, indendørs bevægelse og hund | Tre motiver med fælles lysprincipper. Gaver med blitz er et særskilt valg. AI Servo bruger ikke AF-hjælpelyset. Mørk pels og mørke øjne kræver en synlig kontrastkant. |
| #9–11 hund, fodbold og fugl | Justeret AF-område efter baggrund. Hurtig serie og passende tid. Stabilisering afhænger af objektivet. Ingen fast eksponeringskompensation mod en lys himmel. |
| #12–13 koncert | Sigma tæt på. Tele på afstand afhænger af lys på artisten. Afvent et lyst øjeblik og beskyt højlys. Anti-flicker er begrænset til 100/120 Hz i søgeren. |
| #14 mad ved vinduet | Fast ISO 400 og 1/60 som kontrolmål i Av. Menupunktet for minimumstid bruger Auto ISO. |
| #15 væskestænk | Delt i to teknikker. Uden blitz bruger solpresettet ca. 1/3200 og MF. I en mørk opsætning bruger monteret 430EX II ca. 1/32 manuel effekt. 1/200 synkroniserer blitzen, og den korte puls fryser dråben. |
| #16–18 by, aften og landskab | Kataloget skelner mellem stille bymotiver, mennesker på gaden og natby med fast støtte. ISO 100 til stille landskab, hvis tid eller støtte tillader det. |
| #19 vandfald | ND vælges ud fra faktisk målt tid. Ved EV 15 kræver 1/2 s, f/11 og ISO 100 omkring 7 trin. Skygge og kort tid er to forskellige alternativer uden filter. |
| #20–21 stjerner og nordlys | 18 mm og ca. 5–10 s til punktstjerner afhængigt af tolerancen. NPF-værktøjet viser bl.a. effekten af brændvidde og deklination. Prøv 2 s til hurtigt eller 6 s til svagt, roligt nordlys. |
| #22 måne | Håndholdt 300 mm, f/8, 1/500 og ISO 200 som start. Ved stativ kan det være relevant at afprøve længere tid og MF. Månefase og atmosfære afgør resultatet. |
| #23 stjernespor | Mørkere eller lysere himmel kræver tilpasning. LENR fra, en prøve på mindst tre optagelser og nok skrivemargin før den lange serie. |

### Bevidste afvigelser fra Gemini

- 1/500 ved f/1.8 kan være brugbar om aftenen i et belyst felt. På motivet ved EV 4 er regneeksemplet ISO ca. 10.125, og ved EV 3 ca. 20.250. Det faktiske lys og den valgte Auto ISO-grænse afgør, om billedet kan eksponeres. Loftet sættes globalt på kameraet.
- 1/2000 til fuglen og 1/3200 til væskestænk er startpunkter. Hverken Zone AF, kort tid eller IS giver en garanti. Ved grene kan et enkelt punkt være mere egnet end zonen. Ved samme motivlys behøver det originale 55–200 II kort tid for både fugl og kamerarystelser.
- 430EX II kan arbejde som optisk slave til 80D’s indbyggede blitz med fri sigtelinje og samme kanal. Det vises som et særskilt produktpreset. Monteret manuel blitz til væskestænk kræver ingen ekstra sender. Ved andet gardin bruges 1/25 s eller længere. HSS ved modlys beskrives som et valg med mindre rækkevidde. Gruppefyld starter ved normal synk.
- AEB starter med tre RAW-eksponeringer. C.Fn I-5 tillader 2, 3, 5 eller 7, mens I-4 styrer rækkefølgen. Den særskilte HDR-funktion på kameraet leverer JPEG. Av med fast ISO og blænde er den valgte opsætning til de nye AEB-forslag.
- Normalt Auto ISO med blitz er ISO 400 med de undtagelser Canon beskriver, blandt andet lavere ISO ved mulig overeksponering og et spænd på ISO 400–1600 ved ekstern indirekte blitz i P og visse SCN-programmer. Derfor bruger appen fast ISO i M til blitzopgaver. M med Auto ISO uden blitz har eksponeringskompensation. Den anvendes ikke til blitz i M. [Canon 80D, s. 150–153 og 196–197](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=150)

## Kilder

- [EOS 80D, Kids og Food, s. 89–90](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=89) · [AF og objektivgrupper, s. 118–132](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=118) · [Anti-flicker, s. 179–180](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=179)
- [EOS 80D, AEB og HDR, s. 201–210](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=201) · [Antal AEB-billeder, s. 414](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=414) · [Intervaltimer, s. 223–225](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=223)
- [EOS 80D, normal synk og optisk styring, s. 233–250](https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=233) · [Speedlite 430EX II, synk, manuel effekt og optisk slave](https://downloads.canon.com/cpr/software/camera/Speedlite-430EXII.pdf#page=17)
- [Sigma 18–35 f/1.8 Art](https://www.sigma-global.com/en/lenses/a013_18_35_18/?tab=specification) · [Canon 18–55 IS STM](https://global.canon/en/c-museum/product/ef427.html) · [Canon 55–200 II USM](https://global.canon/en/c-museum/product/ef375.html) · [Canon 70–300 IS USM](https://global.canon/en/c-museum/product/ef388.html) · [Canon, Mode 2 på 70–300 IS USM](https://support.usa.canon.com/kb/s/article/ART151894)
- [Foto og NPF, Société Astronomique du Havre](https://sahavre.fr/wp/regle-npf-rule/) · [Kildeoversigt for praktiske fotoanbefalinger](../research/README.md)

## Valgfri billedprøve med Food og Children

Mads oplevede mørkere og mere grynede 80D-billeder med Sigma 18–35 end med iPhone. Han foretrak nogle af billederne i **Food** eller **Children/Kids**. Brug gerne eksisterende originale JPEG-filer, hvis lys, udsnit og bevægelse er sammenlignelige. [Mads’ beskrivelse](https://chatgpt.com/c/6b2d26e2-3738-83ed-aa98-a049d1ee2857)

1. Vælg ét motiv. Ved mad, tag ét Food-billede og ét med appens Av-forslag. Ved børn, tag én kort sekvens i Kids og én med M, passende tid, Auto ISO og AI Servo. Brug samme afstand, Sigma-brændvidde, lys og blitzvalg. Til bevægelse bør rækkefølgen eller handlingen gentages, så et enkelt tilfældigt skarpt billede ikke afgør sammenligningen.
2. Gem de to originale JPEG-filer med EXIF. Indlæs dem enkeltvis i **Presets → Importer EXIF**. Skriv lukkertid, blænde, ISO, brændvidde og blitzstatus ned. Tilføj hvidbalance og billedstil, hvis kameraet viser dem. Brug iPhone som en ekstra visuel reference, hvis der allerede findes et tilsvarende billede.
3. Sammenlign hver for sig **lys** på ansigtet eller maden, **farver og JPEG-udtryk**, **støj** i samme skygge ved samme billedstørrelse og **skarphed** på øjne eller detaljer. Se efter om baggrunden er skarp. Det hjælper med at skelne forkert fokus fra motivslør. Canon beskriver Food som lysere og tilpasset madens farver. Kids følger bevægelse og bruger hurtig serie som standard. EXIF viser de faktiske optagevalg, hvor de er registreret.

Billedprøven er frivillig og indgår ikke i godkendelseskravene. Ingen af Mads’ billeder er undersøgt i denne revision.

## Verifikation

- npm test. Alle 50 tidligere feltcases, 34 fra 0.33.2 og 39 nye. De nye cases tester valg af guide, hardware og konkrete indstillinger. Tre tests fjerner et objektiv eller blitz fra et isoleret testkit. Alle 247 guider blev gennemgået med datavalidering. Eksponeringsmatematikken og udstyrets grænser har særskilte kontroller.
- 120 realistiske søgninger afprøvet via brugerfladen i Chromium 141 og Linux WebKit 26.5. Enkeltfilen er afprøvet ved 320, 390 og 1440 px. Den lokale app blev også åbnet offline fra sin cache ved 390 px med serveren lukket.
- Chromium kontrollerede de 30 cacheposter, WebGL, EXIF og egne presets ved alle tre bredder. En prøveopgradering fra 0.33.2 bevarede det gemte testpreset. Opdateringsknappen bevarede også søgetekst og tags ved en simuleret efterfølger.
- Filpakken indeholder før/efter fra samme fritekstsøgning i begge enkeltfiler. Browseroptagelserne viser, hvordan tagget **Uden ND** fremgår efter Enter. Den maskinlæsbare testrapport registrerer feltcases, browsere og bredder. Testene omfatter ikke alle tænkelige danske sætninger.

## Kør lokalt

```sh
cd Fotohjaelper-80D
python3 -m http.server 8186 --bind 127.0.0.1
```

Åbn [127.0.0.1:8186](http://127.0.0.1:8186/). Ved direkte åbning af enkeltfilen er kode og data allerede i dokumentet. En lokal HTTP-origin gør det muligt at prøve service worker, cache og skift fra en ældre version. Fysisk Safari på iPhone, installeret iOS-app og kamerahus er uden for de gennemførte testmiljøer.
