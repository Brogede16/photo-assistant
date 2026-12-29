import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyQuery, searchProfiles, mergeTagIds } from "../src/lib/search.js";
import { buildRecommendation, explainProblem } from "../src/lib/recommendations.js";
import { ISO, APERTURES, speedIndex, displayTime, shutterLabel } from "../src/lib/eos80d.js";
import { focalOverlap, safeAperture } from "../src/lib/focal.js";
import { starTimes } from "../src/lib/astro.js";
import { readExifFromFile } from "../src/lib/exif.js";

const read = f=>JSON.parse(fs.readFileSync(new URL("../src/data/"+f+".json",import.meta.url)));
const profiles=read("situations/core-profiles").profiles;
const equipment=read("equipment/index"), taxonomy=read("search/taxonomy");
const terms=new Map(taxonomy.terms.map(t=>[t.id,t]));
const find = query=>searchProfiles(query,profiles,taxonomy,[],equipment);
const first = query=>{
  const {results,classification}=find(query);
  assert(results.length,query);
  return buildRecommendation(results[0].item,equipment,{classification});
};
const queries={
  "Juleaften":"family-table",
  "Hvordan får jeg bedre billeder af min familie juleaften i stuen?":"family-table",
  "Jeg får mørke og grynede familiebilleder indendørs juleaften":"family-table",
  "juleaften uden flash børn leger":"children-playing-indoor",
  "jul børn der løber i svagt lys":"children-playing-indoor",
  "juleaften børn der åbner gaver med 430EX II":"children-bounce",
  "juleaften gruppeportræt med blitz":"portrait-group-indoor-bounce-flash",
  "Juleaften gruppebillede uden blitz":"portrait-group-indoor",
  "juleaften juletræ":"tree-lights",
  "juleaften børn portræt":"child-portrait-still",
  "gadefoto nat":"street-at-night",
  "mad ved vinduet":"food-window-close-up",
  "portræt ved vindue":"portrait-headshot-window",
  "gruppeportræt ved juletræet":"portrait-group-indoor",
  "hele familien samlet juleaften":"portrait-group-indoor",
  "børn danser om juletræet":"children-playing-indoor",
  "Familie ved juletræet med blitz":"portrait-group-indoor-bounce-flash",
  "mad hælder":"food-pour",
  "koncert 70–300 mm":"concert-stage-telephoto",
  "koncert langt væk":"concert-stage-telephoto",
  "koncert indendørs sigma":"concert-indoor-stage",
  "fugl mørkt langt væk":"bird-perched",
  "fugl flyver langt væk 55-200":"bird-in-air-far",
  "Norllys":"aurora-weak",
  "kraftigt nordlys":"aurora-fast",
  "nordlys i bevægelse":"aurora-fast",
  "nordlys hurtig bevægelse":"aurora-fast",
  "juleaften for mærkt":"family-table",
  "stjerner som streger":"stars-wide-field",
  "landskab i skumring":"sunset-landscape",
  "måne med landskab":"moon-with-landscape",
  "bulb":"bulb-night"
};
for (const [q,id] of Object.entries(queries)) {
  assert.equal(first(q).profile.id,id,q);
  const tags=find(q).classification.matches.filter(m=>!m.implied).map(m=>m.id);
  assert.equal(searchProfiles("",profiles,taxonomy,[],equipment,tags).results[0]?.item.id,id,q+" after Enter");
}
assert.equal(first("jul børn der løber").settings.shutter,"1/500");
assert.equal(first("jul børn leger").settings.shutter,"1/250");
assert.equal(first("børn leger indendørs 18-55").lens.stabilization,true);
assert.equal(first("børn leger indendørs 18-55").settings.aperture,"f/3.5");
assert.equal(first("børn leger indendørs 18-55").settings.focalLength,"18mm");
assert.equal(first("fugl flyver langt væk 55-200").settings.focalLength,"200mm");
assert.equal(first("juleaften med blitz").settings.iso,"800");
assert.equal(first("juleaften børn leger blitz").settings.shutter,"1/200");
assert.equal(first("juleaften i Av").settings.mode,"Av");
assert.equal(first("jul børn leger Tv").settings.mode,"Tv");
assert.equal(first("jul børn leger Tv").settings.aperture,"Auto");
assert.deepEqual(classifyQuery("rolig bevægelse",taxonomy).facets.movement,["gentle-motion"]);
assert.match(shutterLabel(first("juleaften i Av").settings),/^Auto/);
assert.match(explainProblem("too-dark",first("juleaften i Av")).advice[0],/baghjul/);
assert.match(explainProblem("too-dark",first("juleaften")).advice[0],/Q/);
assert.match(explainProblem("too-dark",first("juleaften børn med blitz")).advice[0],/430EX/);
assert.match(explainProblem("too-dark",first("nordlys")).advice[0],/6400/);
assert.equal(find("juleaften børn leger 70-300").results.length,0);
assert(!find("uden flash").classification.matches.some(t=>t.id==="flash"));
assert(!find("jeg får mørke billeder").classification.matches.some(t=>t.id==="sheep"));
assert.deepEqual(mergeTagIds(taxonomy,["flash","sigma"],["no-flash","kit"]),["no-flash","kit"]);
assert.deepEqual(["1/125","1/4s","1/2s","8s"].map(displayTime),["125","4",'0"5','8"']);
assert.deepEqual(starTimes(18,1.6),{maxSeconds:13,cautiousSeconds:8});
assert.deepEqual(starTimes(35,1.6),{maxSeconds:6,cautiousSeconds:4});
assert(classifyQuery("for mærkt",taxonomy).facets.problem.includes("too-dark"));
assert.equal(new Set(profiles.map(p=>p.id)).size,profiles.length);

