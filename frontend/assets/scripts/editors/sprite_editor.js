
import { palette, charset } from "../state.js";

export function sprite_editor(rendererP, callback) {
  if (!rendererP || typeof rendererP !== "object") {
    rendererP = { size: { x: 5, y: 5 }, layers: [{ frames: [""] }], mode: "loop" };
  }
  if (!rendererP.size || typeof rendererP.size.x !== "number") rendererP.size = { x: 5, y: 5 };
  if (!Array.isArray(rendererP.layers) || rendererP.layers.length === 0) rendererP.layers = [{ frames: [""] }];
  if (!rendererP.mode) rendererP.mode = "loop";
  if (typeof callback !== "function") callback = () => {};

  const work = JSON.parse(JSON.stringify(rendererP));
  work.size = { x: Math.max(1, Math.floor(work.size.x)), y: Math.max(1, Math.floor(work.size.y)) };
  if (work.fps === undefined) work.fps = 8;
  if (work.initialFrame === undefined) work.initialFrame = 0;
  if (work.endFrame === undefined) work.endFrame = -1;
  const W = work.size.x;
  const H = work.size.y;
  const CELL = 32;

  function getMaxFrames() {
    let m = 1;
    for (const l of work.layers) m = Math.max(m, l.frames.length);
    return m;
  }
  function normalize() {
    const m = getMaxFrames();
    for (const l of work.layers) while (l.frames.length < m) l.frames.push("?");
  }
  normalize();
  let selLayer = 0;
  let selFrame = 0;
  let tool = "pen";
  let selectedPaletteIdx = 0;
  let camera = { x: 0, y: 0, z: 1 };
  let palOpen = false;
  let spaceDown = false;
  let running = true;
  let grid = [];
  let history = [JSON.stringify(work)];
  let histIdx = 0;

  function pushHistory() {
    const cur = JSON.stringify(work);
    if (history[histIdx] === cur) return;
    history = history.slice(0, histIdx + 1);
    history.push(cur);
    if (history.length > 100) history.shift();
    histIdx = history.length - 1;
    updateUndoRedo();
  }
  function applyHistory() {
    Object.assign(work, JSON.parse(history[histIdx]));
    if (selLayer >= work.layers.length) selLayer = work.layers.length - 1;
    const mf = getMaxFrames();
    if (selFrame >= mf) selFrame = mf - 1;
    loadCurrentCell();
    renderTable();
    updateUndoRedo();
  }
  function undo() { if (histIdx > 0) { histIdx--; applyHistory(); } }
  function redo() { if (histIdx < history.length - 1) { histIdx++; applyHistory(); } }
  function resolveFrameContent(layerIdx, frameIdx) {
    const layer = work.layers[layerIdx];
    if (!layer || frameIdx < 0 || frameIdx >= layer.frames.length) return "";
    const f = layer.frames[frameIdx];
    if (f === "?") return resolveFrameContent(layerIdx, frameIdx - 1);
    return f;
  }
  function loadCurrentCell() {
    const content = resolveFrameContent(selLayer, selFrame);
    grid = [];
    for (let i = 0; i < W * H; i++) {
      const ch = content[i];
      grid.push(ch && charset.includes(ch) ? ch : ".");
    }
  }
  function commitCurrentCell() {
    if (!work.layers[selLayer] || selFrame >= work.layers[selLayer].frames.length) return;
    const str = grid.join("");
    const resolved = resolveFrameContent(selLayer, selFrame);
    const padded = (resolved + ".".repeat(W * H)).slice(0, W * H);
    if (str === padded) return;
    work.layers[selLayer].frames[selFrame] = str;
    pushHistory();
  }
  function compositedGrid() {
    const out = new Array(W * H).fill(".");
    for (let l = 0; l < work.layers.length; l++) {
      const content = l === selLayer ? grid : resolveFrameContent(l, selFrame);
      for (let i = 0; i < W * H; i++) {
        const ch = content[i];
        if (ch && ch !== ".") out[i] = ch;
      }
    }
    return out;
  }

  const overlay = document.createElement("div");
  overlay.className = "se-overlay";

  const canvasWrap = document.createElement("div");
  canvasWrap.className = "se-canvas-wrap";
  overlay.appendChild(canvasWrap);

  const canvas = document.createElement("canvas");
  canvas.className = "se-canvas";
  canvasWrap.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const toolbar = document.createElement("div");
  toolbar.className = "se-toolbar";
  canvasWrap.appendChild(toolbar);

  const toolEls = {};
  for (const t of [{ id: "pen", label: "P" }, { id: "eraser", label: "E" }, { id: "fill", label: "F" }]) {
    const b = document.createElement("button");
    b.className = "btn se-tool-btn";
    b.textContent = t.label;
    b.onclick = () => { tool = t.id; };
    toolEls[t.id] = b;
    toolbar.appendChild(b);
  }

  const undoBtn = document.createElement("button");
  undoBtn.className = "btn se-tool-btn se-undo";
  undoBtn.textContent = "Z";
  undoBtn.title = "Undo (Ctrl+Z)";
  undoBtn.onclick = undo;
  toolbar.appendChild(undoBtn);

  const redoBtn = document.createElement("button");
  redoBtn.className = "btn se-tool-btn se-redo";
  redoBtn.textContent = "Y";
  redoBtn.title = "Redo (Ctrl+Shift+Z / Ctrl+Y)";
  redoBtn.onclick = redo;
  toolbar.appendChild(redoBtn);

  function updateUndoRedo() {
    undoBtn.classList.toggle("se-disabled", histIdx <= 0);
    redoBtn.classList.toggle("se-disabled", histIdx >= history.length - 1);
  }

  const colorRect = document.createElement("div");
  colorRect.className = "se-color";
  colorRect.style.background = palette[selectedPaletteIdx];
  canvasWrap.appendChild(colorRect);

  const palPopup = document.createElement("div");
  palPopup.className = "se-palette";
  palPopup.style.cssText =
    "position:fixed;display:none;grid-template-columns:repeat(8,24px);gap:3px;" +
    "padding:8px;background:var(--bg-secondary,#1e1f22);" +
    "border:1px solid var(--trenary,#444);border-radius:8px;" +
    "box-shadow:0 4px 16px rgba(0,0,0,0.5);z-index:100002;";
  const swatches = [];
  palette.forEach((hex, idx) => {
    const sw = document.createElement("div");
    sw.className = "se-swatch";
    sw.style.background = hex;
    if (idx === selectedPaletteIdx) sw.classList.add("se-selected");
    sw.onclick = () => {
      selectedPaletteIdx = idx;
      colorRect.style.background = hex;
      swatches.forEach((s, i) => s.classList.toggle("se-selected", i === idx));
      palPopup.style.display = "none";
      palOpen = false;
    };
    swatches.push(sw);
    palPopup.appendChild(sw);
  });
  document.body.appendChild(palPopup);

  colorRect.onclick = (e) => {
    e.stopPropagation();
    palOpen = !palOpen;
    if (palOpen) {
      palPopup.style.display = "grid";
      const r = colorRect.getBoundingClientRect();
      palPopup.style.right = `${window.innerWidth - r.right}px`;
      palPopup.style.top = `${r.bottom + 6}px`;
    } else {
      palPopup.style.display = "none";
    }
  };
  overlay.addEventListener("click", (e) => {
    if (palOpen && !palPopup.contains(e.target) && e.target !== colorRect) {
      palPopup.style.display = "none";
      palOpen = false;
    }
  });

  const closeBtn = document.createElement("button");
  closeBtn.className = "btn se-close";
  closeBtn.textContent = "X";
  canvasWrap.appendChild(closeBtn);

  const table = document.createElement("div");
  table.className = "se-table";
  overlay.appendChild(table);
  document.body.appendChild(overlay);
  let dpr = window.devicePixelRatio || 1;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(canvasWrap.clientWidth * dpr);
    canvas.height = Math.floor(canvasWrap.clientHeight * dpr);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvasWrap);
  resize();

  function fitView() {
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;
    const margin = 120;
    const zx = (cw - margin * 2) / (W * CELL);
    const zy = (ch - margin * 2) / (H * CELL);
    camera.z = Math.max(0.1, Math.min(50, Math.min(zx, zy)));
    camera.x = (W * CELL) / 2 - cw / 2 / camera.z;
    camera.y = (H * CELL) / 2 - ch / 2 / camera.z;
  }
  setTimeout(fitView, 0);
  function charToColor(ch) {
    if (!ch || ch === ".") return null;
    const idx = charset.indexOf(ch);
    if (idx < 0) return null;
    return palette[idx];
  }

  function draw() {
    if (!running) return;
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, 0, cw, ch);

    ctx.setTransform(dpr * camera.z, 0, 0, dpr * camera.z, -camera.x * dpr * camera.z, -camera.y * dpr * camera.z);

    const comp = compositedGrid();

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const col = charToColor(comp[y * W + x]);
        let emptycol = "#bfbfbf";
        if (((Math.floor(x / 4) + Math.floor(y / 4) + 1) % 2) == 0) emptycol = "#e8e8e8";
        ctx.fillStyle = col || emptycol;
        ctx.fillRect(x * CELL, y * CELL, CELL + 1, CELL + 1);
      }
    }

    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  function screenToWorld(sx, sy) {
    return { x: sx / camera.z + camera.x, y: sy / camera.z + camera.y };
  }
  function worldToCell(wx, wy) {
    const x = Math.floor(wx / CELL);
    const y = Math.floor(wy / CELL);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return { x, y };
  }
  function setCell(x, y, erase) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    grid[y * W + x] = erase ? "." : charset[selectedPaletteIdx];
  }
  function paintLine(x0, y0, x1, y1, erase) {
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let cx = x0, cy = y0;
    while (true) {
      setCell(cx, cy, erase);
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; cx += sx; }
      if (e2 <= dx) { err += dx; cy += sy; }
    }
  }
  function floodFill(startX, startY) {
    const target = grid[startY * W + startX];
    const replacement = charset[selectedPaletteIdx];
    if (target === replacement) return;
    const stack = [[startX, startY]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const k = y * W + x;
      if (grid[k] !== target) continue;
      grid[k] = replacement;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  let lastCell = null;
  let paintErase = false;

  function paintAt(sx, sy, erase) {
    const w = screenToWorld(sx, sy);
    const c = worldToCell(w.x, w.y);
    if (!c) { lastCell = null; return; }
    if (tool === "fill" && !erase) {
      floodFill(c.x, c.y);
      lastCell = null;
      return;
    }
    const er = erase || tool === "eraser";
    if (lastCell) paintLine(lastCell.x, lastCell.y, c.x, c.y, er);
    else setCell(c.x, c.y, er);
    lastCell = c;
  }

  function zoomAt(sx, sy, factor) {
    const before = screenToWorld(sx, sy);
    camera.z = Math.max(0.1, Math.min(50, camera.z * factor));
    const after = screenToWorld(sx, sy);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  }
  const pointers = new Map();
  let isPainting = false;
  let isPanning = false;
  let panStart = null;
  let lastPinch = null;

  canvas.addEventListener("pointerdown", (e) => {
    if (palOpen) { palPopup.style.display = "none"; palOpen = false; return; }
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    pointers.set(e.pointerId, { x: sx, y: sy });

    if (pointers.size === 2) {
      isPainting = false; lastCell = null;
      isPanning = false; panStart = null;
      const pts = [...pointers.values()];
      lastPinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2
      };
      return;
    }

    if (pointers.size === 1) {
      const wantPan = e.button === 1 || spaceDown;
      if (wantPan) {
        isPanning = true;
        panStart = { sx, sy, camX: camera.x, camY: camera.y };
        return;
      }
      if (e.button === 0 || e.pointerType === "touch") {
        isPainting = true;
        paintErase = e.shiftKey || tool === "eraser";
        lastCell = null;
        paintAt(sx, sy, paintErase);
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: sx, y: sy });

    if (pointers.size === 2 && lastPinch) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (lastPinch.dist > 0) zoomAt(midX, midY, dist / lastPinch.dist);
      camera.x -= (midX - lastPinch.midX) / camera.z;
      camera.y -= (midY - lastPinch.midY) / camera.z;
      lastPinch = { dist, midX, midY };
      return;
    }

    if (isPanning && panStart) {
      camera.x = panStart.camX - (sx - panStart.sx) / camera.z;
      camera.y = panStart.camY - (sy - panStart.sy) / camera.z;
      return;
    }

    if (isPainting) paintAt(sx, sy, paintErase);
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = null;
    if (isPainting) {
      isPainting = false;
      lastCell = null;
      commitCurrentCell();
      renderTable();
    }
    if (isPanning) { isPanning = false; panStart = null; }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.001));
  }, { passive: false });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("auxclick", (e) => { if (e.button === 1) e.preventDefault(); });
  function onKeyDown(e) {
    if (e.code === "Space") { spaceDown = true; e.preventDefault(); }
    if (e.key === "Escape") close();
    if (e.key === "p" || e.key === "P") toolEls.pen.click();
    if (e.key === "e" || e.key === "E") toolEls.eraser.click();
    if (e.key === "f" || e.key === "F") toolEls.fill.click();
    if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) {
      e.preventDefault();
      redo();
    }
  }
  function onKeyUp(e) {
    if (e.code === "Space") spaceDown = false;
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  function showBottomSheet(options) {
    document.querySelectorAll(".se-popup-overlay, #se-bottomsheet").forEach(el => el.remove());

    const ov = document.createElement("div");
    ov.className = "se-popup-overlay";
    ov.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:100000;" +
      "opacity:0;transition:opacity 0.2s ease;";

    const popup = document.createElement("div");
    popup.id = "se-bottomsheet";
    popup.className = "popup-d";
    popup.style.cssText =
      "position:fixed;bottom:-1px;left:0;width:100%;max-height:70vh;overflow-y:auto;" +
      "background:var(--bg-secondary,#1e1f22);color:var(--main,#fff);padding:16px;" +
      "box-sizing:border-box;border-radius:16px 16px 0 0;z-index:100001;" +
      "display:flex;flex-direction:column;gap:8px;" +
      "transform:translateY(100%);transition:transform 0.3s ease;";

    const title = document.createElement("h2");
    title.textContent = "Actions";
    title.style.cssText = "margin:0 0 8px 0;font-size:16px;color:#fff;";
    popup.appendChild(title);

    const close = () => {
      popup.style.transform = "translateY(100%)";
      ov.style.opacity = "0";
      setTimeout(() => { popup.remove(); ov.remove(); }, 300);
    };

    for (const opt of options) {
      const btn = document.createElement("button");
      btn.className = "btn";
      btn.textContent = opt.label;
      btn.style.cssText ="width:100%;text-align:left;background:transparent;cursor:pointer;";
      btn.onmouseenter = () => (btn.style.background = "#333");
      btn.onmouseleave = () => (btn.style.background = "transparent");
      btn.onclick = () => { opt.onclick(); close(); };
      popup.appendChild(btn);
    }

    ov.onclick = close;
    document.body.appendChild(ov);
    document.body.appendChild(popup);
    void popup.offsetWidth;
    popup.style.transform = "translateY(0)";
    ov.style.opacity = "1";
  }

  function makeDotsBtn(onclick) {
    const btn = document.createElement("button");
    btn.className = "se-dots";
    btn.textContent = "...";
    btn.type = "button";
    btn.style.position = "absolute";
    btn.style.top = "3px";
    btn.style.right = "3px";
    btn.style.zIndex = "10";

    btn.onclick = (e) => { e.stopPropagation(); onclick(); };
    return btn;
  }
  

  function makeThumb(content) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const cctx = c.getContext("2d");
    const imgd = cctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const ch = content[i];
      const idx = ch ? charset.indexOf(ch) : -1;
      const o = i * 4;
      if (idx < 0 || idx >= palette.length) { imgd.data[o + 3] = 0; continue; }
      const hex = palette[idx];
      imgd.data[o] = parseInt(hex.slice(1, 3), 16);
      imgd.data[o + 1] = parseInt(hex.slice(3, 5), 16);
      imgd.data[o + 2] = parseInt(hex.slice(5, 7), 16);
      imgd.data[o + 3] = 255;
    }
    cctx.putImageData(imgd, 0, 0);
    return c;
  }

  function renderTable() {
    normalize();
    table.innerHTML = "";

    const bar = document.createElement("div");
    bar.className = "se-table-bar";
    bar.style.flexWrap = "wrap";

    const addLayerBtn = document.createElement("button");
    addLayerBtn.className = "btn";
    addLayerBtn.textContent = "+ Layer";
    addLayerBtn.title = "add layer";
    addLayerBtn.onclick = () => {
      work.layers.push({ frames: Array(getMaxFrames()).fill("") });
      pushHistory();
      renderTable();
    };
    bar.appendChild(addLayerBtn);

    const status = document.createElement("span");
    status.className = "se-table-status";
    status.textContent = `Frame ${selFrame + 1}/${getMaxFrames()} - Layer ${selLayer + 1}/${work.layers.length}`;
    bar.appendChild(status);

    table.appendChild(bar);

    const maxFrames = getMaxFrames();

    const tbl = document.createElement("table");
    tbl.className = "se-table-el";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");

    const cornerTh = document.createElement("th");
    cornerTh.textContent = "";
    cornerTh.className = "se-th-corner";
    headRow.appendChild(cornerTh);

    for (let f = 0; f < maxFrames; f++) {
      const th = document.createElement("th");
      th.style.position = "relative";

      const labelWrap = document.createElement("div");
      labelWrap.className = "se-th-label";
      labelWrap.appendChild(document.createTextNode(String(f + 1)));
      th.appendChild(labelWrap);
      th.appendChild(makeDotsBtn(() => {
        showBottomSheet([
          { label: `+ Add frame after ${f + 1}`, onclick: () => {
            for (const l of work.layers) l.frames.splice(f + 1, 0, "?");
            pushHistory();
            renderTable();
          }},
          { label: `- Delete frame ${f + 1}`, onclick: () => {
            if (getMaxFrames() <= 1) return;

            for (const l of work.layers) {
              if (f < l.frames.length) {
                l.frames.splice(f, 1);
              }
            }

            if (selFrame > f) {
              selFrame--;
            } else if (selFrame === f) {
              selFrame = Math.max(0, f - 1);
            }

            selFrame = Math.min(selFrame, getMaxFrames() - 1);

            loadCurrentCell();
            pushHistory();
            renderTable();
          }},
        ]);
      }));
      headRow.appendChild(th);
    }

    const addFrameTh = document.createElement("th");
    addFrameTh.className = "se-add-frame";
    addFrameTh.textContent = "+ Frame";
    addFrameTh.onclick = () => {
      for (const l of work.layers) l.frames.push("?");
      pushHistory();
      renderTable();
    };
    headRow.appendChild(addFrameTh);

    thead.appendChild(headRow);
    tbl.appendChild(thead);

    const tbody = document.createElement("tbody");

    for (let l = 0; l < work.layers.length; l++) {
      const tr = document.createElement("tr");

      const layerTh = document.createElement("th");
      layerTh.style.position = "relative";

      const layerWrap = document.createElement("div");
      layerWrap.className = "se-th-label";
      layerWrap.appendChild(document.createTextNode(`Layer ${l + 1}`));
      layerTh.appendChild(layerWrap);
      layerTh.appendChild(makeDotsBtn(() => {
        showBottomSheet([
          { label: "+ Add layer above", onclick: () => {
            work.layers.splice(l, 0, { frames: Array(getMaxFrames()).fill("") });
            pushHistory();
            renderTable();
          }},
          { label: "+ Add layer below", onclick: () => {
            work.layers.splice(l + 1, 0, { frames: Array(getMaxFrames()).fill("") });
            pushHistory();
            renderTable();
          }},
          { label: `- Delete layer ${l + 1}`, onclick: () => {
            if (work.layers.length <= 1) return;
            work.layers.splice(l, 1);
            if (selLayer >= work.layers.length) selLayer = work.layers.length - 1;
            pushHistory();
            renderTable();
          }},
        ]);
      }));
      tr.appendChild(layerTh);

      for (let f = 0; f < maxFrames; f++) {
        const td = document.createElement("td");
        const frameData = work.layers[l].frames[f];

        const cell = document.createElement("div");
        cell.className = "se-cell-inner";
        cell.style.position = "relative";

        if (l === selLayer && f === selFrame) cell.classList.add("se-selected");

        if (frameData === "?" || frameData === "") {
          const ph = document.createElement("div");
          ph.className = "se-cell-placeholder " + (frameData === "?" ? "se-linked" : "se-empty");
          ph.textContent = frameData === "?" ? "?" : "E";
          cell.appendChild(ph);
        } else {
          cell.appendChild(makeThumb(frameData));
        }

        cell.onclick = (e) => {
          if (e.target.closest(".se-dots")) return;
          commitCurrentCell();
          selLayer = l;
          selFrame = f;
          loadCurrentCell();
          renderTable();
        };

        cell.appendChild(makeDotsBtn(() => {
          showBottomSheet([
            { label: "Link to previous (?)", onclick: () => {
              work.layers[l].frames[f] = "?";
              if (l === selLayer && f === selFrame) loadCurrentCell();
              pushHistory();
              renderTable();
            }},
            { label: "Set empty (E)", onclick: () => {
              work.layers[l].frames[f] = "";
              if (l === selLayer && f === selFrame) loadCurrentCell();
              pushHistory();
              renderTable();
            }},
            { label: "Clear to blank pixels", onclick: () => {
              work.layers[l].frames[f] = ".".repeat(W * H);
              if (l === selLayer && f === selFrame) loadCurrentCell();
              pushHistory();
              renderTable();
            }},
          ]);
        }));

        td.appendChild(cell);
        tr.appendChild(td);
      }

      const emptyTd = document.createElement("td");
      emptyTd.className = "se-empty-td";
      tr.appendChild(emptyTd);

      tbody.appendChild(tr);
    }

    tbl.appendChild(tbody);

    const scrollWrap = document.createElement("div");
    scrollWrap.className = "se-table-scroll";
    scrollWrap.appendChild(tbl);
    table.appendChild(scrollWrap);
  }
  let closed = false;
  function close() {
    if (closed) return;
    commitCurrentCell();
    closed = true;
    running = false;
    ro.disconnect();
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    palPopup.remove();
    overlay.remove();
    callback(work);
  }
  closeBtn.onclick = close;
  loadCurrentCell();
  renderTable();
  updateUndoRedo();

}
