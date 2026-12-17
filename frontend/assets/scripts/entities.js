import {
  game,
  palette,
  charset,
  spritecache,
  editorState
} from "./state.js";

import { switcharoo } from "./editor.js";

export const template_entities = {
  "Empty Entity": {
    "components": [
      {
        "type": "renderer",
        "p": {
          "size": {
            "x": 5,
            "y": 5
          },
          "mode": "loop",
          "fps": 8,
          "initialFrame": 0,
          "layers": [
            {
              "frames": [
                "2d2d22c2c2d222d2ddd222222",
                "222222c2c2d222d2ddd222222"
              ]
            }
          ]
        }
      },
      {
        "type": "visual",
        "p": {
          "vars": {
            "hello": "world"
          },
          "nodes": [
            {
              "t": "onClick",
              "to": {
                "t": "changeProp",
                "inputs": {
                  "n": "x",
                  "val": {
                    "t": "add",
                    "inputs": {
                      "a": {
                        "t": "getProp",
                        "inputs": {
                          "n": "x"
                        }
                      },
                      "b": 1.2
                    }
                  }
                }
              }
            }
          ]
        }
      },
      {
        "type": "Collider",
        "p": {
          "shapes": [
            {
              "type": "polygon",
              "points": [
                { "x": 0.0, "y": 0.0 },
                { "x": 1.0, "y": 0.0 },
                { "x": 1.0, "y": 1.0 },
                { "x": 0.0, "y": 1.0 }
              ]
            }
          ]
        }
      }
    ]
  },
  "Crate": {
    "components": [
      {
        "type": "renderer",
        "p": {
          "size": { "x": 7, "y": 7 },
          "mode": "loop",
          "fps": 8,
          "initialFrame": 0,
          "layers": [
            {
              "frames": [
                "IIIIIIIIKJJJKIIJKJKJIIJJKJJIIJKJKJIIKJJJKIIIIIIII"
              ]
            }
          ],
          "endFrame": -1
        }
      },{
        "type": "visual",
        "p": {}
      },
      {
        "type": "Collider",
        "p": {
          "shapes": [
            { "type": "polygon", "points": [
              { "x": 0, "y": 0 }, { "x": 1, "y": 0 }, { "x": 1, "y": 1 }, { "x": 0, "y": 1 }
            ]}
          ]
        }
      },
      { "type": "solid", "p": {} },
      { "type": "physics", "p": {
        "velocity": { "x": 0, "y": 0 }, "mass": 1, "friction": 0.5,
        "col_layers": [1], "mask_layers": [1, 2]
      }},
      { "type": "draggable", "p": {} },
      { "type": "gravity", "p": { "scale": 1 } }
    ]
  }
};
export function resolvelayerframe(frames, frame) {
  if (!frames || frame < 0 || frame >= frames.length) return "";
  const f = frames[frame];
  if (f === "?") return resolvelayerframe(frames, frame - 1);
  return f;
}
export function getrendererlayers(p) {
  if (p.layers) return p.layers;
  if (p.img !== undefined) return [{ frames: [p.img] }];
  return [{ frames: [""] }];
}

function getplaybackmode(p) {
  return p.mode || "loop";
}

export function getentityframecount(entityname) {
  const entity = game.entities[entityname];
  if (!entity) return 1;
  const renderercomp = entity.components?.find(c => c.type === "renderer");
  if (!renderercomp) return 1;
  if (getplaybackmode(renderercomp.p) === "still") return 1;
  const layers = getrendererlayers(renderercomp.p);
  let max = 1;
  for (const layer of layers) {
    if (layer.frames && layer.frames.length > max) max = layer.frames.length;
  }
  return max;
}

export function getentityframe(entityname, nowms) {
  const entity = game.entities[entityname];
  if (!entity) return 0;
  const rc = entity.components?.find(c => c.type === "renderer");
  if (!rc) return 0;
  const p = rc.p;
  const mode = getplaybackmode(p);
  const total = getentityframecount(entityname);
  const initialFrame = Math.min(
    Math.max(0, Math.floor(p.initialFrame || 0)),
    Math.max(0, total - 1)
  );
  if (mode === "still") return initialFrame;
  if (total <= 1) return initialFrame;
  const fps = Math.max(1, Number(p.fps) || 8);
  const raw = Math.floor(nowms / (1000 / fps));
  if (mode === "once") return Math.min(initialFrame + raw, total - 1);
  return (initialFrame + raw) % total;
}

