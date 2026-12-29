
import assert from "node:assert/strict";
import { readFileSync,writeFileSync } from "node:fs";
import { searchProfiles,classifyQuery } from "../src/lib/search.js";
import { buildRecommendation,isoAtEV } from "../src/lib/recommendations.js";
import { buildStarter,suggestStarters } from "../src/lib/starter-presets.js";
import { safeAperture,focalOverlap } from "../src/lib/focal.js";
import { speedIndex,shutterSeconds } from "../src/lib/eos80d.js";

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),"utf8"));
const {profiles}=read("../src/data/situations/core-profiles.json");
const taxonomy=read("../src/data/search/taxonomy.json");
const kit=read("../src/data/equipment/index.json");
const catalog=read("../src/data/situations/starter-presets.json");
const training=read("./scenes-0340.json");
const holdout=process.argv.includes("--holdout") ? read("./holdout-0340.json") : [];
const observed=[];
function run(row,scope) {
  const gear = row.excludeLens || row.noEquipmentFlash ? {
    ...kit,
    lenses:kit.lenses.filter(lens=>lens.id!==row.excludeLens),
    flashes:row.noEquipmentFlash?[]:kit.flashes
  } : kit;
  const search=searchProfiles(row.q||"",profiles,taxonomy,[],gear,row.tags||[]);
  const actual=search.results.find(entry=>entry.type==="official")?.item;
  const ids=search.classification.matches.filter(t=>!t.implied).map(t=>t.id);
  const rec=actual && buildRecommendation(actual,gear,{classification:search.classification});
  const options=suggestStarters(catalog,search.results,search.classification).map(p=>p.id);
  let failed=null;
  try {
    if (row.guide===null) assert(!actual,"Guide forventet tom");
    else if (row.guideAny && !row.allowNoMatch) assert(row.guideAny.includes(actual?.id),"Guidevalg");
    else if (row.guide && !row.allowNoMatch) assert.equal(actual?.id,row.guide,"Guidevalg");
    if (row.subjectsAny) assert(actual && row.subjectsAny.some(x=>actual.subjects.includes(x)),"Motiv");
    if (row.noFlash===true || ids.includes("no-flash")) assert(!rec?.flash,"Forbudt blitz");
    if (row.aperture) assert.equal(rec?.settings.aperture,row.aperture,"Blænde");
    if (row.minAperture) assert(Number(rec?.settings.aperture.slice(2))>=row.minAperture,"Fokusdybde");
    if (row.lens) assert.equal(rec?.lens.id,row.lens,"Objektiv");
    if (row.mode) assert.equal(rec?.settings.mode,row.mode,"Program");
    if (row.iso) assert.equal(rec?.settings.iso,row.iso,"ISO");
    if (row.time) assert.equal(rec?.settings.shutter,row.time,"Lukkertid");
    if ("blocked" in row) assert.equal(Boolean(rec?.assessment?.blocked),row.blocked,"Anvendelighed");
    if (row.text) assert(new RegExp(row.text,"i").test([rec?.quickGuide,rec?.technique,rec?.settings.stabilization,
      rec?.scenarioDecisions,rec?.assessment?.steps,rec?.notes].flat().join(" ")),"Sammenhæng i forklaringen");
    if (row.notPreset) assert(!options.includes(row.notPreset),"Uvedkommende preset");
    if (row.source && scope==="holdout" && !row.promotedAfterInitialHoldout) assert(!Object.values(catalog.sources||{}).some(x=>x.url===row.source),"Kilde genbrugt ved udvikling");
  } catch(e) { failed=e.message; }
  observed.push({scope,query:row.q,tags:row.tags||[],recognised:ids,expected:row.guideAny||row.guide,
    actual:actual?.id || null,settings:rec?.settings,source:row.source,failure:failed});
}
training.forEach(row=>run(row,"matched"));
holdout.forEach(row=>run(row,"holdout"));
for(const [values,expected] of [[[1.8,1/500,3],20250],[[5.6,1/125,4],24500],[[5.6,1/250,5],24500],[[8,1/1600,10],10000]]) {
  assert.equal(Math.round(isoAtEV(...values)),expected);
}
for(const q of ["inden","indenf","indenfo","indend"]) {
  assert(!classifyQuery(q,taxonomy,["child","indoor"]).matches.some(t=>t.id==="fire"));
}
assert.equal(new Set(taxonomy.terms.map(t=>t.id)).size,taxonomy.terms.length);
assert.equal(new Set(catalog.presets.map(p=>p.id)).size,catalog.presets.length);
assert.equal(new Set(catalog.presets.map(p=>p.title)).size,catalog.presets.length);
const inventory=catalog.presets.map(p=>{
  const r=buildStarter(p,profiles,taxonomy,kit).recommendation;
  const s=r.settings;
  assert.equal(focalOverlap(r.lens,s.focalLength),s.focalLength,p.id);
  if(s.aperture!=="Auto") assert(Number(s.aperture.slice(2))>=safeAperture(r.lens,s.focalLength),p.id);
  if(["M","Tv"].includes(s.mode)) assert(speedIndex(s.shutter)>=0,p.id);
  if(r.flash) assert((shutterSeconds(s.shutter)>=1/250 || (s.flashSync==="hss" && r.profile.flashSync==="hss" && shutterSeconds(s.shutter)<1/250)) && s.iso!=="Auto",p.id);
  if(s.mode==="Av" && s.iso!=="Auto") assert(!s.minimum,p.id);
  for(const ref of p.photoEvidence||[]) assert(catalog.sources?.[ref],p.id+" "+ref);
  return {...p,lens:r.lens.id,settings:s,assessment:r.assessment,steps:r.actions,technique:r.technique};
});
const failed=observed.filter(row=>row.failure);
for(const row of failed) console.log(JSON.stringify(row));
const result={training:training.length,holdout:holdout.length,failed:failed.length,observed};
const output=process.argv.find(arg=>arg.endsWith("-result.json"));
if(output) writeFileSync(output,JSON.stringify(result,null,2)+"\n");
const presetOutput=process.argv.find(arg=>arg.endsWith("-inventory.json"));
if(presetOutput) writeFileSync(presetOutput,JSON.stringify({groups:catalog.groups,sources:catalog.sources,presets:inventory},null,2)+"\n");
console.log(`${training.length} nye scenarier og ${holdout.length} holdout, ${failed.length} fejl, ${inventory.length} presets`);
if (failed.length) process.exitCode=1;
