import { buildRecommendation } from "./recommendations.js";
import { focalOverlap } from "./focal.js";
import { supportsTripod } from "./eos80d.js";
const DANISH_REPLACEMENTS = new Map([
  ["æ", "ae"],
  ["ø", "oe"],
  ["å", "aa"]
]);

const CONNECTOR_WORDS = new Set(["i", "på", "paa", "ved", "med", "om", "til", "af", "og", "en", "et", "den", "det", "de"]);
const TERM_INDEX = new WeakMap();
const RESTRICTIONS = new Set(["no-flash","no-nd","no-tripod"]);
const FLASH_TECHNIQUES = new Set(["wireless-flash","second-curtain","high-speed-sync"]);
const NEGATED_GEAR = /\b(?:uden(?: (?:at (?:bruge|anvende|benytte)|brug af))?|ingen|intet|ikke(?: (?:at )?(?:bruge|anvende|benytte|brug af))?)\s+(?:(?:en|et|min|mit|det|noget|nogen)\s+)?(blitz(?:en)?|flash(?:en)?|speedliten?|430ex(?: *ii)?|stativ(?:et)?|tripod|treben|nd(?:[ -]filter(?:et)?)?|gråfilter(?:et)?|graafilter(?:et)?)\b/g;
const NORMALIZED = new WeakMap();
function normalizedLabels(o) {
  if (!NORMALIZED.has(o)) NORMALIZED.set(o,[normalizeText(o.title || o.label),normalizeText(o.id)]);
  return NORMALIZED.get(o);
}
const SEARCH_INDEX_CACHE = new WeakMap();
const PHRASE_INDEX_CACHE = new WeakMap();
const PREFIX_CACHE = new WeakMap();

function prefixTerms(taxonomy) {
  if (PREFIX_CACHE.has(taxonomy)) return PREFIX_CACHE.get(taxonomy);
  const prefixes = new Map();
  for (const {phrase,term} of buildSearchIndex(taxonomy)) {
    // Ordered prefixes of known words are deliberate input, not spelling errors.
    for (let n=3; n<phrase.length && n<=32; n++) {
      const prefix=phrase.slice(0,n);
      if (prefix.includes(" ")) break;
      if (!prefixes.has(prefix)) prefixes.set(prefix,new Map());
      prefixes.get(prefix).set(term.id,term);
    }
  }
  PREFIX_CACHE.set(taxonomy,prefixes);
  return prefixes;
}

export function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFC")
    .replace(/[–—−]/g, "-")
    .replace(/(\d)\s*-\s*(\d)/g, "$1-$2")
    .replace(/(18-35|18-55|55-200|70-300)\s*mm\b/g, "$1")
    .replace(/\b(hvordan|jeg|man|du|vi) får\b/g, "$1")
    .replace(NEGATED_GEAR, (_, gear) => {
      if (/^(?:stativ|tripod|treben)/.test(gear)) return "håndholdt";
      if (/^(?:nd|gråfilter|graafilter)/.test(gear)) return "uden nd";
      return "uden blitz";
    })
    .replace(/\b(?:min|din|vores) (?:far|mor|forælder)\b/g, "person")
    .replace(/\bbryllup i (?:en )?kirke(?:n)?\b/g, "kirke vielse")
    .replace(/\b(?:lysende|oplyste) bygninger\b/g, "oplyst bygning")
    .replace(/\b(?:koncert|scene) (?:med )?led\b/g, "koncert led på scenen")
    .replace(/\bmad i stearinlys\b/g, "mad ved stearinlys")
    .replace(/\bsnefnug i luften\b/g, "snefnug")
    .replace(/\b(?:i|pa|på) (?:en |et )?(?:mørk|mørkt|dunkel|dunkelt|dæmpet) (?:stue|rum|lokale)\b/g, "lavt lys indendørs")
    .replace(/\b(på|i) (?:et )?mørkt (rum|lokale)\b/g, "lavt lys indendørs")
    .replace(/\b(af|for) (?:min )?far\b/g, "$1 person")
    .replace(/\b(?:børneportræt(?:ter)?|boerneportraet(?:ter)?)\b/g,"barn portræt")
    .replace(/\bi (?:løb|loeb)\b/g,"løber")
    .replace(/\b(?:koncert|scene) +(?:langt væk|langt fra scenen) +mørkt\b/g, "koncert langt væk lavt lys")
    .replace(/\bmørkt +ved +scenen\b/g, "lavt lys på scenen")
    .replace(/\bakvariefisk\b/g, "fisk akvarium")
    .replace(/\bgennem akvarieglas\b/g, "gennem glas akvarium")
    .replace(/\b(?:fisk på tallerkenen|fisk på tallerken|fisk som ret|fisk til aftensmad)\b/g, "mad")
    .replace(/\bfor mærkt\b/g, "for mørkt")
    .trim()
    .replace(/[æøå]/g, (char) => DANISH_REPLACEMENTS.get(char) || char)
    .replace(/[^a-z0-9\s/-]/g, " ")
    .replace(/\s+/g, " ").trim();
}

export function tokenize(value) {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  const tokens = new Set(normalized.split(" ").filter(Boolean));
  tokens.add(normalized);
  return [...tokens];
}

export function buildSearchIndex(taxonomy) {
  if (SEARCH_INDEX_CACHE.has(taxonomy)) return SEARCH_INDEX_CACHE.get(taxonomy);
  const entries = [];
  for (const term of taxonomy.terms) {
    const phrases = new Set([term.label, ...(term.synonyms || [])].map(normalizeText));
    for (const phrase of phrases) {
      entries.push({
        phrase: normalizeText(phrase),
        term
      });
    }
  }
  SEARCH_INDEX_CACHE.set(taxonomy, entries);
  return entries;
}

