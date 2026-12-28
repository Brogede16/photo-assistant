# Validering af indstillinger

Photo Assistant bruger ikke AI ved kørsel. Anbefalingerne kommer fra kontrollerede tags, scenarieprofiler, udstyrsdata og faste regler.

## Kontrol af den færdige guide

Se [aktuelle kilder og afvejninger](../research/README.md). `tests/eos80d.test.mjs` tjekker alle profiler, deklarerede tagpar i hver profil, overlappende objektiver, et ugyldigt ældre preset og alle tagpar gennem konfliktreglerne eller søgningen. Kontrollen omfatter rigtige kameratrin, automatisk tid eller blænde, synkronisering, fokus, lysmåling, stabilisering, knapper og fejlfinding. En kontrol af et tagpar gælder det øverste forslag, når der er et resultat. Tomme resultater og gensidigt udelukkende tags rapporteres separat. Der testes også længere sætninger med kendt forventet førstevalg.

## Fra ord til anbefaling

1. Teksten bliver oversat til kendte tags som motiv, handling, lys, sted, afstand og ønsket teknik.
2. Uforenelige profiler sorteres fra. Et indendørs scenarie kan eksempelvis ikke vinde over et valgt `udenfor`-tag.
3. Den mest specifikke profil leverer et samlet fotografisk udgangspunkt. Indstillingerne bliver ikke valgt enkeltvis fra tilfældige scenarier.
4. Regelmotoren må kun ændre de indstillinger, som et tag fagligt påvirker. Bevægelse påvirker primært lukkertid, AF og drive; afstand påvirker objektiv og brændvidde; lys påvirker primært ISO og eksponering.
5. Objektivet vælges blandt Mads' fire objektiver efter scenariets roller og faktiske styrker.
6. Automatiske tests kontrollerer både søgeresultat, mode, lukkertid, blænde, ISO og objektiv for repræsentative kombinationer.

## Eksempel: vandfald

`Vandfald` alene har ikke én universelt rigtig indstilling, fordi fotografens ønskede udtryk mangler:

- `Vandfald + Lang eksponering` vælger M, 1/4 sek. i svagt lys uden ND-filter, f/11 og ISO 100 som startpunkt for blødt vand.
- `Vandfald + Frys bevægelsen` vælger Tv, 1/1000 og Auto ISO som startpunkt for tydelige vanddråber.
- Lys, afstand og valgt effekt kan derefter flytte startpunktet inden for profilens dokumenterede interval.

De to effekter er gensidigt udelukkende. Når én vælges, filtrerer motoren den modsatte profil fra. Appen viser derfor et kvalificeret standardvalg og foreslår de tags, der afgør det kreative valg.

## Automatisk kontrol af alle profiler

`tests/data.test.mjs` kører ved hver `npm test` og holder samtlige profiler op mod fysikken og mod det udstyr, brugeren faktisk har. Formålet er, at en tastefejl i én værdi ikke kan gemme sig i en samling, der vokser.

- **Lysmængde.** Hver profils startværdier omregnes til EV100, scenens lysstyrke uafhængigt af hvilken kombination af lukkertid, blænde og ISO der er valgt: `EV100 = log2(blænde² / lukkertid) - log2(ISO / 100)`. Sunny 16 er kontrollen: f/16, 1/125 og ISO 100 giver EV 15. Resultatet sammenlignes med et interval pr. lystag. Intervallerne er brede med vilje — de skal fange fejl på flere stop, ikke diskutere en halv. Motiver, der lyser selv eller er direkte solbelyste (måne, sol, fyrværkeri, ild, lærred, lysspor, stjerner, nordlys), har deres eget interval, fordi de ikke følger omgivelsernes lys. ND-filter og light painting undtages, fordi filteret fjerner og lommelygten tilføjer et ukendt antal stop.
- **Udstyr.** Hver angivet brændvidde skal findes på mindst ét af de fire objektiver, og den anbefalede blænde skal kunne nås inden for den brændvidde. Den historiske grunddatatest bruger logaritmisk interpolation og en tolerance på 1/3 stop. Den særskilte slutkontrol og selve guiden benytter den dokumenterede grænse ved fuld zoom eller den konkrete korte ende. Derudover kontrolleres, at det objektiv, appen rent faktisk vælger, kan nå profilens egen brændvidde — ellers ville guiden bede om at zoome til noget, objektivet ikke kan.
- **Intervaller.** Startværdien skal ligge inden for profilens eget interval for lukkertid, blænde og ISO. Lukkertider skrives fra langsom til hurtig, blænde og ISO fra lav til høj; rækkefølgen normaliseres før sammenligning.
- **Familier.** Familier skrives med små bogstaver, og ingen familie må bestå af én enkelt profil. Brugerfladen sætter selv stort begyndelsesbogstav. Det holder listen af familier på et antal, der giver mening som overskrifter.
- **Dokumentation.** Antallet af grundscenarier i README kontrolleres mod data, så tallet ikke kan løbe fra virkeligheden.

