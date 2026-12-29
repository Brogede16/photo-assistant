# Dansk søgning og tags

En ny guide skal kunne findes fra både en sætning og tydelige knapper. Skriv fx »Hvordan får jeg bedre billeder af min familie juleaften i stuen?« eller vælg Juleaften og Familie.

## Fra spørgsmål til tags

- `normalizeText` håndterer æ, ø, å, bindestreger, objektivnavne, nogle almindelige spørgsmål og negation af blitz, stativ og ND-filter. »Jeg får« og »af min far« bør hverken give får eller lang afstand.
- Kendte fraser prioriteres. Et ukendt ord på 5–32 bogstaver uden tal kan rettes til ét entydigt kendt tag med samme første bogstav og højst én redigering eller ét nabobytte. Forslag bruger også begyndelsen af et ord.
- Valgte knapper sendes med deres id. Nye ord læses særskilt. Ved Enter bliver de genkendte begreber til knapper. Den seneste værdi i samme `exclusiveGroup` erstatter den tidligere, fx blitz og uden blitz, objektiver eller ønskede og uønskede stjernespor.
- Termer har `type`, `label` og evt. `synonyms`, `parent`, `implies`, `related`, `effects` og `requiresProfileMatch`. Der er 15 typer, som dækker motiv, sted, handling, stil, lys, udstyr, teknik, problem, hensigt, tid, bevægelse, vejr, afstand, retning og anledning.
- Der gemmes ingen nye søgelogfiler. Søgning og klassifikation foregår lokalt.

## Filtrering og rækkefølge

Et eksplicit objektiv skal overlappe guidens udsnit. Uden blitz udelukker blitzprofiler og egne presets markeret med blitz. Blitz kræver en blitz i den aktive udstyrsliste. Uden ND udelukker filterprofiler. Ved lang tid i for meget lys uden filter kan en betinget guide vise alternative tags. Ved flere sekunder uden fast støtte viser guiden behovet for fast støtte, før den tilbyder kameraindstillinger. En profil med `requiredTags` kan fx kræve direkte valg af en bestemt teknik. Der kontrolleres også for motiv, bevægelse, sted, lys, tidspunkt, afstand og vejr, når profilen angiver begrænsninger. Flere motiver kan give et delvist match. En manglende direkte forbindelse vises på kortet.

Ordrette match får som udgangspunkt 4 point, staveforslag 2 og afledte signaler færre end deres ophav. Direkte motiver, handlinger og lys samt særlige kombinationer som gruppebilleder og koncert på afstand påvirker rangeringen. Profilens prioritet er et mindre tillæg. Appen viser op til otte guider og to personlige presets. Et foreslået tag afprøves med samtlige allerede valgte eller tolkede tags. Kun en anvendelig første guide må åbne et klikbart valg. Skift af blitz, stativ, filter eller objektiv vises som et særskilt valg. Fritekst kan ikke tavst ophæve en valgt negativ udstyrsbetingelse. Op til tre indbyggede presets kan foreslås ud fra resultater og tagmatch. Brugeren kommer til de samme kameraindstillinger fra Presets-fanen og fra søgningen.

Et problem alene kræver et motiv. Ved et umuligt valg vises mulige tags at fjerne. »For mørkt« på en guide bruger de aktive indstillinger. Et tryk ændrer ikke et gemt preset.

## Kontrol

`tests/eos80d.test.mjs` afprøver hver knap og alle uordnede tagpar. For hvert par kontrolleres konfliktreglen eller søgningen og, hvis der er et resultat, kameraindstillingerne for det øverste forslag. Par uden en passende guide må gerne give tomt resultat. Dette beviser hverken den bedste fotografiske løsning eller dækning af alle sætninger. Mere komplekse spørgsmål kontrolleres særskilt før og efter tagvalg. `tests/browser.py` afprøver både tekst, tryk, fejlfinding og indlæsning offline.
