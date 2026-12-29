import { shutterLabel } from "./lib/eos80d.js";
import { readExifFromFile } from "./lib/exif.js";
import { startAmbientField } from "./lib/ambient.js";
import { starTimes } from "./lib/astro.js";
import { buildStarter, suggestStarters } from "./lib/starter-presets.js";
import { deletePreset, loadPresets, savePreset } from "./lib/presets.js";
import { buildRecommendation, explainProblem, rankLenses } from "./lib/recommendations.js";
import { classifyQuery, findTermById, mergeTagIds, searchProfiles, suggestNextTags, suggestTagSwitches, termsConflict } from "./lib/search.js";

const state = {
  equipment: null,
  taxonomy: null,
  profiles: [],
  lessons: [],
  starterCatalog: null,
  starterGroup: "family",
  starterPreviews: new Map(),
  context: {},
  selectedResult: null,
  currentCards: new Map(),
  searchText: "",
  selectedTagIds: [],
  activeClassification: null,
  presets: loadPresets(),
  selectedLearnTopic: "av",
  exposureTrainer: { shutter: 0, aperture: 0, iso: 0 },
  astroTool: {},
  theme: getInitialTheme(),
  ambientEnabled: getInitialTheme() !== "red" && getInitialAmbientSetting()
};

const app = document.querySelector("#app");
let stopAmbientField = null;
let stopCamera3D = null;
let wakeLock = null;

applyTheme();
boot();

async function boot() {
  try {
    const [equipment, taxonomy, situations, learning, starterCatalog] = await Promise.all([
      fetchJson(new URL("./data/equipment/index.json", import.meta.url)),
      fetchJson(new URL("./data/search/taxonomy.json", import.meta.url)),
      fetchJson(new URL("./data/situations/core-profiles.json", import.meta.url)),
      fetchJson(new URL("./data/learn/lessons.json", import.meta.url)),
      fetchJson(new URL("./data/situations/starter-presets.json", import.meta.url))
    ]);
    state.equipment = equipment;
    state.taxonomy = taxonomy;
    state.profiles = situations.profiles;
    state.lessons = learning.lessons;
    state.starterCatalog = starterCatalog;
    restoreUpdateSearch();
    registerServiceWorker();
    setupWakeLock();
    render();
  } catch (error) {
    renderBootError(error);
  }
}

function render() {
  stopAmbientField?.();
  stopCamera3D?.();
  stopCamera3D = null;
  app.classList.toggle("ambient-on", state.ambientEnabled);
  app.innerHTML = `
    <canvas class="ambient-field" aria-hidden="true" ${state.ambientEnabled ? "" : "hidden"}></canvas>
    <header class="topbar">
      <div>
        <p class="eyebrow">Canon EOS 80D</p>
        <h1>Fotohjælper</h1>
      </div>
      <div class="header-actions">
        <button ${state.theme==="red"?"disabled":""} class="icon-button fx-toggle ${state.ambientEnabled ? "active" : ""}" data-action="toggle-ambient" aria-pressed="${state.ambientEnabled}" aria-label="${state.ambientEnabled ? "Sæt gradientens bevægelse på pause" : "Start gradientens bevægelse"}" title="${state.ambientEnabled ? "Gradient bevæger sig" : "Gradient er sat på pause"}"><span aria-hidden="true">${state.ambientEnabled ? "Ⅱ" : "▶"}</span></button>
        <div class="theme-switch" aria-label="Tema">
          ${renderThemeButton("light", "☀", "Hvid baggrund")}
          ${renderThemeButton("dark", "◐", "Sort baggrund")}
          ${renderThemeButton("red", "☾", "Rød nattetilstand")}
        </div>
        <button class="icon-button" data-action="show-equipment" aria-label="Mit udstyr" title="Mit udstyr">80D</button>
      </div>
    </header>

    <main>
      <div id="update-note" aria-live="polite"></div>
      <section class="search-hero">
        <label for="search-input">Hvad vil du fotografere?</label>
        <input id="search-input" type="search" autocomplete="off" placeholder="Fx børn leger juleaften uden blitz" value="${escapeHtml(state.searchText)}" />
        <div class="selected-tags" aria-label="Valgte tags">
          ${renderSelectedTags()}
        </div>
        <div class="suggestion-block">
          <p class="section-kicker">Tilføj tags</p>
          <div class="quick-actions">
            ${renderSuggestedTags()}
          </div>
        </div>
      </section>

      <nav class="tabbar" aria-label="Hovedfunktioner">
        <button data-view="home" class="active">Fotografér</button>
        <button data-view="presets">Presets</button>
        <button data-view="learn">Lær</button>
      </nav>

      <section id="content" class="content-grid"></section>
    </main>
  `;

  bindShellEvents();
  renderUpdateNotice();
  renderHome();
  if (state.ambientEnabled && state.theme !== "red") stopAmbientField = startAmbientField(document.querySelector(".ambient-field"));
}

function search(query = state.searchText, ids = state.selectedTagIds) {
  return searchProfiles(query, state.profiles, state.taxonomy, state.presets, state.equipment, ids);
}

