
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {buildRecommendation,isoAtEV} from "../src/lib/recommendations.js";
import {classifyQuery,searchProfiles,suggestNextTags} from "../src/lib/search.js";
import {buildStarter,suggestStarters} from "../src/lib/starter-presets.js";
import {shutterSeconds,speedIndex} from "../src/lib/eos80d.js";
import {focalOverlap,safeAperture} from "../src/lib/focal.js";

const read = file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const {profiles}=read("../src/data/situations/core-profiles.json");
const taxonomy=read("../src/data/search/taxonomy.json");
const equipment=read("../src/data/equipment/index.json");
const catalog=read("../src/data/situations/starter-presets.json");
const cases=read("./cases-0333.json");
const failures=[];
const observations=[];
for (const test of cases) {
  const gear={...equipment,lenses:test.available ? equipment.lenses.filter(l=>test.available.includes(l.id)) : equipment.lenses,
    flashes:test.flashAvailable===false ? [] : equipment.flashes};
  const found=searchProfiles(test.q,profiles,taxonomy,[],gear,test.tags || []);
  const item=found.results[0]?.item;
  let rec, fail;
  try {
    assert(item ? test.guides.includes(item.id) : test.guides.length===0,"Guide");
    if (item) {
      rec=buildRecommendation(item,gear,{classification:found.classification});
      const s=rec.settings;
      if (test.mode) assert.equal(s.mode,test.mode,"Program");
      if (test.time) assert.equal(s.shutter,test.time,"Lukkertid");
      if ("flash" in test) assert.equal(Boolean(rec.flash),test.flash,"Blitz");
      if ("blocked" in test) assert.equal(Boolean(rec.assessment?.blocked),test.blocked,"Anvendelighed");
      if (test.lens) assert.equal(rec.lens.id,test.lens,"Objektiv");
      if (test.iso) assert.equal(s.iso,test.iso,"ISO");
      if (test.minimumF) assert(Number(s.aperture.slice(2))>=test.minimumF,"Blænde");
      if (test.check) assert(new RegExp(test.check,"i").test([
        rec.technique,s.stabilization,rec.lightExample,rec.assessment?.title,rec.assessment?.steps,
        rec.quickGuide,rec.scenarioDecisions,rec.actions.flatMap(item=>item.steps)
      ].flat().join(" ")),"Sammenhængende faglig forklaring");
    }
  } catch(e) {
    fail=e.message;
    failures.push([test.q,fail,item?.id,found.classification.matches.map(t=>t.id).join(" "),found.results.slice(0,3).map(r=>r.item.id).join(" ")]);
  }
  observations.push({query:test.q,expected:test.guides,actual:item?.id || null,classification:found.classification.matches.map(t=>t.id),
    settings:rec?.settings,assessment:rec?.assessment,failed:fail || null});
}

assert(catalog.groups.length>=15 && catalog.groups.length<=20);
assert(catalog.presets.length>=70);
assert(catalog.groups.every(g=>g.advice && catalog.presets.some(p=>p.group===g.id)));
assert.equal(new Set(catalog.presets.map(p=>p.id)).size,catalog.presets.length);
assert.equal(new Set(catalog.presets.map(p=>p.title)).size,catalog.presets.length);
assert.equal(new Set(catalog.presets.map(p=>JSON.stringify([p.profileId,p.tags,p.settings]))).size,catalog.presets.length);
const inventory=catalog.presets.map(p=>{
  const {recommendation:rec}=buildStarter(p,profiles,taxonomy,equipment);
  const {settings:s,lens}=rec;
  assert.equal(focalOverlap(lens,s.focalLength),s.focalLength,p.id);
  if (s.aperture!=="Auto") assert(Number(s.aperture.slice(2))>=safeAperture(lens,s.focalLength),p.id+" f-tal");
  if (rec.flash) {
    assert((shutterSeconds(s.shutter)>=1/250 || (s.flashSync==="hss" && rec.profile.flashSync==="hss" && shutterSeconds(s.shutter)<1/250)),p.id+" synk");
    assert(s.iso!=="Auto",p.id+" ISO med blitz");
  }
  if (s.mode==="Av" && s.iso!=="Auto") assert(!s.minimum && !rec.actions.some(a=>a.id==="setMinimum"),p.id);
  if (["M","Tv"].includes(s.mode)) assert(speedIndex(s.shutter)>=0,p.id);
  if (s.flicker) assert(!rec.flash,p.id);
  if (s.tripod && lens.stabilization) assert(s.stabilization.startsWith("IS fra"),p.id);
  return { id:p.id, group:p.group, title:p.title, profile:p.profileId, tags:p.tags,
    when:p.when, tip:p.tip, lens:lens.id, settings:s, assessment:rec.assessment,
    technique:rec.technique, cameraActions:rec.actions };
});

for (const decoy of ["ind","inde","inden","indenf","indendø"]) {
  const ids=["child","indoor"];
  const found=searchProfiles(decoy,profiles,taxonomy,[],equipment,ids);
  assert(found.results.some(r=>r.item.id==="children-playing-indoor"),decoy);
  assert(!found.classification.matches.some(t=>t.id==="fire"),decoy);
  assert(!suggestNextTags(decoy,profiles,taxonomy,ids,9,equipment).some(t=>["fire","inside","beach"].includes(t.id)),decoy);
}
for (const query of ["uden blitz","uden at anvende min Speedlite","uden, blitz","ingen flash","ikke bruge 430EX II"]) {
  const active=classifyQuery(query,taxonomy,["flash","indoor","child","playing"]);
  assert(!active.matches.some(t=>t.id==="flash"),query);
  assert(active.matches.some(t=>t.id==="no-flash"),query);
}
for (const [query,positive,negative] of [["uden stativ","tripod","no-tripod"],["uden ND-filter","nd-filter","no-nd"]]) {
  const active=classifyQuery(query,taxonomy,[positive]);
  assert(!active.matches.some(t=>t.id===positive),query);
  assert(active.matches.some(t=>t.id===negative),query);
}
for (const [aperture,time,ev,iso] of [[1.8,1/500,4,10125],[1.8,1/500,3,20250],[5.6,1/125,4,24500],[5.6,1/250,5,24500],[5.6,1/3200,15,306]]) {
  assert.equal(Math.round(isoAtEV(aperture,time,ev)),iso);
}
const child=searchProfiles("Juleaften børn leger uden blitz",profiles,taxonomy,[],equipment);
const childRecipes=suggestStarters(catalog,child.results,child.classification);
assert(childRecipes.length && childRecipes.every(p=>!p.tags.includes("flash")));
const output={build:"0.33.3",guideCount:profiles.length,setupCount:catalog.groups.length,
  presetCount:inventory.length,cases:observations,failures};
const report=process.argv[2];
if (report) writeFileSync(report,JSON.stringify(output,null,2)+"\n");
const presetFile=process.argv[3];
if (presetFile) writeFileSync(presetFile,JSON.stringify({groups:catalog.groups,presets:inventory},null,2)+"\n");
for (const row of failures) console.log(row.join(" · "));
console.log(`${cases.length-failures.length}/${cases.length} nye scenarier · ${inventory.length} presets · ${catalog.groups.length} grundopsætninger`);
assert.equal(failures.length,0);
