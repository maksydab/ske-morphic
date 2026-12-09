
import { game, palette, charset, spritecache } from "./state.js";
import { sprite_editor } from "./editors/sprite_editor.js";

const COMPONENT_DEFAULTS = {
    renderer: {
        img: "2h2h2h2h2h2h2h2h2h2h2h2h2",
        size: { x: 5, y: 5 }
    },

    visual: {
        vars: {},
        nodes: []
    },

    Collider: {
        shapes: []
    }
};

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

    function renderRenderer(card, component) {
        const p = component.p;

        if (!p.size) p.size = { x: 5, y: 5 };
        if (p.img === undefined) p.img = "";

        const spriteSection = el("div", "component-field");

        spriteSection.appendChild(
            el("label", "component-label", "Sprite")
        );

        const spriteButton = el("button", "btn sprite-edit-button");
        spriteButton.type = "button";
        spriteButton.title = "click to edit sprite";

        const preview = makeSpritePreview(p.img, p.size);
        spriteButton.appendChild(preview);

        const hint = el("span", "component-info", "click to edit sprite");

        spriteSection.appendChild(spriteButton);
        spriteSection.appendChild(hint);

        spriteButton.onclick = () => {
            sprite_editor((newSprite) => {
                if (typeof newSprite !== "string") return;
                p.img = newSprite;
                save();
                const newPreview = makeSpritePreview(p.img, p.size);
                spriteButton.replaceChildren(newPreview);
            });
        };

        card.appendChild(spriteSection);

        const size = el("div", "component-object");
        size.appendChild(el("h4", "", "Sprite size"));

        inputField(size, "Width", p.size.x, value => {
            p.size.x = value;
            updateSpritePreview();
        }, "number");

        inputField(size, "Height", p.size.y, value => {
            p.size.y = value;
            updateSpritePreview();
        }, "number");

        function updateSpritePreview() {
            const newPreview = makeSpritePreview(p.img, p.size);
            spriteButton.replaceChildren(newPreview);
        }

        card.appendChild(size);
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

            const card = el("div", "component-card");
            const header = el("div", "component-header");

            if (component.type !== "visual") {
                header.appendChild(el("h3", "", component.type));

                const remove = el("button", "btn ghost-btn", "Delete");

                remove.onclick = () => {
                    entity.components.splice(index, 1);
                    save();
                    render();
                };

                header.appendChild(remove);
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