function renderHome() {
  stopCamera3D?.();
  stopCamera3D = null;
  state.selectedResult = null;
  state.currentCards.clear();
  const content = document.querySelector("#content");
  const query = state.searchText || state.selectedTagIds.length;
  const { classification, results: candidates, blocker } = search();
  const results = candidates.filter(result=>result.type==="preset" || !result.missingTags.length ||
    (result.missingTags.every(id=>["tripod","no-tripod"].includes(id)) && result===candidates[0]));
  state.activeClassification = classification;
  setSearchVisibility(true);
  const defaults = ["family-table","children-playing-indoor","aurora-weak","concert-indoor-stage"];
  const list = query ? [...results.filter(r=>r.type==="official").slice(0,8),...results.filter(r=>r.type==="preset").slice(0,2)] : defaults.map(id => ({
    type:"official", item:state.profiles.find(p=>p.id===id)
  }));
  const starters = query ? suggestStarters(state.starterCatalog,results,classification) : [];
  const refinement = query && results[0]?.type==="official"
    ? classifyRefinement(classification,results[0]) : null;
  const activeIds = new Set(classification.matches.filter(t=>!t.implied).map(t=>t.id));
  const pendingSwitch=state.selectedTagIds.some(id=>!activeIds.has(id) &&
    [...activeIds].some(other=>termsConflict(state.taxonomy,id,other)));
  const cityEvening = activeIds.has("city") && ["twilight","evening","night","night-time"].some(id=>activeIds.has(id))
    && !classification.matches.some(t=>!t.implied && ["movement","action","technique"].includes(t.type));
  const intent = classification.matches.find(t=>t.lesson);
  const issue = classification.matches.find(t=>t.type==="problem");
  const corrected = classification.matches.filter(t=>t.corrected).map(t=>t.label);
  const indoorChild = ["child","indoor"].every(id=>classification.matches.some(t=>t.id===id))
    && !classification.matches.some(t=>!t.implied && ["action","movement","style","equipment"].includes(t.type));
  content.innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <h2>${query ? "Dit udgangspunkt" : "Prøv en guide"}</h2>
        ${corrected.length ? `<p>Fortolket som ${corrected.join(" · ")}</p>` : ""}
        ${cityEvening && list.length ? `<p>Står motivet stille, eller bevæger mennesker sig i billedet?</p>` : ""}
        ${refinement ? `<p class="refinement-question">${refinement}</p>` : ""}
        ${pendingSwitch ? '<p class="refinement-question">Teksten foreslår at skifte et valgt tag. Tryk Enter for at bekræfte.</p>' : ""}
        ${indoorChild && list.length ? `<p>Vælg Leger eller Løber til bevægelse. Vælg Portræt, hvis barnet sidder roligt.</p>` : ""}
        ${intent ? `<button class="lesson-link" data-lesson="${intent.lesson}">Lær om ${intent.label} på 80D →</button>` : ""}
      </div>
      ${issue && ["too-dark","too-bright"].includes(issue.id) && !list.length && intent?.mode ? `<div class="advice-box"><strong>${issue.label} i ${intent.mode}</strong>
        <p>${intent.mode==="M" ? issue.id==="too-dark"
          ? "Med Auto ISO uden blitz trykker du Q og vælger eksponeringsskalaen mod plus. Med fast ISO skal du ændre lys, ISO, blænde eller tid."
          : "Med Auto ISO uden blitz trykker du Q og vælger eksponeringsskalaen mod minus. Med fast ISO kan du prøve lavere ISO eller kortere tid."
          : `Tryk udløseren halvt ned. Drej baghjulet ét lille trin mod ${issue.id==="too-dark"?"plus":"minus"}. Tjek motivet og nulstil bagefter.`}</p></div>` : ""}
      <div class="result-list">
        ${list.some(r=>r.type==="official") ? "" : renderEmptyResults(query,issue,blocker)}
        ${list.slice(0,2).map(renderResultCard).join("")}
        ${starters.length ? renderStarterShortcuts(starters) : ""}
        ${list.slice(2).map((result,index)=>renderResultCard(result,index+2)).join("")}
      </div>
    </section>
  `;
  bindResultEvents();
  content.querySelectorAll("[data-search-starter]").forEach(button=>button.addEventListener("click",()=>{
    openStarter(button.dataset.searchStarter,renderHome,classification);
  }));
  content.querySelector("[data-lesson]")?.addEventListener("click",()=>{
    state.selectedLearnTopic=intent.lesson;
    document.querySelector('[data-view="learn"]').click();
    window.scrollTo(0,0);
  });
}

function updateTab(view) {
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active", b.dataset.view===view));
}

function renderSelectedTags() {
  if (!state.selectedTagIds.length) {
    return "";
  }
  return state.selectedTagIds
    .map((id) => {
      const term = findTermById(state.taxonomy, id);
      if (!term) return "";
      return `<button class="tag-chip selected" data-remove-tag="${term.id}" title="Fjern ${term.label}">${term.label}<span aria-hidden="true">×</span></button>`;
    })
    .join("") + `<button class="clear-tags" data-action="clear-tags">Ryd alle</button>`;
}

function renderSuggestedTags() {
  const suggestions = suggestNextTags(state.searchText, state.profiles, state.taxonomy, state.selectedTagIds, state.selectedTagIds.length>2 ? 5 : 9, state.equipment);
  const switches=suggestTagSwitches(state.searchText,state.selectedTagIds,state.profiles,state.taxonomy,state.equipment);
  return [
    ...suggestions.map(term=>`<button class="tag-chip" data-add-tags="${term.id}"${term.completion ? ` title="Vælg derefter ${escapeHtml(term.completion)}"` : ""}>${term.label}${term.completion ? " · ét valg mere" : ""}</button>`),
    ...switches.map(({from,to})=>`<button class="tag-chip" data-switch-tag="${to.id}"
      title="Erstat ${escapeHtml(from.label)} med ${escapeHtml(to.label)}">Skift til ${to.label}</button>`)
  ].join("");
}

function renderThemeButton(theme, icon, label) {
  return `<button class="theme-choice ${state.theme === theme ? "active" : ""}" data-theme-choice="${theme}" aria-label="${label}" aria-pressed="${state.theme === theme}" title="${label}"><span aria-hidden="true">${icon}</span></button>`;
}

function renderPresets() {
  stopCamera3D?.();
  stopCamera3D = null;
  updateTab("presets");
  setSearchVisibility(false);
  const content = document.querySelector("#content");
  const {groups,presets}=state.starterCatalog;
  for (const starter of presets) {
    if (!state.starterPreviews.has(starter.id)) {
      const {recommendation}=buildStarter(starter,state.profiles,state.taxonomy,state.equipment);
      state.starterPreviews.set(starter.id,recommendation);
    }
  }
  content.innerHTML = `
    <section class="panel starter-panel">
      <div class="panel-header">
        <h2>Startindstillinger til dit 80D</h2>
        <p>${presets.length} situationer i ${groups.length} grundopsætninger. Vælg en situation og tjek første billede.</p>
        <a class="next-step" href="#mine-presets">Gå til mine presets og EXIF</a>
      </div>
      ${groups.map(group=>renderStarterGroup(group,presets.filter(p=>p.group===group.id))).join("")}
    </section>
    <section class="panel" id="mine-presets">
      <div class="panel-header">
        <p class="section-kicker">Mine presets</p>
        <h2>Lokalt gemt på denne enhed</h2>
      </div>
      <label class="file-import">
        Importer EXIF fra billede
        <input id="exif-file" type="file" accept="image/jpeg,image/tiff,.cr2,image/x-canon-cr2" />
      </label>
      <div id="exif-output"></div>
      <div class="result-list">
        ${state.presets.length ? state.presets.map(renderPresetCard).join("") : "<p>Ingen egne presets endnu.</p>"}
      </div>
    </section>
  `;
  document.querySelector("#exif-file").addEventListener("change", handleExifImport);
  content.querySelectorAll("[data-starter]").forEach(button=>button.addEventListener("click",()=>{
    openStarter(button.dataset.starter,renderPresets);
  }));
  bindResultEvents();
}

function openStarter(id,back,related=null) {
  const starter=state.starterCatalog.presets.find(item=>item.id===id);
  state.starterGroup=starter.group;
  const {profile,classification,recommendation}=buildStarter(starter,state.profiles,state.taxonomy,state.equipment,related);
  state.activeClassification=classification;
  state.currentCards.set(profile.id,recommendation);
  openResult(profile.id,null,{starter,back});
}

function classifyRefinement(classification,result) {
  const tags = classification.matches.filter(term=>!term.implied);
  const ids = new Set(tags.map(t=>t.id));
  if (ids.has("concert") && !tags.some(t=>t.type==="distance")) {
    return "Hvor tæt er du på scenen? Tæt på kan Sigma give mere lys. På afstand kræver tele mere lys på artisten.";
  }
  if (ids.has("food") && !tags.some(t=>t.type==="light" || t.type==="technique")) {
    return "Står maden ved et vindue, og vil du fotografere den ovenfra?";
  }
  if (result.missingTags?.some(id=>["side-light","window-light","backlight","mixed-light"].includes(id))) {
    return "Kontrollér hvor lyset faktisk rammer motivet. Vælg Vindueslys eller Modlys, hvis du vil præcisere det.";
  }
  return null;
}

function renderPhotoSources(starter,profile) {
  const ids = starter?.photoEvidence || profile.photoEvidence || [];
  const sources=ids.map(id=>state.starterCatalog.sources?.[id]).filter(Boolean);
  if (!sources.length) return "";
  return `<details class="photo-sources">
    <summary>Fotoeksempler og kilder</summary>
    <p>En indstilling fra et billede gælder det billede. Tag et prøvefoto med dit eget lys og udstyr.</p>
    <ul>${sources.map(s=>`<li><a href="${escapeHtml(s.url)}">${escapeHtml(s.label)}</a><br>${escapeHtml(s.finding)}</li>`).join("")}</ul>
  </details>`;
}

function renderStarterShortcuts(starters) {
  return `<aside class="starter-shortcuts">
    <h3>Startpresets til dine tags</h3>
    ${starters.map(starter=>`<button data-search-starter="${starter.id}">${escapeHtml(starter.title)}</button>`).join("")}
  </aside>`;
}

function renderStarterGroup(group,presets) {
  return `<details class="starter-group" ${state.starterGroup===group.id?"open":""}>
    <summary>${escapeHtml(group.title)} <small>${presets.length}</small></summary>
    <p class="starter-family-advice">${escapeHtml(group.advice)}</p>
    <div class="starter-list">
      ${presets.map(starter=>{
        const rec=state.starterPreviews.get(starter.id);
        const s=rec.settings;
        const values=[s.mode,shutterLabel(s),s.aperture==="Auto"?"Blænde Auto":s.aperture,`ISO ${s.iso}`];
        return `<article class="starter-card">
          <h3>${escapeHtml(starter.title)}</h3>
          <p>${escapeHtml(starter.when)}</p>
          <div class="starter-values">${values.map(value=>`<span>${escapeHtml(value)}</span>`).join("")}</div>
          <p class="starter-lens">${escapeHtml(rec.lens.brand+" "+rec.lens.model+" · "+s.focalLength)}</p>
          <button data-starter="${starter.id}" aria-label="Åbn guide til ${escapeHtml(starter.title)}">Åbn guide</button>
        </article>`;
      }).join("")}
    </div>
  </details>`;
}

function renderLearn() {
  stopCamera3D?.();
  stopCamera3D = null;
  setSearchVisibility(false);
  const content = document.querySelector("#content");
  const lesson = state.lessons.find((item) => item.id === state.selectedLearnTopic) || state.lessons[0];
  content.innerHTML = `
    <section class="panel learn-panel">
      <div class="panel-header">
        <p class="section-kicker">Lær ved at vælge</p>
        <h2>Foto i praksis</h2>
      </div>
      <div class="learn-topics" role="tablist" aria-label="Læringsemner">
        ${state.lessons.map((item) => `<button role="tab" data-learn-topic="${item.id}" class="${item.id === lesson.id ? "active" : ""}" aria-selected="${item.id === lesson.id}">${item.label}</button>`).join("")}
      </div>
      <article class="lesson-body">
        <h3>${lesson.title}</h3>
        <p>${lesson.intro}</p>
        <div class="lesson-scale">
          ${lesson.scale.map((point) => `<div><strong>${point.value}</strong><span>${point.label}</span><small>${point.effect}</small></div>`).join("")}
        </div>
        ${lesson.explanations ? `
          <section class="mode-explanations" aria-label="Forklaring af kameraprogrammer">
            ${lesson.explanations.map((mode) => `
              <div class="mode-explanation">
                <strong class="mode-symbol">${mode.value}</strong>
                <div>
                  <h4>${mode.name}</h4>
                  <p>${mode.meaning}</p>
                  <p><strong>Bedst når:</strong> ${mode.bestFor}</p>
                </div>
              </div>
            `).join("")}
          </section>
        ` : ""}
      ${renderExposureTrainer()}
      <div class="lesson-rule"><span>Husk</span><p>${lesson.rule}</p></div>
        <section class="field-exercise">
          <p class="section-kicker">Prøv det med dit 80D</p>
          <p>${lesson.exercise}</p>
        </section>
        <section class="lesson-check">
          <p class="section-kicker">Tjek din forståelse</p>
          <h3>${lesson.question}</h3>
          <div class="answer-grid">
            ${lesson.answers.map((answer, index) => `<button data-learn-answer="${index}" data-correct="${lesson.correct}">${answer}</button>`).join("")}
          </div>
          <p id="learn-feedback" aria-live="polite"></p>
        </section>
      </article>
      <div class="camera-steps">
        <p class="section-kicker">Knapperne på Canon EOS 80D</p>
        <div class="guide-list">
          ${lessonProcedureIds(lesson.id).map((key) => `<details><summary>${labelProcedure(key)}</summary><ol>${state.equipment.cameras[0].procedures[key].map((step) => `<li>${step}</li>`).join("")}</ol></details>`).join("")}
        </div>
      </div>
    </section>
  `;
  document.querySelectorAll("[data-learn-topic]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedLearnTopic = button.dataset.learnTopic;
      renderLearn();
    });
  });
  document.querySelectorAll("[data-learn-answer]").forEach((button) => {
    button.addEventListener("click", () => {
      const correct = Number(button.dataset.learnAnswer) === Number(button.dataset.correct);
      document.querySelectorAll("[data-learn-answer]").forEach((item) => item.classList.remove("correct", "wrong"));
      button.classList.add(correct ? "correct" : "wrong");
      document.querySelector("#learn-feedback").textContent = correct ? lesson.feedback : "Ikke helt. Se på skalaen ovenfor og prøv igen.";
    });
  });
  document.querySelectorAll("[data-exposure-control]").forEach((input) => {
    input.addEventListener("input", () => {
      state.exposureTrainer[input.dataset.exposureControl] = Number(input.value);
      const template=document.createElement("template");
      template.innerHTML=renderExposureTrainer();
      for (const selector of [".trainer-readout",".trainer-balance"]) {
        document.querySelector(selector).replaceWith(template.content.querySelector(selector));
      }
    });
  });
}

function renderExposureTrainer() {
  const { shutter, aperture, iso } = state.exposureTrainer;
  const total = shutter + aperture + iso;
  const base = {
    shutter: valueFromStops(["1/4000", "1/2000", "1/1000", "1/500", "1/250", "1/125", "1/60", "1/30", "1/15", "1/8", "1/4"], shutter),
    aperture: valueFromStops(["f/16", "f/11", "f/8", "f/5.6", "f/4", "f/2.8", "f/2"], aperture),
    iso: valueFromStops(["ISO 100", "ISO 200", "ISO 400", "ISO 800", "ISO 1600", "ISO 3200", "ISO 6400"], iso)
  };
  return `
    <section class="exposure-trainer">
      <div>
        <p class="section-kicker">Hvad sker der hvis jeg ændrer denne?</p>
        <h3>Eksponering hænger sammen</h3>
        <p>Prøv hele trin i M med Sigma. Tid og blænde styrer lyset på sensoren. ISO ændrer billedets lysstyrke. Prøv at gøre tiden ét trin kortere og hæve ISO ét trin.</p>
      </div>
      <div class="trainer-readout">
        <span>${base.shutter}</span>
        <span>${base.aperture}</span>
        <span>${base.iso}</span>
      </div>
      ${renderExposureSlider("shutter", "Lukkertid", "Hurtigere", "Langsommere")}
      ${renderExposureSlider("aperture", "Blænde", "Mindre åbning", "Mere åbning")}
      ${renderExposureSlider("iso", "ISO", "Lavere ISO", "Højere ISO")}
      <div class="trainer-balance ${total === 0 ? "balanced" : ""}">
        <strong>${total === 0 ? "Samme lysstyrke" : `${Math.abs(total)} stop ${total > 0 ? "lysere" : "mørkere"}`}</strong>
        <p>${exposureAdvice(total)}</p>
      </div>
    </section>
  `;
}

function renderExposureSlider(key, label, leftLabel, rightLabel) {
  const value = state.exposureTrainer[key];
  return `
    <label class="exposure-slider">
      <span>${label}</span>
      <input data-exposure-control="${key}" type="range" min="-3" max="3" step="1" value="${value}" />
      <small>${leftLabel} · ${rightLabel}</small>
    </label>
  `;
}

function valueFromStops(values, stops) {
  const baseIndex = Math.floor(values.length / 2);
  const index = Math.max(0, Math.min(values.length - 1, baseIndex + stops));
  return values[index];
}

function exposureAdvice(total) {
  if (total === 0) return "Du har balanceret ændringerne. Billedet bør blive cirka lige lyst, men bevægelse, dybdeskarphed og støj ændrer sig.";
  if (total > 0) return "Billedet bliver lysere. For samme lysstyrke, vælg hurtigere lukkertid, mindre blændeåbning eller lavere ISO.";
  return "Billedet bliver mørkere. For samme lysstyrke, vælg længere lukkertid, større blændeåbning eller højere ISO.";
}

function lessonProcedureIds(lessonId) {
  return {
    av: ["setAvMode","setMinimum","setCompensation","setIso"],
    shutter: ["setManualMode", "setShutter"],
    aperture: ["setAvMode", "setAperture"],
    iso: ["setIso"],
    focus: ["setAiServo", "setOneShot", "setLensManualFocus"],
    distance: ["setLensStabilizationOn", "setLensManualFocus"],
    modes: ["setProgramMode", "setAvMode", "setTvMode", "setManualMode", "setBulbMode"],
    metering: ["setSpotMetering"],
    "long-exposure": ["setBulbMode", "setShutter"]
  }[lessonId] || ["setManualMode"];
}

function renderEquipment() {
  stopCamera3D?.();
  stopCamera3D = null;
  const content = document.querySelector("#content");
  setSearchVisibility(false);
  updateTab("");
  const controls = state.equipment.cameras[0]?.controlsReference || [];
  content.innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <p class="section-kicker">Mit udstyr</p>
        <h2>Forudindlæst kit</h2>
      </div>
      <div class="equipment-list">
        ${state.equipment.cameras.map((item) => `<article><strong>${item.brand} ${item.model}</strong><p>APS-C · crop ${item.sensor.cropFactor} · ${item.capabilities.maxMechanicalFps} fps</p></article>`).join("")}
        ${state.equipment.lenses.map((item) => `<article><strong>${item.brand} ${item.model}</strong><p>${item.stabilization ? "Med IS" : "Uden IS"} · nærgrænse ${item.minimumFocusM.toLocaleString("da")} m · ${item.notes[0]}</p></article>`).join("")}
        ${state.equipment.flashes.map((item) => `<article><strong>${item.brand} ${item.model}</strong><p>E-TTL · synk op til 1/250 uden HSS</p></article>`).join("")}
      </div>
      ${controls.length ? `
        <div class="panel-header">
          <p class="section-kicker">Rundt om kameraet</p>
          <h2>3D-model</h2>
        </div>
        <p class="controls-intro">Træk for at rotere, knib eller rul for at zoome, og tryk på et markeret punkt for at se, hvad det gør. Objektivet er udeladt — modellen viser kun huset.</p>
        <div class="camera3d-wrap">
          <canvas class="camera3d-canvas" aria-label="3D-model af Canon EOS 80D"></canvas>
        </div>
        <div id="camera3d-explanation" class="setting-explanation" aria-live="polite"></div>
        <div class="panel-header">
          <p class="section-kicker">Når du står med kameraet</p>
          <h2>Knapperne på dit kamera</h2>
        </div>
        <p class="controls-intro">Slå op her, hvis en guide siger "tryk ISO-knappen" eller "drej programhjulet", og du er i tvivl om hvilken knap eller hjul det er.</p>
        <div class="guide-list">
          ${controls.map((c) => `
            <details>
              <summary>${c.label}</summary>
              ${renderControlDetails(c)}
            </details>
          `).join("")}
        </div>
      ` : ""}
    </section>
  `;
  if (controls.length) initEquipmentCamera3D(controls);
}

