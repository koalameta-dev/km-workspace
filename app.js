const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }
};

const KEYS = {
  snippets: "pw.snippets.v1",
  mdDocs: "pw.mdDocs.v1",
  mdActive: "pw.mdActive.v1",
  notes: "pw.notes.v1",
  svg: "pw.svg.v1",

  // Local-only FluxMo scratchpad
  fluxDocs: "pw.fluxmo.docs.v1",
  fluxActive: "pw.fluxmo.active.v1"
};

function nowStamp() {
  return new Date().toISOString();
}

function uid() {
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}

/* ---------------- Tabs ---------------- */
const tabs = [...document.querySelectorAll(".tab")];
const panels = {
  code: document.getElementById("tab-code"),
  md: document.getElementById("tab-md"),
  notes: document.getElementById("tab-notes"),
  svg: document.getElementById("tab-svg"),
  run: document.getElementById("tab-run"),
  fluxmo: document.getElementById("tab-fluxmo"),
};

function openTab(name) {
  tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  Object.entries(panels).forEach(([k, el]) => el.classList.toggle("active", k === name));
  setTimeout(() => {
    codeCM.refresh();
    mdCM.refresh();
    svgCM.refresh();
    fluxCM.refresh();
  }, 10);
}
tabs.forEach(t => t.addEventListener("click", () => openTab(t.dataset.tab)));

/* ---------------- Code Editor ---------------- */
const codeLang = document.getElementById("codeLang");
const codeFilename = document.getElementById("codeFilename");
const btnSaveCode = document.getElementById("btnSaveCode");
const snippetList = document.getElementById("snippetList");

const codeCM = CodeMirror.fromTextArea(document.getElementById("codeEditor"), {
  mode: "javascript",
  theme: "material-darker",
  lineNumbers: true,
  tabSize: 2,
  indentUnit: 2,
  viewportMargin: Infinity
});

codeCM.setValue(store.get("pw.codeScratch.v1",
`// Scratch pad
// - Save snippets on the right
// - Use "Run" tab to preview HTML builds

console.log("hello from Pocket Workspace");`
));

codeLang.addEventListener("change", () => {
  codeCM.setOption("mode", codeLang.value);
});

let snippets = store.get(KEYS.snippets, []);

function renderSnippets() {
  snippetList.innerHTML = "";
  if (!snippets.length) {
    snippetList.innerHTML = `<div class="hint">No snippets saved yet.</div>`;
    return;
  }

  for (const snip of snippets.slice().reverse()) {
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `
      <div class="cardTitle">${escapeHtml(snip.name || "Untitled")}</div>
      <div class="cardMeta">${escapeHtml(snip.lang)} • ${escapeHtml(snip.updated.slice(0,19).replace("T"," "))}</div>
      <div class="cardRow">
        <button class="smallBtn" data-act="load" data-id="${snip.id}">Load</button>
        <button class="smallBtn" data-act="run" data-id="${snip.id}">Run</button>
        <button class="smallBtn danger" data-act="del" data-id="${snip.id}">Delete</button>
      </div>
    `;
    snippetList.appendChild(el);
  }

  snippetList.querySelectorAll("button").forEach(b => {
    b.addEventListener("click", () => {
      const id = b.dataset.id;
      const act = b.dataset.act;
      const snip = snippets.find(s => s.id === id);
      if (!snip) return;

      if (act === "load") {
        codeLang.value = snip.lang;
        codeCM.setOption("mode", snip.lang);
        codeFilename.value = snip.name || "";
        codeCM.setValue(snip.content || "");
      }
      if (act === "run") {
        runPreviewFromContent(snip.content || "", snip.lang || "javascript");
        openTab("run");
      }
      if (act === "del") {
        snippets = snippets.filter(s => s.id !== id);
        store.set(KEYS.snippets, snippets);
        renderSnippets();
      }
    });
  });
}

btnSaveCode.addEventListener("click", () => {
  const lang = codeLang.value;
  const name = (codeFilename.value || "").trim() || `snippet-${lang}-${snippets.length + 1}`;
  const content = codeCM.getValue();

  const existing = snippets.find(s => s.name === name);
  if (existing) {
    existing.lang = lang;
    existing.content = content;
    existing.updated = nowStamp();
  } else {
    snippets.push({ id: uid(), name, lang, content, updated: nowStamp() });
  }
  store.set(KEYS.snippets, snippets);
  store.set("pw.codeScratch.v1", content);
  renderSnippets();
});

