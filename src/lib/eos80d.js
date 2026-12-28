import { focalOverlap, safeAperture } from "./focal.js";

export const ISO = [100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000,2500,3200,4000,5000,6400,8000,10000,12800,16000];
export const APERTURES = [1.8,2,2.2,2.5,2.8,3.2,3.5,4,4.5,5,5.6,6.3,7.1,8,9,10,11,13,14,16];
export const TIMES = [...[8000,6400,5000,4000,3200,2500,2000,1600,1250,1000,800,640,500,400,320,250,200,160,125,100,80,60,50,40,30,25,20,15,13,10,8,6,5,4].map(n => `1/${n}`),
  "0.3s","0.4s","0.5s","0.6s","0.8s","1s","1.3s","1.6s","2s","2.5s","3.2s","4s","5s","6s","8s","10s","13s","15s","20s","25s","30s"];

export function speedIndex(time) {
  return TIMES.indexOf(time === "1/2s" ? "0.5s" : String(time).replace(/^(1\/\d+)s$/, "$1"));
}

export function shutterSeconds(value) {
  const [a,b]=String(value).replace(/s$/,"").split("/").map(Number);
  return b ? a/b : a;
}

export function displayTime(time) {
  const canon = TIMES[speedIndex(time)];
  if (!canon) return time;
  return canon.startsWith("1/") ? canon.slice(2) : canon.slice(0,-1).replace(/^(\d+)$/, '$1"').replace(".", '"');
}

export function shutterLabel(s) {
  if (s.mode === "Av" || s.mode === "P") return s.target ? `Auto · sigt efter ${s.target}` : "Auto";
  return s.shutter;
}

export function controls(s) {
  const auto = s.iso === "Auto";
  const speed = displayTime(s.shutter);
  const target = s.target && `Kig efter ${displayTime(s.target)} eller et højere tal uden sekundtegn.${auto ? " Kameraet kan gå under målet ved ISO-loftet." : " Hæv ISO, hvis tiden bliver for lang."}`;
  const front = {
    Av: `Forhjul til ${s.aperture}. Kameraet vælger tiden.`,
    Tv: `Forhjul til ${speed}. Kameraet vælger blænden.`,
    P: "Kameraet vælger tid og blænde. Se begge ved et halvt tryk.",
    M: `Forhjul til ${speed} · baghjul til ${s.aperture}.`,
    Bulb: `Forhjul til ${s.aperture} · Bulb timer til ${s.shutter}.`
  };
  return [
    `Programhjul på ${s.mode === "Bulb" ? "B" : s.mode}. ${front[s.mode]}`,
    `ISO-knap → forhjul til ${auto ? "A (Auto)" : s.iso}. Tryk udløseren halvt ned.${auto ? " Nu ser du den valgte ISO." : ""}`,
    target || (s.mode === "Bulb" ? "Brug stativ og start timeren med udløseren." :
      s.mode === "P" ? "Tjek tiden. Skift til Tv ved hurtig bevægelse." :
      `${speed} i søgeren betyder ${s.shutter.replace(/s$/, "")} sek.${s.mode === "Tv" ? " Blinker laveste blændetal, mangler du lys." : ""}`)
  ];
}

// Presets are hints. Preserve the stored record even if it is from a different lens or mode.
export function validPreset(settings, base, profile, lens) {
  if (!settings || settings.mode && settings.mode !== base.mode ||
      profile.family === "astro" || profile.exposurePlan || profile.flashMode || profile.warning ||
      profile.isoPolicy === "fixed" || base.mode === "Bulb") return {};
  const out = {};
  if (settings.focalLength && focalOverlap(lens,settings.focalLength) === settings.focalLength) out.focalLength = settings.focalLength;
  if (base.mode === "M" || base.mode === "Tv") {
    const index = speedIndex(settings.shutter);
    const reference = speedIndex(base.shutter);
    const allowed = profile.baseSettings.shutter?.range?.map(speedIndex).filter(n=>n>=0) || [];
    const fastest = allowed.length ? Math.min(reference,...allowed) : reference;
    if (index >= Math.max(fastest,reference-3) && index <= reference) out.shutter = settings.shutter;
  }
  if (base.mode === "M" || base.mode === "Av") {
    const aperture = Number(String(settings.aperture).slice(2));
    const reference = Number(base.aperture.slice(2));
    const allowed = profile.baseSettings.aperture?.range?.map(f=>Number(f.slice(2))) || [reference];
    const group = profile.conditions.style?.includes("group-portrait");
    const minAperture = Math.max(Math.min(...allowed),reference/Math.SQRT2,
      safeAperture(lens,out.focalLength || base.focalLength),group ? reference : 0);
    if (APERTURES.includes(aperture) && aperture >= minAperture &&
        aperture <= Math.min(Math.max(...allowed),reference*Math.SQRT2)) out.aperture = `f/${aperture}`;
  }
  if (settings.iso==="Auto" && base.iso==="Auto") out.iso="Auto";
  // Reusing an ISO from another scene can override metering in a different room.
  if (base.iso!=="Auto" && settings.iso===base.iso) out.iso=base.iso;
  return out;
}