export function classifyQuery(query, taxonomy, selectedIds = []) {
  const normalized = normalizeText(query);
  const tokens = tokenize(query);
  const index = buildSearchIndex(taxonomy);
  // Selected chips are identifiers. Never re-tokenize their display labels.
  const matches = new Map(mergeTagIds(taxonomy,[],selectedIds)
    .map(id => [id, {...findTermById(taxonomy,id),score:4}]));

  // Prefer known words over guesses. A typo cannot add a second, unrelated subject.
  const covered = new Set();
  const exact = [];
  const intentSignals = new Set([...matches.values()].map(t=>environmentScope(taxonomy,t)).filter(Boolean));
  for (const { phrase, term: indexedTerm } of index) {
    const term = indexedTerm.id==="inside" ? findTermById(taxonomy,"indoor") : indexedTerm;
    if (!phrase || !containsPhrase(normalized, phrase)) continue;
    const pos = (` ${normalized} `).lastIndexOf(` ${phrase} `);
    exact.push({ term, phrase, pos });
    for (const word of phrase.split(" ")) covered.add(word);
  }
  const typed = new Set();
  for (const { term, phrase, pos } of exact.sort((a,b) => a.pos-b.pos || a.phrase.length-b.phrase.length)) {
    if (term.id === "active-motion" && /\b(?:nordlys i|rolig|hurtig) bevaegelse\b/.test(normalized)) continue;
    if (term.id === "sheep" && /\b(faar jeg|faar vi|faar man)\b/.test(normalized)) continue;
    if (["flash","nd-filter","tripod"].includes(term.id) &&
        /(?:uden|ingen|ikke bruge|ikke|med ikke) $/.test(normalized.slice(0,pos))) continue;
    if (term.id === "sport" && ["loeb","løb"].includes(phrase) &&
        (matches.has("child") || matches.has("christmas") || exact.some(hit=>["child","christmas","home"].includes(hit.term.id)))) {
      const running = findTermById(taxonomy,"running");
      typed.add(running.id);
      matches.set(running.id, {...running,score:4});
      continue;
    }
    if (term.id === "low-light" && phrase === "moerkt" && normalized.slice(0,pos).endsWith("for ")) continue;
    if (term.id === "blurry" && /\bsloeret baggrund\b/.test(normalized) && phrase==="sloeret") continue;
    if (term.id === "near" && /ved vinduet|taet paa vinduet/.test(normalized) && phrase.startsWith("taet")) continue;
    typed.add(term.id);
    if (term.exclusiveGroup) {
      const preserved = selectedIds.some(id=>RESTRICTIONS.has(id) && termsConflict(taxonomy,id,term.id));
      if (preserved) continue;
      for (const [id, prior] of matches) if (prior.exclusiveGroup === term.exclusiveGroup) matches.delete(id);
    }
    const scope = environmentScope(taxonomy,term);
    if (scope) intentSignals.add(scope);
    matches.set(term.id, { ...term, score: 4 });
  }
  for (const word of tokens) {
    if (covered.has(word) || word.includes(" ") || word.length < 5 || word.length > 32 ||
        /\d/.test(word) || prefixTerms(taxonomy).has(word)) continue;
    const guesses = new Map();
    for (const { term, phrase } of index) {
      if (phrase.includes(" ") || phrase.length < 5 || phrase[0] !== word[0] || Math.abs(phrase.length-word.length)>1) continue;
      if (levenshtein(word,phrase) <= 1 || swapped(word,phrase)) guesses.set(term.id,term);
    }
    if (guesses.size !== 1) continue;
    const term = [...guesses.values()][0];
    if (!matches.has(term.id) && ![...matches.values()].some(t => term.exclusiveGroup && t.exclusiveGroup === term.exclusiveGroup))
      matches.set(term.id, { ...term, score: 2, corrected: word });
  }
  if (matches.has("trailing")) matches.delete("star-trails");
  const selected = new Set(selectedIds);
  if (matches.has("candle-light") && !selected.has("fire") &&
      !/\b(?:ild|flammer?|gloeder)\b/.test(normalized)) matches.delete("fire");
  if (matches.has("glass-through") && !selected.has("reflection") &&
      !/\b(?:refleksion(?:er)?|spejling|spejlbillede)\b/.test(normalized)) matches.delete("reflection");
  const contradictions = [
    ["no-flash", "flash", ...FLASH_TECHNIQUES],
    ["no-tripod", "tripod"],
    ["no-nd", "nd-filter"]
  ];
  const conflict = contradictions.find(([negative, ...positive]) =>
    (typed.has(negative) && positive.some(id=>typed.has(id))) ||
    (selected.has(negative) && positive.some(id=>typed.has(id) || selected.has(id))) ||
    (negative === "no-flash" && (selected.has(negative) || typed.has(negative)) &&
      [...FLASH_TECHNIQUES].some(id=>selected.has(id))));
  if (conflict) {
    const [negative,positive]=conflict;
    matches.delete(positive);
    matches.set(negative,{...findTermById(taxonomy,negative),score:4});
  }
  // A flash technique carries the same equipment constraint as an explicit flash tag.
  if (!conflict && [...FLASH_TECHNIQUES].some(id=>matches.has(id)) && !matches.has("flash")) {
    matches.set("flash", {...findTermById(taxonomy,"flash"),score:3,implied:true});
  }
  for (const match of [...matches.values()].map(term=>({...term}))) {
    for (const impliedId of match.implies || []) {
      const implied = findTermById(taxonomy, impliedId);
      if (!implied) continue;
      const current = matches.get(implied.id) || { ...implied, score: 0, implied: true };
      current.score += Math.max(1, match.score - 1);
      matches.set(implied.id, current);
    }
  }

  const facets = {};
  for (const match of matches.values()) {
    if (!facets[match.type]) facets[match.type] = [];
    facets[match.type].push(match.id);
  }

  return {
    query,
    normalized,
    tokens,
    matches: [...matches.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)),
    facets,
    pending: tokens.find(word=>!covered.has(word) && prefixTerms(taxonomy).has(word)) || null,
    conflictingPlace: intentSignals.size > 1,
    conflict: conflict?.[0]
  };
}

function swapped(a,b) {
  if (a.length !== b.length) return false;
  const i = [...a].findIndex((c,j) => c !== b[j]);
  return i >= 0 && a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2) === b.slice(i+2);
}