codeCM.on("change", () => store.set("pw.codeScratch.v1", codeCM.getValue()));

/* ---------------- Markdown ---------------- */
const mdTitle = document.getElementById("mdTitle");
const btnNewMd = document.getElementById("btnNewMd");
const btnSaveMd = document.getElementById("btnSaveMd");
const mdPreview = document.getElementById("mdPreview");

const mdCM = CodeMirror.fromTextArea(document.getElementById("mdEditor"), {
  mode: "markdown",
  theme: "material-darker",
  lineNumbers: true,
  lineWrapping: true,
  viewportMargin: Infinity
});

let mdDocs = store.get(KEYS.mdDocs, []);
let mdActiveId = store.get(KEYS.mdActive, mdDocs[0]?.id || null);

function getActiveMd() {
  return mdDocs.find(d => d.id === mdActiveId) || null;
}
function setActiveMd(doc) {
  mdActiveId = doc?.id || null;
  store.set(KEYS.mdActive, mdActiveId);
  mdTitle.value = doc?.title || "";
  mdCM.setValue(doc?.content || "");
  renderMarkdown();
}
function renderMarkdown() {
  const raw = mdCM.getValue();
  const html = marked.parse(raw);
  mdPreview.innerHTML = DOMPurify.sanitize(html);
}
mdCM.on("change", renderMarkdown);

btnNewMd.addEventListener("click", () => {
  const doc = {
    id: uid(),
    title: `md-${mdDocs.length + 1}`,
    content: `# New doc\n\nWrite stuff.\n`,
    updated: nowStamp()
  };
  mdDocs.push(doc);
  store.set(KEYS.mdDocs, mdDocs);
  setActiveMd(doc);
});

btnSaveMd.addEventListener("click", () => {
  let doc = getActiveMd();
  if (!doc) {
    doc = { id: uid(), title: "md-1", content: "", updated: nowStamp() };
    mdDocs.push(doc);
  }
  doc.title = (mdTitle.value || "").trim() || "Untitled";
  doc.content = mdCM.getValue();
  doc.updated = nowStamp();
  store.set(KEYS.mdDocs, mdDocs);
  store.set(KEYS.mdActive, doc.id);
  mdTitle.blur();
});

(function initMd(){
  if (!mdDocs.length) {
    mdDocs = [{
      id: uid(),
      title: "Welcome",
      content: `# Pocket Workspace\n\n- Markdown on the left\n- Preview on the right\n\nTry:\n\n\`\`\`js\nconsole.log("hey");\n\`\`\`\n`,
      updated: nowStamp()
    }];
    store.set(KEYS.mdDocs, mdDocs);
  }
  mdActiveId = store.get(KEYS.mdActive, mdDocs[0].id);
  setActiveMd(getActiveMd() || mdDocs[0]);
})();

/* ---------------- Notes ---------------- */
const notesArea = document.getElementById("notesArea");
notesArea.value = store.get(KEYS.notes, "");
notesArea.addEventListener("input", () => store.set(KEYS.notes, notesArea.value));

/* ---------------- SVG ---------------- */
const btnSvgNew = document.getElementById("btnSvgNew");
const btnSvgFormat = document.getElementById("btnSvgFormat");
const btnSvgDownload = document.getElementById("btnSvgDownload");
const btnAddRect = document.getElementById("btnAddRect");
const btnAddCircle = document.getElementById("btnAddCircle");
const btnAddText = document.getElementById("btnAddText");
const svgStage = document.getElementById("svgStage");
const svgW = document.getElementById("svgW");
const svgH = document.getElementById("svgH");
const btnSvgResize = document.getElementById("btnSvgResize");

const svgCM = CodeMirror.fromTextArea(document.getElementById("svgEditor"), {
  mode: "xml",
  theme: "material-darker",
  lineNumbers: true,
  lineWrapping: true,
  viewportMargin: Infinity
});

