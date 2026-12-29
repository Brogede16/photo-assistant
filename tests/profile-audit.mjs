import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildRecommendation, explainProblem} from "../src/lib/recommendations.js";
const read = file => JSON.parse(readFileSync(new URL(file,import.meta.url)));
const {profiles} = read("../src/data/situations/core-profiles.json");
const equipment = read("../src/data/equipment/index.json");

// Illustrative incident on the subject, not a measurement or inferred EV for a photo.
// Multiple values show the range; the flash and ND profiles are treated conditionally.
const examples = {
  "bright-sun":[15,16], daylight:[12,15], overcast:[10,13], shade:[8,12],
  "window-light":[5,9], indoor:[3,7], "low-light":[3,6],
  "bright-interior":[6,9], "dim-interior":[3,5], "stage-light":[5,9],
  "colored-stage-light":[4,8], spotlight:[7,10], night:[1,5],
  "dark-sky":[-7,-4], "light-pollution":[-4,0], "screen-light":[4,8],
  "house-lights-on":[4,7], "house-lights-off":[-1,3]
};
const lensFacts = {
  "sigma-18-35-f18-art":[18,35,1.8,1.8,false,.28,.233],
  "canon-ef-s-18-55-is-stm":[18,55,3.5,5.6,true,.25,.36],
  "canon-ef-55-200-ii-usm":[55,200,4.5,5.6,false,1.2,.21],
  "canon-ef-70-300-is-usm":[70,300,4,5.6,true,1.5,.26]
};
function duration(input) {
  const value=String(input).replace(/s$/,"");
  const parts=value.split("/").map(Number);
  return parts.length===2 ? parts[0]/parts[1] : Number(value);
}
function dof(f,n,dist) {
  const hyperfocal=f*f/(n*0.019)+f;
  const near=hyperfocal*dist/(hyperfocal+(dist-f));
  const far=dist-f<hyperfocal ? hyperfocal*dist/(hyperfocal-(dist-f)) : Infinity;
  return [near,far].map(d=>(d/1000).toFixed(2)).join("–")+" m";
}
const headers=["ID","Guide","Familie","Motiver","Bevægelse","Lystags","Objektiv","Brændvidde","Nærgrænse m","Max forstørrelse","Program","Tid eller mål","Blænde","ISO","AF og område","IS","Blitz","Dybdeskarphed ved 2 m (overslag)","EV-eksempler og effekt","Vurdering","For mørkt"];
const rows = [];
const checks = {flash:0,astro:0,groups:0,move:0,fixed:0,assumed:0,review:0};
const verified = new Set(["M","Av","Tv","P","Bulb"]);
for (const profile of profiles) {
  const rec=buildRecommendation(profile,equipment);
  const {lens,settings}=rec;
  const [lo,hi,wide,full,is,mfd,mag]=lensFacts[lens.id];
  const focal=[...settings.focalLength.matchAll(/\d+/g)].map(m=>Number(m[0]));
  const f=Number(settings.aperture.slice(2));
  const time=duration(settings.target||settings.shutter);
  const iso=Number(settings.iso);
  const notes=[];
  assert(verified.has(settings.mode),profile.id);
  assert(focal.length>=1 && focal.every(mm=>mm>=lo && mm<=hi),profile.id);
  assert.equal(lens.stabilization,is,profile.id);
  assert.equal(lens.minimumFocusM,mfd,profile.id);
  if (f) assert(f>=(focal.at(-1)===lo?wide:full),profile.id);
  const observesTilt=profile.gearStrategy.support?.includes("tripod") || settings.tripod;
  if (profile.conditions.style?.includes("group-portrait")) {
    checks.groups++;
    assert(f>=4,profile.id);
    notes.push("Fokusplan og rækker afgør behovet for f/5.6–8");
  }
  if (rec.flash) {
    checks.flash++;
    assert((time>=1/250 || (settings.flashSync==="hss" && profile.flashSync==="hss" && time<1/250)) && iso>0,profile.id);
    notes.push("Afhænger af refleksionsflade, afstand, dominans og klarlampe");
    if (time>1/125) notes.push("Tjek dobbelte konturer ved rumlys");
  }
  if (profile.family==="astro") {
    checks.astro++;
    if (profile.subjects.includes("moon")) notes.push("Måneskiven måles særskilt fra landskabet");
    else if (profile.subjects.includes("star-trails")) notes.push("Tjek efterfølgende sammenlægning og huller mellem eksponeringerne");
    else if (profile.subjects.includes("aurora")) notes.push("Vurdér nordlysets struktur og lysstyrke efter et testbillede");
    else notes.push("Tjek stjernerne ved 100 %, inkl. kanterne");
  }
  if (/AI Servo/i.test(settings.focus)) {
    checks.move++;
    notes.push(settings.area.startsWith("Zone")?"Hold zonen på motivet. Prøv enkeltpunkt ved baggrundsfangst":"Hold AF-punktet på motivet");
  }
  if (profile.family==="close-up") notes.push("Nærgrænse fra sensorplan. Kontrollér gengivelsesforhold og fokusdybde");
  if (settings.mode==="Av") notes.push("Mål faktisk tid. Auto ISO kan sænke tiden ved loftet");
  if (settings.mode==="Tv") notes.push("Blinkende f-tal kan markere manglende eksponeringsrum");
  if (profile.warning) notes.push("Kun med sikkert frontfilter beregnet til opgaven");
  if (observesTilt && !rec.flash) notes.push("Brug fast støtte og tjek vibration");
  const tags=profile.conditions.light || [];
  const windows=tags.map(tag=>examples[tag]).filter(Boolean);
  const unique = n => [...new Set(n)].sort((a,b)=>a-b);
  let samples = "Betinget eller ingen matematisk sammenligning";
  const nonAmbient = rec.flash || profile.warning || profile.family==="astro" || profile.conditions.equipment?.includes("nd-filter")
     || profile.conditions.technique?.includes("light-painting") || profile.subjects.includes("fireworks");
  if (!nonAmbient && windows.length && time>0) {
    if (f && iso && !["Av","P"].includes(settings.mode)) {
      const baseEV=Math.round(Math.log2(f*f/time)-Math.log2(iso/100));
      const evs=unique(windows.flat());
      checks.fixed++;
      samples=`Fast kombination omkring EV${baseEV}. Sammenlign med ${evs.join(", ")}`;
      if (evs.some(ev=>Math.abs(ev-baseEV)>2)) notes.push("Mål først og justér ISO, tid eller blænde. Faste tal kan ligge flere trin fra målet");
    } else if (settings.iso==="Auto" && settings.mode!=="Av") {
      const n=f || (focal.at(-1)===lo?wide:full);
      const evs=unique(windows.flat());
      checks.assumed++;
      const needed=evs.map(ev=>Math.round(100*n*n/(time*2**ev)));
      samples=evs.map((ev,i)=>`EV${ev}: ISO ca. ${needed[i]}`).join(" / ")+(!f?" ved største sikre åbning":"");
      if (needed.some(iso=>iso>16000)) notes.push("I svage dele af intervallet nås ISO-loftet. Vent på bedre lys, tilfør lys eller sænk farten ved stille motiver");
    }
  }
  if (!notes.length) notes.push("Kontrollér eksponering og detalje på det lokale prøvebillede");
  if (notes.some(n=>/flere trin|ISO-loftet|dobbelte konturer/.test(n))) checks.review++;
  rows.push([profile.id,profile.title,profile.family,profile.subjects.join(", "),profile.conditions.movement?.join(", "),
    tags.join(", "),lens.model,settings.focalLength,mfd,mag,settings.mode,settings.target?"Mål "+settings.target:settings.shutter,
    settings.aperture,settings.iso,settings.focus+" · "+settings.area,settings.stabilization,settings.flash,
    f&&mfd<2 ? dof(focal.at(-1),f,2000) : "—",samples,notes.join(" · "),explainProblem("too-dark",rec).advice.slice(0,3).join(" ")]);
}
assert.equal(rows.length,new Set(rows.map(row=>row[0])).size);
assert(rows.length>=278);
if (process.argv.includes("--csv"))
  console.log("\ufeff"+[headers,...rows].map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(";")).join("\r\n"));
else console.log("Profilgennemgang", JSON.stringify({profiles:rows.length,...checks}));
