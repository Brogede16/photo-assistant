# Faglig krydskontrol af Fotohjælper 0.33.1

Revisionen sammenligner med 0.33.0 ved commit `3887e0c`. Der er gennemgået 218 eksisterende profiler fordelt på 25 familier. Gruppeportræt udendørs er tilføjet, så datasættet nu har 219 profiler og 246 tags.

## Hvor anbefalingerne var svagest

| Situation | Før | Efter |
| --- | --- | --- |
| Gruppeportræt udenfor i dagslys | Barn der løber, Tv ved 1/1250 og automatisk blænde | Egen gruppeguide, Av, f/5.6, Auto ISO, kig efter 1/250 eller kortere |
| Flere rækker i stuen | f/4 med eller uden indirekte blitz | f/5.6 som start og kort afstand mellem rækker. Behold dybdeskarpheden og giv mere lys |
| Indendørs koncert langt væk med 55–200 | Ingen guide | Samme afstandsguide som med 70–300. Faktisk udsnit 200 mm, f/5.6, 1/250, Auto ISO, ingen IS, central zone som mulighed |
| Aftenfestival langt væk eller koncert i regn | 1/640 ved f/5.6 | 1/250 som første forsøg i belyst øjeblik. Ved en rolig artist og for lidt lys kan 1/125 med støtte være et kompromis |
| Vandfald om dagen med lang tid | Ingen guide før ND-tag blev valgt | Viser guide med et udtrykkeligt krav om ND-filter. Omtrent 7 trin ved EV15, f/11 og 1/2 s. Vælg kort tid eller vent på svagere lys, hvis filteret mangler |
| Søspejling | M ved 1/15 s, f/8 og ISO 100, også i dagslys | Av ved f/8 og ISO 100. Tiden følger lyset. Skift til M, hvis spejlingens bevægelse skal styres |
| Tag for generel bevægelse på sport | Kunne sænke 1/1000 til 1/500 | Bevar den hurtigere tid. Sænk bevidst ved et roligere motiv |
| Ældre preset i mørk stue | 1/8000, f/16, ISO 100 kunne overtage en M-guide | Genbrug af tid kræver profildækning og højst et trin hurtigere. Åbning er begrænset til profilens interval og cirka et trin. Et tidligere fast ISO-tal erstatter ikke Auto ISO |
| Børn og sport i samme søgning | Generel leg kunne slå sport | Krav til konkrete motiver matches samlet. Sport udendørs kan bruges til børn. Uforenelige steder giver en forklaring |
| For mørkt ved ISO-loftet | Kompensation kunne fremstå tilstrækkelig | Aflæs loftet først. Behold tid ved bevægelse, og giv motivet mere lys. Ved blitz vurderes rækkevidde, refleksionsflade og klarlampe |

## Kontrol af lys ved samme motiv

ISO-skønnet bruger `100 × f² / (t × 2^EV100)`. Det antager lys målt på det vigtige motiv, normal højlysindstilling og ingen filtre. Optiktransmission og kameraets måling kan ændre udfaldet. EV nedenfor er eksempler, ikke målinger af Mads’ stue.

| EV100 | Løb med f/1.8 og 1/500 | Løb med f/3.5 og 1/500 | Gruppe med f/4 og 1/125 | Telekoncert med f/5.6 og 1/250 |
| --- | ---: | ---: | ---: | ---: |
| 3 | 20.250 | 76.563 | 25.000 | 98.000 |
| 4 | 10.125 | 38.281 | 12.500 | 49.000 |
| 5 | 5.063 | 19.141 | 6.250 | 24.500 |
| 6 | 2.531 | 9.570 | 3.125 | 12.250 |
| 7 | 1.266 | 4.785 | 1.563 | 6.125 |

EOS 80D kan sætte Auto ISO-loftet op til 16000 ved stillbilleder. Av og P kan gå under minimumstiden ved loftet. Ved M + Auto ISO fastholdes tid og blænde, og billedet kan blive for mørkt ved loftet. Giv børnene mere lys, vent på et belyst ansigt ved en koncert, eller tag et roligt gruppefoto med lys eller indirekte blitz. For samme motiv kræver f/5.6 omtrent dobbelt så høj ISO som f/4. [Canon, s. 152–153 og 197](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=152).

## Kilder og vurdering

