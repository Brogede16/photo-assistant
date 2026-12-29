
import { shutterSeconds, TIMES } from "./eos80d.js";
import { safeAperture } from "./focal.js";

// Exposure values here refer to the light on the subject, at ISO 100.
export function isoAtEV(aperture, seconds, ev) {
  return 100 * aperture ** 2 / (seconds * 2 ** ev);
}

const number = n => (Math.round(n/100)*100).toLocaleString("da-DK");

export function fieldConditions(settings, profile, lens, matches = []) {
  const ids = new Set(matches.filter(term => !term.implied).map(term => term.id));
  const seconds = shutterSeconds(settings.target || settings.shutter);
  const f = settings.aperture === "Auto"
    ? safeAperture(lens, settings.focalLength) : Number(settings.aperture.slice(2));
  const nd = profile.gearStrategy.support?.includes("nd-filter");
  const fixed = settings.iso !== "Auto";
  const notes = [];

  if (ids.has("tripod") && !settings.tripod) return {
    blocked:true,title:"Denne guide bruger håndholdt følgebevægelse",
    detail:"Et fast stativ passer til stillestående motiver. Guiden dækker et motiv eller en teknik, hvor du skal kunne bevæge kameraet frit.",
    steps:["Fjern Stativ for at bruge guiden håndholdt.", "Vælg et motiv i ro, hvis stativet er vigtigt."]
  };
  if (ids.has("no-tripod") && settings.tripod) {
    return {
      blocked: true, title: "Der skal fast støtte til",
      detail: "Med de valgte indstillinger vil et håndholdt billede få kamerarystelser. En fast, sikker flade kan være et alternativ, hvis motivet og stedet tillader det.",
      steps: profile.family === "astro"
        ? ["Brug en fast flade og selvudløser, eller vent til du kan bruge stativ. Til stjerner og nordlys erstatter IS ikke flere sekunders stabilitet.",
           "Hvis månen er motivet, kan den fotograferes håndholdt med kort tid."]
        : ["Find en fast afsats og tjek at kameraet står plant.", "Vil du holde kameraet selv, så vælg kortere tid og se om motivet stadig får den ønskede effekt."]
    };
  }

  if (nd) {
    const example = ids.has("bright-sun") ? 15 : 12;
    const stops = Math.max(0,Math.log2(seconds*2**example*Number(settings.iso)/(100*f*f)));
    return {
      title: "Kræver ND-filter og fast støtte",
      detail: `${Number.isFinite(stops) ? `Ved eksempelvis EV${example} kræver ${settings.shutter} og ${settings.aperture} ved ISO ${settings.iso} cirka ${Math.round(stops)} trin ND. ` : ""}Mål lyset uden filter og vælg styrken efter det ønskede udtryk.`,
      steps: ["Komponér og fokusér først. Slå til MF efter fokusering, hvis et mørkt filter forhindrer AF.",
        "Gang den målte tid uden filter med 2 for hvert ND-trin. Tjek histogrammet og brug en kortere tid, hvis vandet bliver for glat eller højlys klipper."]
    };
  }

  if (profile.techniqueCard === "water-no-nd" &&
      (ids.has("bright-sun") || ids.has("sunny") || ids.has("daylight") && !ids.has("shade") && !ids.has("overcast"))) {
    const example = ids.has("bright-sun") || ids.has("sunny") ? 15 : 13;
    const safe = f*f/2**example;
    const nearest = [...TIMES].sort((a,b)=>
      Math.abs(Math.log2(shutterSeconds(a)/safe))-Math.abs(Math.log2(shutterSeconds(b)/safe)))[0];
    return {
      blocked: true, title: "For meget lys til den lange tid uden ND",
      detail: `Ved EV${example} giver ${settings.aperture} og ISO 100 omtrent ${nearest} sek. uden filter. ${settings.shutter} kan overeksponere flere trin.`,
      steps: ["Vent på skygge eller skumring og mål igen, hvis målet er blødt vand.",
        "Uden ND kan du vælge kort tid og fryse vandet. Hvis du har et filter med, vælg ND som udstyr."],
      alternatives: ["freeze-motion","shade","nd-filter"]
    };
  }

  if (profile.flashMode || profile.family === "astro" || profile.warning || profile.exposurePlan ||
      !(seconds > 0 && f > 0)) return null;

  const room = profile.conditions.light?.some(id => ["indoor","low-light","dim-interior","window-light"].includes(id));
  const candle = ids.has("candle-light");
  const stage = profile.conditions.light?.includes("stage-light") || profile.techniqueCard === "stage";
  const explicitDim = ["low-light","dim-interior","night","evening","night-time"].some(id => ids.has(id));
  const bright = ids.has("bright-interior") || ids.has("window-light");
  const indoor = ids.has("home") || ids.has("indoor");
  if (!(room || stage || indoor) || (fixed && settings.mode === "Av")) return null;

  const range = stage ? (explicitDim ? [4,5,7] : [5,7,9])
    : candle ? [2,4,5] : bright ? [6,7,8] : explicitDim ? [3,4,6] : [4,6,7];
  const [start, sample, end] = range;
  const required = isoAtEV(f,seconds,sample);
  const upper = isoAtEV(f,seconds,start);
  const lower = isoAtEV(f,seconds,end);
  if (upper < 6400 && !candle) return null;

  const effectiveCeiling = fixed ? Number(settings.iso) : 16000;
  const exceeds = required>effectiveCeiling;
  const shade = stage ? "mørkt scenelys" : "svagt lys på motivet";
  const qualifier = settings.aperture==="Auto" ? " ved største sikre åbning i zoomområdet" : "";
  const exact = `Ved EV${sample} kræver ${settings.target || settings.shutter} og f/${f} cirka ISO ${number(required)}${qualifier}. ` +
    `Fra EV${start} til EV${end} er spændet cirka ISO ${number(lower)}–${number(upper)}. Det er eksempler på ${shade}, som kameraet skal måle på stedet.`;
  if (fixed) notes.push(`Her er ISO låst ved ${settings.iso}. Justér efter lysmåler og testbillede.`);
  else if (exceeds) notes.push("Det overstiger 80D’s normale Auto ISO-maksimum på 16.000. Et lavere valgt loft kan blive ramt tidligere.");
  else notes.push("Kontrollér valgt ISO-loft ved et halvt tryk. Auto ISO-loftet indstilles på kameraet og gælder på tværs af presets.");

  if (stage) {
    notes.push(lens.roles.includes("telephoto")
      ? "Vent på bedre lys på artisten. Hvis fotoregler og adgang tillader det, kan du gå tættere med Sigma. Ved en rolig musiker kan du prøve 1/125 med støtte."
      : "Vent på lys på ansigtet og tjek RGB-histogrammet. Prøv en længere tid til stille gestik og gå tilbage til kort tid ved hurtig bevægelse.");
  } else if (profile.conditions.style?.includes("group-portrait")) {
    notes.push("Giv hele gruppen mere lys. Stil rækkerne tættere eller gør dem til én række, før du åbner blænden. Sænk kun tiden, når alle holder sig rolige.");
  } else {
    notes.push("Giv først motivet mere lys, eller åbn blænden hvis fokusdybden tillader det. Prøv 1/250 til roligere øjeblikke, hvis du startede ved 1/500 eller kortere.");
  }
  return {title:exceeds ? "Her kan lyset sætte grænsen" : "Tjek ISO i det faktiske lys", detail:exact, steps:notes};
}

