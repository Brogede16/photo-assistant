import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyQuery, searchProfiles } from "../src/lib/search.js";
import { buildRecommendation, explainProblem } from "../src/lib/recommendations.js";
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const {profiles} = read("../src/data/situations/core-profiles.json");
const taxonomy = read("../src/data/search/taxonomy.json");
const gear = read("../src/data/equipment/index.json");
const cases = read("./faglige-forventninger.json");
const exact = (rec, tags) => rec.profile.subjects.some(x => tags.includes(x));
const supports = (rec, type, ...tags) => rec.profile.conditions[type]?.some(x => tags.includes(x));
function duration(value) {
  const [a,b] = String(value).replace(/s$/,"").split("/").map(Number);
  return b ? a/b : a;
}
const opening = r => Number(r.settings.aperture.slice(2));
const speed = r => duration(r.settings.target || r.settings.shutter);
const manual = r => r.settings.mode === "M";
const zoom = (r, fragment) => r.lens.id.includes(fragment);
const advice = r => explainProblem("too-dark",r).advice.join(" ");
const allNotes = r => [r.scenarioDecisions,r.quickGuide,r.notes,advice(r)].flat().join(" ");
const group = r => supports(r,"style","group-portrait");
const predicates = {
  child:r=>exact(r,["child","baby"]), people:r=>exact(r,["child","person","family","group"]),
  group,
  portrait:r=>supports(r,"style","portrait","single-portrait"),
  indoor:r=>supports(r,"light","indoor") || supports(r,"place","inside","home"),
  concert:r=>exact(r,["concert"]), bird:r=>exact(r,["bird"]), dog:r=>exact(r,["dog"]),
  landscape:r=>exact(r,["landscape","nature"]), food:r=>exact(r,["food"]),
  street:r=>supports(r,"style","street-photo"), aurora:r=>exact(r,["aurora"]), stars:r=>exact(r,["stars"]),
  moon:r=>exact(r,["moon"]), trails:r=>exact(r,["star-trails"]), sport:r=>exact(r,["sport"]),
  waterfall:r=>exact(r,["waterfall"]), notTrails:r=>!exact(r,["star-trails"]),
  servo:r=>/AI Servo/.test(r.settings.focus), mf:r=>/^Manuel|^MF/i.test(r.settings.focus),
  still:r=>/^One Shot/.test(r.settings.focus)&&!r.flash,
  ambient:r=>!r.flash, flash:r=>!!r.flash, sync:r=>speed(r)>=1/250,
  fixedISO:r=>Number(r.settings.iso)>0, wide:r=>opening(r)<=2.8,
  depth4:r=>opening(r)>=4, depth56:r=>opening(r)>=5.6, depth35:r=>opening(r)>=3.5,
  steady100:r=>speed(r)<=1/100, fast200:r=>speed(r)<=1/200, fast250:r=>speed(r)<=1/250,
  fast500:r=>speed(r)<=1/500, fast1000:r=>speed(r)<=1/1000, seconds3:r=>speed(r)<=3,
  tripod:r=>/stativ/i.test(r.settings.stabilization) || /stativ/i.test(allNotes(r)),
  kit:r=>zoom(r,"18-55"), sigma:r=>zoom(r,"sigma"), longTele:r=>zoom(r,"70-300"), shortTele:r=>zoom(r,"55-200"),
  noIS:r=>!r.lens.stabilization&&!r.actions.some(a=>a.id==="setIS"),
  wideEnd:r=>r.settings.focalLength==="18mm"&&opening(r)===3.5,
  darkFlash:r=>/430EX II/.test(advice(r)), darkM:r=>/Q →/.test(advice(r)), darkAv:r=>/baghjul/.test(advice(r)),
  darkISO:r=>/6400/.test(advice(r)), teleLight:r=>/belyste|scenelys/.test(allNotes(r))&&/lysere|mere lys|ISO-loft/i.test(allNotes(r)),
  av:r=>r.settings.mode==="Av", autoTime:r=>!r.actions.some(a=>a.id==="setShutter"),
  minimum:r=>r.settings.minimum>=125,
  manual, bulb:r=>r.settings.mode==="Bulb", interval:r=>r.exposurePlan?.intervalSeconds>speed(r),
  sunGuard:r=>/højlys|1\/8000|skygge/.test(allNotes(r)), sunSafe:r=>/front|foran objektivet/.test(r.profile.warning||""),
  unsupportedExposure:r=>Boolean(r.assessment?.blocked && /ND/.test(r.assessment.title)), noMoonClose:r=>!r||!r.profile.id.includes("telephoto")
};
const results = [];
for (const [query, expected] of cases) {
  const search=searchProfiles(query,profiles,taxonomy,[],gear);
  const entry=search.results[0];
  const rec=entry && buildRecommendation(entry.item,gear,{classification:search.classification});
  const failed=expected.filter(test=>test==="reject"?!!rec:
    test==="noMoonClose"? !predicates[test](rec):!rec||!predicates[test](rec));
  results.push({query, expected, failed, actual:rec?.profile.id||"", settings:rec?.settings||null});
}
const lookup = id => profiles.find(p=>p.id===id);
const child = lookup("children-playing-indoor");
const preset = {name:"Hurtigt udenfor",settings:{mode:"M",shutter:"1/8000",aperture:"f/16",iso:"100"}};
const reused = buildRecommendation(child,gear,{presetInfluence:{preset}});
const motion = buildRecommendation(lookup("outdoor-sport-daylight"),gear,{
  classification:classifyQuery("Sport",taxonomy,["active-motion"])
});
function isoNeeded(f,time,ev) {
  return 100*f*f/(time*2**ev);
}
const light=[3,4,5,6,7].map(ev=>({
  ev,
  liningUp:Math.round(isoNeeded(4,1/125,ev)),
  running:Math.round(isoNeeded(1.8,1/500,ev)),
  runningKit:Math.round(isoNeeded(3.5,1/500,ev)),
  tele:Math.round(isoNeeded(5.6,1/250,ev))
}));
assert.equal(light[1].liningUp,12500);
assert.equal(light[1].running,10125);
const issues = [
  reused.settings.shutter==="1/8000"&&"Preset tillod 1/8000 f/16 ISO 100 i mørk stue",
  speed(motion)>1/1000&&"Aktiv sænkede sport fra 1/1000",
].filter(Boolean);
if(process.argv.includes("--json")) console.log(JSON.stringify({results,issues,light},null,2));
else {
  for(const item of results.filter(r=>r.failed.length)) console.log(item.query,"→",item.actual||"ingen",item.failed.join(", "));
  for(const issue of issues) console.log(issue);
  const failures=results.filter(r=>r.failed.length).length;
  console.log(`${results.length-failures}/${results.length} feltcases opfyldt.`);
  assert.equal(failures+issues.length,0);
}
