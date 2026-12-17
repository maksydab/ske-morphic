import { game, palette, charset, spritecache } from "./state.js";
import { sprite_editor } from "./editors/sprite_editor.js";
import { collider_editor } from "./editors/collider_editor.js";
import { numberStepper } from "./ui.js";
const COMPONENT_DEFAULTS = {
    renderer: {
        size: { x: 5, y: 5 },
        mode: "loop",
        layers: [
            {
                frames: ["2h2h2h2h2h2h2h2h2h2h2h2h2"]
            }
        ]
    },

    visual: {
        vars: {},
        nodes: []
    },

    Collider: {
        shapes: []
    },
    solid: {},
    physics: {
        velocity: {
            x: 0,
            y: 0
        },
        mass: 1.0,
        friction: 0.5,
        col_layers: [1],
        mask_layers: [1, 2]
    },
    draggable: {},
    gravity: {
        scale: 1.0,
    },
};


const COMPONENT_COLORS = {
    renderer: "#3b6ea5",
    visual: "#7a4fa3",
    Collider: "#a34f4f",
    physics: "#008f40",
    gravity: "#2a0e5e",
    draggable: "#2e8572",
    solid: "#3b3b3b",
};

const COMPONENT_LABELS = {
    renderer: "Renderer",
    visual: "Visual",
    Collider: "Collider",
    physics: "Physics",
    draggable: "Drag",
    gravity: "Gravity"
};

const ICON_BASE = "/assets/a/icons/";
const ICON_COLLAPSED = ICON_BASE + "right.png";
const ICON_EXPANDED = ICON_BASE + "down.png";

function darkenColor(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.floor(((n >> 16) & 0xff) * (1 - amount)));
    const g = Math.max(0, Math.floor(((n >> 8) & 0xff) * (1 - amount)));
    const b = Math.max(0, Math.floor((n & 0xff) * (1 - amount)));
    return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}

function lightenColor(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const r0 = (n >> 16) & 0xff;
    const g0 = (n >> 8) & 0xff;
    const b0 = n & 0xff;
    const r = Math.min(255, Math.floor(r0 + (255 - r0) * amount));
    const g = Math.min(255, Math.floor(g0 + (255 - g0) * amount));
    const b = Math.min(255, Math.floor(b0 + (255 - b0) * amount));
    return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}

function compositeSpriteFromRenderer(rendererP) {
    if (!rendererP) return null;
    const W = Math.max(1, Math.floor(rendererP.size?.x ?? 5));
    const H = Math.max(1, Math.floor(rendererP.size?.y ?? 5));
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const cctx = c.getContext("2d");
    const imgd = cctx.createImageData(W, H);
    const pixels = new Array(W * H).fill(-1);

    const layers = rendererP.layers ||
        (rendererP.img !== undefined ? [{ frames: [rendererP.img] }] : [{ frames: [""] }]);

    for (const layer of layers) {
        let f = layer.frames?.[0];
        if (f === "?") f = "";
        if (!f) continue;
        for (let i = 0; i < f.length && i < W * H; i++) {
            const idx = charset.indexOf(f[i]);
            if (idx >= 0 && idx < palette.length) pixels[i] = idx;
        }
    }
    for (let i = 0; i < pixels.length; i++) {
        const o = i * 4;
        if (pixels[i] < 0) { imgd.data[o + 3] = 0; continue; }
        const hex = palette[pixels[i]];
        imgd.data[o] = parseInt(hex.slice(1, 3), 16);
        imgd.data[o + 1] = parseInt(hex.slice(3, 5), 16);
        imgd.data[o + 2] = parseInt(hex.slice(5, 7), 16);
        imgd.data[o + 3] = 255;
    }
    cctx.putImageData(imgd, 0, 0);
    return c;
}

function resizeFrameString(str, oldW, oldH, newW, newH) {
    if (!str || str === "?") return str;
    const pad = " ";
    const out = [];
    for (let y = 0; y < newH; y++) {
        for (let x = 0; x < newW; x++) {
            if (y < oldH && x < oldW) {
                out.push(str[y * oldW + x] ?? pad);
            } else {
                out.push(pad);
            }
        }
    }
    return out.join("");
}