function renderControlDetails(c) {
  return `
    <p class="control-symbol"><strong>Sådan ser den ud:</strong> ${c.symbol}</p>
    <p><strong>Placering:</strong> ${c.location}</p>
    ${c.detail ? `<p><strong>Godt at vide:</strong> ${c.detail}</p>` : ""}
    <p><strong>Bruges til:</strong> ${c.purpose}</p>
  `;
}

function initEquipmentCamera3D(controls) {
  const canvas = document.querySelector(".camera3d-canvas");
  if (!canvas) return;
  import("./lib/camera3d.js")
    .then(({ initCamera3D }) => {
      if (document.querySelector(".camera3d-canvas") !== canvas) return;
      stopCamera3D = initCamera3D(canvas, controls, {
        onSelect: (control) => {
          const target = document.querySelector("#camera3d-explanation");
          if (target) target.innerHTML = `<strong>${control.label}</strong>${renderControlDetails(control)}`;
        }
      });
      if (!stopCamera3D) showCamera3DFallback(canvas);
    })
    .catch(() => showCamera3DFallback(canvas));
}

function showCamera3DFallback(canvas) {
  canvas.closest(".camera3d-wrap")?.insertAdjacentHTML(
    "beforeend",
    `<p class="camera3d-fallback">3D-visning kunne ikke indlæses her — brug listen herunder i stedet.</p>`
  );
}