export function resolveCamera(s,profile,lens,matches,notes) {
  const ids = new Set(matches.map(t => t.id));
  const astro = profile.family === "astro";
  const group = profile.conditions.style?.includes("group-portrait");
  const bright = ids.has("bright-sun") || profile.conditions.light?.every(t=>t==="bright-sun");
  if (group && ids.has("multiple-rows")) {
    const opening = Number(s.aperture.slice(2));
    if (opening<5.6) s.aperture="f/5.6";
    notes.push("Stil rækkerne tæt og brug f/5.6 som start. Forstør ansigterne på både forreste og bagerste række. Tilfør lys, hvis den mindre åbning presser ISO op.");
  }
  if (bright && !astro && !profile.flashMode && !profile.warning) {
    if (s.mode==="Av" || s.mode==="P") s.iso="100";
    notes.push("Stærk sol: Kontrollér højlys. Blinker 8000 i Av, så luk blænden ét trin. Til personer kan åben skygge dæmpe kontrasten.");
  }
  const moving = matches.filter(t=>!t.implied).map(t=>t.effects?.motion);
  const override = profile.motionShutter?.[moving.find(m => profile.motionShutter?.[m])];
  if (override) {
    s.shutter = override;
    notes.push(`Ved løb vælges ${override}. Det koster et trin lys i forhold til 1/250.`);
  }
  const requested = matches.find(m=>m.mode)?.mode;
  const adaptive = !profile.flashMode && !astro && s.mode === "M" && !profile.exposurePlan &&
    s.iso === "Auto" && !profile.conditions.technique?.length && !profile.warning;
  if (requested==="Tv" && adaptive) {
    s.mode="Tv";
    notes.push("Tv fastholder tiden. Et blinkende lavt blændetal advarer om for lidt lys. Giv motivet mere lys, hvis Auto ISO rammer loftet.");
  } else if (requested === "Av" && adaptive) {
    s.mode = "Av";
    notes.push("I Av er tiden et mål. Skift til M med samme tid, blænde og Auto ISO, hvis bevægelsen kræver en fast tid.");
  } else if (requested && requested !== s.mode) {
    notes.push(`Du spurgte om ${requested}. Guiden bruger ${s.mode} for at bevare motivets indstillinger. Se programforklaringen under Lær.`);
  }
  let focal = focalOverlap(lens,s.focalLength) || focalOverlap(lens,profile.baseSettings.focalLength);
  const wide = `${lens.focalLength.min}mm`;
  const dim = profile.conditions.light?.some(t=>["low-light","indoor","night","stage-light"].includes(t));
  // The documented wide end is a real alternative to stopping down an entire zoom range.
  if (dim && !profile.flashMode && focal?.startsWith(`${lens.focalLength.min}-`) &&
      Number(s.aperture.slice(2)) < safeAperture(lens,focal) && safeAperture(lens,wide)<safeAperture(lens,focal)) {
    focal=wide;
    notes.push(`Hold zoomringen på ${wide} for mest muligt lys. Ved mere zoom stiger det laveste f-tal. Gå tættere på, hvis du vil fylde billedet.${lens.focalLength.min===18?" Hold ansigter væk fra hjørnerne.":""}`);
  }
  s.focalLength = focal;
  const min = safeAperture(lens,focal);
  if (s.mode === "Tv" || s.mode === "P") s.aperture = "Auto";
  else if (s.aperture === "Auto" || Number(s.aperture.slice(2)) < min) {
    const old = Number(s.aperture.slice(2));
    s.aperture = `f/${min}`;
    if (s.iso !== "Auto" && old > 0 && !profile.flashMode) {
      const ideal = Number(s.iso) * (min/old)**2;
      s.iso = String(ISO.find(n => n >= ideal) || 16000);
      notes.push(ideal>16000 ? "Selv ISO 16000 kan give et mørkt billede. Brug mere lys eller et lysstærkere objektiv." :
        `ISO ${s.iso} kompenserer omtrent for den mindre åbning. Kontrollér histogrammet.`);
    }
    if (focal!==wide) notes.push(`${s.aperture} kan bruges i hele det viste udsnit. Prøv en større åbning ved den korte ende, hvis kameraet tillader det. Det valgte objektiv kræver mere lys.`);
  }
  if (s.mode === "P") s.shutter = "Auto";
  if (s.mode==="M" && s.iso==="Auto" && dim && !astro && !profile.flashMode) {
    const f = Number(s.aperture.slice(2));
    const seconds = shutterSeconds(s.shutter);
    if (f && seconds && 100*f*f/(seconds*16)>6400) {
      notes.push(lens.roles.includes("telephoto") && (profile.subjects.includes("concert") || profile.family==="festival")
        ? `Vent på belyste øjeblikke. Ved EV5 kræver ${s.shutter} og ${s.aperture} cirka ISO ${Math.round(100*f*f/(seconds*32)/100)*100}. Ved ISO-loftet kan du prøve 1/125 med støtte på en rolig musiker.`
        : "I svagt lys kan det valgte motiv kræve mere end ISO 6400. Giv motivet mere lys. Sænk kun lukkertiden, hvis motivet står roligt.");
    }
  }
  if (s.mode === "Av") {
    s.target = s.shutter !== "Auto" ? s.shutter : profile.baseSettings.shutter?.range?.[0];
    if (!s.target && !profile.gearStrategy.support?.includes("tripod")) {
      s.target = lens.roles.includes("telephoto") ? "1/500" : "1/125";
    }
    if (s.target && s.iso === "Auto") {
      // Suggest whole stops, rounded toward a shorter time.
      s.minimum = [1,2,4,8,15,30,60,125,250,500,1000,2000,4000,8000].find(n => n >= Number(s.target.split("/")[1]));
    }
  }
  if (s.mode === "Bulb" || s.mode === "M" && s.iso !== "Auto" || profile.flashMode) delete s.exposureCompensation;
  if (lens.roles.includes("telephoto") && !lens.stabilization) notes.push("Dette teleobjektiv har ingen IS. Støt albuerne og sigt efter ca. 1/320 eller kortere ved 200 mm håndholdt.");
  const tripod = ids.has("tripod") || profile.gearStrategy.support?.includes("tripod") ||
    Boolean(profile.exposurePlan) || /2 sek/.test(s.drive);
  const pan = profile.conditions.technique?.includes("panning");
  s.tripod = Boolean(tripod);
  s.stabilization = !lens.stabilization ? "Ingen IS på objektivet" : tripod ? "IS fra på fast stativ" :
    lens.id === "canon-ef-70-300-is-usm" ? `IS til · Mode ${pan ? 2 : 1}` : "IS til håndholdt";
  if (pan && lens.id === "canon-ef-s-18-55-is-stm" && !tripod) {
    s.stabilization = "IS til håndholdt · slå fra, hvis bevægelsen bremses";
  }
  const mf = /^manuel|^mf/i.test(s.focus);
  s.area = mf ? "MF · kontrollér med forstørrelse" :
    /ai servo/i.test(s.focus) && (profile.subjects.some(t=>["bird","sport","dog","car"].includes(t)) || moving.includes("fast"))
      ? "Zone AF · hold zonen på motivet" : "Enkeltpunkt AF · vælg selv punktet";
  if (!mf && lens.id === "canon-ef-55-200-ii-usm") {
    notes.push("55–200 II tilhører Canons gruppe D. Prøv et centralt punkt eller en central zone ved svagt lys. De yderste punkter er ikke alle krydssensorer.");
  }
  if (tripod && !astro && !profile.flashMode && !/servo/i.test(s.focus) && !profile.exposurePlan) {
    s.drive="2 sek. selvudløser";
    notes.push("Brug stativ, og undgå at røre kameraet under eksponeringen.");
  }
  s.metering = profile.cameraActions.includes("setSpotMetering") ? "Spot · midt i søgeren" : "Evaluerende";
  s.raw = "RAW · evt. RAW + JPEG";
  s.whiteBalance = profile.flashMode ? "AWB med blitz" : astro ? "Dagslys · ens farve i serien" :
    ids.has("wrong-colors") || ids.has("christmas") || ids.has("christmas-tree") ? "AWB · hvid prioritet" : "AWB";
  s.flash = profile.flashMode === "bounce" ? "430EX II · E-TTL via lys væg" : profile.flashMode ? "430EX II · E-TTL fyldlys" : "Blitz fra";
  s.flicker = !astro && !profile.flashMode && (ids.has("flicker") || profile.conditions.light?.some(t=>["stage-light","indoor","screen-light"].includes(t)));
  if (s.flicker) notes.push("Ujævnt lampelys? Prøv Anti-flicker i søgeren ved 100/120 Hz. Andre LED-frekvenser kan stadig give striber.");
  if ((ids.has("christmas") || ids.has("christmas-tree")) && !profile.flashMode && !profile.subjects.includes("christmas-tree")) notes.push("Lad julelysene være baggrund. Giv ansigterne lys fra siden med én lampe. Hvid prioritet dæmper det gule. Vælg stemningsprioritet for mere varme.");
  if (profile.flashMode) notes.push("Normal synk går til 1/250. HSS mindsker rækkevidden. Afvent klarlampen.");
  if (ids.has("no-flash")) notes.push("Uden blitz er lys på motivet afgørende. IS hjælper kun mod dine egne rystelser.");
  if (s.mode === "Av" && s.minimum) notes.push(`Prøv Auto ISO med minimum 1/${s.minimum} eller hold øje med tiden selv. Minimum gælder i Av/P uden blitz og kan underskrides ved ISO-loftet.`);
  return s;
}
