export function collider_editor(p, spriteSize, spriteCanvas, callback) {
    if (!p || typeof p !== "object") p = { shapes: [] };
    if (!Array.isArray(p.shapes)) p.shapes = [];
    if (typeof callback !== "function") callback = () => {};

    const work = JSON.parse(JSON.stringify(p));
    const size = {
        x: Math.max(1, Math.floor(spriteSize?.x ?? 5)),
        y: Math.max(1, Math.floor(spriteSize?.y ?? 5))
    };
    const W = size.x;
    const H = size.y;
    const MIN_DIM = Math.min(W, H);

    let camera = { x: 0, y: 0, z: 1 };
    let tool = "select";
    let selectedShapeIndex = -1;
    let dragging = null;
    let spaceDown = false;
    let running = true;
    let history = [JSON.stringify(work)];
    let histIdx = 0;

    function pushHistory() {
        const cur = JSON.stringify(work);
        if (history[histIdx] === cur) return;
        history = history.slice(0, histIdx + 1);
        history.push(cur);
        if (history.length > 100) history.shift();
        histIdx = history.length - 1;
    }
    function undo() {
        if (histIdx > 0) {
            histIdx--;
            Object.assign(work, JSON.parse(history[histIdx]));
            if (selectedShapeIndex >= work.shapes.length) selectedShapeIndex = -1;
        }
    }
    function redo() {
        if (histIdx < history.length - 1) {
            histIdx++;
            Object.assign(work, JSON.parse(history[histIdx]));
            if (selectedShapeIndex >= work.shapes.length) selectedShapeIndex = -1;
        }
    }

    const overlay = document.createElement("div");
    overlay.style.cssText =
        "position:fixed;inset:0;z-index:99999;background:#141414;color:#fff;" +
        "display:flex;flex-direction:column;font-family:inherit;user-select:none;overflow:hidden;";

    const wrap = document.createElement("div");
    wrap.style.cssText = "position:relative;flex:1;min-height:200px;overflow:hidden;";
    overlay.appendChild(wrap);

    const canvas = document.createElement("canvas");
    canvas.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;display:block;" +
        "touch-action:none;cursor:crosshair;";
    wrap.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const toolbar = document.createElement("div");
    toolbar.style.cssText =
        "position:absolute;left:12px;top:12px;display:flex;flex-direction:column;" +
        "gap:6px;z-index:10;";
    wrap.appendChild(toolbar);

    function createToolBtn(label, title) {
        const b = document.createElement("button");
        b.className = "btn";
        b.textContent = label;
        b.title = title;
        b.style.cssText =
            "width:42px;height:42px;font-size:16px;font-weight:bold;" +
            "background:#1e1f22;color:#fff;border:1px solid #444;border-radius:8px;" +
            "cursor:pointer;display:flex;align-items:center;justify-content:center;";
        return b;
    }

    const toolButtons = {};
    const toolDefs = [
        ["select", "S", "Select / edit handles"],
        ["addPolygon", "P", "Add polygon"],
        ["addCircle", "C", "Add circle"],
        ["delete", "D", "Delete shape"]
    ];
    for (const [id, label, title] of toolDefs) {
        const b = createToolBtn(label, title);
        b.onclick = () => { tool = id; updateToolButtons(); };
        toolButtons[id] = b;
        toolbar.appendChild(b);
    }

    const undoBtn = createToolBtn("Z", "Undo (Ctrl+Z)");
    undoBtn.style.marginTop = "12px";
    undoBtn.onclick = () => undo();
    toolbar.appendChild(undoBtn);

    const redoBtn = createToolBtn("Y", "Redo (Ctrl+Shift+Z / Ctrl+Y)");
    redoBtn.onclick = () => redo();
    toolbar.appendChild(redoBtn);

    function updateToolButtons() {
        for (const id in toolButtons) {
            const active = id === tool;
            toolButtons[id].style.background = active ? "#00aa44" : "#1e1f22";
            toolButtons[id].style.borderColor = active ? "#00ff66" : "#444";
        }
        canvas.style.cursor = tool === "select" ? "default" :
                             tool === "delete" ? "not-allowed" : "crosshair";
    }
    updateToolButtons();

    const closeBtn = createToolBtn("X", "Close");
    closeBtn.style.cssText += "position:absolute;right:12px;bottom:12px;width:48px;height:48px;";
    wrap.appendChild(closeBtn);

    let dpr = window.devicePixelRatio || 1;
    function resize() {
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(wrap.clientWidth * dpr);
        canvas.height = Math.floor(wrap.clientHeight * dpr);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    function fitView() {
        const cw = canvas.width / dpr;
        const ch = canvas.height / dpr;
        const margin = 80;
        const zx = (cw - margin * 2) / W;
        const zy = (ch - margin * 2) / H;
        camera.z = Math.max(0.1, Math.min(500, Math.min(zx, zy)));
        camera.x = W / 2 - cw / 2 / camera.z;
        camera.y = H / 2 - ch / 2 / camera.z;
    }
    setTimeout(fitView, 0);

    function screenToWorld(sx, sy) {
        return { x: sx / camera.z + camera.x, y: sy / camera.z + camera.y };
    }

    function draw() {
        if (!running) return;
        const cw = canvas.width / dpr;
        const ch = canvas.height / dpr;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#0a0a0a";
        ctx.fillRect(0, 0, cw, ch);

        ctx.setTransform(
            dpr * camera.z, 0, 0, dpr * camera.z,
            -camera.x * dpr * camera.z, -camera.y * dpr * camera.z
        );

        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                ctx.fillStyle = ((x + y) % 2) ? "#2a2a2a" : "#303030";
                ctx.fillRect(x, y, 1, 1);
            }
        }

        if (spriteCanvas) {
            ctx.globalAlpha = 0.6;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(spriteCanvas, 0, 0, W, H);
            ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.lineWidth = 1 / camera.z;
        for (let x = 0; x <= W; x++) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
            ctx.stroke();
        }
        for (let y = 0; y <= H; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        }

        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 2 / camera.z;
        ctx.strokeRect(0, 0, W, H);

        work.shapes.forEach((shape, i) => {
            drawShape(shape, i === selectedShapeIndex);
        });

        requestAnimationFrame(draw);
    }

    function drawShape(shape, selected) {
        if (!shape || typeof shape !== "object") return;
        const baseColor = selected ? "#00ff66" : "#00aa44";
        const fillColor = selected ? "rgba(0,255,100,0.15)" : "rgba(0,170,68,0.08)";
        const lineWidth = (selected ? 2 : 1.5) / camera.z;
        const handleR = (selected ? 5 : 3.5) / camera.z;

        if (shape.type === "polygon") {
            if (!Array.isArray(shape.points) || shape.points.length < 2) return;

            ctx.beginPath();
            shape.points.forEach((pt, i) => {
                const wx = pt.x * W;
                const wy = pt.y * H;
                if (i === 0) ctx.moveTo(wx, wy);
                else ctx.lineTo(wx, wy);
            });
            ctx.closePath();
            ctx.fillStyle = fillColor;
            ctx.fill();
            ctx.strokeStyle = baseColor;
            ctx.lineWidth = lineWidth;
            ctx.stroke();

            shape.points.forEach((pt, vi) => {
                const wx = pt.x * W;
                const wy = pt.y * H;
                const activeVertex =
                    selected && dragging && dragging.type === "vertex" &&
                    dragging.shapeIndex === selectedShapeIndex &&
                    dragging.vertexIndex === vi;
                ctx.beginPath();
                ctx.fillStyle = activeVertex ? "#ffff00" : baseColor;
                ctx.arc(wx, wy, handleR, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = "#000";
                ctx.lineWidth = 1 / camera.z;
                ctx.stroke();
            });
        } else if (shape.type === "circle") {
            if (!shape.center || typeof shape.radius !== "number") return;
            const cx = shape.center.x * W;
            const cy = shape.center.y * H;
            const rad = shape.radius * MIN_DIM;

            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fillStyle = fillColor;
            ctx.fill();
            ctx.strokeStyle = baseColor;
            ctx.lineWidth = lineWidth;
            ctx.stroke();

            ctx.beginPath();
            ctx.fillStyle = baseColor;
            ctx.arc(cx, cy, handleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#000";
            ctx.lineWidth = 1 / camera.z;
            ctx.stroke();

            const hx = cx + rad;
            const hy = cy;
            ctx.beginPath();
            ctx.fillStyle = selected ? "#ffff00" : baseColor;
            ctx.arc(hx, hy, handleR * 1.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#000";
            ctx.lineWidth = 1 / camera.z;
            ctx.stroke();

            ctx.beginPath();
            ctx.strokeStyle = selected ? "rgba(0,255,102,0.5)" : "rgba(0,170,68,0.3)";
            ctx.lineWidth = 1 / camera.z;
            ctx.moveTo(cx, cy);
            ctx.lineTo(hx, hy);
            ctx.stroke();
        }
    }

    function pointInPolygon(pt, shape) {
        const pts = shape.points;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i].x * W, yi = pts[i].y * H;
            const xj = pts[j].x * W, yj = pts[j].y * H;
            if (((yi > pt.y) !== (yj > pt.y)) &&
                (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi)) {
                inside = !inside;
            }
        }
        return inside;
    }

    function findHit(sx, sy) {
        const w = screenToWorld(sx, sy);
        const threshold = 10 / camera.z;

        for (let i = work.shapes.length - 1; i >= 0; i--) {
            const shape = work.shapes[i];
            if (!shape || typeof shape !== "object") continue;

            if (shape.type === "polygon" && Array.isArray(shape.points)) {
                for (let vi = 0; vi < shape.points.length; vi++) {
                    const pt = shape.points[vi];
                    const wx = pt.x * W, wy = pt.y * H;
                    if (Math.hypot(w.x - wx, w.y - wy) <= threshold) {
                        return { type: "vertex", shapeIndex: i, vertexIndex: vi };
                    }
                }
                if (pointInPolygon(w, shape)) {
                    return { type: "body", shapeIndex: i };
                }
            } else if (shape.type === "circle" && shape.center && typeof shape.radius === "number") {
                const cx = shape.center.x * W;
                const cy = shape.center.y * H;
                const rad = shape.radius * MIN_DIM;

                if (Math.hypot(w.x - (cx + rad), w.y - cy) <= threshold) {
                    return { type: "radius", shapeIndex: i };
                }
                if (Math.hypot(w.x - cx, w.y - cy) <= threshold) {
                    return { type: "center", shapeIndex: i };
                }
                if (Math.hypot(w.x - cx, w.y - cy) <= rad) {
                    return { type: "body", shapeIndex: i };
                }
            }
        }
        return null;
    }

    const pointers = new Map();
    let isPanning = false;
    let panStart = null;
    let lastPinch = null;

    canvas.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);

        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        pointers.set(e.pointerId, { x: sx, y: sy });

        if (pointers.size === 2) {
            dragging = null;
            isPanning = false;
            panStart = null;
            const pts = [...pointers.values()];
            lastPinch = {
                dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
                midX: (pts[0].x + pts[1].x) / 2,
                midY: (pts[0].y + pts[1].y) / 2
            };
            return;
        }

        if (pointers.size === 1) {
            if (e.button === 1 || spaceDown) {
                isPanning = true;
                panStart = { sx, sy, camX: camera.x, camY: camera.y };
                return;
            }
            if (e.button === 0) handleClick(sx, sy);
            else if (e.button === 2) handleRightClick(sx, sy);
        }
    });

    canvas.addEventListener("pointermove", (e) => {
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;

        if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: sx, y: sy });

        if (pointers.size === 2 && lastPinch) {
            const pts = [...pointers.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;

            if (lastPinch.dist > 0) {
                const before = screenToWorld(midX, midY);
                camera.z = Math.max(0.1, Math.min(500, camera.z * (dist / lastPinch.dist)));
                const after = screenToWorld(midX, midY);
                camera.x += before.x - after.x;
                camera.y += before.y - after.y;
            }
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

        if (dragging) {
            const w = screenToWorld(sx, sy);
            const shape = work.shapes[dragging.shapeIndex];
            if (!shape) return;

            if (dragging.type === "vertex") {
                shape.points[dragging.vertexIndex] = { x: w.x / W, y: w.y / H };
            } else if (dragging.type === "center") {
                shape.center = { x: w.x / W, y: w.y / H };
            } else if (dragging.type === "radius") {
                const cx = shape.center.x * W;
                const cy = shape.center.y * H;
                const dist = Math.hypot(w.x - cx, w.y - cy);
                shape.radius = Math.max(0.01, dist / MIN_DIM);
            } else if (dragging.type === "body") {
                const dx = w.x - dragging.startWorld.x;
                const dy = w.y - dragging.startWorld.y;
                const orig = dragging.originalShape;
                if (shape.type === "polygon") {
                    shape.points = orig.points.map(pt => ({
                        x: pt.x + dx / W,
                        y: pt.y + dy / H
                    }));
                } else if (shape.type === "circle") {
                    shape.center = {
                        x: orig.center.x + dx / W,
                        y: orig.center.y + dy / H
                    };
                }
            }
        }
    });

    function endPointer(e) {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) lastPinch = null;
        if (isPanning) { isPanning = false; panStart = null; }
        if (dragging) { pushHistory(); dragging = null; }
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);

    function handleClick(sx, sy) {
        if (tool === "select") {
            const hit = findHit(sx, sy);
            if (hit) {
                selectedShapeIndex = hit.shapeIndex;
                if (hit.type === "vertex") {
                    dragging = { type: "vertex", shapeIndex: hit.shapeIndex, vertexIndex: hit.vertexIndex };
                } else if (hit.type === "center") {
                    dragging = { type: "center", shapeIndex: hit.shapeIndex };
                } else if (hit.type === "radius") {
                    dragging = { type: "radius", shapeIndex: hit.shapeIndex };
                } else if (hit.type === "body") {
                    const w = screenToWorld(sx, sy);
                    dragging = {
                        type: "body",
                        shapeIndex: hit.shapeIndex,
                        startWorld: w,
                        originalShape: JSON.parse(JSON.stringify(work.shapes[hit.shapeIndex]))
                    };
                }
                return;
            }
            selectedShapeIndex = -1;
        } else if (tool === "addPolygon") {
            const w = screenToWorld(sx, sy);
            addPolygonAt(w.x / W, w.y / H);
        } else if (tool === "addCircle") {
            const w = screenToWorld(sx, sy);
            addCircleAt(w.x / W, w.y / H);
        } else if (tool === "delete") {
            const hit = findHit(sx, sy);
            if (hit) {
                work.shapes.splice(hit.shapeIndex, 1);
                selectedShapeIndex = -1;
                pushHistory();
            }
        }
    }

    function handleRightClick(sx, sy) {
        const hit = findHit(sx, sy);
        if (hit && hit.type === "vertex") {
            const shape = work.shapes[hit.shapeIndex];
            if (shape.points.length > 3) {
                shape.points.splice(hit.vertexIndex, 1);
                pushHistory();
            }
        }
    }

    function addPolygonAt(nx, ny) {
        const s = 0.3;
        work.shapes.push({
            type: "polygon",
            points: [
                { x: nx - s / 2, y: ny - s / 2 },
                { x: nx + s / 2, y: ny - s / 2 },
                { x: nx + s / 2, y: ny + s / 2 },
                { x: nx - s / 2, y: ny + s / 2 }
            ]
        });
        selectedShapeIndex = work.shapes.length - 1;
        pushHistory();
        tool = "select";
        updateToolButtons();
    }

    function addCircleAt(nx, ny) {
        work.shapes.push({
            type: "circle",
            center: { x: nx, y: ny },
            radius: 0.15
        });
        selectedShapeIndex = work.shapes.length - 1;
        pushHistory();
        tool = "select";
        updateToolButtons();
    }

    canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const before = screenToWorld(sx, sy);
        const factor = Math.exp(-e.deltaY * 0.001);
        camera.z = Math.max(0.1, Math.min(500, camera.z * factor));
        const after = screenToWorld(sx, sy);
        camera.x += before.x - after.x;
        camera.y += before.y - after.y;
    }, { passive: false });

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("auxclick", (e) => { if (e.button === 1) e.preventDefault(); });

    function onKeyDown(e) {
        if (e.code === "Space") { spaceDown = true; if (document.activeElement === document.body) e.preventDefault(); }
        if (e.key === "Escape") close();
        if (e.key === "s" || e.key === "S") { tool = "select"; updateToolButtons(); }
        if (e.key === "p" || e.key === "P") { tool = "addPolygon"; updateToolButtons(); }
        if (e.key === "c" || e.key === "C") { tool = "addCircle"; updateToolButtons(); }
        if (e.key === "d" || e.key === "D") { tool = "delete"; updateToolButtons(); }
        if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
            e.preventDefault();
            if (e.shiftKey) redo(); else undo();
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) {
            e.preventDefault();
            redo();
        }
        if ((e.key === "Delete" || e.key === "Backspace") && selectedShapeIndex >= 0) {
            if (document.activeElement.tagName === "INPUT") return;
            work.shapes.splice(selectedShapeIndex, 1);
            selectedShapeIndex = -1;
            pushHistory();
        }
    }
    function onKeyUp(e) {
        if (e.code === "Space") spaceDown = false;
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    let closed = false;
    function close() {
        if (closed) return;
        closed = true;
        running = false;
        ro.disconnect();
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        overlay.remove();
        callback(work);
    }
    closeBtn.onclick = close;

    document.body.appendChild(overlay);
    requestAnimationFrame(draw);
}