function renderResultCard(result, index) {
  if (result.type === "preset") return renderPresetCard(result.item, result.score);
  const recommendation = buildRecommendation(result.item, state.equipment, { ...state.context, classification: state.activeClassification, presetInfluence: result.presetInfluence });
  state.currentCards.set(result.item.id,recommendation);
  const problems = state.activeClassification.matches.filter(t=>t.type==="problem");
  return `
    <article class="result-card" data-result-index="${index}">
      <div class="card-title-row">
        <div>
          ${recommendation.presetUsed ? `<p class="badge">Dit preset påvirker guiden</p>` : ""}
          <h3>${result.item.title}</h3>
        </div>
        <button data-open-result="${result.item.id}">${recommendation.assessment?.blocked ? "Se muligheder" : "Åbn"}</button>
      </div>
      ${result.item.warning ? `<p class="warning">${result.item.warning}</p>` : ""}
      ${result.matched?.length ? `<p class="matches">${result.matched.join(" · ")}${result.missing.length ? `<br>Uden direkte match på ${result.missing.join(", ")}` : ""}</p>` : ""}
      ${index===0 || recommendation.assessment?.blocked ? renderFieldCheck(recommendation.assessment,false) : ""}
      ${recommendation.assessment?.blocked ? "" : `<button class="lens-choice" data-explain-lens="${result.item.id}">${recommendation.lens.brand} ${recommendation.lens.model}</button>
      <div class="settings-strip" aria-label="Kameraindstillinger">
        ${renderSettingPill("mode", recommendation.settings.mode, result.item.id)}
        ${renderSettingPill("shutter", shutterLabel(recommendation.settings), result.item.id)}
        ${renderSettingPill("aperture", recommendation.settings.aperture === "Auto" ? "Blænde Auto" : recommendation.settings.aperture, result.item.id)}
        ${renderSettingPill("iso", recommendation.settings.iso, result.item.id)}
        ${recommendation.settings.exposureCompensation ? renderSettingPill("exposureCompensation", recommendation.settings.exposureCompensation, result.item.id) : ""}
      </div>
      <div class="setting-explanation" aria-live="polite"></div>
      ${index===0 ? `<p class="first-step">${recommendation.controls[0]} ${recommendation.flash ? recommendation.settings.flash : ""}</p>
        ${problems.map(t=>`<p class="issue-hint"><strong>${t.label}</strong> · ${explainProblem(t.id,recommendation).advice[0]}</p>`).join("")}
        <button class="next-step" data-open-result="${result.item.id}" data-trouble="too-dark">For mørkt? Se næste trin →</button>` : ""}
      ${recommendation.exposurePlan ? `<p class="exposure-summary">${recommendation.exposurePlan.perFrame} pr. billede · ${recommendation.exposurePlan.total} samlet</p>` : ""}`}
    </article>
  `;
}

function renderPresetCard(preset) {
  return `
    <article class="result-card user-preset">
      <div class="card-title-row">
        <div>
          <p class="badge personal">★ MIT PRESET</p>
          <h3>${escapeHtml(preset.name)}</h3>
        </div>
      </div>
      <p>${escapeHtml(preset.notes || "Eget preset gemt lokalt.")}</p>
      ${preset.baseProfileId ? `<p class="preset-effect">Kan påvirke matchende guides som lokalt udgangspunkt.</p>` : ""}
      <div class="settings-strip">
        ${renderPresetSettings(preset.settings)}
      </div>
      <div class="quick-actions">
        <button data-edit-preset="${escapeHtml(preset.id)}">Ret navn</button>
        <button data-delete-preset="${escapeHtml(preset.id)}">Slet</button>
      </div>
    </article>
  `;
}

function renderPresetSettings(settings = {}) {
  if (settings.target || settings.mode==="P" && settings.raw) settings = {...settings,shutter:shutterLabel(settings)};
  const labels = {
    camera: "Kamera",
    lens: "Objektiv",
    focalLength: "Brændvidde",
    mode: "Program",
    shutter: "Lukkertid",
    aperture: "Blænde",
    iso: "ISO",
    focus: "Fokus",
    drive: "Serie",
    dateTime: "Dato"
  };
  const order = ["mode", "focalLength", "shutter", "aperture", "iso", "focus", "drive", "camera", "lens", "dateTime"];
  const values = order
    .filter((key) => settings[key])
    .map((key) => `<span><small>${labels[key]}</small>${escapeHtml(key === "iso" && !String(settings[key]).startsWith("ISO") ? `ISO ${settings[key]}` : settings[key])}</span>`);
  return values.length ? values.join("") : "<span>Ingen læsbare værdier</span>";
}

function renderSettingPill(key, value, profileId) {
  const display = key === "iso" && !String(value).startsWith("ISO") ? `ISO ${value}` : value;
  return `<button class="setting-pill" data-explain-setting="${key}" data-setting-value="${escapeHtml(value)}" data-profile-id="${profileId}">${escapeHtml(display)}</button>`;
}

function renderEmptyResults(query,issue,blocker) {
  const matches = state.activeClassification.matches.filter(m=>!m.implied);
  const missingSubject = matches.some(t=>t.lensId) && matches.every(t=>t.lensId || ["problem","intent"].includes(t.type));
  const hints = issue || missingSubject ? ["family","christmas","child","concert","stars","food","travel"] : [];
  const fixes = blocker?.endsWith("-conflict") ? [] : matches.filter(t=>search("",matches.filter(m=>m!==t).map(m=>m.id)).results.some(r=>r.type==="official")).slice(0,4);
  return `
    <article class="empty-state">
      <h3>${issue ? `${issue.label} · vælg motiv og lys` : missingSubject ? "Hvad vil du fotografere med objektivet?" : state.activeClassification.pending && !matches.length ? "Skriv ordet færdigt eller vælg et tag" : "Ingen sikker kombination"}</h3>
      <p>${blocker==="no-flash-conflict" ? "Søgningen beder både om blitz og om at undvære den. Fjern den modstridende tekst eller det valgte tag. Trådløs blitz, HSS og andet gardin kræver blitz." :
      blocker==="no-tripod-conflict" ? "Vælg enten stativ eller håndholdt. Fjern den anden betingelse." :
      blocker==="no-nd-conflict" ? "Vælg om du har ND-filter med, og fjern den anden betingelse." :
      blocker==="tag-conflict" ? "De valgte betingelser peger på forskellige situationer. Fjern et tag, eller præcisér motivet." :
      blocker==="flash" ? "Den valgte konfiguration har ingen blitz. Vælg Uden blitz, eller tilføj blitz, når du har den med." :
      blocker==="flash-subject" ? "Vælg hvad du vil fotografere med blitz, fx børn, gruppe eller et produkt." :
      blocker==="lens" ? "Det valgte objektiv findes ikke i den aktuelle udstyrsliste. Fjern objektivtagget for at se brugbare alternativer." :
      state.activeClassification.conflictingPlace ? "Vælg enten et sted inde eller ude." : issue || missingSubject ? "Vælg situationen, så du får trin til dit program og objektiv." : document.querySelector("[data-add-tags]") ? "Vælg et af de foreslåede tags for at gøre kombinationen færdig." : "Prøv at fjerne ét tag, eller vælg motivet først. Vi viser kun guider, der kan bruges med det valgte udstyr."}</p>
      <div class="repair">
        ${hints.map(id=>`<button data-repair="${id}">${findTermById(state.taxonomy,id).label}</button>`).join("")}
        ${fixes.map(t=>`<button data-relax="${t.id}">Prøv uden ${t.label}</button>`).join("")}
      </div>
    </article>
  `;
}