export function searchProfiles(query, profiles, taxonomy, presets = [], equipment, selectedIds = []) {
  const classification = classifyQuery(query, taxonomy, selectedIds);
  const results = [];
  const explicit = classification.matches.filter(m => !m.implied);
  const ids = new Set(explicit.map(m => m.id));
  if (classification.matches.some(term=>term.id==="flash")) ids.add("flash");
  const requestedLens = explicit.find(term=>term.lensId)?.lensId;
  const lens = equipment?.lenses.find(item=>item.id===requestedLens);
  const group = ids.has("group-portrait") || ids.has("group") || ids.has("multiple-rows");
  const solo = ids.has("single-portrait") || ids.has("headshot");
  if (classification.conflict) return {classification, results, blocker:classification.conflict + "-conflict"};
  if (classification.conflictingPlace || group && solo) return {classification,results,blocker:"tag-conflict"};
  if (requestedLens && equipment && !lens) return {classification,results,blocker:"lens"};
  if (ids.has("flash") && equipment && !equipment.flashes?.length) return {classification,results,blocker:"flash"};
  if (ids.has("flash") && explicit.every(t=>["equipment","problem","intent"].includes(t.type))) {
    return {classification,results,blocker:"flash-subject"};
  }
  const byTree = ids.has("christmas-tree");
  const peopleByTree = byTree && (group || ["child","person","family","portrait","dancing"].some(id=>ids.has(id)));
  const groupByTree = peopleByTree && (group || ids.has("family") && !["child","dancing","playing","running"].some(id=>ids.has(id)));
  const homeProblem = explicit.some(t=>t.type==="problem") && !explicit.some(t=>t.type==="subject") &&
    ["home","indoor","inside"].some(id=>ids.has(id));
  const mode = explicit.find(m => m.mode)?.mode;
  const hasSubject = explicit.some(m=>m.type==="subject");
  const issueOnly = explicit.some(m => m.type === "problem") && explicit.every(m => ["problem","intent"].includes(m.type));
  const wantsInterior = explicit.some(t=>environmentScope(taxonomy,t)==="inside");
  const genericInterior = wantsInterior && !explicit.some(t=>t.type==="place" && !["home","inside"].includes(t.id))
    && !ids.has("christmas") && !ids.has("christmas-tree");
  const noSpecificMotion = !explicit.some(t=>["movement","action"].includes(t.type));

  for (const profile of profiles) {
    if (["wildlife-land-far","wildlife-land-observe"].includes(profile.id) && ids.has("eating")) continue;
    if (profile.id==="watersport-splash-action" && !["swimming","splashing","water","running","active-motion","playing"].some(id=>ids.has(id))) continue;
    if (profile.id==="marine-animal-open-water" &&
        !(ids.has("animal") && ["water","swimming","sea"].some(id=>ids.has(id)))) continue;
    if (["dog","horse","deer","fox","sheep","goat","pig","rabbit","insect"].some(id=>ids.has(id)) &&
        profile.id==="marine-animal-open-water") continue;
    if ((ids.has("christmas") || byTree) && !profile.conditions.occasion?.includes("christmas")) continue;
    if (peopleByTree && profile.subjects.includes("christmas-tree")) continue;
    if ((ids.has("no-flash") || equipment && !equipment.flashes?.length) && profile.flashMode) continue;
    if (ids.has("no-nd") && profile.gearStrategy.support?.includes("nd-filter")) continue;
    if (ids.has("flash") && !profile.flashMode) continue;
    if (profile.flashMode && ids.has("outdoor") && !explicit.some(t=>["light","time","technique"].includes(t.type))) continue;
    if (wantsInterior && !matchesInterior(profile,taxonomy)) continue;
    if (lens && !focalOverlap(lens, profile.baseSettings.focalLength)) continue;
    if (ids.has("bulb") && profile.baseSettings.mode !== "Bulb") continue;
    if (profile.warning && !profile.subjects.some(id => ids.has(id))) continue;
    if (issueOnly && !ids.has("trailing")) continue;
    if (lens && explicit.every(t=>t.lensId || ["problem","intent"].includes(t.type))) continue;
    if (!profileAcceptsRequiredTerms(profile, classification)) continue;
    if (!profileRequiredTagsMatch(profile, classification)) continue;
    const groupPhoto = profile.conditions.style?.includes("group-portrait");
    if (group && !groupPhoto) continue;
    const familyGroup = (group || groupByTree) && groupPhoto && explicit.filter(m=>m.type==="subject").every(m=>["child","person","group","family","christmas-tree"].includes(m.id));
    if (groupByTree && !groupPhoto) continue;
    const atTree = peopleByTree && profile.subjects.includes("person");
    if (!familyGroup && !profileAcceptsSubjects(profile, classification, taxonomy, atTree)) continue;
    if (ids.has("street-photo") && !profile.conditions.style?.includes("street-photo")) continue;
    if (ids.has("group-portrait") && ids.has("christmas") && !groupPhoto) continue;
    if ((ids.has("home") || ids.has("child")) && profile.conditions.place?.includes("nightclub") && !profile.conditions.place.includes("home")) continue;
    if (!profileAcceptsMotion(profile, classification, taxonomy)) continue;
    if (!profileAcceptsPlace(profile, classification, taxonomy)) continue;
    if (!profileAcceptsDistance(profile, classification)) continue;
    if (!profileAcceptsExclusiveFacet(profile, classification, taxonomy, "light")) continue;
    if (!profileAcceptsExclusiveFacet(profile, classification, taxonomy, "time")) continue;
    if (!profileAcceptsExclusiveFacet(profile, classification, taxonomy, "weather")) continue;
    if (!profileAcceptsExclusiveFacet(profile, classification, taxonomy, "technique")) continue;
    const reasons = explicit.filter(m => profile.subjects.includes(m.id) || profile.conditions[m.type]?.includes(m.id)
      || m.type==="subject" && profile.subjects.some(id=>ancestorsOf(taxonomy,m.id).includes(id)) &&
        profileAcceptsSubjects(profile,classification,taxonomy,atTree)
      || familyGroup && ["family","group","person","child"].includes(m.id)
      || m.id==="outdoor" && profile.conditions.place?.some(id=>placeScope(taxonomy,id)==="outdoor")
      || m.id==="tripod" && supportsTripod(profile)
      || m.id==="multiple-rows" && groupPhoto && !profile.conditions.style.includes("one-row")
      || m.id==="posing" && profile.conditions.movement?.includes("still") && profile.conditions.style?.includes("portrait")
      || m.id==="dark-coat" && profile.subjects.includes("dog")
      || ["wide","telephoto","normal","fast"].includes(m.id) && profile.gearStrategy.preferredLensRoles?.includes(m.id)
      || m.id==="bright-sun" && profile.techniqueCard==="water-no-nd"
      || m.id==="performing" && profile.subjects.includes("performer") && profile.conditions.place?.includes("stage")
      || m.id==="daylight" && profile.conditions.light?.some(id=>["overcast","shade","bright-sun","window-light"].includes(id))
      || m.id==="low-light" && profile.conditions.light?.some(id=>["dim-interior","night","stage-light"].includes(id))
      || m.id==="indoor" && profile.conditions.light?.includes("window-light")
      || m.type==="subject" && profile.subjects.some(id=>ancestorsOf(taxonomy,id).includes(m.id))
      || m.type==="place" && profile.conditions.place?.some(id=>ancestorsOf(taxonomy,id).includes(m.id))
      || ["indoor","inside"].includes(m.id) && matchesInterior(profile,taxonomy)
      || m.id==="no-nd" && !profile.gearStrategy.support?.includes("nd-filter")
      || m.id==="no-tripod" && (!requiresFixedSupport(profile) || profile.id==="moon-telephoto")
      || m.id==="christmas-tree" && atTree || m.mode === profile.baseSettings.mode || (lens && m.lensId === lens.id) || m.id === "no-flash" || DERIVED_TECHNIQUE_SIGNALS[m.id]?.(profile)
      || DERIVED_EQUIPMENT_SIGNALS[m.id]?.(profile));
    let score = scoreProfile(profile, classification);
    if (genericInterior && noSpecificMotion) {
      // Without a named venue, prefer ordinary rooms over a church, club or stage.
      const places=profile.conditions.place || [];
      if (places.length && !places.some(id=>["home","inside"].includes(id))) score-=3;
      if (ids.has("child") && profile.id==="child-portrait-still") score+=5;
      if (ids.has("person") && !group && groupPhoto) score-=5;
      if (ids.has("dog") && profile.id==="dog-portrait-calm") score+=5;
    }
    if (mode === profile.baseSettings.mode) score += 4;
    if (lens) score += 2;
    if (ids.has("no-tripod") && requiresFixedSupport(profile)) {
      // Keep a conditional explanation for a relevant subject even when no viable guide exists.
      score -= 4;
    }
    if (ids.has("tripod") && requiresFixedSupport(profile)) score += 4;
    if (ids.has("moon") && ids.has("no-tripod") && !ids.has("landscape") && profile.id==="moon-telephoto") score += 20;
    if (ids.has("architecture") && ids.has("city") && ids.has("tripod") &&
        (ids.has("night-time") || ids.has("night")) && profile.id==="architecture-large-city-night") score += 24;
    const specialized = profile.requiredTags?.filter(id=>["aeb","bright-window","splash","flatlay",
      "theatre","product","wireless-flash","second-curtain","ski","cycling","rainbow","transport-view"].includes(id));
    if (specialized?.length) score += specialized.length * 8;
    if (profile.photoEvidence) {
      // Specific recipes earn their place only after their required facets passed.
      // A broad subject alone should keep the established guide near the top.
      score += Math.min(12, (profile.requiredTags?.length || 0) * 4);
      if (ids.has("no-tripod") && requiresFixedSupport(profile)) score -= 8;
    }
    if (ids.has("splash") && !ids.has("flash") && profile.id==="splash-in-sun") score += 6;
    if (ids.has("bird") && ids.has("flight") && profile.id==="bird-flight-daylight") {
      if (!ids.has("far")) score+=4;
      else if (ids.has("daylight") && !ids.has("field") && !ids.has("water")) score+=12;
    }
    if (profile.id==="wildlife-land-observe" && explicit.some(term=>term.type==="subject" && ["horse","deer","fox","sheep","goat","pig","rabbit","animal"].includes(term.id)) && !ids.has("eating") && !ids.has("running") && !ids.has("far") && !ids.has("land-ground")) score+=7;
    if (["guitarist","dj"].some(id=>ids.has(id)) && profile.id==="performer-on-stage") score+=22;
    if (ids.has("person") && ids.has("beach") && ids.has("backlight") && noSpecificMotion &&
        profile.id==="beach-portrait-daylight") score+=24;
    if (ids.has("beach") && ids.has("windy") && !hasSubject && profile.id==="coast-wind-handheld") score+=23;
    if (ids.has("forest") && ids.has("waterfall") && ids.has("nd-filter") && profile.id==="waterfall-long-exposure-nd") score += 6;
    if (ids.has("dark-coat") && ids.has("dog") && wantsInterior && noSpecificMotion && profile.id==="dog-portrait-calm") score+=5;
    if (ids.has("flash") && profile.flashMode === "bounce") score += 5;
    if (ids.has("child") && ids.has("window-light") && !ids.has("backlight") && noSpecificMotion && profile.id==="child-window-daylight") score += 24;
    if (ids.has("daylight") && ids.has("no-tripod") && /long-exposure/.test(profile.id)) score -= 15;
    if (!hasSubject && profile.subjects.includes("animal")) score -= 4;
    if (ids.has("person") && ids.has("string-lights") && !ids.has("christmas-tree") &&
        profile.id==="portrait-string-lights-bokeh") score += 12;
    if ((group || groupByTree) && groupPhoto) score += 16;
    if (ids.has("portrait") && !group && !groupByTree && groupPhoto) score -= 5;
    if (homeProblem && profile.subjects[0] === "family") score += 10;
    if (ids.has("landscape") && ids.has("twilight") && profile.subjects[0]==="sunset") score+=10;
    if (ids.has("child") && ids.has("portrait") && profile.conditions.style?.includes("portrait")) score+=6;
    if (ids.has("christmas") && profile.conditions.occasion?.includes("christmas")) score += 10;
    if (ids.has("bright-sun") && ids.has("portrait") && profile.id==="portrait-harsh-midday-sun") score+=12;
    if (ids.has("family") && profile.subjects.includes("family")) score += 5;
    if (profile.subjects[0] === "family" && (ids.has("family") || ids.has("christmas"))) score += 8;
    if (ids.has("light-trails") && profile.subjects[0] === "light-trails") score += 2;
    if (ids.has("window-light") && profile.conditions.place?.includes("home")) score += 1;
    if (ids.has("sunset") && profile.subjects[0] === "sunset") score += 8;
    if (ids.has("concert") && (ids.has("far") || lens?.roles.includes("telephoto")) && profile.conditions.equipment?.includes("telephoto")) score += 8;
    if (ids.has("trailing") && profile.subjects.includes("stars") && !profile.subjects.includes("star-trails")) score += 12;
    if (ids.has("child") && profile.subjects.includes("child")) score += 6;
    if (wantsInterior && ids.has("person") && ["walking","active-motion","running"].some(id=>ids.has(id)) &&
        profile.id==="people-moving-in-room") score+=5;
    if (ids.has("concert") && ids.has("telephoto") && profile.conditions.equipment?.includes("telephoto")) score += 5;
    if (ids.has("christmas-tree") && profile.subjects.includes("christmas-tree")) score += 10;
    if (ids.has("indoor") && profile.conditions.place?.includes("inside")) score += 1;
    if (ids.has("street-photo") && profile.conditions.style?.includes("street-photo")) score += 10;
    if (score > 0) {
      const missing = explicit.filter(m => !reasons.includes(m) && !["intent","problem"].includes(m.type)
        && !["no-flash","flash"].includes(m.id));
      results.push({
        type: "official",
        score: score + (profile.priority || 0) / 100 - missing.length * 2 -
          (ids.has("tripod") && !supportsTripod(profile) ? 25 : 0),
        item: profile,
        matched: reasons.map(m => m.label),
        missing: missing.map(m => m.label),
        missingTags: missing.map(m=>m.id),
        presetInfluence: findPresetInfluence(profile, classification, presets, taxonomy)
      });
    }
  }

  for (const preset of presets) {
    if (ids.has("no-flash") && (preset.tags?.includes("flash") || /430ex|e-ttl|blitz til/i.test(preset.settings?.flash || ""))) continue;
    if (ids.has("no-tripod") && (preset.tags?.includes("tripod") || preset.settings?.tripod)) continue;
    if (ids.has("no-nd") && preset.tags?.includes("nd-filter")) continue;
    if (lens && preset.settings?.focalLength && !focalOverlap(lens,preset.settings.focalLength)) continue;
    const score = scorePreset(preset, classification);
    if (score > 0) {
      results.push({
        type: "preset",
        score: score + 0.5,
        item: preset
      });
    }
  }

  return {
    classification,
    results: results.sort((a, b) =>
      Number(Boolean(a.missingTags?.length)) - Number(Boolean(b.missingTags?.length)) || b.score - a.score)
  };
}

