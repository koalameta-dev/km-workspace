/* Pocket Workspace
   - Tabs: Code / MD / Notes / SVG / Run
   - Storage: LocalStorage (simple + reliable on iOS)
   - Editors: CodeMirror 5 via CDNJS  [oai_citation:5‡cdnjs](https://cdnjs.com/libraries/codemirror?utm_source=chatgpt.com)
   - Markdown: marked + DOMPurify  [oai_citation:6‡jsDelivr](https://www.jsdelivr.com/package/npm/marked?utm_source=chatgpt.com)
   - SVG: live preview + draggable shapes via SVG.js  [oai_citation:7‡jsDelivr](https://www.jsdelivr.com/package/npm/svgjs?utm_source=chatgpt.com)
*/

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
  svg: "pw.svg.v1"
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
};

function openTab(name) {
  tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  Object.entries(panels).forEach(([k, el]) => el.classList.toggle("active", k === name));
  // refresh CodeMirror layout when switching
  setTimeout(() => {
    codeCM.refresh();
    mdCM.refresh();
    svgCM.refresh();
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

codeCM.on("change", () => {
  store.set("pw.codeScratch.v1", codeCM.getValue());
});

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
mdTitle.addEventListener("input", () => {
  // live update title in active doc (not saved until Save)
});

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
  // quick visual ping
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
  // Render SVG safely-ish: it’s your local tool, but we still keep it simple.
  const wrap = document.createElement("div");
  wrap.innerHTML = raw;

  const svg = wrap.querySelector("svg");
  if (!svg) {
    svgStage.innerHTML = `<div class="hint">No &lt;svg&gt; root found.</div>`;
    return;
  }

  // normalize size inputs
  const w = svg.getAttribute("width") || svg.viewBox?.baseVal?.width || svgW.value;
  const h = svg.getAttribute("height") || svg.viewBox?.baseVal?.height || svgH.value;
  svgW.value = parseInt(w, 10) || svgW.value;
  svgH.value = parseInt(h, 10) || svgH.value;

  svgStage.appendChild(svg);

  // Add simple drag behavior (for common shapes) using SVG.js wrapper
  tryAttachDragging(svg);
}

function tryAttachDragging(svgEl){
  // only attach if SVG.js available + we can select it
  let draw;
  try { draw = SVG(svgEl); } catch { return; }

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
        // element base pos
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
        // text uses x/y but can be lists; we keep it simple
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
      // sync code view after drag
      const updated = new XMLSerializer().serializeToString(svgEl);
      // keep XML header out (serializer won’t include it)
      svgCM.setValue(updated);
      store.set(KEYS.svg, { content: updated });
    });
  });
}

svgCM.on("change", () => {
  const raw = svgCM.getValue();
  store.set(KEYS.svg, { content: raw });
  // debounce render
  window.clearTimeout(window.__svgT);
  window.__svgT = window.setTimeout(renderSvg, 120);
});

btnSvgNew.addEventListener("click", () => {
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  setSvgText(defaultSvg(w,h));
});

btnSvgFormat.addEventListener("click", () => {
  const raw = svgCM.getValue();
  setSvgText(formatXml(raw));
});

btnSvgDownload.addEventListener("click", () => {
  const raw = svgCM.getValue();
  downloadText("art.svg", raw, "image/svg+xml");
});

btnSvgResize.addEventListener("click", () => {
  const w = parseInt(svgW.value,10) || 960;
  const h = parseInt(svgH.value,10) || 456;
  const raw = svgCM.getValue();
  const updated = resizeSvgRoot(raw, w, h);
  setSvgText(updated);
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

btnRunFromCode.addEventListener("click", () => {
  runPreviewFromContent(codeCM.getValue(), codeLang.value);
});

btnRunReset.addEventListener("click", () => {
  runFrame.srcdoc = `<html><body style="font-family:system-ui;padding:20px">
  <h3>Preview reset.</h3>
  <p>Go to the Code tab, paste HTML/CSS/JS, then hit “Run from Code tab”.</p>
  </body></html>`;
});

function runPreviewFromContent(content, lang){
  // If they’re writing HTML, run it directly.
  if (lang === "htmlmixed") {
    runFrame.srcdoc = content;
    return;
  }

  // If they’re writing CSS, wrap it.
  if (lang === "css") {
    runFrame.srcdoc = `<!doctype html><html><head><style>${content}</style></head>
      <body><div class="box">CSS Preview</div></body></html>`;
    return;
  }

  // If JS, run in a minimal page with console mirror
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

  // Otherwise show raw.
  runFrame.srcdoc = `<html><body style="font-family:system-ui;padding:20px">
    <h3>Nothing to run for mode: ${escapeHtml(lang)}</h3>
    <pre style="white-space:pre-wrap">${escapeHtml(content)}</pre>
  </body></html>`;
}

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
    codeScratch: store.get("pw.codeScratch.v1", "")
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
  // naive but effective: replace width/height/viewBox on root <svg ...>
  // Keeps whatever else is there.
  return svgText.replace(/<svg\b([^>]*)>/, (m, attrs) => {
    let a = attrs;
    a = a.replace(/\swidth="[^"]*"/, "");
    a = a.replace(/\sheight="[^"]*"/, "");
    a = a.replace(/\sviewBox="[^"]*"/, "");
    return `<svg${a} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  });
}

function formatXml(xml) {
  // Simple pretty-printer for XML-ish text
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