function openResult(profileId,problem,{starter=null,back=renderHome}={}) {
  const profile = state.profiles.find(item=>item.id===profileId);
  const recommendation = state.currentCards.get(profileId);
  state.selectedResult=profileId;
  setSearchVisibility(false);
  const settings = recommendation.settings;
  if (recommendation.assessment?.blocked) {
    renderConditionalGuide(profile,recommendation.assessment,back);
    return;
  }
  const symptoms = [["too-dark","For mørkt"],["noise","Grynet"],["blurry","Uskarpt"],["too-bright","For lyst"],["wrong-colors","Gule farver"],["missed-focus","Forkert fokus"],["flicker","Striber"]];
  const content = document.querySelector("#content");
  content.innerHTML = `
    <section class="panel detail-panel">
      <button class="text-button" data-action="back-home">Tilbage</button>
      <p class="section-kicker">${formatFamily(profile.family)}</p>
      <h2>${escapeHtml(starter?.title || profile.title)}</h2>
      ${starter ? `<p class="starter-intro">${escapeHtml(starter.tip)}</p>` : ""}
      ${profile.warning ? `<p class="warning">${profile.warning}</p>` : ""}
      ${renderFieldCheck(recommendation.assessment,false)}
      <p class="hero-setting">${recommendation.lens.brand} ${recommendation.lens.model}</p>
      <div class="settings-strip large">
        ${renderSettingPill("mode", recommendation.settings.mode, profile.id)}
        ${renderSettingPill("focalLength", recommendation.settings.focalLength, profile.id)}
        ${renderSettingPill("shutter", shutterLabel(recommendation.settings), profile.id)}
        ${renderSettingPill("aperture", recommendation.settings.aperture === "Auto" ? "Blænde Auto" : recommendation.settings.aperture, profile.id)}
        ${renderSettingPill("iso", recommendation.settings.iso, profile.id)}
        ${recommendation.settings.exposureCompensation ? renderSettingPill("exposureCompensation", recommendation.settings.exposureCompensation, profile.id) : ""}
      </div>
      <div class="setting-explanation detail-explanation" aria-live="polite"></div>
      <section class="dial-guide">
        <p class="section-kicker">På dit 80D · standardknapper</p>
        <ol>${recommendation.controls.map(step=>`<li>${step}</li>`).join("")}</ol>
        <p>${settings.focus} · ${settings.area} · ${settings.flash}</p>
      </section>
      ${recommendation.lightExample ? `<details class="light-example">
        <summary>Hvor meget lys kræver det?</summary>
        <p>${escapeHtml(recommendation.lightExample)}</p>
        ${recommendation.assessment ? `<ul>${recommendation.assessment.steps.map(step=>`<li>${escapeHtml(step)}</li>`).join("")}</ul>` : ""}
      </details>` : ""}
      <section class="troubleshooting">
        <h3>Efter første billede</h3>
        <div class="repair">${symptoms.map(([id,label])=>`<button data-problem="${id}" aria-pressed="false">${label}</button>`).join("")}</div>
        <div id="problem-output" aria-live="polite"></div>
      </section>
      <div class="settings-strip technique-strip">
        ${renderSettingPill("focus", recommendation.settings.focus, profile.id)}
        ${renderSettingPill("drive", recommendation.settings.drive, profile.id)}
        ${recommendation.flash ? renderSettingPill("flash", recommendation.flash.model, profile.id) : ""}
      </div>
      <p class="camera-facts">${settings.metering} · ${settings.raw} · ${settings.whiteBalance}<br>${settings.stabilization}</p>
      ${renderExposurePlan(recommendation.exposurePlan)}
      ${renderAstroShutterTool(profile, recommendation)}
      ${recommendation.scenarioDecisions.length ? `<div class="scenario-decisions"><p class="section-kicker">Sådan hænger dine tags sammen</p><ul>${recommendation.scenarioDecisions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>` : ""}
      <h3>Hurtig guide</h3>
      <ol>${recommendation.quickGuide.map((step) => `<li>${step}</li>`).join("")}</ol>
      ${recommendation.adapted ? "" : renderFieldGuide(profile)}
      ${recommendation.notes.map(note=>`<p>${note}</p>`).join("")}
      ${recommendation.technique ? `<details class="context-technique"><summary>Teknik til situationen</summary><p>${escapeHtml(recommendation.technique)}</p></details>` : ""}
      <details><summary>Kamerafakta og kilder</summary>
        <p>Værdierne er forslag til et prøvebillede. Lyset måles af kameraet. Kilder åbner online.</p>
        <p><a href="https://gdlp01.c-wss.com/gds/0/0300022720/01/EOS_80D_Instruction_Manual_EN.pdf#page=${profile.exposurePlan?.intervalSeconds?223:settings.mode==="Bulb"?204:settings.mode==="Av"?153:settings.mode==="M"?197:190}">Canon EOS 80D · instruktionsbog</a></p>
        ${recommendation.flash ? '<a href="https://downloads.canon.com/cpr/software/camera/Speedlite-430EXII.pdf#page=19">430EX II · indirekte blitz</a>' : ""}
        ${profile.warning ? '<a href="https://science.nasa.gov/eclipses/safety/">NASA · solfilter og sikkerhed</a>' : ""}
      </details>
      ${renderPhotoSources(starter,profile)}
      <h3>Vis mig præcis hvordan</h3>
      <div class="guide-list">
        ${recommendation.actions
          .filter((action) => action.steps.length)
          .map((action) => `<details><summary>${labelProcedure(action.id)}</summary><ol>${action.steps.map((step) => `<li>${step}</li>`).join("")}</ol></details>`)
          .join("")}
      </div>
      <button data-save-official="${profile.id}">Gem som mit preset</button>
    </section>
  `;
  document.querySelector('[data-action="back-home"]').addEventListener("click", () => {
    back();
    window.scrollTo(0,0);
  });
  const showProblem = id => {
    const explanation = explainProblem(id,recommendation);
    document.querySelectorAll("[data-problem]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.problem===id));
    document.querySelector("#problem-output").innerHTML=`<div class="advice-box"><strong>${explanation.title}</strong><ol>${explanation.advice.map(line=>`<li>${escapeHtml(line)}</li>`).join("")}</ol></div>`;
  };
  document.querySelectorAll("[data-problem]").forEach(button=>{
    button.addEventListener("click",()=>{
      showProblem(button.dataset.problem);
      const output=document.querySelector("#problem-output");
      if(output.getBoundingClientRect().bottom > window.innerHeight-80) document.querySelector(".troubleshooting").scrollIntoView();
    });
  });
  const initial = problem || state.activeClassification.facets.problem?.[0];
  if(initial) showProblem(initial==="trailing"?"blurry":initial);
  window.scrollTo(0,0);
  if(problem) document.querySelector(".troubleshooting").scrollIntoView();
  document.querySelector("[data-save-official]").addEventListener("click", () => {
    const name = prompt("Navn til dit preset", starter?.title || `${profile.title} - mit preset`);
    if (!name) return;
    savePreset({
      name,
      settings: recommendation.settings,
      tags: [...new Set([...state.activeClassification.matches.filter(m=>!m.implied).map(m=>m.id), ...(profile.subjects || [])])],
      notes: `Baseret på ${profile.title}`,
      baseProfileId: profile.id
    });
    state.presets = loadPresets();
    renderPresets();
    window.scrollTo(0,0);
  });
  bindResultEvents();
  bindAstroTool(profile.id);
}

function renderConditionalGuide(profile,assessment,back) {
  const content=document.querySelector("#content");
  content.innerHTML=`<section class="panel detail-panel">
    <button class="text-button" data-action="back-home">Tilbage</button>
    <h2>${escapeHtml(profile.title)}</h2>
    ${renderFieldCheck(assessment,true)}
    <div class="repair">${(assessment.alternatives || []).map(id=>{
      const term=findTermById(state.taxonomy,id);
      return `<button data-change-condition="${id}">${escapeHtml(term.label)}</button>`;
    }).join("")}</div>
  </section>`;
  content.querySelector("[data-action=back-home]").addEventListener("click",back);
  content.querySelectorAll("[data-change-condition]").forEach(button=>button.addEventListener("click",()=>{
    const active=state.activeClassification.matches.filter(term=>!term.implied).map(term=>term.id);
    state.selectedTagIds=mergeTagIds(state.taxonomy,active,[button.dataset.changeCondition]);
    state.searchText="";
    updateTab("home");
    render();
    window.scrollTo(0,0);
  }));
  window.scrollTo(0,0);
}

function renderFieldCheck(assessment,details) {
  if (!assessment) return "";
  return `<div class="field-check ${assessment.blocked ? "field-check-blocked" : ""}" data-field-check>
    <strong>${escapeHtml(assessment.title)}</strong>
    <p>${escapeHtml(details || assessment.blocked ? assessment.detail : assessment.steps[0])}</p>
    ${details ? `<ul>${assessment.steps.map(step=>`<li>${escapeHtml(step)}</li>`).join("")}</ul>` : ""}
  </div>`;
}

function renderAstroShutterTool(profile, recommendation) {
  if (!isAstroShutterProfile(profile)) return "";
  const camera = state.equipment.cameras[0];
  const lenses = state.equipment.lenses.filter((lens) => lens.roles?.some((role) => ["astro", "wide", "normal"].includes(role)));
  const selected = state.astroTool[profile.id] || {
    lensId: recommendation.lens.id,
    focalLength: parseFocalLength(recommendation.settings.focalLength) || recommendation.lens.focalLength?.min || 18
  };
  const lens = lenses.find((item) => item.id === selected.lensId) || lenses[0];
  const focal = clamp(Number(selected.focalLength) || lens.focalLength.min, lens.focalLength.min, lens.focalLength.max);
  const { maxSeconds, cautiousSeconds } = starTimes(focal,camera.sensor.cropFactor);
  return `
    <section class="astro-tool" data-astro-profile="${profile.id}">
      <div>
        <p class="section-kicker">Astro-tjek</p>
        <h3>Prøv dig frem til skarpe stjerner</h3>
        <p>Separat regnehjælp. 400-reglen giver et skøn. Start kortere og kontrollér ved 100 %. Retning og forstørrelse betyder noget.</p>
      </div>
      <label>
        Objektiv
        <select data-astro-lens>
          ${lenses.map((item) => `<option value="${item.id}" ${item.id === lens.id ? "selected" : ""}>${item.brand} ${item.model}</option>`).join("")}
        </select>
      </label>
      <label class="exposure-slider">
        <span data-focal-label>Brændvidde · ${focal} mm</span>
        <input data-astro-focal type="range" min="${lens.focalLength.min}" max="${lens.focalLength.max}" step="1" value="${focal}" />
        <small>${lens.focalLength.min}-${lens.focalLength.max}mm på ${lens.model}</small>
      </label>
      <div class="astro-readout">
        <div><span>Prøv først</span><strong data-cautious>${cautiousSeconds}s</strong></div>
        <div><span>400-regel · afrundet ned</span><strong data-limit>${maxSeconds}s</strong></div>
      </div>
      <p>Crop 1,6 ændrer billedvinklen. ${lens.model} ved <span data-field>${focal} mm svarer i udsnit til ca. ${Math.round(focal*1.6)} mm</span> på fuldformat. Brændvidde og f-tal ændres ikke af crop.</p>
    </section>
  `;
}

function bindAstroTool(profileId) {
  const tool = document.querySelector(`[data-astro-profile="${profileId}"]`);
  if (!tool) return;
  const update = () => {
    const lens = state.equipment.lenses.find((item) => item.id === tool.querySelector("[data-astro-lens]").value);
    const focal = clamp(Number(tool.querySelector("[data-astro-focal]").value), lens.focalLength.min, lens.focalLength.max);
    state.astroTool[profileId] = { lensId: lens.id, focalLength: focal };
    const times=starTimes(focal,1.6);
    tool.querySelector("[data-cautious]").textContent=times.cautiousSeconds+"s";
    tool.querySelector("[data-limit]").textContent=times.maxSeconds+"s";
    tool.querySelector("[data-focal-label]").textContent=`Brændvidde · ${focal} mm`;
    tool.querySelector("[data-field]").textContent=`${focal} mm svarer i udsnit til ca. ${Math.round(focal*1.6)} mm`;
  };
  tool.querySelector("[data-astro-lens]")?.addEventListener("change", () => {
    update();
    const rec=state.currentCards.get(profileId);
    tool.outerHTML=renderAstroShutterTool(rec.profile,rec);
    bindAstroTool(profileId);
  });
  tool.querySelector("[data-astro-focal]")?.addEventListener("input", update);
}

function isAstroShutterProfile(profile) {
  const subjects = new Set(profile.subjects || []);
  return profile.family === "astro" && !subjects.has("star-trails") && ["stars", "milky-way", "meteor-shower"].some((id) => subjects.has(id));
}

function renderExposurePlan(plan) {
  if (!plan) return "";
  return `
    <section class="exposure-plan">
      <div>
        <p class="section-kicker">Lang eksponering</p>
        <h3>Plan for hele forløbet</h3>
      </div>
      <p class="timing-note">${plan.timing}</p>
      <div class="exposure-grid">
        <div><span>Pr. billede</span><strong>${plan.perFrame}</strong></div>
        <div><span>Antal</span><strong>${plan.frames}</strong></div>
        <div><span>Interval</span><strong>${plan.interval}</strong></div>
        <div><span>Samlet tid</span><strong>${plan.total}</strong></div>
      </div>
      <p><strong>Styring</strong> ${plan.control}</p>
      <details><summary>Praktisk råd</summary><p>${plan.alternative}</p></details>
    </section>
  `;
}

function renderFieldGuide(profile) {
  if (!profile.fieldGuide) return "";
  const before = profile.fieldGuide.before || [];
  const during = profile.fieldGuide.during || [];
  return `
    <div class="field-guide">
      ${before.length ? `<section><h3>Før du tager billedet</h3><ol>${before.map((step) => `<li>${step}</li>`).join("")}</ol></section>` : ""}
      ${during.length ? `<section><h3>Når du fotograferer</h3><ol>${during.map((step) => `<li>${step}</li>`).join("")}</ol></section>` : ""}
    </div>
  `;
}

function bindAvailableTags() {
  document.querySelectorAll("[data-add-tags]").forEach(button=>{
    button.onclick=()=>addTags(button.dataset.addTags.split(","));
  });
  document.querySelectorAll("[data-switch-tag]").forEach(button=>{
    button.onclick=()=>addTags([button.dataset.switchTag]);
  });
}

function bindShellEvents() {
  bindAvailableTags();

  document.querySelectorAll("[data-remove-tag]").forEach((button) => {
    button.addEventListener("click", () => removeTag(button.dataset.removeTag));
  });

  document.querySelector('[data-action="clear-tags"]')?.addEventListener("click", clearTags);

  document.querySelector("#search-input")?.addEventListener("input", (event) => {
    state.searchText = event.currentTarget.value;
    refreshSearchComposer();
    runSearch();
  });

  document.querySelector("#search-input")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      state.searchText = event.currentTarget.value;
      commitQuery();
      event.currentTarget.blur();
      runSearch();
      refreshSearchComposer();
    }
  });

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-view]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      if (button.dataset.view === "presets") renderPresets();
      if (button.dataset.view === "learn") renderLearn();
      if (button.dataset.view === "home") renderHome();
    });
  });

  document.querySelector('[data-action="show-equipment"]')?.addEventListener("click", renderEquipment);
  document.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.addEventListener("click", () => setTheme(button.dataset.themeChoice));
  });
  document.querySelector('[data-action="toggle-ambient"]')?.addEventListener("click", toggleAmbient);
}

function readPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writePreference(key,value) {
  try { localStorage.setItem(key,value); } catch { /* Optional, e.g. a restricted file preview. */ }
}

function getInitialTheme() {
  const saved = readPreference("photoAssistant.theme");
  if (saved === "light" || saved === "dark" || saved === "red") return saved;
  const hour = new Date().getHours();
  if (hour >= 23 || hour < 6) return "red";
  if (hour >= 7 && hour < 17) return "light";
  return "dark";
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const colors = { dark: "#090b0e", light: "#f4f6f8", red: "#090000" };
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colors[state.theme] || colors.dark);
}

function setTheme(theme) {
  state.theme = theme;
  if (theme === "red") {
    state.ambientEnabled = false;
    writePreference("photoAssistant.ambientEnabled", "false");
  }
  writePreference("photoAssistant.theme", state.theme);
  applyTheme();
  render();
}

function getInitialAmbientSetting() {
  return readPreference("photoAssistant.ambientEnabled") !== "false";
}

function toggleAmbient() {
  if (state.theme === "red") return;
  state.ambientEnabled = !state.ambientEnabled;
  writePreference("photoAssistant.ambientEnabled", String(state.ambientEnabled));
  render();
}

function addTags(ids) {
  commitQuery();
  state.selectedTagIds = mergeTagIds(state.taxonomy, state.selectedTagIds, ids);
  render();
}

function commitQuery() {
  const candidate = classifyQuery(state.searchText,state.taxonomy,state.selectedTagIds);
  const explicit = candidate.matches.filter(t=>!t.implied);
  if (!explicit.length || candidate.conflictingPlace || candidate.conflict) return;
  state.selectedTagIds = mergeTagIds(state.taxonomy,[],explicit.map(t=>t.id));
  state.searchText = "";
  document.querySelector("#search-input").value="";
}

function removeTag(id) {
  state.selectedTagIds = state.selectedTagIds.filter((tagId) => tagId !== id);
  render();
}

function clearTags() {
  state.selectedTagIds = [];
  state.searchText = "";
  state.activeClassification = null;
  render();
}

function refreshSearchComposer() {
  document.querySelector(".selected-tags").innerHTML = renderSelectedTags();
  document.querySelector(".suggestion-block .quick-actions").innerHTML = renderSuggestedTags();
  bindAvailableTags();
  document.querySelectorAll("[data-remove-tag]").forEach((button) => {
    button.addEventListener("click", () => removeTag(button.dataset.removeTag));
  });
  document.querySelector('[data-action="clear-tags"]')?.addEventListener("click", clearTags);
}

function bindResultEvents() {
  document.querySelectorAll("[data-repair]").forEach(b=>b.onclick=()=>addTags([b.dataset.repair]));
  document.querySelectorAll("[data-relax]").forEach(b=>b.onclick=()=>{
    commitQuery();
    removeTag(b.dataset.relax);
  });
  document.querySelectorAll("[data-open-result]").forEach((button) => {
    button.addEventListener("click", () => openResult(button.dataset.openResult,button.dataset.trouble));
  });
  document.querySelectorAll("[data-explain-setting]").forEach((button) => {
    button.addEventListener("click", () => showSettingExplanation(button));
  });
  document.querySelectorAll("[data-explain-lens]").forEach((button) => {
    button.addEventListener("click", () => showLensExplanation(button));
  });
  document.querySelectorAll("[data-delete-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!confirm("Slet dette lokale preset?")) return;
      deletePreset(button.dataset.deletePreset);
      state.presets = loadPresets();
      renderPresets();
    });
  });
  document.querySelectorAll("[data-edit-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const preset = state.presets.find((item) => item.id === button.dataset.editPreset);
      if (!preset) return;
      const name = prompt("Nyt navn til preset", preset.name);
      if (!name) return;
      savePreset({ ...preset, name });
      state.presets = loadPresets();
      renderPresets();
    });
  });
}

function runSearch() {
  renderHome();
}

function showSettingExplanation(button) {
  const profile = state.profiles.find((item) => item.id === button.dataset.profileId);
  if (!profile) return;
  const recommendation = state.currentCards.get(profile.id);
  const key = button.dataset.explainSetting;
  const value = button.dataset.settingValue;
  const target = button.closest(".result-card, .detail-panel")?.querySelector(".setting-explanation");
  if (!target) return;
  target.innerHTML = renderSettingExplanation(key, recommendation, value);
}

function showLensExplanation(button) {
  const profile = state.profiles.find((item) => item.id === button.dataset.explainLens);
  if (!profile) return;
  const recommendation = state.currentCards.get(profile.id);
  const target = button.closest(".result-card")?.querySelector(".setting-explanation");
  if (!target) return;
  target.innerHTML = `
    <strong>Hvorfor dette objektiv?</strong>
    <p>${explainLensChoice(recommendation)}</p>
  `;
}