Testen er et plausibilitetsnet, ikke et bevis. Den fanger værdier, der er teknisk umulige eller flere stop forkerte; den afgør ikke, om et startpunkt er det fotografisk bedste. Den vurdering ligger stadig i profilens `why` og i kilderne herunder.

## Kilder og principper

- [Canon: Depth of field](https://files.canon-europe.com/files/webcontent/rf-lens-world/knowledge/depth-of-field/index.html) beskriver sammenhængen mellem blænde, afstand, brændvidde og dybdeskarphed.
- [Canon: Camera-shake blur compensation](https://files.canon-europe.com/files/webcontent/rf-lens-world/knowledge/correction/index.html) beskriver den ekstra risiko for kamerarystelser ved langsom lukkertid, tele og nærfoto.
- [Canon EOS close-up guidance](https://files.canon-europe.com/files/soft31311/manual/CUG_EOS1000D_EN_Flat.pdf) beskriver fokusafstand, enkel baggrund og brug af zoomens lange ende ved blomster og små motiver.
- [Canon: Macro lens development](https://files.canon-europe.com/files/webcontent/rf-lens-world/features/development/index.html) beskriver den meget lille dybdeskarphed ved høj forstørrelse.
- [Canon landscape examples](https://files.canon-europe.com/files/webcontent/hpp/fotoalbum_opdrachten_landschap.html) fremhæver komposition, vejr og lys som en samlet del af landskabsbilledet.

Kilderne giver principper og tekniske grænser. De konkrete startværdier tilpasses Canon EOS 80D, APS-C-formatet og brugerens objektiver og verificeres derefter med scenarietests.

## Festival og koncert

Festival- og koncertprofiler opdeles efter dagslys, aften/nat, afstand, motiv og scenelysets karakter:

- Dagslys fra publikum prioriterer Tv og hurtig lukkertid med 70-300mm.
- Aften tæt på scenen prioriterer Sigma 18-35mm, fast lukkertid og stor blænde med Auto ISO.
- Aften langt væk bruger 70-300mm ved åben teleblænde og accepterer højere ISO for at bevare en skarp artist.
- Spotlight er et specialscenarie, der eksponerer efter det belyste ansigt fremfor den mørke baggrund.
- Trommeslager, publikum, band, DJ, regn og backstage har egne profiler og må kun udløses af deres konkrete tag.

[Canons ISO-vejledning](https://files.canon-europe.com/files/soft40253/Manual/PSG10_CUG_ENG.pdf) beskriver, at højere ISO muliggør hurtigere lukkertid i mørke og dermed reducerer motivslør. [Canons vejledning om målemetoder](https://files.canon-europe.com/files/soft32414/manual/PSG9_CUG_eng.pdf) beskriver spotmåling til situationer med stor lysforskel mellem motiv og omgivelser. Profilerne kombinerer disse principper med EOS 80D, Sigma 18-35mm f/1.8 og de to telezooms.

## Astro ved byen

Lysforurening behandles ikke som et generelt ISO-fradrag. Appen skelner mellem sted, retning og motiv, fordi de tre valg påvirker billedet forskelligt:

- `Mod byen` bruger kortere eksponering og lavere ISO for at bevare farve og højlys i lyskuplen.
- `Væk fra byen` over en mark tillader længere eksponering og højere ISO, fordi himmelbaggrunden er mørkere.
- `Mælkevejen` prioriterer retningen væk fra store byer; ekstra lukkertid kan ikke genskabe kontrast, som himmelgløden allerede har skjult.
- `Måne over byen` er et andet tilfælde, fordi månen er lys. Her kan byens silhuet være en del af motivet, især i skumringen.
- `Stjernespor over byen` bygges af mange kortere billeder, så byhimlen ikke bliver overeksponeret i én lang optagelse.

[NASA's guide til mørke observationssteder](https://science.nasa.gov/solar-system/skywatching/how-to-find-good-places-to-stargaze/) beskriver, at lyskuplen kan være kraftig på én horisont og betydeligt svagere i den modsatte retning fra samme sted. [Canons guide til meteorregn](https://www.usa.canon.com/learning/training-articles/training-articles-list/photographing-meteor-showers) skelner tilsvarende mellem at fotografere mod byen for en varm glød og væk fra byen for en mørkere himmel. [National Park Service om lysforurening](https://home.nps.gov/subjects/nightskies/lightpollution.htm) beskriver skyglow og hvordan lys spredes i atmosfæren.

Startværdierne er derefter tilpasset EOS 80D og Sigma 18-35mm ved 18mm. De skal stadig kontrolleres med et testbillede og histogram, fordi byens størrelse, afstand, dis, skyer og direkte lamper varierer fra sted til sted.

## Biograf og Filmtaget

Biografprofilerne adskiller rummets lys, lærredet og mennesker, fordi de kræver forskellige eksponeringer:

- En tom sal med salelys bruger 1/60, f/4 og ISO 800 som rent, håndholdt rumfoto.
- En sal uden både salelys og lærredsbillede bruger 1/15, f/1.8 og ISO 3200; der kan kun registreres svage konturer og sikkerhedslys.
- Et filmbillede på lærredet eksponeres efter den lyse flade ved 1/50, f/2.8 og ISO 400 fremfor efter den mørke sal.
- Publikum under filmen fotograferes uden flash ved 1/160, f/1.8 og ISO 3200, mens publikum med salelys får 1/250 og Auto ISO.
- Lærred med mørke publikumssilhuetter er en selvstændig kreativ profil, så systemet ikke forsøger at gøre ansigterne lyse.

Filmtaget er ikke behandlet som en almindelig biografsal. [Det Danske Filminstitut beskriver Filmtaget](https://www.dfi.dk/cinemateket/lej-cinemateket/lej-filmtaget-op-til-800-personer) som en 1.700 m² tagterrasse i København med plads til 800 gæster og udsigt til Kongens Have. [Himmelbio](https://www.dfi.dk/cinemateket/lej-cinemateket/lej-himmelbio) er den udendørs biograf med 127 pladser og LED-skærm. Derfor har dagslys, skumring, LED-skærm, publikum og byudsigt egne profiler.

[Canons low-light-vejledning](https://www.canon.com.au/get-inspired/6-low-light-photography-tips) beskriver fordelen ved RAW, stor blænde, kontrolleret lukkertid og højere ISO fremfor bevægelsesuskarphed. [EOS 80D-manualen](https://gdlp01.c-wss.com/gds/4/0300022454/01/eos80d-im-en.pdf#page=179) beskriver kameraets Anti-flicker shoot under den røde optagefane 4. Funktionen hjælper ved almindeligt flimrende kunstlys under søgerfotografering, men et projektor- eller LED-billede skal stadig kontrolleres for mørke bånd med et testbillede.

## Skov, strand, restaurant og arkitektur

De nye personprofiler fastholder motivets bevægelse som første tekniske valg:

- Et barn, der udforsker skoven, bruger M, 1/500, f/2 og Auto ISO, mens et løbende barn bruger Tv ved 1/1000.
- Et stillestående barn i skoven bruger Av ved f/2.8 og mindst 1/250, fordi små kropsbevægelser stadig skal være skarpe.
- Rolige mennesker på stranden bruger f/4; en gruppe bruger f/5.6 for større dybdeskarphed.
- En lys restaurant bruger 1/320 og f/2.8, mens en mørk restaurant bruger 1/250 og f/2. Begge bruger Auto ISO for at bevare ansigter og hænder gennem skiftende lys.

Arkitekturprofilerne følger bygningens størrelse, sted og lys:

- Store bygninger bruger typisk 18-24mm, mens små bygninger fotograferes fra større afstand ved 70-100mm for roligere proportioner.
- Dagsarkitektur starter ved Av, f/8 og ISO 100.
- Natarkitektur bruger M, f/8, ISO 100 og en lang lukkertid med kameraet helt fast.
- Museer opdeles i facade om dagen eller natten samt lyst og dæmpet interiør.
- Slotte og borge har egne dag- og natprofiler, fordi belyst stenfacade og dagslandskab kræver forskellige eksponeringer.

[Canons arkitekturgennemgang](https://www.canon.com.au/get-inspired/architecture-photography-tips-emma-desira) anbefaler Av eller M, ISO 100, f/8-f/14 og cirka 1/125 som dagsudgangspunkt. Den beskriver også, at kameraet bør holdes parallelt med bygningen for at begrænse konvergerende lodrette linjer, og at længere brændvidde på afstand reducerer forvrængning. [Canons perspektivforklaring](https://files.canon-europe.com/files/webcontent/rf-lens-world/knowledge/perspective/index.html) dokumenterer forskellen mellem vidvinklens stærke rumvirkning og teleobjektivets kompression. [Canons low-light-vejledning](https://www.canon.com.au/get-inspired/6-low-light-photography-tips) bruges til de håndholdte restaurant- og museumsprofiler.

## Arkitektur, marker og dyr ved havet

Moderne og ældre bygninger har egne dag- og natprofiler. De holdes adskilt, fordi glasfacader ofte fotograferes bredt og grafisk, mens ældre facader oftere vinder på en mere moderat brændvidde og et tydeligt materiale eller detalje som fokuspunkt.

- Marker i dagslys bruger Av, 18-35mm, f/8 og ISO 100 som start. Mark, dagslys, tid på dagen, afstand og landskab er alle direkte forbindelser i profilen.
- Dyr på havet bruger Tv ved 1/1600 og 200-300mm. Det er et bevægelsesscenarie, hvor vand, vind, afstand og dyrets pludselige opdukken er vigtigere end lav ISO.
- Sæl og søløve skelner mellem `I vandet` og `På land`. I vandet får 1/1600 og hurtig serie, mens på land starter ved 1/800 og stadig holder fokus på øjet fra god afstand.

Hvert scenarie bliver ved test kontrolleret for mindst ét motivtag, mindst tre forskellige konteksttyper og mindst fire samlede tagforbindelser. Det forhindrer, at et scenarie ender som en isoleret opskrift, der kun kan findes med én bestemt formulering.