const technique = {
  "tele-close-up": "Det er et nærbillede. Originale EF 70–300 IS USM når ca. 0,26× ved 300 mm med en nærgrænse på 1,5 m fra sensorplanet. Vælg om muligt f/8 og kontrollér skarpheden ved forstørrelse. Med 55–200 skal du tjekke det faktiske udsnit.",
  "bird-flight": "Prøv Zone AF mod fri himmel og ét punkt mod grene. Begge teleobjektiver kan bruges. Kort lukkertid og fokus på fuglen er vigtigere end IS for dens bevægelse. Ved lys himmel vurderer du fuglen og histogrammet, før du justerer EC.",
  "bounce-action": "AI Servo bruger ikke blitzens AF-hjælpelys. Lad en lampe lyse på barnet, så AF kan følge. Hold rumlyset på barnet lavere end blitzlyset, hvis der er dobbelte konturer.",
  "stage": "Se RGB-histogram og højlysadvarsel på ansigt, hvide kostumer og farvet scenelys. Eksponeringskompensation er en scenebeslutning. I M med fast ISO skal tid, blænde eller ISO ændres direkte. Spotmåling er central i søgeren og følger ikke AF-punktet.",
  "indoor-sport": "Prøv Zone AF mod en ren baggrund, eller ét centralt punkt ved flere spillere. Anti-flicker i den optiske søger kan hjælpe ved 100/120 Hz og sænke serien. Det udjævner ikke alle LED- eller skiltestriber.",
  "dark-coat": "Sort pels må gerne se sort ud. Sørg for en tydelig kant eller lys i øjet, hold fokuspunktet på hovedet, og løft kun eksponeringen efter et foto, hvis nyttige pelsdetaljer forsvinder.",
  "fixed-iso": "I Av med fast ISO vælger kameraet stadig tiden. Tallet i guiden er et mål i søgeren. Menuens minimumstid hører til Auto ISO i P/Av.",
  "stars": "Ved 18 mm kan ca. 5–10 sekunder være et feltbud. NPF afhænger af blænde, pixelstørrelse, deklination og tolerance. Tjek stjerner ved 100 % og forkort tiden, hvis de bliver aflange.",
  "aurora": "Se efter tydelige folder. Prøv omkring 2 sekunder ved hurtigt nordlys, omkring 6 ved svagt og langsomt. Hold øje med den grønne kanal. Slå støjreduktion for lang eksponering fra til sekvenser.",
  "moon": "Månen kræver meget kortere tid end stjernehimlen. Lysstyrken afhænger af fase og atmosfære. Tjek kraterstrukturen, og justér tid eller ISO ud fra testbilledet.",
  "stack": "Stack mange RAW-filer. Intervallet måles fra start til start. Slå LENR fra og test kortets skrivemargin med mindst tre skud. Hvis kameraet stadig tager eller behandler det foregående billede, kan den næste optagelse springes over.",
  "action": "Korte serier. Vælg central zone for klart adskilt motiv, eller ét punkt, hvis baggrund og andre spillere vinder fokus. IS stabiliserer søgerbilledet, men fryser ikke motivet.",
  "panning": "På den originale Canon EF 70–300 IS USM bruges Mode 2 ved panorering. 55–200 har ingen IS. Brug de faktiske kontakter på det valgte objektiv. En længere tid striber mere, men kræver mere præcis følgebevægelse.",
  "depth": "Dybdeskarphed vokser med mindre blænde, større afstand og tættere rækker. Tjek forreste og bageste øjne. Find mere lys hvis du ender ved ISO-loftet.",
  "dinner": "1/80–1/100 kan fungere i en pause med rolige ansigter. Start omkring 1/125–1/160 ved samtale. Vælg 1/250 til aktiv leg, når lyset kan følge med.",
  "close-up": "Nærgrænsen måles fra sensorplanet. 18–55 STM kan fokusere fra 0,25 m, men kan ikke levere 1:1. Sænk ikke tiden for et insekt i bevægelse uden at se effekten ved forstørrelse.",
  "landscape": "Ved stille motiv på fast støtte giver ISO 100 plads til højlys. Håndholdt eller ved vind skal tiden også passe til kameraets rystelser og blade i bevægelse.",
  "static-vs-motion": "Ved aftenlys kan et stille hus tåle meget længere tid end en person, der går. Vælg først, hvad der skal være skarpt.",
  "fill": "Ved normal synk kan 80D køre højst 1/250 med denne type blitz. HSS kan bruges med 430EX II monteret. Rækkevidden falder, især i sol. Vælg først lys, afstand og blænde, der passer til gruppen.",
  "flat": "Sensor og bord bør være så parallelle som muligt. Ret kameraet fysisk før du retter perspektivet senere.",
  "wireless": "80D’s indbyggede blitz kan være optisk master for 430EX II i slave. Match kanal. Styringsblinket kan ses i enkelte motiver. Denne opsætning kræver fri optisk vej og kan ikke antages at virke fra skjul.",
  "second-curtain": "Med monteret 430EX II: vælg andet gardin ved 1/25 eller langsommere. Ved 1/30 eller kortere tvinger 80D første gardin. E-TTL kan stadig give et måleblink før eksponeringen.",
  "splash-flash": "Frys dråben med den korte manuelle blitzpuls. Lav effekt og mørkt rum mindsker slør. 1/200 er en synkværdi og kan ikke alene fryse dråben.",
  "splash-sun": "Uden blitz er det lukkertiden, der fryser stænket. Prøv først 1/3200 i direkte sol. Forfokusér i faldplanet.",
  "snow-action": "Sne og tåge kan snyde måling og AF. Justér kun EC efter histogram og test. Til skarpere baggrund skal dybdeskarpheden række, og f/8 kan koste lys ved valgt sportstid.",
  "aeb": "AEB gemmer separate eksponeringer. Standard er tre billeder, og C.Fn I-5 kan ændre tallet til 2, 5 eller 7. Brug fast ISO og blænde, lav en serie, og saml RAW-filer senere. Kameraets HDR-funktion er en særskilt JPEG-funktion.",
  "aeb-handheld": "I en serie på ±1 trin bliver den lyseste fil omtrent dobbelt så lang. Brug en kort udgangstid og høj serie. Vælg ét RAW, hvis motivet eller kameraet flytter sig.",
  "nd": "Mål lyset uden filter. Med 1/125 og seks trin ND bliver resultatet omtrent 1/2 sekund. Eftergivende underlag og vind kan stadig flytte kameraet.",
  "water-no-nd": "Lang tid uden ND kræver svagere lys. Gå i skygge, vent på skumring eller vælg kort, frossen vandbevægelse i sol."
};

export function techniqueText(profile) {
  return technique[profile.techniqueCard] || "";
}