// utils
export function getentitysprite(entityname, frame = 0) {
  if (spritecache[entityname] && spritecache[entityname][frame]) {
    return spritecache[entityname][frame];
  }

  const entity = game.entities[entityname];
  if (!entity) return null;

  const renderercomp = entity.components?.find(c => c.type === "renderer");
  if (!renderercomp) return null;

  const size = renderercomp.p.size;
  const layers = getrendererlayers(renderercomp.p);

  const canvas = document.createElement("canvas");
  canvas.width = size.x;
  canvas.height = size.y;

  const sctx = canvas.getContext("2d");
  const imgdata = sctx.createImageData(size.x, size.y);
  const pixels = new Array(size.x * size.y).fill(-1);

  for (const layer of layers) {
    const framestr = resolvelayerframe(layer.frames, frame);
    if (!framestr) continue;

    for (let i = 0; i < framestr.length && i < size.x * size.y; i++) {
      const index = charset.indexOf(framestr[i]);
      if (index !== -1 && index < palette.length) {
        pixels[i] = index;
      }
    }
  }

  for (let i = 0; i < pixels.length; i++) {
    const idx = i * 4;
    if (pixels[i] < 0) {
      imgdata.data[idx] = 0;
      imgdata.data[idx + 1] = 0;
      imgdata.data[idx + 2] = 0;
      imgdata.data[idx + 3] = 0;
    } else {
      const hex = palette[pixels[i]];
      imgdata.data[idx] = parseInt(hex.slice(1, 3), 16);
      imgdata.data[idx + 1] = parseInt(hex.slice(3, 5), 16);
      imgdata.data[idx + 2] = parseInt(hex.slice(5, 7), 16);
      imgdata.data[idx + 3] = 255;
    }
  }

  sctx.putImageData(imgdata, 0, 0);

  if (!spritecache[entityname]) spritecache[entityname] = {};
  spritecache[entityname][frame] = canvas;

  return canvas;
}

export function selectentity(name) {
  editorState.selectedentity = name;
  window.selectedentity = name;

  const items = document.querySelectorAll(".entity-list .entity-item");

  items.forEach(item => {
    if (item.textContent === name) {
      item.style.background = "#8b8b8b5e";
    } else {
      item.style.background = "";
    }
  });

  if (window.onentityselected) {
    window.onentityselected(name);
  }
  if (window.matchMedia('(max-width: 768px)').matches){
    toggleSidebar(false);
  }
}

const GHOST_CLASS = "touch-drag-ghost";
const LONG_HOLD_MS = 180;
const CANCEL_VERTICAL_PX = 12;
const ACTIVATE_HORIZONTAL_PX = 12;

let touchdrag = null;

function removeallghosts() {
  document.querySelectorAll("." + GHOST_CLASS).forEach(el => el.remove());
}

function createdragghost(name, x, y) {
  const sprite = window.getentitysprite?.(name);
  if (!sprite) return null;

  const ghost = document.createElement("img");
  ghost.src = sprite.toDataURL();
  ghost.className = GHOST_CLASS;
  ghost.style.position = "fixed";
  ghost.style.pointerEvents = "none";
  ghost.style.zIndex = "99999";
  ghost.style.width = "64px";
  ghost.style.height = "64px";
  ghost.style.imageRendering = "pixelated";
  ghost.style.opacity = "0.9";
  ghost.style.transform = "translate(-50%, -50%)";
  ghost.style.left = x + "px";
  ghost.style.top = y + "px";
  ghost.style.filter = "drop-shadow(0 0 6px rgba(0,0,0,0.9))";
  document.body.appendChild(ghost);
  return ghost;
}

function movedragghost(ghost, x, y) {
  if (!ghost) return;
  ghost.style.left = x + "px";
  ghost.style.top = y + "px";
}

