import { buildRecommendation } from "./recommendations.js";
import { classifyQuery, mergeTagIds } from "./search.js";

// A starter is a curated entry into the same camera validation as search.
// Personal presets remain independent and cannot change a built-in recipe.
export function buildStarter(starter, profiles, taxonomy, equipment, related = null) {
  const profile=profiles.find(item=>item.id===starter.profileId);
  if (!profile) throw new Error(`Preset mangler guide: ${starter.id}`);
  const active = related?.matches.filter(term=>!term.implied).map(term=>term.id) || [];
  const ids = mergeTagIds(taxonomy,starter.tags,active);
  const classification=classifyQuery("",taxonomy,ids);
  const recommendation=buildRecommendation(profile,equipment,{classification,starterSettings:starter.settings});
  return {profile,classification,recommendation};
}

export function suggestStarters(catalog, results, classification) {
  const active = classification.matches.filter(t=>!t.implied);
  if (!active.some(t=>["subject","style","action","technique","occasion"].includes(t.type))) return [];
  const ids = new Set(active.map(t=>t.id));
  const motion=active.some(t=>t.effects?.motion && t.effects.motion!=="still");
  const rank = new Map(results.filter(item=>item.type==="official").slice(0,5)
    .map((item,index)=>[item.item.id,index]));
  return catalog.presets.filter(preset=>rank.has(preset.profileId))
    .filter(preset=>!(motion && preset.tags.includes("still")))
    .filter(preset=>!(ids.has("bright-sun") && (preset.tags.includes("shade") || preset.tags.includes("overcast"))))
    .filter(preset=>!preset.tags.some(id=>ids.has("no-tripod") && id==="tripod" ||
      ids.has("no-nd") && id==="nd-filter" || ids.has("no-flash") && id==="flash"))
    .map(preset=>({preset,score:preset.tags.filter(id=>ids.has(id)).length*2-rank.get(preset.profileId)}))
    .filter(item=>item.score>0)
    .sort((a,b)=>b.score-a.score)
    .slice(0,3).map(item=>item.preset);
}