function compositeColliderPreview(rendererP, colliderP) {
    if (!rendererP) return null;
    const W = Math.max(1, Math.floor(rendererP.size?.x ?? 5));
    const H = Math.max(1, Math.floor(rendererP.size?.y ?? 5));
    const SCALE = 64;
    const CW = W * SCALE;
    const CH = H * SCALE;

    const c = document.createElement("canvas");
    c.width = CW;
    c.height = CH;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            let emptycol = "#bfbfbf";
            if (((Math.floor(x / 4) + Math.floor(y / 4) + 1) % 2) == 0) emptycol = "#e8e8e8";
            ctx.fillStyle = emptycol;
            ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
        }
    }

    const sprite = compositeSpriteFromRenderer(rendererP);
    if (sprite) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, 0, 0, CW, CH);
    }

    if (!colliderP || !Array.isArray(colliderP.shapes)) return c;

    const MIN_DIM = Math.min(CW, CH);
    const lw = Math.max(2, MIN_DIM * 0.012);
    const handleR = Math.max(3, MIN_DIM * 0.022);

    for (const shape of colliderP.shapes) {
        if (!shape || typeof shape !== "object") continue;

        if (shape.type === "polygon" && Array.isArray(shape.points) && shape.points.length >= 2) {
            ctx.beginPath();
            shape.points.forEach((pt, i) => {
                const wx = pt.x * CW;
                const wy = pt.y * CH;
                if (i === 0) ctx.moveTo(wx, wy);
                else ctx.lineTo(wx, wy);
            });
            ctx.closePath();
            ctx.fillStyle = "rgba(255,255,255,0.18)";
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.65)";
            ctx.lineWidth = lw * 2.5;
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = lw;
            ctx.stroke();

        } else if (shape.type === "circle" && shape.center && typeof shape.radius === "number") {
            const cx = shape.center.x * CW;
            const cy = shape.center.y * CH;
            const rad = shape.radius * Math.min(W, H) * SCALE;

            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(255,255,255,0.18)";
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.65)";
            ctx.lineWidth = lw * 2.5;
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = lw;
            ctx.stroke();
        }
    }

    return c;
}

