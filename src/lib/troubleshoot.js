import { TIMES, ISO, APERTURES, speedIndex } from "./eos80d.js";
import { safeAperture } from "./focal.js";

export function explainProblem(id,{settings:s,profile,lens,flash}) {
  const aperture = Number(s.aperture.slice(2));
  const widest = safeAperture(lens,s.focalLength);
  const larger = APERTURES.filter(n => n >= widest && n < aperture).at(-3) ?? widest;
  const speed = speedIndex(s.target || s.shutter);
  const faster = TIMES[Math.max(0,speed-3)] || "1/500";
  const autoISO = s.iso==="Auto";
  const manual = s.mode==="M" || s.mode==="Bulb";
  const series = profile.exposurePlan?.intervalSeconds;
  const stars = profile.family==="astro";
  const group = profile.conditions.style?.includes("group-portrait");
  const lunar = profile.subjects.includes("moon");
  const openSky = stars && !lunar;
  const motion = /servo/i.test(s.focus);
  const iso = Number(s.iso);
  const adjust = s.mode==="M" ? "Q → eksponeringsskala" : "Halvt tryk på udløseren → baghjul";
  const open = !group && aperture>widest && s.mode!=="Bulb" ? `Åbn fra ${s.aperture} til f/${larger} med ${s.mode==="Av"?"forhjulet":"baghjulet"}. Tjek, at alle vigtige detaljer stadig er skarpe.` : null;
  const ceiling = "Er ISO ved loftet? Kom tættere på lyset eller tilfør lys. Hvis loftet står på 6400, kan du som nødløsning vælge 12800 i MENU → optagelse 2 → ISO speed settings → Auto range. Tjek støjen. Er motivet stadig mørkt, skal der mere lys til.";
  const groupLight = group && "Sæt ansigterne i samme plan eller rækkerne tæt og flyt hele gruppen mod jævnt lys. Behold blænden, hvis billedet kræver flere skarpe rækker.";
  const check = "Tag ét nyt billede. Forstør motivet og tryk INFO under afspilning for at tjekke histogram og højlys.";
  const plus = `${adjust}. Flyt mod + med 1/3 trin fra den aktuelle værdi. Gentag én gang, hvis motivet stadig er mørkt. Nulstil bagefter.`;
  const addLight = openSky ? "Prøv et mørkere sted og skærm objektivet mod gadelys." :
    "Giv motivet mere lys fra siden. Vent med at sænke ISO, til du har nok lys.";
  const manualDark = lunar ? "Forstør månen. Hvis måneskiven er for mørk, prøv ét trin længere tid og tjek de lyseste områder. Er kun landskabet mørkt, prøv i skumring eller tag en separat eksponering af det." : iso < 16000 ? `Tryk ISO og drej forhjulet fra ${s.iso} til ${ISO.find(n=>n>=iso*2) || 16000}. Behold ${s.shutter} og ${s.aperture}.` : "ISO er allerede på det normale maksimum.";
  const manualFlash = profile.flashMode==="manual-direct";
  const dark = manualFlash ? [
    "Kontrollér at 430EX II står på M, og at den faktisk udløste. Vent på klarlampen.",
    "Flyt blitzen tættere på først, så pulsen kan forblive kort. Prøv lidt højere effekt, hvis lyset stadig er for svagt, og kontrollér at dråben er skarp.",
    "Hold rummet mørkt, så rumlyset ikke tegner et ekstra slør."
  ] : flash ? [
    "Mørkt ansigt? Vent på klarlampen, og tjek blitzens bekræftelseslampe efter skuddet. Når blitzen har rækkevidde, kan du prøve +1/3 i blitzkompensation med SET, + og SET på 430EX II.",
    profile.flashMode==="bounce" ? "Mangler blitzen rækkevidde? Brug en nær, hvid væg. Prøv at hæve ISO ét trin og tjek igen, hvis refleksionen stadig er svag." : "Gå tættere på, hvis blitzen er ved sin rækkevidde.",
    `Kun baggrunden mørk? Prøv ISO ${iso} → ${Math.min(16000,iso*2)}. Stærkere rumlys kan give dobbelte konturer.`
  ] : manual && !autoISO ? [
    manualDark, !lunar && (groupLight || open || (openSky ? "Bevar den korte tid, hvis du vil undgå spor. ISO gør filen lysere uden at samle mere lys." : "Giv motivet mere lys eller forlæng tiden på stativ, hvis motivet står stille.")),
    series && "Stop serien før ændringer. Kontrollér næste enkeltbillede og start intervaltimeren igen."
  ] : [
    `${plus} Hvis kameraet allerede rammer ISO-loftet, så prøv først rådene om lys herunder.`,
    s.mode==="Av" ? `Tjek tiden igen.${s.target?` Hold mindst ${s.target} håndholdt.`:""} Bliver den for lang, så brug mere lys.${open?` ${open}`:""}` :
    s.mode==="Tv" ? `Blinker det lave blændetal, er ${s.shutter} for kort til lyset. Tilfør lys eller brug en længere tid til et roligt motiv.` :
    groupLight || open || "Er blænden helt åben, så tilfør lys på motivet.",
    autoISO ? ceiling : iso<16000 ? `Tryk ISO og prøv ${s.iso} → ${ISO.find(n=>n>=iso*2) || 16000}.` : "Tilfør lys. ISO er allerede ved 16000."
  ];
  const bright = manualFlash
    ? ["Sænk den manuelle effekt eller flyt blitzen lidt længere væk. Kontrollér dråbens højlys og fokus."]
    : flash ? ["Prøv −1/3 på 430EX II med SET og +/−. Tjek især huden.", "Hvis rummet alene er for lyst, så sænk ISO. Hold normal synk på højst 1/250."] :
    manual && !autoISO ? [
      iso>100 ? `Sænk ISO fra ${iso} til ${ISO.filter(n=>n<=iso/2).at(-1)||100}.` :
        s.mode==="Bulb" ? "Halvér tiden i Bulb timer. Ved 30 sekunder kan du bruge M." :
        `Forkort tiden fra ${s.shutter} til ${faster} med forhjulet.`,
      "Kontrollér højlysene på motivet. Ved lange tider i dagslys kan et ND-filter være nødvendigt."
    ] : [`${adjust}. Prøv 1/3 trin mod −. Nulstil efter billedet.`,"Tjek de lyseste dele af motivet, især hud i spotlys."];
  const sharp = stars ? ["Stil kameraet fast og brug MF. Forstør en detalje i Live View og justér fokus igen.",
    lunar ? "Brug kortere tid, hvis månen bliver sløret. Prøv et centralt AF-punkt på månekanten, eller forstør den i Live View og fokusér manuelt." :
    profile.subjects.includes("star-trails") ? "Stjernespor er tilsigtet her. Vælg Stjerner til punktformede stjerner." :
    `Ved bevægelsesspor kan du prøve ${s.shutter} → ${faster}. Det koster omtrent ét trin lys.`] :
    [manualFlash ? "Hvis dråben er sløret, dæmp rumlyset, sænk blitzeffekten og flyt blitzen tættere på. Kontrollér også det manuelle fokus i faldplanet." :
      flash ? "Se efter et ekstra, svagt ansigt fra rumlyset. Prøv 1/250 med normal synk og vent på klarlampen." :
      `Kun motivet sløret? ${manual && !autoISO || s.mode==="Bulb" ? "Brug en kortere tid, hvis sløret er utilsigtet." :
      `Prøv ${s.mode==="M"?"M":"Tv"} ved ${speed>=0?faster:"1/500"} med Auto ISO. Følg med AI Servo i søgeren.`}`,
      `Hele billedet rystet? Støt albuerne eller brug stativ. ${s.stabilization}.`,
      "Er baggrunden skarp, så vælg Forkert fokus."];
  const problems = {
    "too-dark":["For mørkt",dark],
    "too-bright":["For lyst",bright],
    blurry:["Uskarpt",sharp],
    noise:["Grynet",[
      !flash && (groupLight || open) || (flash ? profile.flashMode==="bounce"
        ? "Brug en tættere refleksionsflade, så blitzen kan levere mere lys."
        : "Prøv at flytte blitzen tættere på motivet, og tag et nyt prøvebillede." : addLight),
      motion ? `Behold ${s.target || s.shutter} ved bevægelse. For lav ISO og lysning bagefter kan gøre skyggerne grynede.` :
        openSky ? "Tag flere ens RAW-billeder og kombinér dem senere med korrekt justering af stjernerne." :
        "På et stille motiv kan mere tid på stativ give flere detaljer i skyggerne. Halvér først ISO, når du har fordoblet tiden eller fået mere lys.",
      "Sammenlign øjne eller fine detaljer ved samme forstørrelse."
    ]],
    "wrong-colors":["Gule eller mærkelige farver",[
      flash ? "Undgå farvede vægge. Hvid prioritet har samme virkning som almindelig AWB med blitz." :
      "MENU → optagelse 2 → Hvidbalance → AWB → INFO → Hvid prioritet → SET. Prøv stemningsprioritet, hvis varmen forsvinder.",
      "Sluk én af de forskellige lyskilder på ansigtet. RAW gør det lettere at justere farver, men én hvidbalance kan sjældent rette blandet lys."
    ]],
    "missed-focus":["Forkert fokus",[`${s.area}. ${s.focus}.`,
      motion ? "Følg motivet med halvt tryk før skuddet. Prøv enkeltpunkt, hvis zonen vælger baggrunden." :
      "Forstør detaljen i Live View, stil skarpt og undgå at ændre afstand bagefter."]],
    flicker:["Striber eller forskellig lysstyrke",[
      "Brug søgeren. MENU → optagelse 4 → Anti-flicker shoot. → Enable. Virker ved 100/120 Hz og kan forsinke skuddet.",
      "Visse LED-lys og skærme kræver en anden løsning. Prøv 1/100 og 1/50 i Tv ved 50 Hz net og et roligt motiv. Sammenlign flere billeder."
    ]]
  };
  if (profile.warning) return {settings:s,title:"Sikkerhed først",advice:[profile.warning,"Følg filterproducentens vejledning."]};
  const [title,advice] = problems[id==="trailing"?"blurry":id] || problems.blurry;
  return {settings:s,title,advice:[...advice.filter(Boolean),check]};
}