function defaultSvg(w=960,h=456){
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>
  <text x="${Math.round(w*0.06)}" y="${Math.round(h*0.18)}" font-family="system-ui, -apple-system, Segoe UI, Roboto" font-size="${Math.max(22, Math.round(h*0.08))}" fill="#111">
    SVG playground
  </text>
</svg>`;
}
function setSvgText(text){
  svgCM.setValue(text);
  store.set(KEYS.svg, { content: text });
  renderSvg();
}
function renderSvg(){
  const raw = svgCM.getValue();
  svgStage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.innerHTML = raw;

  const svg = wrap.querySelector("svg");
  if (!svg) {
    svgStage.innerHTML = `<div class="hint">No &lt;svg&gt; root found.</div>`;
    return;
  }

  const w = svg.getAttribute("width") || svgW.value;
  const h = svg.getAttribute("height") || svgH.value;
  svgW.value = parseInt(w, 10) || svgW.value;
  svgH.value = parseInt(h, 10) || svgH.value;

  svgStage.appendChild(svg);
  tryAttachDragging(svg);
}
function tryAttachDragging(svgEl){
  try { SVG(svgEl); } catch { return; }

  const draggableTags = ["rect","circle","ellipse","text","image"];
  const nodes = svgEl.querySelectorAll(draggableTags.join(","));
  nodes.forEach(n => {
    n.style.cursor = "grab";
    let start = null;

    n.addEventListener("pointerdown", (e) => {
      n.setPointerCapture(e.pointerId);
      n.style.cursor = "grabbing";
      const pt = svgEl.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const loc = pt.matrixTransform(svgEl.getScreenCTM().inverse());

      start = {
        x: loc.x,
        y: loc.y,
        attrX: parseFloat(n.getAttribute("x") || "0"),
        attrY: parseFloat(n.getAttribute("y") || "0"),
        cx: parseFloat(n.getAttribute("cx") || "0"),
        cy: parseFloat(n.getAttribute("cy") || "0"),
        isCircleLike: (n.tagName === "circle" || n.tagName === "ellipse"),
        isText: (n.tagName === "text")
      };
    });

    n.addEventListener("pointermove", (e) => {
      if (!start) return;
      const pt = svgEl.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const loc = pt.matrixTransform(svgEl.getScreenCTM().inverse());
      const dx = loc.x - start.x;
      const dy = loc.y - start.y;

      if (start.isCircleLike) {
        n.setAttribute("cx", (start.cx + dx).toFixed(2));
        n.setAttribute("cy", (start.cy + dy).toFixed(2));
      } else if (start.isText) {
        n.setAttribute("x", (start.attrX + dx).toFixed(2));
        n.setAttribute("y", (start.attrY + dy).toFixed(2));
      } else {
        n.setAttribute("x", (start.attrX + dx).toFixed(2));
        n.setAttribute("y", (start.attrY + dy).toFixed(2));
      }
    });

    n.addEventListener("pointerup", () => {
      if (!start) return;
      start = null;
      n.style.cursor = "grab";
      const updated = new XMLSerializer().serializeToString(svgEl);
      svgCM.setValue(updated);
      store.set(KEYS.svg, { content: updated });
    });
  });
}

svgCM.on("change", () => {
  const raw = svgCM.getValue();
  store.set(KEYS.svg, { content: raw });
  window.clearTimeout(window.__svgT);
  window.__svgT = window.setTimeout(renderSvg, 120);
});

btnSvgNew.addEventListener("click", () => {
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  setSvgText(defaultSvg(w,h));
});
btnSvgFormat.addEventListener("click", () => setSvgText(formatXml(svgCM.getValue())));
btnSvgDownload.addEventListener("click", () => downloadText("art.svg", svgCM.getValue(), "image/svg+xml"));
btnSvgResize.addEventListener("click", () => {
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  setSvgText(resizeSvgRoot(svgCM.getValue(), w, h));
});
btnAddRect.addEventListener("click", () => {
  const raw = svgCM.getValue();
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  const rect = `  <rect x="${Math.round(w*0.2)}" y="${Math.round(h*0.25)}" width="${Math.round(w*0.25)}" height="${Math.round(h*0.25)}" rx="18" fill="#0CC0DF"/>\n`;
  setSvgText(insertBeforeCloseSvg(raw, rect));
});
btnAddCircle.addEventListener("click", () => {
  const raw = svgCM.getValue();
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  const c = `  <circle cx="${Math.round(w*0.7)}" cy="${Math.round(h*0.55)}" r="${Math.round(Math.min(w,h)*0.10)}" fill="#111111" opacity="0.85"/>\n`;
  setSvgText(insertBeforeCloseSvg(raw, c));
});
btnAddText.addEventListener("click", () => {
  const raw = svgCM.getValue();
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  const t = `  <text x="${Math.round(w*0.2)}" y="${Math.round(h*0.8)}" font-family="system-ui, -apple-system, Segoe UI, Roboto" font-size="28" fill="#111">Hello</text>\n`;
  setSvgText(insertBeforeCloseSvg(raw, t));
});

(function initSvg(){
  const saved = store.get(KEYS.svg, null);
  if (saved?.content) svgCM.setValue(saved.content);
  else svgCM.setValue(defaultSvg(960,456));
  renderSvg();
})();

/* ---------------- Run Preview ---------------- */
const runFrame = document.getElementById("runFrame");
const btnRunFromCode = document.getElementById("btnRunFromCode");
const btnRunReset = document.getElementById("btnRunReset");

btnRunFromCode.addEventListener("click", () => runPreviewFromContent(codeCM.getValue(), codeLang.value));
btnRunReset.addEventListener("click", () => {
  runFrame.srcdoc = `<html><body style="font-family:system-ui;padding:20px">
  <h3>Preview reset.</h3>
  <p>Go to the Code tab, paste HTML/CSS/JS, then hit “Run from Code tab”.</p>
  </body></html>`;
});

function runPreviewFromContent(content, lang){
  if (lang === "htmlmixed") { runFrame.srcdoc = content; return; }
  if (lang === "css") {
    runFrame.srcdoc = `<!doctype html><html><head><style>${content}</style></head>
      <body><div class="box">CSS Preview</div></body></html>`;
    return;
  }
  if (lang === "javascript") {
    runFrame.srcdoc = `<!doctype html><html><body>
      <pre id="log" style="font-family:ui-monospace, SFMono-Regular, Menlo, monospace; white-space:pre-wrap;"></pre>
      <script>
        const logEl = document.getElementById('log');
        const oldLog = console.log;
        console.log = (...a)=>{ oldLog(...a); logEl.textContent += a.join(' ') + "\\n"; };
        try { ${content} } catch (e) { console.log("ERROR:", e.message); }
      </script>
    </body></html>`;
    return;
  }
  runFrame.srcdoc = `<html><body style="font-family:system-ui;padding:20px">
    <h3>Nothing to run for mode: ${escapeHtml(lang)}</h3>
    <pre style="white-space:pre-wrap">${escapeHtml(content)}</pre>
  </body></html>`;
}

/* ---------------- FluxMo (LOCAL ONLY) ---------------- */
const fluxmoTitle = document.getElementById("fluxmoTitle");
const btnFluxmoNew = document.getElementById("btnFluxmoNew");
const btnFluxmoSave = document.getElementById("btnFluxmoSave");
const btnFluxmoWipe = document.getElementById("btnFluxmoWipe");
const fluxmoList = document.getElementById("fluxmoList");

const fluxmoTemplate = document.getElementById("fluxmoTemplate");
const btnFluxmoInsert = document.getElementById("btnFluxmoInsert");

const fluxCM = CodeMirror.fromTextArea(document.getElementById("fluxmoEditor"), {
  mode: "markdown",
  theme: "material-darker",
  lineNumbers: true,
  lineWrapping: true,
  viewportMargin: Infinity
});

let fluxDocs = store.get(KEYS.fluxDocs, []);
let fluxActiveId = store.get(KEYS.fluxActive, fluxDocs[0]?.id || null);

function getActiveFlux() {
  return fluxDocs.find(d => d.id === fluxActiveId) || null;
}
function setActiveFlux(doc) {
  fluxActiveId = doc?.id || null;
  store.set(KEYS.fluxActive, fluxActiveId);
  fluxmoTitle.value = doc?.title || "";
  fluxCM.setValue(doc?.content || "");
  renderFluxList();
}
function renderFluxList() {
  fluxmoList.innerHTML = "";
  if (!fluxDocs.length) {
    fluxmoList.innerHTML = `<div class="hint">No local FluxMo pages yet.</div>`;
    return;
  }

  for (const d of fluxDocs.slice().reverse()) {
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `
      <div class="cardTitle">${escapeHtml(d.title || "Untitled")}</div>
      <div class="cardMeta">${escapeHtml(d.updated.slice(0,19).replace("T"," "))}</div>
      <div class="cardRow">
        <button class="smallBtn" data-act="open" data-id="${d.id}">Open</button>
        <button class="smallBtn danger" data-act="del" data-id="${d.id}">Delete</button>
      </div>
    `;
    fluxmoList.appendChild(el);
  }

  fluxmoList.querySelectorAll("button").forEach(b => {
    b.addEventListener("click", () => {
      const id = b.dataset.id;
      const act = b.dataset.act;
      const doc = fluxDocs.find(x => x.id === id);
      if (!doc) return;

      if (act === "open") setActiveFlux(doc);
      if (act === "del") {
        const ok = confirm("Delete this local FluxMo page?");
        if (!ok) return;
        fluxDocs = fluxDocs.filter(x => x.id !== id);
        store.set(KEYS.fluxDocs, fluxDocs);
        if (fluxActiveId === id) {
          setActiveFlux(fluxDocs[0] || null);
        } else {
          renderFluxList();
        }
      }
    });
  });
}

btnFluxmoNew.addEventListener("click", () => {
  const doc = {
    id: uid(),
    title: `FluxMo page ${fluxDocs.length + 1}`,
    content: "",
    updated: nowStamp()
  };
  fluxDocs.push(doc);
  store.set(KEYS.fluxDocs, fluxDocs);
  setActiveFlux(doc);
});

btnFluxmoSave.addEventListener("click", () => {
  let doc = getActiveFlux();
  if (!doc) {
    doc = { id: uid(), title: "FluxMo page 1", content: "", updated: nowStamp() };
    fluxDocs.push(doc);
  }
  doc.title = (fluxmoTitle.value || "").trim() || "Untitled";
  doc.content = fluxCM.getValue();
  doc.updated = nowStamp();
  store.set(KEYS.fluxDocs, fluxDocs);
  store.set(KEYS.fluxActive, doc.id);
  renderFluxList();
});

btnFluxmoWipe.addEventListener("click", () => {
  const ok = confirm("Wipe ALL local FluxMo scratchpad pages on THIS device?");
  if (!ok) return;
  fluxDocs = [];
  fluxActiveId = null;
  store.set(KEYS.fluxDocs, fluxDocs);
  store.set(KEYS.fluxActive, fluxActiveId);
  fluxmoTitle.value = "";
  fluxCM.setValue("");
  renderFluxList();
});

function insertAtCursor(cm, text){
  const doc = cm.getDoc();
  const cursor = doc.getCursor();
  doc.replaceRange(text, cursor);
  cm.focus();
}

const FLUX_TEMPLATES = {
  vision:
`# FluxMo – vision / pillars

- Performance-first node groovebox (8x8 grid)
- Touch + gesture as a primary input (desktop + mobile)
- Modular UI + modular engine (plugin-ready)
- Minimal menu diving; everything visible / playable

## Non-negotiables
- Visual feedback everywhere
- Fast sample import + slicing
- “Feels fun” (personality)
`,
  samplenode:
`# SampleNode Rack – outline

## Modules (rack style)
1. IN / Source (file, gain, detect bpm/key, normalize)
2. Wave + Slices (markers, audition, add/remove, snap)
3. Trig / Play (mode: one-shot/loop/slice, choke, quantize)
4. Amp + Env (ADSR + env view)
5. Filters (LPF/HPF + drive)
6. FX (dist, delay, verb, chorus/phaser)
7. Routing (to bus, to ClipNode, to FXNode)

## Per-slice lanes (later)
- Gate, vel, pitch, stutter, chance, mod
`,
  juce:
`# JUCE scratch (Main.cpp-ish)

\`\`\`cpp
#include <JuceHeader.h>

// notes:
// - keep UI modular
// - avoid hard-coded pixels; use proportions
// - plan for plugin wrapper later

class MainComponent : public juce::Component
{
public:
  MainComponent()
  {
    setSize (900, 600);
  }

  void paint (juce::Graphics& g) override
  {
    g.fillAll (juce::Colour (0xff0f1012));
    g.setColour (juce::Colour (0xff0CC0DF));
    g.setFont (juce::Font (24.0f));
    g.drawText ("FluxMo Scratch", getLocalBounds().reduced (20), juce::Justification::topLeft);
  }

  void resized() override {}
};
\`\`\`
`,
  todo:
`# Today

## Working on
- 

## Questions
- 

## TODO
- [ ] 
`
};

