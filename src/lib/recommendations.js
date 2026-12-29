import { focalOverlap, lensCoversAnyFocal, safeAperture } from "./focal.js";
import { controls, resolveCamera, validPreset, displayTime, shutterSeconds } from "./eos80d.js";
import { preferredRolesForScenario, triangulateScenario } from "./scenario.js";
import { fieldConditions, isoAtEV, techniqueText } from "./field-conditions.js";
export { isoAtEV };
export { explainProblem } from "./troubleshoot.js";

export function pickLens(profile, equipment, classification = null) {
  return rankLenses(profile,equipment,classification)[0]?.lens;
}

export function rankLenses(profile, equipment, classification = null) {
  const roles = preferredRolesForScenario(profile, classification);
  const preferred = classification?.matches?.find(t => t.lensId)?.lensId;
  const focal = profile.baseSettings.focalLength;
  const aperture = Number(profile.baseSettings.aperture?.start?.slice(2));
  return equipment.lenses.map(lens => {
    const overlap = focalOverlap(lens,focal);
    return {
      lens,
      coversFocal: lensCoversAnyFocal(lens,focal),
      requested: preferred === lens.id && Boolean(overlap),
      preferred: profile.gearStrategy.preferredLensIds?.includes(lens.id) && Boolean(overlap) ? 1 : 0,
      feasible: Boolean(overlap) && (!aperture || aperture >= safeAperture(lens,overlap)),
      score: roles.filter(r => lens.roles.includes(r)).length
    };
  }).sort((a,b) => b.requested-a.requested || b.preferred-a.preferred || b.coversFocal-a.coversFocal ||
    b.feasible-a.feasible || b.score-a.score || b.lens.focalLength.max-a.lens.focalLength.max);
}

const start = val => val?.start ?? val;
export function buildRecommendation(profile, equipment, context = {}) {
  const camera = equipment.cameras[0];
  const lens = pickLens(profile,equipment,context.classification);
  const preset = context.presetInfluence?.preset;
  const base = {...Object.fromEntries(Object.entries(profile.baseSettings).map(([k,v])=>[k,start(v)])),
    ...context.starterSettings};
  const carried = validPreset(preset?.settings,base,profile,lens);
  const scenario = triangulateScenario({...base,...carried}, context.classification,profile);
  const settingsChanged = Boolean(context.starterSettings && Object.keys(context.starterSettings).length);
  const notes = scenario.decisions;
  const matches = context.classification?.matches || [];
  const s = resolveCamera(scenario.settings,profile,lens,matches,notes);
  const used = Object.keys(carried).filter(k=>carried[k]===s[k]);
  if (preset) notes.unshift(used.length
    ? `Fra “${preset.name}” bruges ${used.map(k=>k==="iso"?`ISO ${s[k]}`:s[k]).join(" · ")}. Motiv og kameragrænser har forrang.`
    : `“${preset.name}” er gemt uændret. Her bruges guidens værdier.`);
  const altLens = lens.id !== pickLens(profile,equipment)?.id;
  const adapted = settingsChanged || altLens || s.mode!==base.mode || s.shutter!==base.shutter ||
    s.aperture!==base.aperture || s.iso!==base.iso || s.focalLength!==focalOverlap(lens,base.focalLength);
  const flash = profile.flashMode ? equipment.flashes?.[0] : null;
  const assessment = fieldConditions(s,profile,lens,matches);
  const lightExampleText = assessment?.detail || lightExample(s,profile,lens);
  const guide = adapted ? [
    `Brug ${lens.model} ved ${s.focalLength}. Vælg ${s.focus}.`,
    s.iso === "Auto" ? "Tjek ISO ved et halvt tryk. Tilfør lys, hvis du rammer loftet og billedet stadig er mørkt." : `Kontrollér eksponeringen ved ISO ${s.iso} på et testbillede.`,
    profile.family === "astro" ? "Støt kameraet og forstør motivet for at tjekke fokus." : "Forstør motivet efter skuddet. Brug knapperne nedenfor, hvis billedet skal ændres."
  ] : profile.quickGuide;
  return { profile,camera,lens,flash,settings:s,scenarioDecisions:notes,presetUsed:!!used.length,
    exposurePlan:profile.exposurePlan || null,quickGuide:guide,adapted,controls:controls(s),
    assessment,technique:techniqueText(profile),
    actions:actionsForSettings(profile,s,camera,lens),lightExample:lightExampleText,notes:adapted ? [] : [profile.why].filter(Boolean) };
}