function renderSettingExplanation(key, recommendation, fallbackValue = "") {
  const value = key==="shutter" ? shutterLabel(recommendation.settings) : recommendation.settings[key] || fallbackValue;
  const explanations = {
    mode: explainMode(value, recommendation),
    focalLength: explainFocalLength(value, recommendation),
    shutter: explainShutter(value, recommendation),
    aperture: explainAperture(value, recommendation),
    iso: explainIso(value, recommendation),
    exposureCompensation: explainExposureCompensation(value, recommendation),
    focus: explainFocus(value, recommendation),
    drive: explainDrive(value, recommendation),
    flash: recommendation.actions.find(a=>a.id==="setFlash")?.steps.join(" ")
  };
  return `
    <strong>${settingLabel(key)}: ${key === "iso" && !String(value).startsWith("ISO") ? `ISO ${value}` : value}</strong>
    <p>${explanations[key] || "Denne værdi er valgt ud fra scenariets tags og dit udstyr."}</p>
  `;
}

function explainMode(value, recommendation) {
  const map = {
    P: "P lader kameraet vælge både blænde og lukkertid. Det passer bedst, når øjeblikket er vigtigere end en bestemt teknisk effekt.",
    Av: `Av betyder blændeprioritet. Du vælger ${recommendation.settings.aperture}, fordi dybdeskarphed og lysindtag er vigtigst her. Kameraet vælger lukkertiden, men hold øje med at den ikke bliver langsommere end anbefalingen.`,
    Tv: `Tv betyder lukkertidsprioritet. Du vælger ${recommendation.settings.shutter}, fordi bevægelsen er det vigtigste at styre. Kameraet vælger blænden.`,
    M: `M låser både ${recommendation.settings.shutter} og ${recommendation.settings.aperture}. Det er bedst, når scenen skifter lys, men billedets bevægelse og dybdeskarphed ikke må flytte sig.`,
    Bulb: "Bulb bruges, når eksponeringen skal være længere end kameraets normale 30 sekunder. Brug stativ og Canon Camera Connect eller fjernudløser."
  };
  return map[value] || "Programmet er valgt efter hvor meget kontrol scenariet kræver.";
}

function explainFocalLength(value, recommendation) {
  const focal = parseFocalLength(value);
  const lens = recommendation.lens;
  if (recommendation.profile.family === "astro" && focal) {
    return `${focal} mm på 80D giver samme billedvinkel som ca. ${Math.round(focal*1.6)} mm på fuldformat. Ved stjerner kræver længere brændvidde typisk kortere tid for at undgå spor.`;
  }
  const isPortrait = recommendation.profile.family === "portræt" || (recommendation.profile.conditions?.style || []).includes("portrait");
  if (isPortrait) {
    return lens.roles?.includes("telephoto")
      ? `${value} bruges til at holde et roligt, flatterende perspektiv uden forvrængede ansigtstræk. Den længere brændvidde giver samtidig en blødere baggrund end et bredere objektiv ville.`
      : `${value} holder ansigtet uforvrænget uden at stå for tæt på. Øg afstanden til baggrunden for at gøre den blødere.`;
  }
  if (lens.roles?.includes("telephoto")) return `${value} bruges for at komme tættere på motivet uden at gå tættere fysisk. Det er især vigtigt ved dyr, sport, måne og detaljer langt væk.`;
  if (lens.roles?.includes("wide")) return `${value} giver et bredere udsnit. Det er godt når miljøet, himlen, bygningen eller landskabet skal være en del af billedet.`;
  return `${value} er valgt som et praktisk udsnit til situationen: tæt nok på motivet, men stadig med nok omgivelser til at billedet giver mening.`;
}

function explainShutter(value, recommendation) {
  const text = String(value);
  if (["Av","P"].includes(recommendation.settings.mode)) return `Kameraet vælger tiden. ${recommendation.controls[2]} Ved 1/250 viser søgeren 250. Tryk halvt ned og kontrollér før billedet.`;
  if (text.endsWith("s") && !text.includes("/")) {
    if (recommendation.profile.family === "astro") return `${value} betyder, at kameraet samler lys i flere sekunder. Det er nødvendigt for stjerner, men hvis tiden bliver for lang, når stjernerne at flytte sig på billedet. Start her og gå kortere, hvis prikkerne bliver til streger.`;
    return `${value} er lang tid for et foto. Brug stativ eller fast støtte. Her er pointen enten mere lys eller at bevægelse bliver tegnet, fx vand, trafiklys eller natstemning.`;
  }
  return `${value} er valgt for at styre bevægelse. Tallet betyder, hvor kort øjeblik kameraet ser. Hvis motivet stadig bliver sløret, skal tiden være kortere, fx fra 1/250 til 1/500.`;
}

function explainAperture(value, recommendation) {
  if (value === "Auto") return "Kameraet vælger blænden. Et blinkende lavt f-tal i Tv advarer om for lidt lys.";
  const numeric = Number(String(value).replace("f/", ""));
  if (recommendation.profile.family === "astro" && numeric <= 2.8) return `${value} åbner objektivet meget, så kameraet kan samle stjernelys hurtigere. Ulempen er, at fokus skal sidde præcist, derfor bruger guiden manuel fokus og forstørret Live View.`;
  if (numeric > 2.8 && numeric === recommendation.lens.aperture.maxAtMaxFocal) return `${value} er den største åbning ved fuld zoom på dette objektiv. Ved kortere brændvidde kan kameraet tilbyde et lavere tal. Det giver mere lys og mindre dybdeskarphed.`;
  if (numeric <= 2.8) return `${value} lukker meget lys ind. Det hjælper i mørke og giver blødere baggrund. Bagsiden er, at kun et tyndt område bliver skarpt, så fokus skal ligge på det vigtigste sted, typisk øjet.`;
  if (numeric >= 8) return `${value} giver mere dybdeskarphed. Det er godt til landskab, arkitektur, grupper eller close-up, hvor mere af billedet skal være skarpt. Det koster lys, så kameraet må bruge længere lukkertid eller højere ISO.`;
  return `${value} er et mellemvalg. Du får mere sikkerhed i fokus end ved helt åben blænde, men stadig mere lys end ved f/8 eller f/11.`;
}

function explainIso(value, recommendation) {
  const numeric = Number(String(value).replace(/\D/g, ""));
  if (!numeric) return "Auto ISO lader kameraet betale for skiftende lys. Du låser det vigtige, fx lukkertid og blænde, og kameraet hæver ISO hvis billedet ellers ville blive for mørkt.";
  if (numeric <= 200) return `ISO ${numeric} giver den reneste fil. Det vælges, når der er lys nok, eller når kameraet står stabilt og lukkertiden gerne må være længere.`;
  if (numeric >= 1600) return `ISO ${numeric} gør billedet lysere uden at samle mere lys ved samme tid og blænde. Se efter støj i skyggerne. Ved bevægelse er lidt støj ofte lettere at leve med end slør.`;
  return `ISO ${numeric} er et roligt kompromis: lidt mere hjælp end ISO 100, men stadig uden at presse filen så hårdt som ISO 3200.`;
}

function explainExposureCompensation(value, recommendation) {
  const action = recommendation.actions.find(a=>a.id==="setCompensation");
  return `Plus gør motivet lysere, minus gør det mørkere. ${action?.steps.join(" ") || "Brug lysmåleren som reference i M med fast ISO."}`;
}

function explainFocus(value, recommendation) {
  const text = String(value).toLowerCase();
  if (isAstroShutterProfile(recommendation.profile)) return "Ved stjerner er autofokus upålidelig. Sæt objektivet til MF, brug Live View, forstør en klar stjerne og drej fokusringen langsomt, til stjernen er mindst mulig.";
  if (text.includes("ai servo")) return "AI Servo følger motivet, mens afstanden ændrer sig. Brug det til børn, dyr, sport og folk der bevæger sig mod eller væk fra dig.";
  if (text.includes("manuel") || text.includes("mf")) return "Manuel fokus bruges, når kameraets autofokus let bliver snydt, eller når du vil låse fokus helt fast før billedet.";
  return "One Shot låser fokus på et stille motiv. Brug det til portrætter, landskab, arkitektur og andre situationer hvor motivet ikke flytter afstand.";
}

function explainDrive(value, recommendation) {
  const text = String(value).toLowerCase();
  if (text.includes("intervaltimer")) return "Intervallet går fra start til start. Sæt antal til 00 ved mere end 99 billeder og stop selv.";
  if (text.includes("continuous") || text.includes("serie") || text.includes("high-speed")) return "Serieoptagelse giver flere chancer i bevægelse. Tag korte serier, så du ikke fylder kortet med næsten ens billeder.";
  if (text.includes("2 sek")) return "2 sekunders selvudløser fjerner rystelsen fra din finger. Det er nyttigt på stativ, ved lange lukkertider og ved astro.";
  if (text.includes("canon camera connect")) return "Canon Camera Connect bruges som fjernudløser, så kameraet ikke bevæger sig, når du starter billedet.";
  return "Single betyder ét billede ad gangen. Det passer til rolige motiver, hvor timing og komposition er vigtigere end mange billeder i træk.";
}