btnFluxmoInsert.addEventListener("click", () => {
  const key = fluxmoTemplate.value;
  if (!key) return;
  insertAtCursor(fluxCM, "\n" + FLUX_TEMPLATES[key] + "\n");
  fluxmoTemplate.value = "";
});

/* ---------------- Export / Import / Reset ---------------- */
const btnExport = document.getElementById("btnExport");
const fileImport = document.getElementById("fileImport");
const btnReset = document.getElementById("btnReset");

btnExport.addEventListener("click", () => {
  const payload = {
    version: 1,
    exportedAt: nowStamp(),
    snippets: store.get(KEYS.snippets, []),
    mdDocs: store.get(KEYS.mdDocs, []),
    mdActive: store.get(KEYS.mdActive, null),
    notes: store.get(KEYS.notes, ""),
    svg: store.get(KEYS.svg, null),
    codeScratch: store.get("pw.codeScratch.v1", ""),

    // FluxMo local-only content IS included in export by choice.
    fluxDocs: store.get(KEYS.fluxDocs, []),
    fluxActive: store.get(KEYS.fluxActive, null),
  };
  downloadText(`pocket-workspace-backup-${Date.now()}.json`, JSON.stringify(payload, null, 2), "application/json");
});

fileImport.addEventListener("change", async () => {
  const f = fileImport.files?.[0];
  if (!f) return;
  const text = await f.text();
  let obj;
  try { obj = JSON.parse(text); } catch { return; }

  if (obj.snippets) store.set(KEYS.snippets, obj.snippets);
  if (obj.mdDocs) store.set(KEYS.mdDocs, obj.mdDocs);
  if (obj.mdActive) store.set(KEYS.mdActive, obj.mdActive);
  if (typeof obj.notes === "string") store.set(KEYS.notes, obj.notes);
  if (obj.svg) store.set(KEYS.svg, obj.svg);
  if (typeof obj.codeScratch === "string") store.set("pw.codeScratch.v1", obj.codeScratch);

  if (obj.fluxDocs) store.set(KEYS.fluxDocs, obj.fluxDocs);
  if (obj.fluxActive) store.set(KEYS.fluxActive, obj.fluxActive);

  // reload UI state
  snippets = store.get(KEYS.snippets, []);
  renderSnippets();

  mdDocs = store.get(KEYS.mdDocs, []);
  mdActiveId = store.get(KEYS.mdActive, mdDocs[0]?.id || null);
  setActiveMd(getActiveMd() || mdDocs[0]);

  notesArea.value = store.get(KEYS.notes, "");

  const savedSvg = store.get(KEYS.svg, null);
  if (savedSvg?.content) svgCM.setValue(savedSvg.content);
  renderSvg();

  fluxDocs = store.get(KEYS.fluxDocs, []);
  fluxActiveId = store.get(KEYS.fluxActive, fluxDocs[0]?.id || null);
  if (fluxDocs.length) setActiveFlux(getActiveFlux() || fluxDocs[0]);
  else { fluxmoTitle.value = ""; fluxCM.setValue(""); renderFluxList(); }

  fileImport.value = "";
});