function lightExample(settings, profile, lens) {
  if (profile.flashMode === "manual-direct") {
    return "I mørket er det den korte blitzpuls ved lav manuel effekt, der fryser dråben. Tjek et næsten sort testbillede med blitzen slukket.";
  }
  if (profile.flashMode) {
    return "E-TTL måler og styrer blitzlyset. En lys, neutral flade tæt på giver mere lys tilbage. Lukkertiden påvirker især rumlyset, når blitzen synkroniserer normalt.";
  }
  if (profile.family==="astro" || profile.warning || profile.exposurePlan || settings.mode==="P") return "";
  const light = profile.conditions.light || [];
  const dim = light.some(id=>["indoor","low-light","stage-light","night","dim-interior"].includes(id));
  if (!dim) return "";
  const time=settings.target || settings.shutter;
  const seconds=shutterSeconds(time);
  const aperture=settings.aperture==="Auto" ? safeAperture(lens,settings.focalLength) : Number(settings.aperture.slice(2));
  if (!(seconds>0 && aperture>0)) return "";
  const ev=light.includes("stage-light")?5:4;
  const iso=Math.round(isoAtEV(aperture,seconds,ev)/100)*100;
  const formatted=iso.toLocaleString("da-DK");
  const what=settings.mode==="Av"?"for at holde tiden":settings.mode==="Tv"?"ved den største sikre åbning i udsnittet":"ved den valgte tid og blænde";
  const limit=iso>16000 ? " Det er over 80D’s normale loft på 16.000. Giv motivet mere lys, åbn blænden hvis muligt, eller vælg længere tid til et roligt motiv." :
    iso>6400 ? " Det kan kræve et højere Auto ISO-loft. Mere lys på motivet giver mindre risiko for støj og undereksponering." : "";
  return `Som regneeksempel ved EV${ev} kræver ${time} og f/${aperture} cirka ISO ${formatted} ${what}. Lyset i din scene kan være anderledes.${limit}`;
}

function actionsForSettings(profile,s,camera,lens) {
  const mode = {M:"setManualMode",Av:"setAvMode",Tv:"setTvMode",P:"setProgramMode",Bulb:"setBulbMode"}[s.mode];
  const manual = /^manuel|^mf/i.test(s.focus);
  const focus = manual ? "setLensManualFocus" : /ai servo/i.test(s.focus) ? "setAiServo" : "setOneShot";
  const interval = profile.exposurePlan?.intervalSeconds;
  const actions = [mode,"setFocalLength", ...(["M","Tv"].includes(s.mode) ? ["setShutter"] : []),
    ...(["M","Av","Bulb"].includes(s.mode) ? ["setAperture"] : []),"setIso",s.minimum && "setMinimum",
    (["Av","Tv","P"].includes(s.mode) || s.mode==="M" && s.iso==="Auto" && !profile.flashMode) && "setCompensation",
    focus,!manual && "setArea",!interval && "setDriveMode",lens.stabilization && "setIS",
    s.metering.startsWith("Spot") && "setSpotMetering","setImage",profile.flashMode && "setFlash",
    (s.flicker || profile.cameraActions.includes("setAntiFlicker")) && "setAntiFlicker",
    profile.conditions.technique?.includes("aeb") && "setAeb",
    profile.cameraActions.includes("useLiveViewForAstro") && "useLiveViewForAstro",
    interval && "use80dIntervalTimer",!interval && profile.cameraActions.includes("useCanonCameraConnect") && "useCanonCameraConnect"];
  const steps = {
    setFocalLength:[`Montér ${lens.brand} ${lens.model}. Drej zoomringen til ${s.focalLength}.`],
    setShutter:[`Drej forhjulet ved udløseren til ${displayTime(s.shutter)}. Det svarer til ${s.shutter}.`],
    setAperture:[`Drej ${s.mode==="M"?"baghjulet (LOCK fra)":"forhjulet ved udløseren"} til ${s.aperture}.`],
    setIso:[`Tryk ISO på toppen. Drej forhjulet til ${s.iso==="Auto"?"A (Auto)":s.iso}.`,
      s.iso==="Auto" ? "Tryk udløseren halvt ned for at aflæse ISO. MENU → optagelse 2 → ISO speed settings → Auto range. Prøv 100–6400 og tillad 12800, hvis øjeblikket ellers går tabt." : "Tryk udløseren halvt ned og kontrollér måleren."],
    setMinimum:[`MENU → optagelse 2 → ISO speed settings → Min. shutter spd. → Manual → 1/${s.minimum} → SET.`,
      "Gælder i Av og P med Auto ISO uden blitz. Ved ISO-loftet kan tiden blive længere. Sæt tilbage til Auto bagefter."],
    setCompensation:[s.mode==="M" ? "M + Auto ISO uden blitz. Tryk Q, vælg eksponeringsskalaen, og justér. Du kan også vælge Expo.comp./AEB under optagelse 2." :
      "Tryk udløseren halvt ned. Drej baghjulet mod + for lysere eller − for mørkere. Tjek LOCK.",
      `Start ved ${s.exposureCompensation || "0"}. Nulstil bagefter, da værdien huskes.`],
    setDriveMode:[/camera connect/i.test(s.drive) && !s.drive.includes("2 sek") ? "Vælg enkeltbillede og brug Camera Connect som fjernudløser." :
      `Tryk DRIVE på toppen. Drej forhjulet til ${s.drive}.`,
      /continuous/i.test(s.drive) ? "Brug korte serier. H er hurtig serie, de overlappende rammer uden H er langsom serie." : "Tryk udløseren helt ned, når fokus sidder."],
    setArea:[`Tryk AF-punktvalg bagpå. Tryk flere gange på AF-områdeknappen ved udløseren til ${s.area}.`,"Flyt punkt eller zone med multikontrollen. Brug den optiske søger."],
    setIS:[`Sæt STABILIZER på objektivet. ${s.stabilization}.`,"IS dæmper kamerarystelser. Et motiv i bevægelse kan stadig blive sløret."],
    setImage:[`Brug måleknappen på toppen og forhjulet. Vælg ${s.metering}.`,
      `MENU → optagelse 1 → billedkvalitet → RAW. MENU → optagelse 2 → hvidbalance → ${s.whiteBalance}. Ved AWB åbner INFO valget af prioritet.`],
    setFlash:flashSteps(profile),
    setAeb:["MENU → optagelse 2 → Expo.comp./AEB. Brug forhjulet til at åbne serien og SET til at gemme. Brug RAW, fast ISO og Av for konsistent blænde.",
      "Et kort tryk kan give ét billede i enkeltbilledtilstand. Brug serie eller selvudløser til hele serien. Sæt AEB tilbage til 0 bagefter."],
    use80dIntervalTimer:["Fokusér med MF, luk Live View og vælg enkeltbillede. Slå støjreduktion ved lang eksponering fra til serien.",
      `MENU → optagelse 4 → Interval timer → Enable → INFO. Vælg ${interval} sekunder fra start til start og antal 00 for ubegrænset. Vælg OK.`,
      "Udløs første billede. 01–99 giver et fast antal. Ved 00 skal du selv stoppe. Brug hverken Bulb, Live View eller fjernudløsning under serien."]
  };
  return actions.filter(Boolean).map(id=>({id,steps:steps[id] || camera.procedures[id]}));
}