function showPopupAtBottom(options) {
    document.getElementById("cell-action-popup")?.remove();
    document.getElementById("cell-action-overlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "cell-action-overlay";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:999;";

    const popup = document.createElement("div");
    popup.id = "cell-action-popup";
    popup.style.cssText = "position:fixed;bottom:0;left:0;width:100%;max-height:60vh;overflow-y:auto;background:#1e1f22;color:#fff;padding:20px;box-sizing:border-box;border-radius:20px 20px 0 0;z-index:1000;transform:translateY(100%);transition:transform 0.3s ease;display:flex;flex-direction:column;gap:8px;";

    const title = document.createElement("h2");
    title.textContent = "Actions";
    title.style.cssText = "margin:0 0 8px 0;font-size:16px;";
    popup.appendChild(title);

    function closePopup() {
        popup.style.transform = "translateY(100%)";
        overlay.style.background = "rgba(0,0,0,0)";
        setTimeout(() => { popup.remove(); overlay.remove(); }, 300);
    }

    for (const opt of options) {
        const btn = document.createElement("button");
        btn.className = "btn";
        btn.textContent = opt.label;
        btn.style.cssText = "width:100%;text-align:left;padding:12px;";
        btn.onclick = () => {
            opt.onclick();
            closePopup();
        };
        popup.appendChild(btn);
    }

    overlay.onclick = closePopup;

    document.body.appendChild(overlay);
    document.body.appendChild(popup);
    void popup.offsetWidth;
    popup.style.transform = "translateY(0)";
}

function makeDotsButton(onclick) {
    const btn = document.createElement("button");
    btn.className = "dots-btn";
    btn.style.cssText = "position:absolute;bottom:2px;right:2px;width:18px;height:18px;background:rgba(0,0,0,0.75);border:none;border-radius:3px;color:#fff;font-size:12px;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;line-height:1;z-index:2;";
    btn.textContent = "⋮";
    btn.onclick = onclick;
    return btn;
}

export function initEntityEditor(entityName) {
    const title = document.getElementById("e-entity-name");
    const main = document.getElementById("e-entity-edit");
    main.style.padding = "12px";
    title.style.padding = "12px";
    title.style.marginBottom = "0"
    if (!title || !main) {
        console.error("entity editor HTML elements not found");
        return;
    }

    main.innerHTML = "";

    const entity = game.entities[entityName];

    if (!entityName || !entity) {
        title.innerText = "No entity selected";
        return;
    }

    title.innerText = entityName;

    if (!entity.components) {
        entity.components = [];
    }

    const collapsedMap = new WeakMap();

    function save() {
        game.entities[entityName] = entity;
        delete spritecache[entityName];
        window.refreshentitylist?.();
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);

        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;

        return node;
    }

    function inputField(parent, label, value, callback, type = "text") {
        const wrapper = el("div", "component-field");
        wrapper.appendChild(el("label", "component-label", label));
        wrapper.appendChild(el("br", "", ""))
        const input = el("input", "inp");
        input.type = type;
        input.value = value ?? "";

        input.addEventListener("input", () => {
            const newValue = type === "number"
                ? Number(input.value)
                : input.value;

            callback(newValue);
            save();
        });

        wrapper.appendChild(input);
        parent.appendChild(wrapper);

        return input;
    }

    function jsonField(parent, label, value, callback) {
        const wrapper = el("div", "component-field");
        wrapper.appendChild(el("label", "component-label", label));

        const textarea = el("textarea", "inp");
        textarea.value = JSON.stringify(value, null, 2);

        textarea.addEventListener("change", () => {
            try {
                const parsed = JSON.parse(textarea.value);

                callback(parsed);
                save();

                textarea.style.borderColor = "";
            } catch {
                textarea.style.borderColor = "red";
            }
        });

        wrapper.appendChild(textarea);
        parent.appendChild(wrapper);
    }
    function makeSpritePreview(img, size) {
        const canvas = document.createElement("canvas");

        canvas.width = Math.max(1, size.x);
        canvas.height = Math.max(1, size.y);

        canvas.className = "entity-sprite-preview";
        canvas.style.width = "100%";
        canvas.style.aspectRatio = "1 / 1";
        canvas.style.height = "auto";
        canvas.style.imageRendering = "pixelated";
        canvas.style.objectFit = "contain";
        canvas.style.display = "block";
        canvas.style.cursor = "pointer";

        const ctx = canvas.getContext("2d");
        const imageData = ctx.createImageData(canvas.width, canvas.height);

        for (let i = 0; i < img.length && i < size.x * size.y; i++) {
            const index = charset.indexOf(img[i]);

            if (index < 0 || index >= palette.length) continue;

            const hex = palette[index];

            const pixel = i * 4;

            imageData.data[pixel] = parseInt(hex.slice(1, 3), 16);
            imageData.data[pixel + 1] = parseInt(hex.slice(3, 5), 16);
            imageData.data[pixel + 2] = parseInt(hex.slice(5, 7), 16);
            imageData.data[pixel + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);

        return canvas;
    }

    function numericRow(parent, labelText, initial, callback, opts = {}) {
        const row = el("div", "");
        row.style.display = "flex";
        row.style.alignItems = "center";
        row.style.justifyContent = "space-between";
        row.style.gap = "8px";
        row.style.margin = "6px 0";
        if (opts.flex) {
            row.style.flex = opts.flex;
            row.style.minWidth = "0";
        }

        const lbl = el("label", "component-label", labelText);
        lbl.style.margin = "0";
        lbl.style.whiteSpace = "nowrap";
        row.appendChild(lbl);

        numberStepper(row, null, initial, callback, {
            min: opts.min,
            max: opts.max,
            step: opts.step,
            width: opts.stepperWidth || "9em"
        });

        if (parent) parent.appendChild(row);
        return row;
    }

    function renderRenderer(card, component) {
        const p = component.p;

        if (!p.size) p.size = { x: 5, y: 5 };
        if (!p.mode) p.mode = "loop";
        if (p.fps === undefined) p.fps = 8;
        if (p.initialFrame === undefined) p.initialFrame = 0;
        if (p.endFrame === undefined) p.endFrame = -1;
        if (!p.layers) {
            if (p.img !== undefined) {
                p.layers = [{ frames: [p.img] }];
                delete p.img;
            } else {
                p.layers = [{ frames: [""] }];
            }
        }
        const spriteSection = el("div", "component-field");
        spriteSection.appendChild(el("label", "component-label", "Sprite:"));
        spriteSection.appendChild(el("br", "", ""));
        const previewButton = el("button", "btn sprite-edit-button");
        previewButton.type = "button";
        previewButton.title = "click to edit sprite & frames";
        previewButton.style.width = "100%";
        previewButton.style.maxWidth = "320px";
        previewButton.style.margin = "0";
        previewButton.style.display = "block";
        previewButton.style.padding = "8px";
        previewButton.style.boxSizing = "border-box";
        function makeCompositePreview() {
            return compositeSpriteFromRenderer(p);
        }
        function updatePreview() {
            const c = makeCompositePreview();
            if (c) {
                c.style.width = "100%";
                c.style.aspectRatio = "1 / 1";
                c.style.height = "auto";
                c.style.display = "block";
                c.style.imageRendering = "pixelated";
            }
            previewButton.replaceChildren(c);
        }
        previewButton.onclick = () => {
            sprite_editor(p, (newP) => {
                p.size = newP.size;
                p.layers = newP.layers;
                if (newP.mode !== undefined) p.mode = newP.mode;
                if (newP.fps !== undefined) p.fps = newP.fps;
                if (newP.initialFrame !== undefined) p.initialFrame = newP.initialFrame;
                if (newP.endFrame !== undefined) p.endFrame = newP.endFrame;
                save();
                updatePreview();
                syncModeUI();
            });
        };

        spriteSection.appendChild(previewButton);
        spriteSection.appendChild(el("br", "", ""));
        const totalFrames = Math.max(1, ...p.layers.map(l => l.frames.length));

        card.appendChild(spriteSection);
        updatePreview();
        const size = el("div", "component-object");
        size.appendChild(el("h4", "bold bigger margin-8 nomarg-x", "Sprite size:"));

        const modeSection = el("div", "component-object");
        modeSection.appendChild(el("h4", "bigger bold margin-8 nomarg-x", "Playback:"));
        const modeName = "renderer-mode-" + Math.random().toString(36).slice(2, 9);
        const switcher = el("div", "switcher");
        const modeRadios = {};

        for (const m of ["still", "loop", "once"]) {
            const id = modeName + "-" + m;

            const radio = el("input", "");
            radio.type = "radio";
            radio.name = modeName;
            radio.id = id;
            radio.value = m;
            if (p.mode === m) radio.checked = true;
            radio.onchange = () => {
                if (radio.checked) {
                    p.mode = m;
                    save();
                }
            };
            modeRadios[m] = radio;
            const lbl = el("label", "");
            lbl.htmlFor = id;
            lbl.textContent = m;
            switcher.appendChild(radio);
            switcher.appendChild(lbl);
        }
        modeSection.appendChild(switcher);
        function syncModeUI() {
            const r = modeRadios[p.mode];
            if (r) r.checked = true;
        }

        numericRow(modeSection, "FPS", p.fps, v => {
            p.fps = Math.max(1, Math.floor(v) || 8);
            save();
        }, { min: 1, step: 1 });

        numericRow(modeSection, "Initial frame", p.initialFrame, v => {
            p.initialFrame = Math.max(0, Math.floor(Number(v) || 0));
        }, { min: 0, step: 1 });

        numericRow(modeSection, "End frame (-1 = last)", p.endFrame, v => {
            let n = Math.floor(Number(v));
            if (isNaN(n) || n < -1) n = -1;
            p.endFrame = n;
        }, { min: -1, step: 1 });

        card.appendChild(el("hr", "margin-8 nomarg-x"))
        card.appendChild(modeSection);

        numericRow(size, "Width:", p.size.x, v => {
            const newW = Math.max(1, Math.floor(Number(v) || 1));
            const oldW = Math.max(1, Math.floor(Number(p.size.x) || 1));
            const oldH = Math.max(1, Math.floor(Number(p.size.y) || 1));
            if (newW !== oldW) {
                for (const layer of p.layers) {
                    for (let i = 0; i < layer.frames.length; i++) {
                        layer.frames[i] = resizeFrameString(layer.frames[i], oldW, oldH, newW, oldH);
                    }
                }
                p.size.x = newW;
                save();
            }
            updatePreview();
        }, { min: 1, step: 1 });

        numericRow(size, "Height:", p.size.y, v => {
            const newH = Math.max(1, Math.floor(Number(v) || 1));
            const oldW = Math.max(1, Math.floor(Number(p.size.x) || 1));
            const oldH = Math.max(1, Math.floor(Number(p.size.y) || 1));
            if (newH !== oldH) {
                for (const layer of p.layers) {
                    for (let i = 0; i < layer.frames.length; i++) {
                        layer.frames[i] = resizeFrameString(layer.frames[i], oldW, oldH, oldW, newH);
                    }
                }
                p.size.y = newH;
                save();
            }
            updatePreview();
        }, { min: 1, step: 1 });

        card.appendChild(el("hr", "margin-8 nomarg-x"))
        card.appendChild(size);

    }

    function renderVisual(card, component) {
        // no visual editor cuxz no visual editing in here 
    }

    function renderCollider(card, component) {
        const p = component.p;

        if (!p.shapes) p.shapes = [];

        card.appendChild(el("h4", "", "Collision shapes:"));

        const previewButton = el("button", "btn sprite-edit-button");
        previewButton.type = "button";
        previewButton.title = "click to open collider editor";
        previewButton.style.width = "100%";
        previewButton.style.maxWidth = "320px";
        previewButton.style.margin = "0";
        previewButton.style.display = "block";
        previewButton.style.padding = "8px";
        previewButton.style.boxSizing = "border-box";

        function updateColliderPreview() {
            const rendererP = entity.components.find(c => c.type === "renderer")?.p;
            const c = compositeColliderPreview(rendererP, p);
            if (c) {
                c.style.width = "100%";
                c.style.aspectRatio = "1 / 1";
                c.style.height = "auto";
                c.style.display = "block";
                c.style.imageRendering = "pixelated";
            }
            previewButton.replaceChildren(c);
        }

        updateColliderPreview();

        previewButton.onclick = () => {
            const rendererP = entity.components.find(c => c.type === "renderer")?.p;
            const spriteSize = rendererP?.size ?? { x: 5, y: 5 };
            const spriteCanvas = compositeSpriteFromRenderer(rendererP);
            collider_editor(p, spriteSize, spriteCanvas, (newP) => {
                p.shapes = newP.shapes;
                save();
                render();
            });
        };

        card.appendChild(previewButton);
    }

    function renderPhysics(card, component) {
        const p = component.p;

        if (!p.velocity) p.velocity = { x: 0, y: 0 };
        if (p.mass === undefined) p.mass = 1.0;
        if (p.friction === undefined) p.friction = 0.5;

        numericRow(card, "Velocity X", p.velocity.x, v => {
            p.velocity.x = Number(v) || 0;
            save();
        }, { step: 0.5 });

        numericRow(card, "Velocity Y", p.velocity.y, v => {
            p.velocity.y = Number(v) || 0;
            save();
        }, { step: 0.5 });

        numericRow(card, "Mass", p.mass, v => {
            p.mass = Math.max(0.001, Number(v) || 1);
            save();
        }, { min: 0.001, step: 0.1 });

        numericRow(card, "Friction", p.friction, v => {
            p.friction = Math.max(0, Number(v) || 0);
            save();
        }, { min: 0, step: 0.1 });
    }

    function render() {
        main.innerHTML = "";

        main.appendChild(el("h2", "nomarg-y", "Components"));

        entity.components.forEach((component, index) => {
            if (!component.p) {
                component.p = {};
            }
            if (["visual"].includes(component.type)) {
                return;
            }
            const card = el("div", "");
            const isCollapsed = !!collapsedMap.get(component);
            card.style.marginTop = "0px";
            card.style.marginBottom = isCollapsed ? "0px" : "32px";
            const header = el("div", "header");
            const body = el("div", "");
            if (component.type !== "visual") {
                const baseColor = COMPONENT_COLORS[component.type] || "#444444";
                header.style.background = baseColor;
                header.style.borderTop = "none";
                header.style.borderBottom = "4px solid " + darkenColor(baseColor, 0.45);
                header.style.color = "#ffffff";
                header.style.height = "32px";
                header.style.minHeight = "32px";
                header.style.maxHeight = "32px";
                header.style.paddingTop = "0";
                header.style.paddingBottom = "0";
                header.style.paddingLeft = "10px";
                header.style.paddingRight = "10px";
                header.style.marginLeft = "-12px";
                header.style.marginRight = "-12px";
                header.style.borderRadius = "0";
                header.style.display = "flex";
                header.style.alignItems = "center";
                header.style.justifyContent = "space-between";
                header.style.gap = "8px";
                header.style.boxSizing = "border-box";
                header.style.cursor = "pointer";

                const left = el("div", "");
                left.style.display = "flex";
                left.style.alignItems = "center";
                left.style.gap = "8px";
                left.style.minWidth = "0";
                left.style.height = "100%";

                const arrow = document.createElement("img");
                arrow.src = isCollapsed ? ICON_COLLAPSED : ICON_EXPANDED;
                arrow.alt = isCollapsed ? "collapsed" : "expanded";
                arrow.draggable = false;
                arrow.width = 16;
                arrow.height = 16;
                arrow.style.width = "16px";
                arrow.style.height = "16px";
                arrow.style.minWidth = "16px";
                arrow.style.minHeight = "16px";
                arrow.style.maxWidth = "16px";
                arrow.style.maxHeight = "16px";
                arrow.style.flex = "0 0 16px";
                arrow.style.objectFit = "contain";
                arrow.style.objectPosition = "center";
                arrow.style.display = "block";
                arrow.style.pointerEvents = "none";
                arrow.style.imageRendering = "pixelated";
                arrow.style.alignSelf = "center";
                left.appendChild(arrow);

                const heading = el("h3", "", COMPONENT_LABELS[component.type] || component.type);
                heading.style.margin = "0";
                heading.style.color = "#ffffff";
                heading.style.fontSize = "15px";
                heading.style.fontWeight = "normal";
                heading.style.lineHeight = "1.2";
                left.appendChild(heading);

                header.appendChild(left);

                if (!["renderer"].includes(component.type)) {
                    const dots = el("button", "ghost-btn", "...");
                    dots.title = "More actions";
                    dots.style.color = "#ffffff";
                    dots.onclick = (e) => {
                        e.stopPropagation();
                        showPopupAtBottom([
                            {
                                label: "Delete component",
                                onclick: () => {
                                    entity.components.splice(index, 1);
                                    save();
                                    render();
                                }
                            }
                        ]);
                    };
                    header.appendChild(dots);
                }

                body.style.display = isCollapsed ? "none" : "block";

                header.onclick = () => {
                    const nowCollapsed = !collapsedMap.get(component);
                    collapsedMap.set(component, nowCollapsed);
                    render();
                };

            }

            card.appendChild(header);
            card.appendChild(body);

            switch (component.type) {
                case "renderer":
                    renderRenderer(body, component);
                    break;

                case "visual":
                    renderVisual(body, component);
                    break;

                case "Collider":
                    renderCollider(body, component);
                    break;

                case "physics":
                    renderPhysics(body, component);
                    break;

                default:
                    body.appendChild(
                        el("p", "component-info",
                            "no editor defined for this component")
                    );
            }

            main.appendChild(card);
        });

        const addSection = el("div", "component-add");

        addSection.appendChild(el("h3", "", "Add component"));

        const select = el("select", "dropdown");

        for (const type of Object.keys(COMPONENT_DEFAULTS)) {
            if (entity.components.some(c => c.type === type)) continue;

            const option = el("option", "", type);
            option.value = type;
            select.appendChild(option);
        }

        const addButton = el("button", "btn", "Add component");

        addButton.disabled = select.options.length === 0;

        addButton.onclick = () => {
            const type = select.value;

            if (!type || !COMPONENT_DEFAULTS[type]) return;
            if (entity.components.some(c => c.type === type)) return;

            entity.components.push({
                type,
                p: structuredClone(COMPONENT_DEFAULTS[type])
            });

            save();
            render();
        };

        addSection.appendChild(select);
        addSection.appendChild(addButton);

        main.appendChild(addSection);
        main.appendChild(el("div", "h-128"))
        save();
    }

    render();
}