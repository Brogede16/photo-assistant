import assert from "node:assert/strict";
import { writeFileSync,readFileSync } from "node:fs";
import { classifyQuery, searchProfiles, suggestNextTags } from "../src/lib/search.js";
import { buildRecommendation, explainProblem, isoAtEV } from "../src/lib/recommendations.js";
import { APERTURES, ISO, speedIndex, shutterLabel } from "../src/lib/eos80d.js";
import { focalOverlap, safeAperture } from "../src/lib/focal.js";
import { buildStarter } from "../src/lib/starter-presets.js";

const read = file => JSON.parse(readFileSync(new URL(file,import.meta.url)));
const {profiles}=read("../src/data/situations/core-profiles.json");
const taxonomy=read("../src/data/search/taxonomy.json");
const gear=read("../src/data/equipment/index.json");
const catalog=read("../src/data/situations/starter-presets.json");
const cases=read("./cases-0332.json");
const failures=[];
function check(query, expectation, tags=[]) {
  const {results,classification}=searchProfiles(query,profiles,taxonomy,[],gear,tags);
  const actual=results[0]?.item;
  if (!expectation.length) {
    assert(!actual,`${query}: forventede ingen sikker guide, fik ${actual?.id}`);
    return;
  }
  assert(expectation.includes(actual?.id),`${query}: ${actual?.id || "ingen guide"}`);
  return buildRecommendation(actual,gear,{classification});
}
for (const [query, ids, expected] of cases) try {
  const a=check(query,ids);
  if (!a) continue;
  const {settings:s,lens,flash}=a;
  for (const [key,value] of Object.entries(expected)) {
    if (key==="lens") assert(lens.id.includes(value),lens.id);
    else if (key==="noFlash") assert.equal(Boolean(flash),!value);
    else if (key==="flash") assert.equal(Boolean(flash),value);
    else if (key==="time") assert.equal(s.shutter,value);
    else if (key==="focal") assert.equal(s.focalLength,value);
    else assert.equal(s[key],value);
  }
} catch(e) { failures.push([query,e.message]); }
for (const rest of ["ind","inde","inden","indenf","indenfo","indenfor","indend","indendø","indendørs"]) {
  const selected=["child","indoor"];
  const rec=check(rest,["child-portrait-still","children-playing-indoor"],selected);
  assert(!classifyQuery(rest,taxonomy,selected).matches.some(t=>t.id==="fire"),rest);
  const suggestions=suggestNextTags(rest,profiles,taxonomy,selected,9,gear);
  assert(suggestions.some(t=>["playing","portrait","low-light"].includes(t.id)),rest);
  assert(!suggestions.some(t=>["inside","indoor","beach","forest","fire"].includes(t.id)),rest);
  assert(!rec.flash,rest);
}
for (const negative of ["uden blitz","uden flash","uden at bruge blitz","ingen Speedlite","ikke anvende min 430EX II",
                         "uden nogen blitz","uden blitz med flammer","uden, blitz"]) {
  const c=classifyQuery(negative,taxonomy,["flash"]);
  assert(c.matches.some(t=>t.id==="no-flash")&&!c.matches.some(t=>t.id==="flash"),negative);
}
assert.equal(Math.round(isoAtEV(1.8,1/500,4)),10125);
assert.equal(Math.round(isoAtEV(3.5,1/500,4)),38281);
assert.equal(isoAtEV(4,1/125,4),12500);
assert.equal(Math.round(isoAtEV(5.6,1/250,5)),24500);

const table=[["Preset","Guide","Objektiv","Brændvidde","Program","Tid","Blænde","ISO","Fokus","Blitz","Situation","Kontrol"]];
for(const starter of catalog.presets) {
  assert(catalog.groups.some(x=>x.id===starter.group),starter.id);
  assert(starter.tags.every(id=>taxonomy.terms.some(t=>t.id===id)),starter.id);
  const {recommendation:r}=buildStarter(starter,profiles,taxonomy,gear);
  const {settings:s,lens:l}=r;
  assert(focalOverlap(l,s.focalLength)===s.focalLength,starter.id);
  if (s.aperture!=="Auto") {
    const f=Number(s.aperture.slice(2));
    assert(APERTURES.includes(f)&&f>=safeAperture(l,s.focalLength),starter.id);
  }
  if (["M","Tv"].includes(s.mode)) assert(speedIndex(s.shutter)>=0,starter.id);
  assert(s.iso==="Auto"||ISO.includes(Number(s.iso)),starter.id);
  if (r.flash) assert((speedIndex(s.shutter)>=speedIndex("1/250") || (s.flashSync==="hss" && r.profile.flashSync==="hss" && speedIndex(s.shutter)>=0))&&s.iso!=="Auto",starter.id);
  if (starter.tags.includes("no-flash")) assert(!r.flash,starter.id);
  if (s.mode==="Av") assert(!r.actions.some(x=>x.id==="setShutter"),starter.id);
  for(const symptom of ["too-dark","noise","blurry","missed-focus"])
    assert(explainProblem(symptom,r).advice.length>1,starter.id+" "+symptom);
  table.push([starter.title,r.profile.title,l.brand+" "+l.model,s.focalLength,s.mode,shutterLabel(s),s.aperture,s.iso,s.focus,s.flash,starter.when,starter.tip]);
}
assert.equal(new Set(catalog.presets.map(p=>p.id)).size,catalog.presets.length);
assert.equal(new Set(catalog.presets.map(p=>JSON.stringify([p.profileId,p.tags]))).size,catalog.presets.length);
const target=process.argv[2];
if(target) writeFileSync(target,"\ufeff"+table.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(";")).join("\r\n")+"\r\n");
for(const entry of failures) console.log(entry.join(" → "));
console.log(`${cases.length-failures.length}/${cases.length} nye feltcases, ${catalog.presets.length} validerede startpresets.`);
assert.equal(failures.length,0);