function activatesidebarclose() {
  if (window.matchMedia("(max-width: 768px)").matches) {
    document.getElementById("list-of-en")?.classList.remove("open");
    document.getElementById("sidebar-backdrop")?.classList.remove("open");
  }
}

function activateghost(d) {
  if (d.active || d.cancelled) return;
  if (d.timer) { clearTimeout(d.timer); d.timer = null; }
  d.active = true;
  d.ghost = createdragghost(d.name, d.x, d.y);
  activatesidebarclose();
}

window.addEventListener("touchmove", (e) => {
  if (!touchdrag) return;
  const d = touchdrag;

  let t = null;
  for (const tt of e.touches) {
    if (tt.identifier === d.id) { t = tt; break; }
  }
  if (!t) return;

  d.x = t.clientX;
  d.y = t.clientY;

  if (!d.active) {
    if (d.cancelled) return;

    const dx = t.clientX - d.startX;
    const dy = t.clientY - d.startY;

    if (Math.abs(dy) > CANCEL_VERTICAL_PX && Math.abs(dy) > Math.abs(dx)) {
      d.cancelled = true;
      if (d.timer) { clearTimeout(d.timer); d.timer = null; }
      return;
    }

    if (Math.abs(dx) > ACTIVATE_HORIZONTAL_PX && Math.abs(dx) > Math.abs(dy)) {
      activateghost(d);
    } else {
      return;
    }
  }

  e.preventDefault();
  movedragghost(d.ghost, d.x, d.y);
  if (d.suppressfn) d.suppressfn();
}, { passive: false });

window.addEventListener("touchend", (e) => {
  if (!touchdrag) return;
  const d = touchdrag;
  touchdrag = null;

  if (d.timer) { clearTimeout(d.timer); d.timer = null; }

  removeallghosts();
  if (d.el) d.el.draggable = d.wasDraggable;

  if (!d.active) return;

  window.__suppresscanvasclickuntil = Date.now() + 400;

  let t = null;
  for (const tt of e.changedTouches) {
    if (tt.identifier === d.id) { t = tt; break; }
  }
  if (!t) return;

  const cnv = document.getElementById("editor-canvas");
  if (!cnv) return;

  const rect = cnv.getBoundingClientRect();

  if (
    t.clientX >= rect.left && t.clientX <= rect.right &&
    t.clientY >= rect.top  && t.clientY <= rect.bottom
  ) {
    window.placeentityatpixel?.(d.name, t.clientX - rect.left, t.clientY - rect.top);
  }
}, { passive: false });

window.addEventListener("touchcancel", () => {
  if (!touchdrag) return;
  const d = touchdrag;
  touchdrag = null;

  if (d.timer) { clearTimeout(d.timer); d.timer = null; }

  removeallghosts();
  if (d.el) d.el.draggable = d.wasDraggable;
}, { passive: false });

window.addEventListener("blur", () => {
  if (touchdrag && touchdrag.timer) {
    clearTimeout(touchdrag.timer);
    touchdrag.timer = null;
  }
  touchdrag = null;
  removeallghosts();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (touchdrag && touchdrag.timer) {
      clearTimeout(touchdrag.timer);
      touchdrag.timer = null;
    }
    touchdrag = null;
    removeallghosts();
  }
});

setInterval(() => {
  if (!touchdrag) {
    const ghosts = document.querySelectorAll("." + GHOST_CLASS);
    if (ghosts.length > 0) {
      ghosts.forEach(el => el.remove());
    }
  }
}, 500);

