import { game, palette, charset, spritecache } from "./state.js";
import { sprite_editor } from "./editors/sprite_editor.js";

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
    }
};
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
        wrapper.appendChild(el("br","",""))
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
        canvas.style.width = "128px";
        canvas.style.height = "128px";
        canvas.style.imageRendering = "pixelated";
        canvas.style.objectFit = "contain";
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

        function renderCollider(card, component) {
        const p = component.p;

        if (!p.shapes) p.shapes = [];

        card.appendChild(el("h4", "", "Collision shapes"));

        const editBtn = el("button", "btn", "Open collider editor");
        editBtn.style.marginBottom = "8px";
        editBtn.onclick = () => {
            const renderer = entity.components.find(c => c.type === "renderer");
            const spriteSize = renderer?.p?.size ?? { x: 5, y: 5 };
            const spriteCanvas = compositeSpriteFromRenderer(renderer?.p);
            collider_editor(p, spriteSize, spriteCanvas, (newP) => {
                p.shapes = newP.shapes;
                save();
                render();
            });
        };
        card.appendChild(editBtn);

        jsonField(card, "Shapes", p.shapes, value => {
            p.shapes = value;
        });

        const addPolygon = el("button", "btn", "+ Polygon");

        addPolygon.onclick = () => {
            p.shapes.push({
                type: "polygon",
                points: [
                    { x: 0, y: 0 },
                    { x: 1, y: 0 },
                    { x: 1, y: 1 },
                    { x: 0, y: 1 }
                ]
            });

            save();
            render();
        };

        const addCircle = el("button", "btn", "+ Circle");

        addCircle.onclick = () => {
            p.shapes.push({
                type: "circle",
                center: { x: 0.5, y: 0.5 },
                radius: 0.2
            });

            save();
            render();
        };

        card.appendChild(addPolygon);
        card.appendChild(addCircle);
    }

    function renderVisual(card, component) {
        // no visual editor cuxz no visual editing in here 
    }

    function renderCollider(card, component) {
        const p = component.p;

        if (!p.shapes) p.shapes = [];

        card.appendChild(el("h4", "", "Collision shapes"));

        jsonField(card, "Shapes", p.shapes, value => {
            p.shapes = value;
        });

        const addPolygon = el("button", "btn", "+ Polygon");

        addPolygon.onclick = () => {
            p.shapes.push({
                type: "polygon",
                points: [
                    { x: 0, y: 0 },
                    { x: 1, y: 0 },
                    { x: 1, y: 1 },
                    { x: 0, y: 1 }
                ]
            });

            save();
            render();
        };

        const addCircle = el("button", "btn", "+ Circle");

        addCircle.onclick = () => {
            p.shapes.push({
                type: "circle",
                center: { x: 0.5, y: 0.5 },
                radius: 0.2
            });

            save();
            render();
        };

        card.appendChild(addPolygon);
        card.appendChild(addCircle);
    }

    function render() {
        main.innerHTML = "";

        main.appendChild(el("h2", "", "Components"));

        entity.components.forEach((component, index) => {
            if (!component.p) {
                component.p = {};
            }
            if (["visual"].includes(component.type)){
                return ;
            }
            const card = el("div", "card");
            const header = el("div", "header");

            if (component.type !== "visual") {
                header.appendChild(el("h3", "", component.type));
                if (!["renderer"].includes(component.type)){
                    const remove = el("button", "btn", "Delete");
                        remove.onclick = () => {
                        entity.components.splice(index, 1);
                        save();
                        render();
                    };

                    header.appendChild(remove);
                }


            }

            card.appendChild(header);

            switch (component.type) {
                case "renderer":
                    renderRenderer(card, component);
                    break;

                case "visual":
                    renderVisual(card, component);
                    break;

                case "Collider":
                    renderCollider(card, component);
                    break;

                default:
                    card.appendChild(
                        el("p", "component-info",
                            "no editor defined for this component")
                    );
            }

            main.appendChild(card);
        });

        const addSection = el("div", "component-add");

        addSection.appendChild(el("h3", "", "Add component"));

        const select = el("select", "component-input");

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

        save();
    }

    render();
}