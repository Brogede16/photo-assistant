import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { suggestNextTags, guideCompletions, searchProfiles } from "../src/lib/search.js";
import { shutterSeconds, shutterLabel } from "../src/lib/eos80d.js";
import { buildRecommendation, isoAtEV } from "../src/lib/recommendations.js";
import { buildStarter } from "../src/lib/starter-presets.js";

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
const { profiles } = read("../src/data/situations/core-profiles.json");
const kit = read("../src/data/equipment/index.json");
const taxonomy = read("../src/data/search/taxonomy.json");
const { presets } = read("../src/data/situations/starter-presets.json");
const longLens = "canon-ef-70-300-is-usm";
const rows = [];
function inspect(query,tags=[],equipment=kit) {
  const { classification, results, blocker } = searchProfiles(query,profiles,taxonomy,[],equipment,tags);
  const first=results[0];
  const recommendation=first && buildRecommendation(first.item,equipment,{classification});
  const ids=classification.matches.filter(t=>!t.implied).map(t=>t.id);
  return { guide:first?.item.id, missing:first?.missingTags, ids, blocker, recommendation };
}
function check(query,expectations,tags=[],equipment=kit) {
  const actual=inspect(query,tags,equipment);
  const r=actual.recommendation;
  if ("guide" in expectations) assert.equal(actual.guide,expectations.guide,query||tags);
  if (expectations.blocker) assert.equal(actual.blocker,expectations.blocker,query);
  if (expectations.match) assert(actual.ids.includes(expectations.match),query);
  if (expectations.exclude) assert(!actual.ids.includes(expectations.exclude),query);
  if (expectations.blocked) assert(r?.assessment?.blocked,query);
  if (expectations.lens) assert.equal(r?.lens.id,expectations.lens,query);
  if (expectations.shutter) assert.equal(r?.settings.shutter,expectations.shutter,query);
  if (expectations.aperture) assert.equal(r?.settings.aperture,expectations.aperture,query);
  if (expectations.guide && !expectations.blocked) assert.deepEqual(actual.missing,[],query);
  if (actual.ids.includes("no-flash")) assert(!r?.flash,query);
  if (expectations.content) assert.match(JSON.stringify(r),expectations.content,query);
  if (expectations.hss) assert.equal(r?.settings.flashSync,"hss",query);
  if (expectations.handheld) assert(!r?.settings.tripod,query);
  rows.push({query,tags,guide:actual.guide,ids:actual.ids,blocker:actual.blocker,settings:r?.settings});
  return r;
}

for (const negation of ["uden at bruge","intet","uden mit","uden et","ingen","ikke","uden brug af","uden at anvende","uden noget"]) {
  check(`stjerner ${negation} stativ`,{guide:"stars-wide-field",match:"no-tripod",exclude:"tripod",blocked:true});
  check(`vandfald ${negation} nd-filter`,{match:"no-nd",exclude:"nd-filter"});
}
check("børn leger uden blitz med blitz",{guide:undefined,blocker:"no-flash-conflict",match:"no-flash",exclude:"flash"});
for (const text of ["trådløs blitz","andet gardin","HSS"]) {
  check(text,{guide:undefined,blocker:"no-flash-conflict"},["product","indoor","no-flash"]);
}
check("trådløs blitz med blitz",{guide:"product-wireless",match:"flash"},["product","indoor"]);
check("produkt trådløs blitz",{guide:"product-wireless"});
assert(suggestNextTags("",profiles,taxonomy,["wireless-flash"],9,kit).some(t=>t.id==="product"));
const ev100=(f,time,iso)=>Math.log2(f*f/time*100/iso);
assert(Math.abs(ev100(5,1/200,100)-15)>2.5);
assert(Math.abs(ev100(11,1/250,100)-15)<0.2);
assert(Math.abs(ev100(4,1/2000,100)-15)<0.1);
assert.equal(Math.round(ev100(3.2,1/200,800)-4),4);
check("børn indenfor under svagt lys leger uden blitz",{guide:"children-playing-indoor"});
for (const animal of ["hest","hjort","ræv","får","ged","gris","kanin"]) {
  check(animal,{guide:"wildlife-land-observe"});
}
for (const artist of ["guitarist","dj"]) check(artist,{guide:"performer-on-stage"});
check("juleaften løb sigma uden blitz",{guide:"children-playing-indoor",match:"running",exclude:"sport",shutter:"1/500"});
check("tog i fart tæt på på tværs",{guide:"train-passing-day",content:/sikkerhedslinjen|offentlig standplads/});
check("mad i stearinlys uden blitz",{guide:"food-candlelight",exclude:"fire",shutter:"1/80"});
check("snefnug i luften håndholdt",{guide:"snowflakes-frozen",exclude:"flight",handheld:true});
check("makro insekt 70-300",{guide:"insect-tele-close-up",lens:longLens,content:/0,26×/});
check("arkitektur tele langt væk",{guide:"architecture-tele-detail",lens:longLens});
const stage = check("koncert LED i svagt lys 70-300 uden blitz",{
  guide:"stage-led-far",lens:longLens,content:/EV5|RGB-histogram/
});
assert.equal(Math.round(isoAtEV(5.6,shutterSeconds(stage.settings.shutter),5)),24500);
check("lysende bygninger om natten håndholdt",{guide:"architecture-lit-handheld",handheld:true});
check("børn ved vinduet i dagslys uden blitz",{guide:"child-window-daylight",shutter:"1/200"});
check("bryllup i kirke uden blitz uden stativ",{guide:"church-wedding-handheld",handheld:true,content:/Silent single/});
check("min far på stranden i modlys",{guide:"beach-portrait-daylight"});
check("vinden blæser ved havet",{guide:"coast-wind-handheld"});
check("",{match:"overcast"},["daylight","overcast"]);
assert(inspect("",["landscape","daylight","shade"]).ids.includes("daylight"));
assert(inspect("koncert i svagt lys med farvet scenelys").ids.includes("low-light"));
check("koncert i svagt lys med farvet scenelys",{guide:"concert-colored-stage-light",shutter:"1/320",content:/RGB-histogram/});
check("",{guide:"portrait-backlight-fill",shutter:"1/250",aperture:"f/11"},["person","portrait","flash","backlight","bright-sun"]);
check("",{guide:"portrait-sun-hss",shutter:"1/2000",aperture:"f/4",hss:true},["portrait","flash","backlight","bright-sun","high-speed-sync"]);
const locked = check("",{guide:"architecture-tele-detail"},["architecture","telephoto","far"]);
assert.match(shutterLabel(locked.settings),/^Søgerens tid/);
assert(!locked.settings.minimum);
for (const id of ["cycling-panning","cycling-action","snow-sport-fog"]) {
  const profile=profiles.find(p=>p.id===id);
  const rec=buildRecommendation(profile,kit);
  assert.equal(rec.lens.id,longLens,id);
  assert.match(rec.settings.stabilization,id==="cycling-panning"?/Mode 2/:/Mode 1/,id);
  const short=buildRecommendation(profile,kit,{classification:{matches:[taxonomy.terms.find(t=>t.id==="short-tele")]}});
  assert.equal(short.lens.id,"canon-ef-55-200-ii-usm",id);
  assert.match(short.settings.stabilization,/Ingen IS/,id);
}
assert(!suggestNextTags("",profiles,taxonomy,["dog","daylight","running"],15,kit).some(t=>t.id==="tripod"));
check("",{guide:"dog-running-park",blocked:true},["dog","daylight","running","tripod"]);
assert(suggestNextTags("",profiles,taxonomy,["dog","daylight"],15,kit).some(t=>t.id==="running"));

