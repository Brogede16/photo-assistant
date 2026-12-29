# Datamodel i 0.34.0

## Kilder i src/data

| Fil | Formål |
| --- | --- |
| equipment/index.json | EOS 80D, knapper, procedurer, sensor, fire objektiver med brændvidde, lysstyrke ved begge ender, nærgrænse og IS samt 430EX II. |
| situations/core-profiles.json | 278 profiler med stabile id’er i 25 familier. |
| search/taxonomy.json | 281 termer med synonymer, relationer, konflikter, effekter og evt. udstyrs-id eller læringsemne. |
| situations/starter-presets.json | 16 grundopsætninger med delt vejledning og 101 situationspresets, der henviser til en guide, gemmer feltets tags og eventuelt justerer et fysisk starttal. Sourcedata linker til de fotos eller fagkilder, der forklarer anbefalingen. |
| learn/lessons.json | Trin, valg og feedback i Lær. |

## Sådan dannes et råd

1. `searchProfiles` vælger kandidater ud fra tag-id’er og fri tekst. `matched` og `missing` forklarer det direkte match. Se [søgereglerne](SEARCH_TAXONOMY.md).
2. `rankLenses` vægter et udtrykkeligt valgt objektiv, dækning af brændvidde, største tilgængelige åbning og `gearStrategy.preferredLensRoles`. `focalOverlap` afgrænser zoomområdet.
3. `baseSettings` indeholder tekst eller et objekt med `start`, eventuelt `range` og `strategy`. `validPreset` vælger kompatible værdier. `triangulateScenario` anvender bevægelse, afstand og lys med respekt for `modePolicy` og særlige teknikker.
4. `resolveCamera` i `src/lib/eos80d.js` anvender `motionShutter`, program, objektiv og `flashMode`. En variabel zoom bruger normalt den mindste dokumenterede åbning ved fuld zoom som grænse for største sikre åbning i et udsnit. I svagt lys kan den i stedet sættes præcist på den korte ende med tilhørende f-tal.
5. `buildRecommendation` returnerer `settings`, `controls`, `scenarioDecisions`, `quickGuide` og `actions`. Ved ændrede eksponeringsværdier erstattes uforenelige faste guidebeskrivelser. `explainProblem` læser samme anbefaling og ændrer hverken kamera eller gemte værdier.

## Tid og lys

- I M og Tv er `shutter` den valgte tid. I Av viser `shutterLabel` automatisk tid og evt. `target`. `minimum` er et forslag til menuen med Auto ISO uden blitz. P vælger både tid og blænde. B har sin egen timer.
- `exposurePlan.perFrame` beskriver ét billede. `intervalSeconds` måles mellem to starter. 120 billeder med 25 sekunders eksponering og prøveinterval på 28 sekunder tager ca. 56 minutter. Kontrollér buffer og skrivehastighed på mindst tre skud. Ved flere end 99 billeder vælges antal 00, og man stopper selv. Intervaltimeren forudsætter lukket Live View.
- Billedvinkel, stjernetider og intervalserier behandles hver for sig. Beregneren ændrer ingen gemte værdier.

## Lokale data og opdatering

`photoAssistant.presets` er fortsat en JSON-liste. `id`, `name`, `createdAt`, `source`, `badge`, `tags`, `settings`, `notes` og `baseProfileId` har samme betydning. Et preset kan påvirke samme profil eller, uden profil-id, en situation med mindst to sammenfaldende tags. Specialprofiler med fast ISO, blitz, sikkerhedsadvarsel, optageplan eller astro beskyttes. Brugeren ser, hvilke værdier der genbruges. Importen læser lokale metadata fra JPEG og TIFF-baserede filer som CR2. Selve fotoet gemmes ikke.

Tema og baggrund gemmes fortsat under `photoAssistant.theme` og `photoAssistant.ambientEnabled`. En ren lokal test kræver en separat browserprofil eller en ny origin. En undermappe alene isolerer ikke localStorage. Enkeltfilen bruger sit eget `photoAssistant.test80d.`-præfiks.

Serviceworkeren gemmer én samlet udgave pr. sti og version. Hæv versionen i `service-worker.js` ved ændringer af cachede filer. Gammel kode kan blive i en åben fane, indtil alle tidligere faner er lukkede. Ved aktivering fjernes kun egne forældede cacheposter.