let count=0;
const audit=[["Familie","ID","Guide","Objektiv","mm","Program","Tid eller mål","Blænde","ISO","Fokus","AF-område","Drive","Måling","Hvidbalance","IS","Blitz","For mørkt · første råd","Kombinationer"]];
function validate(rec) {
  count++;
  const {settings:s,profile:p,lens,actions}=rec;
  const message=p.id+" "+JSON.stringify(s);
  assert.equal(focalOverlap(lens,s.focalLength),s.focalLength,message);
  assert(s.iso==="Auto"||ISO.includes(Number(s.iso)),message);
  if (["Tv","P"].includes(s.mode)) assert.equal(s.aperture,"Auto",message);
  else {
    const n=Number(s.aperture.slice(2));
    assert(APERTURES.includes(n)&&n>=safeAperture(lens,s.focalLength),message);
  }
  if (["M","Tv"].includes(s.mode)) assert(speedIndex(s.shutter)>=0,message);
  if (s.mode==="Av") assert(!actions.some(a=>a.id==="setShutter"),message);
  if (s.mode==="P") assert.equal(s.shutter,"Auto",message);
  if (s.mode==="Bulb") assert.equal(actions[0].id,"setBulbMode");
  if (rec.flash) {
    assert(s.mode==="M" && s.iso!=="Auto" && (speedIndex(s.shutter)>=speedIndex("1/250") || (s.flashSync==="hss" && rec.profile.flashSync==="hss" && speedIndex(s.shutter)>=0)),message);
    assert(actions.some(a=>a.id==="setFlash"));
  }
  if (!lens.stabilization) assert(!actions.some(a=>a.id==="setIS"),message);
  if (p.exposurePlan?.intervalSeconds) {
    const plan=p.exposurePlan;
    assert(plan.intervalSeconds>Number(s.shutter.slice(0,-1)),message);
    assert(plan.control.includes("00") && !actions.some(a=>a.id==="useCanonCameraConnect"));
  }
  assert(actions.every(a=>a.steps?.length>0),message);
  assert(!/undefined|NaN/.test(JSON.stringify([rec.controls,actions,s])),message);
  for(const key of ["area","metering","drive","focus","raw","whiteBalance","stabilization","flash"]) assert(s[key],message);
  for(const id of ["too-dark","too-bright","blurry","noise","wrong-colors","missed-focus","flicker"]) {
    const text=explainProblem(id,rec).advice.join(" ");
    assert(text.length>20 && !/undefined|NaN/.test(text),message);
  }
}
for(const p of profiles) {
  for(const [type,ids] of Object.entries(p.conditions)) for(const id of ids) assert.equal(terms.get(id).type,type,p.id);
  const start=count;
  const rec=buildRecommendation(p,equipment);
  validate(rec);
  const supported=[...new Set([...p.subjects,...Object.values(p.conditions).flat(),...p.requiredTags||[]])];
  // Every individual and pair of declared tags, plus explicit overlapping kit options.
  for(let i=0;i<supported.length;i++) for(let j=i;j<supported.length;j++) {
    const matches=mergeTagIds(taxonomy,[],[supported[i],supported[j]]).map(id=>terms.get(id));
    validate(buildRecommendation(p,equipment,{classification:{matches}}));
  }
  for(const t of taxonomy.terms.filter(t=>t.lensId)) {
    const lens=equipment.lenses.find(l=>l.id===t.lensId);
    if (!focalOverlap(lens,p.baseSettings.focalLength)) continue;
    const adapted=buildRecommendation(p,equipment,{classification:{matches:[t]}});
    assert.equal(adapted.lens.id,lens.id,p.id);
    validate(adapted);
  }
  validate(buildRecommendation(p,equipment,{presetInfluence:{preset:{name:"ældre",settings:{focalLength:"999mm",iso:"123456",shutter:"99s",aperture:"f/0.8"}}}}));
  const s=rec.settings;
  audit.push([p.family,p.id,p.title,rec.lens.model,s.focalLength,s.mode,shutterLabel(s),s.aperture,s.iso,s.focus,s.area,s.drive,s.metering,s.whiteBalance,s.stabilization,s.flash,explainProblem("too-dark",rec).advice[0],count-start]);
}
if(process.argv.includes("--audit")) console.log("\ufeff"+audit.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(";")).join("\r\n"));
else console.log(`80D: ${profiles.length} profiler, ${count} kontrolforløb, ${Object.keys(queries).length} søgninger før og efter tagvalg.`);
if (!process.argv.includes("--audit")) {
  let total=0, matched=0, conflicts=0;
  const all=[...terms.keys()];
  for(const [i,a] of all.entries()) {
    assert.deepEqual(classifyQuery("",taxonomy,[a]).matches.filter(t=>!t.implied).map(t=>t.id),[a]);
    for(const b of all.slice(i+1)) {
      total++;
      const tags=mergeTagIds(taxonomy,[a],[b]);
      if(tags.length===1) {conflicts++; assert.equal(tags[0],b);continue;}
      const {classification,results}=searchProfiles("",profiles,taxonomy,[],equipment,tags);
      assert.deepEqual(classification.matches.filter(t=>!t.implied).map(t=>t.id).sort(),[a,b].sort());
      if(!results.length) continue;
      matched++;
      const rec=buildRecommendation(results[0].item,equipment,{classification});
      const lens=classification.matches.find(t=>t.lensId);
      if (lens) assert.equal(rec.lens.id,lens.lensId);
      if(tags.includes("no-flash")) assert(!rec.flash);
      if(tags.includes("flash")) assert(rec.flash);
      validate(rec);
    }
  }
  console.log(`Alle ${total} tagpar: ${conflicts} gensidigt udelukkende, ${matched} med forslag, ${total-conflicts-matched} uden forslag.`);
}
const testBytes = bytes=>readExifFromFile(new Blob([Uint8Array.from(bytes)]));
assert.deepEqual(await testBytes([7,3,7]),{});
assert.deepEqual(await testBytes([255,216,255,225,0,8,69,120,105,102,0,0]),{});
