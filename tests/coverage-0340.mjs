
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const [directory = ".", output] = process.argv.slice(2);
const root = resolve(directory);
const modulePath = path => pathToFileURL(join(root, path)).href;
const read = file => JSON.parse(readFileSync(join(root, file), "utf8"));
const { searchProfiles, mergeTagIds } = await import(modulePath("src/lib/search.js"));
const { buildRecommendation } = await import(modulePath("src/lib/recommendations.js"));
const taxonomy = read("src/data/search/taxonomy.json");
const { profiles } = read("src/data/situations/core-profiles.json");
const kit = read("src/data/equipment/index.json");
const { presets, groups } = read("src/data/situations/starter-presets.json");
const tags = [...taxonomy.terms].sort((a, b) => a.id.localeCompare(b.id));
const rows = [];
const statuses = { conflict: 0, none: 0, weak: 0, conditional: 0, direct: 0 };
const byFacet = {};
const byTag = Object.fromEntries(tags.map(tag => [tag.id, {...statuses}]));

function grade(first, classification) {
  if (!first) return "none";
  if (first.missing?.length) return "weak";
  const rec = buildRecommendation(first.item, kit, {classification});
  if (rec.assessment?.blocked || first.item.warning ||
      first.item.gearStrategy.support?.some(id=>["nd-filter","tripod"].includes(id) &&
      !classification.matches.some(t=>t.id===id)) ||
      first.item.flashMode && !classification.matches.some(t=>t.id==="flash")) return "conditional";
  return "direct";
}

for (let i = 0; i < tags.length; i++) {
  for (const b of tags.slice(i + 1)) {
    const a = tags[i];
    const ids = mergeTagIds(taxonomy, [a.id], [b.id]);
    const merged = ids.length !== 2;
    const result = merged ? null : searchProfiles("", profiles, taxonomy, [], kit, ids);
    const first = result?.results[0];
    const groupsDiffer = result?.classification.conflictingPlace;
    const group = ids.some(id=>["group","group-portrait","multiple-rows"].includes(id));
    const solo = ids.some(id=>["solo-portrait","single-portrait","headshot"].includes(id));
    const status = merged || groupsDiffer || (group && solo)
      ? "conflict" : grade(first,result?.classification);
    statuses[status]++;
    byTag[a.id][status]++;
    byTag[b.id][status]++;
    const facet = [a.type,b.type].sort().join(" + ");
    byFacet[facet] ??= {...Object.fromEntries(Object.keys(statuses).map(key=>[key,0]))};
    byFacet[facet][status]++;
    rows.push([a.id,b.id,status,first?.item.id || "",first?.missing || []]);
  }
}
if (rows.length!==tags.length*(tags.length-1)/2) throw new Error("Missing pairs");
const summary = {
  version: read("package.json").version, tags: tags.length, facets: new Set(tags.map(t=>t.type)).size,
  guides:profiles.length, presets:presets.length, setups:groups.length, pairs: rows.length, ...statuses
};
console.log(JSON.stringify(summary));
if (output) writeFileSync(output,JSON.stringify({summary,byFacet,byTag,columns:["tag1","tag2","status","guide","missing"],rows})+"\n");