function profileAcceptsRequiredTerms(profile, classification) {
  const required = classification.matches.filter((match) => !match.implied && match.requiresProfileMatch);
  return required.every((term) => {
    if (term.type === "subject") return (profile.subjects || []).includes(term.id);
    return (profile.conditions?.[term.type] || []).includes(term.id);
  });
}

function profileRequiredTagsMatch(profile, classification) {
  const required = profile.requiredTags || [];
  if (!required.length) return true;
  const explicit = new Set(classification.matches.filter((match) => !match.implied).map((match) => match.id));
  return required.every(id=>explicit.has(id) ||
    id==="inside" && explicit.has("indoor") || id==="indoor" && explicit.has("inside") ||
    id==="group" && ["group-portrait","multiple-rows"].some(tag=>explicit.has(tag)) ||
    id==="church" && profile.id==="church-interior" && explicit.has("architecture") &&
      ["indoor","inside"].some(tag=>explicit.has(tag)) ||
    id==="dim-interior" && profile.id==="museum-interior-dim" && explicit.has("no-tripod") &&
      !explicit.has("bright-interior") ||
    id==="large-building" && profile.id==="architecture-large-city-night" && explicit.has("tripod") &&
      explicit.has("city") && (explicit.has("night") || explicit.has("night-time")) ||
    id==="telephoto" && ["far","short-tele","long-tele"].some(tag=>explicit.has(tag)));
}