- Kameraet tilbyder 1/8000–30 s plus B. Normal blitzsynk stopper ved 1/250 s. HSS reducerer blitzens rækkevidde. Spotmåling ligger i midten. 55–200 II er gruppe D med 45 punkter, hvor punkttyperne varierer. 18–55 STM og 70–300 IS USM er gruppe B. Canons gruppetabel dokumenterer ikke Sigma A013. [Canon, AF-grupper s. 128–135](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=128) · [Canon, systemblitz s. 233–237](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=233) · [Speedlite 430EX II, s. 14–17](https://downloads.canon.com/cpr/software/camera/Speedlite-430EXII.pdf#page=16).
- Lysstyrke hen over zoomområdet, nærgrænser og tilgængelig IS er kontrolleret mod de præcise objektivmodeller. Motoren bruger den kendte blændegrænse ved lang ende for hele et overlappende udsnit, eller det dokumenterede tal ved korteste brændvidde. Tallene mellem enderne er ikke modelleret. [Sigma A013](https://www.sigma-global.com/en/lenses/a013_18_35_18/?tab=specification) · [Canon EF-S 18–55 STM](https://global.canon/en/c-museum/product/ef427.html) · [Canon EF 55–200 II](https://global.canon/en/c-museum/product/ef375.html) · [Canon EF 70–300 IS USM](https://global.canon/en/c-museum/product/ef388.html).
- Den fotografiske del bruger ansigtslys, afstand, blænde og fokusplan. Indirekte blitz kræver en egnet flade med kort vej og tilstrækkelig styrke. Ved koncerter afhænger en brugbar tid af musikerens bevægelse og hvor meget scenelys der rammer ansigtet. Vores valg af f/5.6 til flere rækker og 1/250 til belyste musikere er afprøvelige startpunkter. [Canon om dybdeskarphed](https://files.canon-europe.com/files/webcontent/rf-lens-world/knowledge/depth-of-field/index.html) · [Tamara Lackey, julefoto](https://www.nikonusa.com/learn-and-explore/c/tips-and-techniques/ten-tips-for-better-holiday-photos) · [Neil van Niekerk, indirekte blitz](https://neilvn.com/tangents/flash-photography-techniques/bouncing-flash/) · [Todd Owyoung, koncert](https://ishootshows.com/camera-settings-for-concert-photography/).
- Astro bruger 400-reglen med afrunding og en kortere starttid. Det er appens tommelfingerregel. NPF tager desuden højde for blænde, pixelstørrelse og himmelretning. Nordlysets bevægelse og måneskivens lys skal bedømmes særskilt. [PhotoPills om NPF](https://www.photopills.com/blog/update-photopills-now-and-avoid-trails-your-milky-way-photos) · [Tom Bol og Adam Schallau om nordlys](https://www.nikonusa.com/learn-and-explore/c/tips-and-techniques/awesome-skies-tips-and-techniques-for-photographing-the-northern-lights).

## Hvordan det kan efterprøves

- `tests/faglige-forventninger.json` fastlægger 50 feltcases og de ønskede egenskaber. `npm test` kontrollerer dem med uafhængige grænser. Før rettelserne opfyldte 44 af 50 kravene. Der var desuden to særskilte fejl ved genbrug af preset og tid til sport. Efter rettelserne består alle.
- `node tests/profile-audit.mjs --csv` giver en række pr. profil med gear, fokus, bevægelse, dybdeskarphed, betingede EV-skøn, afvejninger og fejlfinding. 26 kombinationer sammenholdes med EV-eksempler ved fast eksponering, 77 med cirka ISO-behov ved Auto ISO. Resten afhænger af eksempelvis kameravalgt tid, himmellys, filter eller blitz. Dybdeskarpheden i tabellen bruger det længste viste udsnit ved 2 m og en valgt spredningscirkel på 0,019 mm. Det er illustration til sammenligning. Brug fokus og den faktiske afstand på kameraet.
- `tests/field-browser.py` bruger den faktiske standalone-fil med net slået fra. `tests/browser.py` prøver den lokale server og migration i isolerede browserprofiler. Vigtige kombinationer afprøves via indtastning, Enter, tagknapper og fejlfindingsknapper.

Vurderingen dækker udstyrsgrænser, profiler og prøvede kombinationer. Lysstyrke, AF-ydelse, støj fra sensor, blitzens kapacitet i det konkrete rum samt foretrukken billedstil kræver fysisk afprøvning. Browserprøverne bruger Chromium, inklusive mobile visninger. Der er ingen målinger fra et fysisk 80D, Mads’ egne RAW-filer eller Safari på en rigtig iPhone.