btnReset.addEventListener("click", () => {
  const ok = confirm("Reset local workspace storage on THIS device? (Repo files are unaffected)");
  if (!ok) return;
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  localStorage.removeItem("pw.codeScratch.v1");
  location.reload();
});

/* ---------------- Helpers ---------------- */
function escapeHtml(s){
  return (s || "").replace(/[&<>"']/g, (c) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}

function downloadText(filename, text, mime){
  const blob = new Blob([text], { type: mime || "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function insertBeforeCloseSvg(svgText, insert){
  const idx = svgText.lastIndexOf("</svg>");
  if (idx === -1) return svgText + "\n" + insert;
  return svgText.slice(0, idx) + insert + svgText.slice(idx);
}

function resizeSvgRoot(svgText, w, h){
  return svgText.replace(/<svg\b([^>]*)>/, (m, attrs) => {
    let a = attrs;
    a = a.replace(/\swidth="[^"]*"/, "");
    a = a.replace(/\sheight="[^"]*"/, "");
    a = a.replace(/\sviewBox="[^"]*"/, "");
    return `<svg${a} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  });
}

function formatXml(xml) {
  const PADDING = "  ";
  const reg = /(>)(<)(\/*)/g;
  let pad = 0;
  xml = xml.replace(reg, "$1\n$2$3");
  return xml.split("\n").map((line) => {
    let indent = 0;
    if (line.match(/^<\/\w/)) pad = Math.max(pad - 1, 0);
    indent = pad;
    if (line.match(/^<\w([^>]*[^/])?>.*$/) && !line.includes("</")) pad += 1;
    return PADDING.repeat(indent) + line.trim();
  }).join("\n").trim();
}

/* ---------------- Init ---------------- */
renderSnippets();
document.getElementById("btnRunReset").click();
renderFluxList();

// Load last FluxMo page if any
(function initFlux(){
  if (!fluxDocs.length) return;
  fluxActiveId = store.get(KEYS.fluxActive, fluxDocs[0].id);
  setActiveFlux(getActiveFlux() || fluxDocs[0]);
})();