function requiresFixedSupport(profile) {
  return profile.gearStrategy.support?.includes("tripod") || profile.exposurePlan ||
    /selvudløser/i.test(profile.baseSettings.drive);
}

function profileAcceptsDistance(profile, classification) {
  const requested = classification.matches.filter((match) => match.type === "distance" && !match.implied);
  if (!requested.length) return true;
  const supported = profile.conditions?.distance || [];
  if (!supported.length) return true;
  return requested.some((distance) => supported.includes(distance.id));
}

function profileAcceptsExclusiveFacet(profile, classification, taxonomy, type) {
  const requested = classification.matches.filter((match) => match.type === type && match.exclusiveGroup && !match.implied);
  if (!requested.length) return true;
  const profileIds = profile.conditions?.[type] || [];
  const profileTerms = profileIds.map((id) => findTermById(taxonomy, id)).filter(Boolean);
  return requested.every((term) => {
    const alternatives = profileTerms.filter((profileTerm) => profileTerm.exclusiveGroup === term.exclusiveGroup);
    if (term.id === "indoor") return true;
    if (term.id === "bright-sun" && profileIds.includes("daylight")) return true;
    if (profile.techniqueCard==="water-no-nd" && ["daylight","bright-sun"].includes(term.id)) return true;
    if (term.id === "low-light" && profileIds.some(id=>["stage-light","dim-interior","night"].includes(id))) return true;
    if (term.id === "daylight" && profileIds.some(id=>["overcast","shade","bright-sun","window-light"].includes(id))) return true;
    if (["stage-light","colored-stage-light","led-stage"].includes(term.id) &&
        profileIds.some(id=>["stage-light","led-stage"].includes(id)) && !term.requiresProfileMatch) return true;
    if (alternatives.length === 0) return !term.requiresProfileMatch;
    return profileIds.includes(term.id);
  });
}

function matchesInterior(profile,taxonomy) {
  return (profile.conditions.light || []).includes("indoor") ||
    (profile.conditions.place || []).some(id=>placeScope(taxonomy,id)==="inside");
}

function profileAcceptsPlace(profile, classification, taxonomy) {
  const requestedPlaces = classification.matches.filter((match) => match.type === "place" && !match.implied);
  const requestedScopes = new Set(requestedPlaces.map((place) => placeScope(taxonomy, place.id)).filter(Boolean));
  if (!requestedScopes.size) return true;
  const profileScopes = new Set((profile.conditions?.place || []).map((id) => placeScope(taxonomy, id)).filter(Boolean));
  if (!profileScopes.size) return true;
  return [...requestedScopes].some((scope) => profileScopes.has(scope));
}

function environmentScope(taxonomy,term) {
  if (term.id==="indoor") return "inside";
  return term.type==="place" ? placeScope(taxonomy,term.id) : null;
}

function placeScope(taxonomy, id) {
  if (id === "outdoor" || ancestorsOf(taxonomy, id).includes("outdoor")) return "outdoor";
  if (id === "inside" || ancestorsOf(taxonomy, id).includes("inside")) return "inside";
  return null;
}

function profileAcceptsMotion(profile, classification, taxonomy) {
  const actions = classification.matches.filter((match) => match.type === "action" && !match.implied);
  const movements = classification.matches.filter((match) => match.type === "movement" && !match.implied);
  if (!actions.length && !movements.length) return true;

  const profileActions = profile.conditions?.action || [];
  if (actions.length && profileActions.some((id) => actions.some((action) => action.id === id))) return true;

  const requestedMotions = new Set([...actions, ...movements].map((match) => match.effects?.motion).filter(Boolean));
  const profileMotions = new Set((profile.conditions?.movement || [])
    .map((id) => findTermById(taxonomy, id)?.effects?.motion)
    .filter(Boolean));
  if (!requestedMotions.size || !profileMotions.size) return profileActions.length === 0;
  return [...requestedMotions].some((motion) => profileMotions.has(motion));
}

function profileAcceptsSubjects(profile, classification, taxonomy, atTree) {
  const subjects = classification.matches.filter(match => match.type === "subject" && !match.implied &&
    !(atTree && match.id==="christmas-tree"));
  if (!subjects.length) return true;
  // A specific subject takes precedence over its accompanying broad category.
  const specific = subjects.filter(t => !subjects.some(other => ancestorsOf(taxonomy,other.id).includes(t.id)));
  return specific.every((subject) => {
    const profileSubjects = profile.subjects || [];
    if (profileSubjects.includes(subject.id)) return true;
    const subjectAncestors = ancestorsOf(taxonomy, subject.id);
    if (subjectAncestors.length) {
      const allowed = new Set([subject.id, ...subjectAncestors]);
      return profileSubjects.length > 0 && profileSubjects.every((id) => allowed.has(id));
    }
    return profileSubjects.some((id) => ancestorsOf(taxonomy, id).includes(subject.id));
  });
}

