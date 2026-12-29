import { shutterSeconds } from "./eos80d.js";

const MOTION_RULES = {
  still: { rank: 0, mode: "Av", shutter: "1/125", focus: "One Shot", drive: "Single" },
  gentle: { rank: 1, mode: "Tv", shutter: "1/320", focus: "AI Servo", drive: "Continuous low" },
  active: { rank: 2, mode: "Tv", shutter: "1/500", focus: "AI Servo", drive: "Continuous low" },
  fast: { rank: 3, mode: "Tv", shutter: "1/1000", focus: "AI Servo", drive: "High-speed continuous" },
  flight: { rank: 4, mode: "Tv", shutter: "1/1600", focus: "AI Servo", drive: "High-speed continuous" }
};

export function triangulateScenario(baseSettings, classification, profile) {
  const settings = { ...baseSettings };
  const decisions = [];
  const explicitMatches = (classification?.matches || []).filter((match) => !match.implied);
  const motionSignals = explicitMatches
    .map((match) => ({ match, rule: MOTION_RULES[match.effects?.motion] }))
    .filter((item) => item.rule)
    .sort((a, b) => b.rule.rank - a.rule.rank);

  if (motionSignals.length && canAdaptMode(profile) && !(motionSignals[0].rule.rank === 0 && settings.mode === "Av")) {
    const { match, rule } = motionSignals[0];
    settings.mode = rule.mode;
    const existing = shutterSeconds(settings.shutter);
    const incoming = shutterSeconds(rule.shutter);
    if (rule.rank===0 || !(existing>0) || incoming<existing) settings.shutter = rule.shutter;
    if (rule.mode === "Tv") settings.aperture = "Auto";
    else if (settings.aperture === "Auto") settings.aperture = "f/5.6";
    settings.iso = "Auto";
    settings.focus = rule.focus;
    if (rule.rank===0 || settings.drive!=="High-speed continuous") settings.drive = rule.drive;
    decisions.push(`${match.label} vælger ${rule.mode}. ${settings.shutter} ${rule.mode==="Tv"?"indstilles på forhjulet":"er målet i søgeren"}.`);
  }

  const distance = strongestMatch(explicitMatches, "distance");
  if (distance?.id === "far" && profile.gearStrategy.preferredLensRoles.includes("telephoto")) decisions.push("Lang afstand prioriterer teleobjektiv og stabil støtte.");
  if (distance?.id === "near") decisions.push("Tæt afstand prioriterer et bredere objektiv og mere kontakt med motivet.");
  if (distance?.id === "close-up" && settings.mode === "Av") {
    settings.aperture = "f/5.6";
    decisions.push("Close-up prioriterer kort fokusafstand og f/5.6 for lidt mere dybdeskarphed.");
  }
  if (distance?.id === "macro" && profile.family !== "astro" && !profile.flashMode && !profile.exposurePlan && ["Av","M"].includes(settings.mode)) {
    settings.aperture = "f/8";
    settings.focus = "Manuel fokus · forstør motivet";
    decisions.push("Makro giver meget lille dybdeskarphed. Dit nuværende kit kan lave close-ups, men ikke ægte 1:1-makro uden et makroobjektiv eller mellemring.");
  }

  const lowLight = explicitMatches.find((match) => ["low-light", "indoor", "night", "nightclub", "evening"].includes(match.id));
  if (lowLight && settings.iso === "Auto" && !profile.flashMode) {
    decisions.push(`${lowLight.label} kan kræve høj ISO. Kontrollér både tid og ISO ved et halvt tryk.`);
  }

  const brightLight = explicitMatches.find((match) => ["bright-sun", "midday"].includes(match.id));
  if (brightLight && settings.mode === "Av" && profile.isoPolicy !== "fixed" && !motionSignals.length) {
    settings.iso = "100";
    decisions.push(`${brightLight.label} starter ved ISO 100 for at beskytte de lyse områder.`);
  }

  return { settings, decisions };
}

function canAdaptMode(profile) {
  const protectedTechnique = profile.conditions?.technique?.some((id) => ["panning","long-exposure","zoom-burst","light-painting","freeze-motion"].includes(id));
  return profile.family !== "astro" && profile.family !== "event" && profile.family !== "close-up" && !profile.exposurePlan && !protectedTechnique && profile.id !== "fireworks-tripod" && profile.modePolicy !== "fixed";
}

export function preferredRolesForScenario(profile, classification) {
  const roles = [...(profile.gearStrategy?.preferredLensRoles || [])];
  const ids = new Set((classification?.matches || []).map((match) => match.id));
  // "far" is ambiguous: it means "zoom in on a distant subject" for wildlife/events,
  // but "fit the whole distant scene in" for landscape/astro/architecture. A profile
  // that already declares its own "wide" preference has resolved that ambiguity
  // itself, so the generic distance-based nudge toward telephoto shouldn't override it.
  if (ids.has("far") && !(profile.gearStrategy?.preferredLensRoles || []).includes("wide")) roles.unshift("telephoto");
  if (ids.has("near")) roles.unshift("people", "walkaround");
  if (ids.has("close-up") || ids.has("macro")) roles.unshift("close-up");
  if (ids.has("nightclub") || ids.has("indoor") || ids.has("low-light")) roles.unshift("low-light");
  if (ids.has("beach") || ids.has("landscape")) roles.unshift("wide");
  return [...new Set(roles)];
}

function strongestMatch(matches, type) {
  return matches.filter((match) => match.type === type).sort((a, b) => b.score - a.score)[0] || null;
}