function flashSteps(profile) {
  if (!profile.flashMode) return [];
  if (profile.flashMode === "manual-direct") return [
    "Sluk og montér 430EX II. Tænd og tryk MODE til M. Vælg 1/32 med SET og +/−. Sæt HSS fra.",
    "Ret lyset direkte mod faldpunktet på kort afstand. Prøv 1/64, hvis blitzen står tæt nok. Tag ét billede ad gangen."
  ];
  if (profile.flashSync==="hss") return [
    "Montér og lås 430EX II med kamera og blitz slukket. Tænd, vælg E-TTL, og tryk synk-knappen på blitzen, til H-symbolet vises.",
    "Indstil og prøv først baggrundseksponeringen ved fast ISO. Slå blitzen til, og start tæt på. Justér blitzkompensation efter ansigtet. Bekræft klarlampen og HSS før serien."
  ];
  if (profile.flashMode === "wireless") return [
    "Slå 80D’s indbyggede blitz op. Optagelse 1 → Flash control → Built-in flash settings. Vælg E-TTL II og Wireless func. med ikonet for ekstern blitz alene. Vælg samme kanal som slaven og Firing group 1All.",
    "På 430EX II hold ZOOM nede, til slaveindstillingen vises. Vælg SLAVE og samme kanal. Drej modtageren mod popup-blitzen.",
    "Brug ét testbillede for at sikre udløsning og se refleksioner. Poppens styreblink er nødvendigt."
  ];
  const general = ["Sluk kamera og blitz. Montér og lås 430EX II. Tænd begge og vælg E-TTL. Start med normal synk."];
  if (profile.flashMode === "bounce") general.push("Drej hovedet mod en nærliggende hvid væg eller et lavt hvidt loft. Undgå farvede flader.");
  else general.push("Ret lyset mod motivet. Brug blitzkompensation til at hæve eller sænke fyldlyset.");
  if (profile.techniqueCard === "second-curtain") general.push("Tryk synk-knappen på 430EX II til andet gardin. Brug 1/25 eller længere og tjek billedet for dobbelte konturer.");
  general.push("Vent på klarlampen. Start ved 0 i blitzkompensation og justér på blitzen med SET, +/− og SET.");
  return general;
}