function ancestorsOf(taxonomy, id) {
  const ancestors = [];
  let current = findTermById(taxonomy, id);
  while (current?.parent) {
    ancestors.push(current.parent);
    current = findTermById(taxonomy, current.parent);
  }
  return ancestors;
}

export function findTermById(taxonomy, id) {
  if (!TERM_INDEX.has(taxonomy)) TERM_INDEX.set(taxonomy,new Map(taxonomy.terms.map(t=>[t.id,t])));
  return TERM_INDEX.get(taxonomy).get(id);
}

export function findExactTerm(taxonomy, value) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  return taxonomy.terms.find((term) => {
    const phrases = [term.id, term.label, ...(term.synonyms || [])];
    return phrases.some((phrase) => normalizeText(phrase) === normalized);
  }) || null;
}

export function termsToQuery(taxonomy, termIds, extraText = "") {
  const labels = termIds.map((id) => findTermById(taxonomy, id)?.label).filter(Boolean);
  return [...labels, extraText].join(" ").trim();
}

export function suggestNextTags(query, profiles, taxonomy, selectedIds = [], limit = 10, equipment) {
  const selected = new Set(selectedIds);
  if (!query?.trim() && !selectedIds.length) return taxonomy.starterTags.slice(0,limit).map(id => findTermById(taxonomy,id));
  const search = searchProfiles(query, profiles, taxonomy, [], equipment, selectedIds);
  if (search.classification.conflict || search.classification.conflictingPlace) return [];
  const established = search.classification.matches.filter(t=>!t.implied);
  const contextIds = new Set(established.map(t=>t.id));
  if (equipment && selectedIds.some(id=>!contextIds.has(id) &&
      established.some(term=>termsConflict(taxonomy,id,term.id)))) return [];
  const inside = established.some(t=>environmentScope(taxonomy,t)==="inside");
  const outside = established.some(t=>environmentScope(taxonomy,t)==="outdoor");
  const candidates = new Map();
  if (equipment && established.length && established.every(term=>
    ["equipment","problem","intent"].includes(term.type))) {
    const lens = established.find(term=>term.lensId);
    const subjects = lens && ["short-tele","long-tele"].includes(lens.id)
      ? ["bird","animal","dog","sport","moon","architecture"]
      : contextIds.has("flash") ? ["child","group","portrait","product"]
      : ["child","family","food","portrait","concert","landscape"];
    subjects.forEach((id,index)=>addCandidate(candidates,taxonomy,selected,id,120-index*5));
  }
  // Keep an indoor choice easy to discover after selecting a child or other person.
  if (!inside && !outside && established.some(t=>["child","person","baby","family"].includes(t.id))) {
    addCandidate(candidates,taxonomy,selected,"indoor",150);
  }
  if (inside && contextIds.has("child")) {
    for (const [index,id] of ["playing","portrait","running","low-light","window-light","no-flash","flash"].entries())
      addCandidate(candidates,taxonomy,selected,id,125-index*8);
  }

  for (const term of findPrefixTerms(query, taxonomy)) {
    addCandidate(candidates, taxonomy, selected, term.id, 130);
  }

  for (const match of search.classification.matches) {
    if (!match.implied) addCandidate(candidates, taxonomy, selected, match.id, 120 + match.score);
  }

  if (equipment && contextIds.size && !search.results.some(result=>!result.missingTags?.length)) {
    for (const completion of guideCompletions([...contextIds],profiles,taxonomy,equipment,limit)) {
      addCandidate(candidates,taxonomy,selected,completion.id,160);
    }
  }
  for (const id of contextIds) {
    const selectedTerm = findTermById(taxonomy, id);
    if (!selectedTerm) continue;

    for (const relatedId of selectedTerm.related || []) {
      addCandidate(candidates, taxonomy, selected, relatedId, 80);
    }

    for (const child of taxonomy.terms.filter((term) => term.parent === id)) {
      addCandidate(candidates, taxonomy, selected, child.id, 70);
    }

    if (selectedTerm.parent) addCandidate(candidates, taxonomy, selected, selectedTerm.parent, 20);
  }

  for (const result of search.results.slice(0, 5)) {
    const profile = result.item;
    const ids = [
      ...(profile.subjects || []),
      ...(profile.conditions?.movement || []),
      ...(profile.conditions?.light || []),
      ...(profile.conditions?.distance || []),
      ...(profile.conditions?.action || []),
      ...(profile.conditions?.place || []),
      ...(profile.conditions?.direction || []),
      ...(profile.conditions?.time || []),
      ...(profile.conditions?.weather || []),
      ...(profile.conditions?.style || []),
      ...(profile.conditions?.technique || []),
      ...(profile.conditions?.equipment || []),
      ...(profile.gearStrategy?.support || []),
      ...(profile.gearStrategy?.preferredLensRoles || [])
    ];
    for (const id of ids) {
      addCandidate(candidates, taxonomy, selected, id, result.score);
    }
  }

  const hasContext = selectedIds.length > 0 || Boolean(query?.trim());
  if (!hasContext && candidates.size < limit) {
    for (const [index, id] of (taxonomy.starterTags || []).entries()) {
      addCandidate(candidates, taxonomy, selected, id, 100 - index);
    }
  }

  if (selected.has("christmas")) {
    const eligible = new Set(profiles.filter(p=>p.conditions.occasion?.includes("christmas"))
      .flatMap(p=>[...p.subjects,...Object.values(p.conditions).flat()]));
    for (const id of candidates.keys()) {
      if (!eligible.has(id) && !["av-mode","no-flash"].includes(id)) candidates.delete(id);
    }
    for (const [i,id] of findTermById(taxonomy,"christmas").related.entries()) {
      if (selected.has("playing") && ["group-portrait","christmas-tree","eating"].includes(id)) {
        candidates.delete(id);
        continue;
      }
      addCandidate(candidates,taxonomy,selected,id,200-i*10);
    }
  }
  if (equipment && established.some(t=>["subject","place","style","occasion"].includes(t.type))) {
    addCandidate(candidates,taxonomy,selected,"no-flash",52);
    for (const term of taxonomy.terms.filter(t=>t.lensId)) addCandidate(candidates,taxonomy,selected,term.id,15);
  }
  if (equipment && established.length) {
    // A specialised guide may require one more decision and therefore not yet
    // be among the current results. Check that path before hiding the choice.
    for (const profile of profiles) {
      if ((profile.requiredTags?.length || 0)<2 || !profile.requiredTags.some(id=>contextIds.has(id))) continue;
      const missing=profile.requiredTags.filter(id=>!contextIds.has(id));
      if (missing.length===1) addCandidate(candidates,taxonomy,selected,missing[0],110);
    }
  }
  const ranked = [...candidates.values()]
    .filter(({term})=>!equipment || term.id!=="inside" && !contextIds.has(term.id) && suggestInContext(term,taxonomy,contextIds,inside,outside))
    .filter(({term})=>!selected.has("christmas") || !selected.has("playing") || !["sleeping","posing","relaxing","still","group","group-portrait","christmas-tree","eating"].includes(term.id))
    .sort((a, b) => b.score - a.score || a.term.label.localeCompare(b.term.label, "da"))
    .map((item) => item.term);
  if (!equipment || !established.length) return ranked.slice(0,limit);
  const valid = [];
  for (const term of ranked) {
    const existing = [...contextIds];
    if (existing.some(id=>termsConflict(taxonomy,id,term.id))) continue;
    const next=[...existing,term.id];
    if (isUsableTagPath(next,profiles,taxonomy,equipment)) valid.push(term);
    else if (!search.results.some(result=>!result.missingTags?.length)) {
      const completion=guideCompletions(next,profiles,taxonomy,equipment,1)[0];
      if (completion) valid.push({...term,completion:completion.label});
    }
    if (valid.length===limit) break;
  }
  return valid;
}