function explainLensChoice(recommendation) {
  const ranked = rankLenses(recommendation.profile, state.equipment, state.activeClassification);
  const alternative = ranked.find((item) => item.feasible && item.coversFocal && item.lens.id !== recommendation.lens.id)?.lens;
  const roles = recommendation.lens.roles || [];
  const main = roles.includes("low-light")
    ? `${recommendation.lens.model} er valgt, fordi den samler mest lys i dit kit. Det hjælper især i mørke, indendørs, astro og scene.`
    : roles.includes("telephoto")
      ? `${recommendation.lens.model} er valgt, fordi scenariet kræver rækkevidde til et motiv på afstand.`
      : roles.includes("wide")
        ? `${recommendation.lens.model} er valgt, fordi scenariet har brug for bredt udsnit, miljø eller himmel.`
        : `${recommendation.lens.model} passer bedst til scenariets afstand, lys og udsnit.`;
  if (!alternative) return main;
  return `${main} Alternativ: ${alternative.model}, hvis du hellere vil ${alternativeReason(alternative, recommendation.lens)}.`;
}

function alternativeReason(alternative, selected) {
  const roles = alternative.roles || [];
  if (roles.includes("walkaround")) return "have en lettere standardzoom og lidt mere fleksibel rækkevidde";
  if (roles.includes("telephoto")) return "komme tættere på motivet på afstand";
  if (roles.includes("low-light")) return "prioritere mest muligt lys frem for rækkevidde";
  if (roles.includes("close-up")) return "gå tættere på små detaljer med dit nuværende kit";
  return "prioritere en anden brændvidde eller vægt";
}

function parseFocalLength(value) {
  const match = String(value || "").match(/\d+/);
  return match ? Number(match[0]) : null;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Familier er små bogstaver i data, så de kan sammenlignes og testes uden
// tvivl om stavemåde. Overskriften i brugerfladen får stort begyndelsesbogstav.
function formatFamily(family) {
  const text = String(family || "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function settingLabel(key) {
  return {
    mode: "Program",
    focalLength: "Brændvidde",
    shutter: "Lukkertid",
    aperture: "Blænde",
    iso: "ISO",
    exposureCompensation: "Eksponeringskompensation",
    focus: "Fokus",
    drive: "Optagelse",
    flash: "Flash"
  }[key] || key;
}

function setSearchVisibility(visible) {
  document.querySelector(".search-hero")?.toggleAttribute("hidden", !visible);
}

function renderBootError(error) {
  app.innerHTML = `
    <main class="boot-error">
      <section class="panel">
        <p class="eyebrow">Photo Assistant</p>
        <h1>Appen kunne ikke starte</h1>
        <p>En af de lokale datafiler kunne ikke læses. Prøv at åbne appen igen, når der er net, så den kan hente en frisk kopi.</p>
        <details>
          <summary>Teknisk besked</summary>
          <p>${escapeHtml(error?.message || "Ukendt fejl")}</p>
        </details>
      </section>
    </main>
  `;
}

function setupWakeLock() {
  requestWakeLock();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) requestWakeLock();
  });
}

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    wakeLock = null;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function labelsForExif(key) {
  return {camera:"Kamera",lens:"Objektiv",dateTime:"Dato"}[key] || settingLabel(key);
}

async function handleExifImport(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const output = document.querySelector("#exif-output");
  if (/\.(cr3|raw)$/i.test(file.name)) {
    output.innerHTML = `
      <div class="advice-box">
        <strong>Formatet kan ikke læses lokalt</strong>
        <p>EOS 80D optager ikke CR3, så det er nok en fil fra et andet kamera. Appen kan læse EXIF fra JPEG, TIFF og Canon CR2 (RAW fra EOS 80D).</p>
      </div>
    `;
    return;
  }
  if (!/jpe?g|tiff?/i.test(file.type) && !/\.(jpe?g|tiff?|cr2)$/i.test(file.name)) {
    output.innerHTML = `
      <div class="advice-box">
        <strong>Formatet kan ikke læses lokalt</strong>
        <p>Appen kan læse EXIF fra JPEG, TIFF og Canon CR2 (RAW). HEIC fra iPhone skal eksporteres som JPEG, før appen kan gemme det som preset.</p>
      </div>
    `;
    return;
  }
  let exif = {};
  try {
    exif = await readExifFromFile(file);
  } catch {
    output.innerHTML = `
      <div class="advice-box">
        <strong>Billedet kunne ikke læses</strong>
        <p>Prøv en JPEG/TIFF med EXIF-data. Appen sender ikke billedet nogen steder.</p>
      </div>
    `;
    return;
  }
  if (!Object.values(exif).some(Boolean)) {
    output.textContent="Ingen læsbare EXIF-data i billedet.";
    return;
  }
  output.innerHTML = `
    <div class="advice-box">
      <strong>Fundet i billedet</strong>
      <p>${Object.entries(exif)
        .filter(([, value]) => value)
        .map(([key, value]) => `${labelsForExif(key)} · ${escapeHtml(value)}`)
        .join(" · ") || "Ingen EXIF-data fundet."}</p>
      <button id="save-exif-preset">Gem som mit preset</button>
    </div>
  `;
  document.querySelector("#save-exif-preset").addEventListener("click", () => {
    const name = prompt("Navn til preset", file.name.replace(/\.[^.]+$/, ""));
    if (!name) return;
    savePreset({ name, settings: exif, tags: [], notes: "Importeret lokalt fra EXIF" });
    state.presets = loadPresets();
    renderPresets();
    window.scrollTo(0,0);
  });
}

function labelProcedure(key) {
  const labels = {
    setMinimum: "Minimumstid med Auto ISO",
    setAeb: "Indstil eksponeringsserie (AEB)",
    setCompensation: "Justér lysstyrken",
    setImage: "Lysmåling, RAW og hvidbalance",
    setArea: "Vælg AF-område i søgeren",
    setIS: "Stabilisér objektivet",
    setFlash: "Brug Speedlite 430EX II",
    setManualMode: "Sæt kameraet i M",
    setAvMode: "Sæt kameraet i Av",
    setTvMode: "Sæt kameraet i Tv",
    setProgramMode: "Sæt kameraet i P",
    setBulbMode: "Sæt kameraet i Bulb",
    setFocalLength: "Vælg objektiv og brændvidde",
    setShutter: "Indstil lukkertid",
    setAperture: "Indstil blænde",
    setIso: "Indstil ISO",
    setSpotMetering: "Vælg spotmåling",
    setAntiFlicker: "Slå Anti-flicker til",
    setAiServo: "Vælg AI Servo",
    setOneShot: "Vælg One Shot",
    setHighSpeedContinuous: "Vælg serieoptagelse",
    setDriveMode: "Indstil enkeltbillede eller serie",
    useLiveViewForAstro: "Fokusér med Live View",
    use80dIntervalTimer: "Brug 80D intervaltimer",
    useCanonCameraConnect: "Brug Canon Camera Connect",
    setLensStabilizationOn: "Slå IS til på objektivet",
    setLensManualFocus: "Sæt objektivet til MF"
  };
  return labels[key] || key;
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Kunne ikke hente ${path}`);
  return response.json();
}

let waitingUpdate = null;
let updateError = false;
let applyingUpdate = false;

function renderUpdateNotice() {
  const notice = document.querySelector("#update-note");
  if (!notice) return;
  if (updateError) {
    notice.textContent = "Offlinekopien kunne ikke gemmes. Prøv at genindlæse med net.";
    return;
  }
  notice.innerHTML = waitingUpdate ? `<div class="update-banner"><p>En ny version er klar.</p>
    <button data-update-app>${applyingUpdate ? "Opdaterer …" : "Opdatér Fotohjælper"}</button></div>` : "";
  const button=notice.querySelector("[data-update-app]");
  if (!button) return;
  button.disabled=applyingUpdate;
  button.addEventListener("click",()=>{
    if (!waitingUpdate || applyingUpdate) return;
    applyingUpdate=true;
    renderUpdateNotice();
    try {
      sessionStorage.setItem("photoAssistant.updateSearch",JSON.stringify({
        text:state.searchText, tags:state.selectedTagIds
      }));
    } catch { /* Presets are stored independently. */ }
    waitingUpdate.postMessage({type:"activate-photo-update"});
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if (applyingUpdate) window.location.reload();
  });
  navigator.serviceWorker.register(new URL("../service-worker.js",import.meta.url),{updateViaCache:"none"})
    .then(reg=>{
      const ready = () => {
        if (!navigator.serviceWorker.controller || !reg.waiting) return;
        waitingUpdate=reg.waiting;
        renderUpdateNotice();
      };
      ready();
      reg.addEventListener("updatefound",()=>reg.installing?.addEventListener("statechange",ready));
    })
    .catch(()=>{updateError=true;renderUpdateNotice();});
}

function restoreUpdateSearch() {
  try {
    const key="photoAssistant.updateSearch";
    const saved=JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    if (!saved || !Array.isArray(saved.tags)) return;
    state.selectedTagIds=mergeTagIds(state.taxonomy,[],saved.tags);
    state.searchText=typeof saved.text==="string"?saved.text:"";
  } catch { /* No pending search to restore. */ }
}