export function refreshentitylist() {
  const er = document.querySelector(".entity-list");
  er.innerHTML = "";
  removeallghosts();
  touchdrag = null;

  for (const name in game.entities) {
    const element = document.createElement("button");
    const preview = document.createElement("img");
    const spritecanvas = window.getentitysprite(name);
    preview.src = spritecanvas.toDataURL();
    preview.className = "pix-img a1-1 w-20 mr"
    preview.style.width = "40px";
    preview.style.height = "40px";
    preview.style.aspectRatio = "1 / 1";
    preview.style.flexShrink = "0";
    preview.style.objectFit = "contain";
    element.appendChild(preview);
    element.className = "btn-none entity-item flex y-center";
    element.draggable = true;

    const ppp = document.createElement("p");
    ppp.textContent = name;
    ppp.style = "margin-top:10px; margin-bottom:10px;";
    element.appendChild(ppp);

    const delbut = document.createElement("button");
    delbut.className = "btn ghost-btn";

    delbut.onclick = () => {
      delete game.entities[name];
      game.scene = game.scene.filter(item => item.t !== name);
      refreshentitylist();
    };

    const delico = document.createElement("img");
    delico.src = "/assets/a/icons/trash.png";
    delico.className = "icon pix-img";

    delbut.appendChild(delico);
    element.appendChild(delbut);

    const editbut = document.createElement("button");
    editbut.className = "btn ghost-btn";
    editbut.onclick = () =>{
      selectentity(name)
      switcharoo(1)
    }

    let suppressclick = false;

    element.onclick = () => {
      if (suppressclick) {
        suppressclick = false;
        return;
      }
      selectentity(name);
      if (window.current_panel===1){
        switcharoo(1);
      }else{
        switcharoo(2)
      }
      
      
    };

    const editico = document.createElement("img");
    editico.src = "/assets/a/icons/edit.png";
    editico.className = "icon pix-img";

    editbut.appendChild(editico);
    element.appendChild(editbut);

    if (editorState.selectedentity === name) {
      element.style.background = "#8b8b8b5e";
    }

    element.addEventListener("dragstart", (e) => {
      if (touchdrag) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData("entity", name);
    });

    element.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      if (touchdrag) return;

      const t = e.touches[0];

      touchdrag = {
        name,
        el: element,
        id: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        x: t.clientX,
        y: t.clientY,
        active: false,
        cancelled: false,
        ghost: null,
        timer: null,
        wasDraggable: element.draggable,
        suppressfn: () => {
          suppressclick = true;
          setTimeout(() => { suppressclick = false; }, 400);
        }
      };

      element.draggable = false;
      suppressclick = false;

      const d = touchdrag;
      d.timer = setTimeout(() => {
        if (!touchdrag || touchdrag !== d) return;
        activateghost(d);
      }, LONG_HOLD_MS);
    }, { passive: true });

    er.appendChild(element);
  }
}

export function addentity(i) {
  let name = i;
  let count = 2;

  while (game.entities[name]) {
    name = `${i} (${count})`;
    count++;
  }

  const entity = structuredClone(template_entities[i]);
  const renderer = entity.components.find(c => c.type === "renderer");

  if (renderer) {
    if (renderer.p.layers) {
      const allchars = new Set();
      for (const layer of renderer.p.layers) {
        for (const f of layer.frames) {
          if (f === "?" || f === "") continue;
          for (const c of f.replace(/\s/g, "")) allchars.add(c);
        }
      }
      const uniqueChars = [...allchars];

      const indexes = Array.from(
        { length: palette.length },
        (_, i) => i
      );

      for (let j = indexes.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [indexes[j], indexes[k]] = [indexes[k], indexes[j]];
      }

      const mapping = new Map();

      uniqueChars.forEach((char, index) => {
        mapping.set(char, charset[indexes[index]]);
      });

      for (const layer of renderer.p.layers) {
        layer.frames = layer.frames.map(f => {
          if (f === "?" || f === "") return f;
          return [...f.replace(/\s/g, "")]
            .map(char => mapping.get(char))
            .join("");
        });
      }
    } else if (renderer.p.img !== undefined) {
      const img = renderer.p.img.replace(/\s/g, "");
      const uniqueChars = [...new Set(img)];

      const indexes = Array.from(
        { length: palette.length },
        (_, i) => i
      );

      for (let j = indexes.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [indexes[j], indexes[k]] = [indexes[k], indexes[j]];
      }

      const mapping = new Map();

      uniqueChars.forEach((char, index) => {
        mapping.set(char, charset[indexes[index]]);
      });

      renderer.p.img = [...img]
        .map(char => mapping.get(char))
        .join("");
    }
  }

  game.entities[name] = entity;
  delete spritecache[name];
  refreshentitylist();
}
window.refreshentitylist = refreshentitylist;