export function guideCompletions(ids,profiles,taxonomy,equipment,limit=4) {
  if (!equipment || !ids.length) return [];
  const current=new Set(ids);
  const result=new Map();
  for (const profile of profiles) {
    const required=profile.requiredTags || [];
    if (!required.some(id=>current.has(id)) &&
        !ids.some(id=>findTermById(taxonomy,id)?.requiresProfileMatch &&
          (profile.subjects.includes(id) || Object.values(profile.conditions).some(tags=>tags.includes(id))))) continue;
    const missing=required.filter(id=>!current.has(id));
    if (missing.length!==1 || result.has(missing[0])) continue;
    const id=missing[0];
    const term=findTermById(taxonomy,id);
    if (!term || term.suggest===false || ids.some(existing=>termsConflict(taxonomy,existing,id))) continue;
    if (isUsableTagPath([...ids,id],profiles,taxonomy,equipment)) result.set(id,term);
    if (result.size===limit) break;
  }
  return [...result.values()];
}

export function isUsableTagPath(ids,profiles,taxonomy,equipment) {
  const {classification,results}=searchProfiles("",profiles,taxonomy,[],equipment,ids);
  const actual=results[0];
  if (!actual || actual.missingTags?.length) return false;
  const rec=buildRecommendation(actual.item,equipment,{classification});
  if (rec.assessment?.blocked || rec.profile.warning) return false;
  const present=new Set(classification.matches.filter(term=>!term.implied).map(term=>term.id));
  const actionable = id => {
    if (id==="no-tripod") return !rec.settings.tripod;
    if (id==="tripod") return supportsTripod(actual.item) && rec.settings.tripod;
    const term=findTermById(taxonomy,id);
    if (term?.mode) return term.mode===rec.settings.mode;
    if (term?.lensId) return term.lensId===rec.lens.id;
    return true;
  };
  return ids.every(id=>present.has(id) && actionable(id));
}

export function suggestTagSwitches(query, selected, profiles,taxonomy,equipment,limit=3) {
  // Switches only replace a visible chip and are labelled as such in the UI.
  const existing=classifyQuery(query,taxonomy,selected).matches.filter(t=>!t.implied).map(t=>t.id);
  if (selected.some(id=>!existing.includes(id))) return [];
  const options=[];
  for (const from of selected) {
    const source=findTermById(taxonomy,from);
    if (!source?.exclusiveGroup || source.suggest===false) continue;
    if (!existing.includes(from)) continue;
    for (const to of taxonomy.terms.filter(t=>t.id!==from && t.suggest!==false && t.exclusiveGroup===source.exclusiveGroup)) {
      const next=mergeTagIds(taxonomy,existing,[to.id]);
      if (next.length!==existing.length || !isUsableTagPath(next,profiles,taxonomy,equipment)) continue;
      options.push({from:source,to});
      if (options.length===limit) return options;
    }
  }
  return options;
}

function suggestInContext(term,taxonomy,context,inside,outside) {
  const scope=environmentScope(taxonomy,term);
  if ((inside && scope==="outdoor") || (outside && scope==="inside")) return false;
  if (inside && ["inside","indoor"].includes(term.id) && (context.has("indoor") || context.has("inside"))) return false;
  if (term.id==="flash" && context.has("no-flash") || term.id==="nd-filter" && context.has("no-nd") ||
      term.id==="tripod" && context.has("no-tripod")) return false;
  if (term.type!=="subject") return true;
  if (term.id==="architecture" && context.has("small-building")) return true;
  // Once a subject is known, suggest subtypes rather than replacing it with unrelated subjects.
  const subjects=[...context].filter(id=>findTermById(taxonomy,id)?.type==="subject");
  return !subjects.length || subjects.some(id=>ancestorsOf(taxonomy,term.id).includes(id));
}

function findPrefixTerms(query, taxonomy) {
  const words = normalizeText(query).split(" ").filter(Boolean);
  const prefix = words.at(-1) || "";
  if (prefix.length < 3 || findExactTerm(taxonomy, prefix)) return [];
  return [...(prefixTerms(taxonomy).get(prefix)?.values() || [])];
}

function addCandidate(candidates, taxonomy, selected, id, score) {
  if (selected.has(id)) return;
  const term = findTermById(taxonomy, id);
  if (!term) return;
  if (term.suggest === false) return;
  if ([...selected].some((selectedId) => termsConflict(taxonomy, selectedId, id))) return;
  const current = candidates.get(id) || { term, score: 0 };
  current.score += score + typeBoost(term.type) + (term.suggestionBoost || 0);
  candidates.set(id, current);
}

// Some technique/equipment tags (AI Servo, manual focus, burst, Bulb, tripod, remote
// release, microphone) aren't hand-tagged on every profile — they're
// derived here from the settings a profile already recommends, so selecting one of
// these tags actually boosts the profiles that use it instead of doing nothing.
const DERIVED_TECHNIQUE_SIGNALS = {
  "ai-servo": (profile) => /ai servo/i.test(String(profile.baseSettings?.focus || "")),
  "manual-focus": (profile) => /manuel|\bmf\b/i.test(String(profile.baseSettings?.focus || "")),
  burst: (profile) => /continuous|serie/i.test(String(profile.baseSettings?.drive || "")),
  bulb: (profile) => profile.baseSettings?.mode === "Bulb"
    || (profile.cameraActions || []).includes("setBulbMode")
    || /bulb/i.test(`${profile.exposurePlan?.alternative || ""} ${profile.exposurePlan?.control || ""}`),
  microphone: (profile) => (profile.subjects || []).includes("singer") || (profile.conditions?.action || []).includes("singing")
};
const DERIVED_EQUIPMENT_SIGNALS = {
  "remote-release": (profile) => (profile.cameraActions || []).includes("useCanonCameraConnect")
};