const starterResults = presets.map(preset=>{
  const actual=inspect("",preset.tags);
  const { recommendation }=buildStarter(preset,profiles,taxonomy,kit);
  assert.equal(actual.guide,preset.profileId,preset.id);
  assert.deepEqual(actual.missing,[],preset.id);
  assert(!actual.recommendation.assessment?.blocked,preset.id);
  for (const field of ["mode","shutter","aperture","iso","focalLength","tripod","flash","focus"]) {
    if (preset.settings?.[field]!==undefined) continue;
    assert.equal(actual.recommendation.settings[field],recommendation.settings[field],`${preset.id} ${field}`);
  }
  return { id:preset.id, guide:actual.guide, tags:preset.tags, settings:recommendation.settings };
});

const options=process.argv.slice(2);
const byDepth=[];
const deadEnds=[];
const failures=[];
if (options.includes("--paths")) {
  let frontier=taxonomy.terms.map(t=>[t.id]);
  const seen=new Set(frontier.map(ids=>ids.join("|")));
  const results=new Map();
  const lookup=ids=>{
    const key=ids.slice().sort().join("|");
    if (!results.has(key)) results.set(key,inspect("",ids));
    return results.get(key);
  };
  for (let depth=2;depth<=4;depth++) {
    const next=[];
    const counts={depth,parents:frontier.length,clicks:0,direct:0,conditional:0,failed:0};
    for (const active of frontier) {
      const offered=suggestNextTags("",profiles,taxonomy,active,active.length>2?5:9,kit);
      const before=lookup(active);
      if (active.length===1 && !offered.length &&
        (!before.guide || before.missing?.length || before.recommendation?.assessment?.blocked)) deadEnds.push(active[0]);
      for (const term of offered) {
        const ids=[...active,term.id];
        const key=ids.slice().sort().join("|");
        const a=lookup(ids);
        const r=a.recommendation;
        const present=ids.every(id=>a.ids.includes(id));
        const supported=present && a.guide && !a.missing.length && !r.assessment?.blocked && !r.profile.warning;
        const available=(!ids.includes("no-flash") || !r?.flash) &&
          (!ids.includes("no-tripod") || !r?.settings.tripod) &&
          (!ids.includes("no-nd") || !r?.profile.gearStrategy.support?.includes("nd-filter"));
        const continuation=term.completion ? guideCompletions(ids,profiles,taxonomy,kit) : [];
        counts.clicks++;
        if (supported && available) {
          counts.direct++;
          const reverse=inspect("",ids.slice().reverse());
          if (reverse.guide!==a.guide || reverse.missing.length || reverse.recommendation.lens.id!==r.lens.id) {
            counts.failed++; failures.push({ids,problem:"order",guide:a.guide,reverse:reverse.guide});
          }
        } else if (present && available && continuation.some(t=>t.label===term.completion)) {
          counts.conditional++;
        } else {
          counts.failed++; failures.push({ids,guide:a.guide,missing:a.missing,completion:term.completion});
        }
        if (!seen.has(key)) {
          seen.add(key);
          next.push(ids);
        }
      }
    }
    frontier=next;
    byDepth.push(counts);
    console.log(JSON.stringify(counts));
  }
}
const output=options.find(value=>!value.startsWith("--"));
if (output) writeFileSync(output,JSON.stringify({scenes:rows,starterResults,byDepth,deadEnds,failures},null,2)+"\n");
assert.deepEqual(failures,[]);
console.log(`${rows.length} scenarier · ${starterResults.length} preset-match · ${deadEnds.length} blinde enkelttags i stitesten`);
