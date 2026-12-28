// Static file preview, built with plain Node. No HTTP, SW or dependency installation.
// Uses an import map so shared modules (including Three) are loaded exactly once.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
const read = file=>readFileSync(file,"utf8");
const modules = ["src/main.js", ...["lib","vendor"].flatMap(dir=>
  readdirSync("src/"+dir).filter(f=>f.endsWith(".js")).map(f=>`src/${dir}/${f}`))];
const imports = {};
for(const file of modules) {
  let js = read(file);
  if(file==="src/main.js") {
    js = js.replace(/fetchJson\(new URL\("(\.\/data\/[^"]+)", import\.meta\.url\)\)/g,
      (_,path)=>JSON.stringify(JSON.parse(read(posix.join("src",path)))));
    if(js.includes('fetchJson(new URL')) throw new Error("Unbundled data");
    js=js.replace("    registerServiceWorker();","").replace("    setupWakeLock();","");
  }
  js = js.replaceAll("photoAssistant.", "photoAssistant.test80d.")
    .replace(/(\bfrom\s*|\bimport\(\s*)["'](\.\.?\/[^"']+\.js)["']/g,(_,prefix,path)=>{
      const target=posix.join(posix.dirname(file),path);
      if(!modules.includes(target)) throw new Error(target);
      return prefix+JSON.stringify(target);
    });
  imports[file]="data:text/javascript;base64,"+Buffer.from(js).toString("base64");
}
const html = read("index.html")
  .replace(/^\s*<link [^>]+>/gm,"")
  .replace("</head>",()=>`<style>${read("src/styles.css")}</style></head>`)
  .replace('<div id="app" class="app-shell"></div>', '<div id="app" class="app-shell">Åbn filen i en nyere browser med JavaScript. Hvis forhåndsvisningen ikke starter, brug den lokale ZIP.</div>')
  .replace('<script type="module" src="./src/main.js"></script>',()=>`<script type="importmap">${JSON.stringify({imports})}</script>
    <script type="module">import "src/main.js";</script>
    <!-- ${read("src/vendor/three.LICENSE.txt")} -->`);
writeFileSync(process.argv[2] || "Fotohjaelper-80D.html",html);