function scoreProfile(profile, classification) {
  let score = 0;
  const [title] = normalizedLabels(profile);
  for (const match of classification.matches) {
    if (profile.subjects?.includes(match.id)) score += match.score + 4;
    if (match.parent && profile.subjects?.includes(match.parent)) score += match.score + 3;
    if (profile.conditions?.movement?.includes(match.id)) score += match.score + 3;
    if (profile.conditions?.light?.includes(match.id)) score += match.score + 3;
    if (profile.conditions?.distance?.includes(match.id)) score += match.score + 2;
    if (profile.conditions?.action?.includes(match.id)) score += match.score + 3;
    if (profile.conditions?.place?.includes(match.id)) score += match.score + 2;
    if (profile.conditions?.direction?.includes(match.id)) score += match.score + 3;
    if (profile.conditions?.time?.includes(match.id)) score += match.score + 2;
    if (profile.conditions?.weather?.includes(match.id)) score += match.score + 2;
    if (profile.conditions?.style?.includes(match.id)) score += match.score + 3;
    if (profile.conditions?.technique?.includes(match.id)) score += match.score + 2;
    if (profile.conditions?.equipment?.includes(match.id)) score += match.score + 2;
    if (DERIVED_TECHNIQUE_SIGNALS[match.id]?.(profile)) score += match.score + 2;
    if (DERIVED_EQUIPMENT_SIGNALS[match.id]?.(profile)) score += match.score + 2;
    if (profile.gearStrategy?.preferredLensRoles?.includes(match.id)) score += match.score + 1;
    const [label,id] = normalizedLabels(match);
    if (containsPhrase(title,id)) score += 2;
    if (containsPhrase(title,label)) score += 2;
  }
  return score;
}

function scorePreset(preset, classification) {
  let score = 0;
  const haystack = normalizeText([preset.name, ...(preset.tags || []), preset.notes || ""].join(" "));
  for (const match of classification.matches) {
    if (containsPhrase(haystack,normalizeText(match.id)) || containsPhrase(haystack,normalizeText(match.label))) {
      score += match.score + 3;
    }
  }
  for (const token of classification.tokens) {
    if (token.length > 2 && containsPhrase(haystack, token)) score += 1;
  }
  return score;
}

function typeBoost(type) {
  return {
    subject: 4,
    movement: 3,
    light: 3,
    distance: 2,
    action: 4,
    place: 3,
    direction: 3,
    time: 3,
    weather: 3,
    style: 4,
    technique: 2,
    equipment: 1
  }[type] || 0;
}

function findPresetInfluence(profile, classification, presets, taxonomy) {
  const currentIds = new Set(classification.matches.filter((match) => !match.implied).map((match) => match.id));
  return presets
    .map((preset) => {
      const knownTags = (preset.tags || []).filter((id) => findTermById(taxonomy, id));
      const overlap = knownTags.filter((id) => currentIds.has(id)).length;
      const sameProfile = preset.baseProfileId === profile.id;
      return { preset, strength: (sameProfile ? 100 : 0) + overlap * 10, overlap, sameProfile };
    })
    .filter((candidate) => candidate.sameProfile || (!candidate.preset.baseProfileId && candidate.overlap >= 2))
    .sort((a, b) => b.strength - a.strength)[0] || null;
}

export function mergeTagIds(taxonomy, currentIds, incomingIds) {
  const next = [...currentIds];
  for (const id of incomingIds) {
    const term = findTermById(taxonomy, id);
    if (!term) continue;
    for (let index = next.length - 1; index >= 0; index -= 1) {
      if (termsConflict(taxonomy, next[index], id) || indoorAliases(next[index],id)) next.splice(index, 1);
    }
    if (!next.includes(id)) next.push(id);
  }
  return next;
}

export function consumeKnownTerms(value, taxonomy, { includeLastTerm = false } = {}) {
  const hasTrailingSeparator = /[\s,;]$/.test(value);
  const words = normalizeText(value).split(" ").filter(Boolean);
  const consumableCount = includeLastTerm || hasTrailingSeparator ? words.length : Math.max(0, words.length - 1);
  const phraseIndex = buildPhraseIndex(taxonomy);
  const termIds = [];
  const remainder = [];

  for (let index = 0; index < words.length;) {
    let found = null;
    const maxLength = Math.min(4, consumableCount - index);
    for (let size = maxLength; size >= 1; size -= 1) {
      const phrase = words.slice(index, index + size).join(" ");
      if (phraseIndex.has(phrase)) {
        found = { term: phraseIndex.get(phrase), size };
        break;
      }
    }
    if (found) {
      termIds.push(found.term.id);
      index += found.size;
    } else {
      remainder.push(words[index]);
      index += 1;
    }
  }

  const cleanedRemainder = termIds.length > 0
    ? remainder.filter((word) => !CONNECTOR_WORDS.has(word))
    : remainder;
  return { termIds: [...new Set(termIds)], remainder: cleanedRemainder.join(" ") };
}

function buildPhraseIndex(taxonomy) {
  if (PHRASE_INDEX_CACHE.has(taxonomy)) return PHRASE_INDEX_CACHE.get(taxonomy);
  const index = new Map();
  for (const term of taxonomy.terms) {
    for (const phrase of [term.id, term.label, ...(term.synonyms || [])]) {
      index.set(normalizeText(phrase), term);
    }
  }
  PHRASE_INDEX_CACHE.set(taxonomy, index);
  return index;
}

function indoorAliases(a,b) {
  return a!==b && ["indoor","inside"].includes(a) && ["indoor","inside"].includes(b);
}

export function termsConflict(taxonomy, firstId, secondId) {
  const first = findTermById(taxonomy, firstId);
  const second = findTermById(taxonomy, secondId);
  if (firstId==="no-flash" && FLASH_TECHNIQUES.has(secondId) || secondId==="no-flash" && FLASH_TECHNIQUES.has(firstId)) return true;
  return Boolean(first?.exclusiveGroup && first.exclusiveGroup === second?.exclusiveGroup && first.id !== second.id);
}

function containsPhrase(text, phrase) {
  if (!text || !phrase) return false;
  return (` ${text} `).includes(` ${phrase} `);
}

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
    }
  }
  return matrix[a.length][b.length];
}
