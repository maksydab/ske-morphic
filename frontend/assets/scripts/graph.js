import { switcharoo } from "./editor.js";

const cnv = document.getElementById("programming-canvas");
const ctx = cnv.getContext("2d");

const catcolors = {
  control: "rgb(46, 230, 0)",
  getter: "rgb(161, 0, 224)",
  arithmetic: "rgba(46, 125, 199, 1)",
  event: "rgb(46, 230, 0)",
  variable: "rgb(30, 210, 192)",
  logic: "rgb(161, 0, 224)",
  string: "rgb(190, 122, 20)",
  list: "#1f8a8aff",
  literal: "#5a5a5aff"
};

function darkenColor(hex, amount) {
  let h = hex.trim();
  if (h.startsWith("rgba")) {
    const m = h.match(/rgba?\(([^)]+)\)/);
    if (!m) return hex;
    const parts = m[1].split(",").map(s => Number(s.trim()));
    const r = Math.max(0, Math.floor(parts[0] * (1 - amount)));
    const g = Math.max(0, Math.floor(parts[1] * (1 - amount)));
    const b = Math.max(0, Math.floor(parts[2] * (1 - amount)));
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (h.startsWith("#")) h = h.slice(1);
  if (h.length > 6) h = h.slice(0, 6);
  const n = parseInt(h, 16);
  const r = Math.max(0, Math.floor(((n >> 16) & 0xff) * (1 - amount)));
  const g = Math.max(0, Math.floor(((n >> 8) & 0xff) * (1 - amount)));
  const b = Math.max(0, Math.floor((n & 0xff) * (1 - amount)));
  return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}

const PROPERTIES = [
  ["x", "x"], ["y", "y"], ["w", "width"], ["h", "height"], ["r", "rotation"],
  ["scale", "scale"], ["scale_x", "scale x"], ["scale_y", "scale y"],
  ["vx", "velocity x"], ["vy", "velocity y"], ["va", "angular velocity"]
];
const VAR_TYPES = [["number", "number"], ["string", "string"], ["bool", "boolean"], ["list", "list"]];

const pin = (id, type, def, extra = {}) => ({ id, type, default: def, ...extra });
const num = (id, def = 0) => pin(id, "float", def);
const str = (id, def = "") => pin(id, "string", def);
const bool = (id, def = false) => pin(id, "bool", def);
const list = (id) => pin(id, "list", []);
const any = (id, def = 0) => pin(id, "any", def);
const prop = () => pin("n", "select", "x", { options: PROPERTIES });
const varname = (id = "var") => pin(id, "var", "");

const FLOW_IN = { id: "flowin", type: "flow" };
const FLOW_OUT = { id: "flowout", type: "flow" };

const event = () => ({ type: "event", inputs: [], outputs: [FLOW_OUT] });
const action = (type, ...inputs) => ({ type, inputs: [FLOW_IN, ...inputs], outputs: [FLOW_OUT] });
const value = (type, out, ...inputs) => ({ type, inputs, outputs: [{ id: "out", type: out }] });
const math = (...inputs) => value("arithmetic", "float", ...inputs);
const compare = () => value("logic", "bool", num("a"), num("b"));

const node_blueprints = {
  onStart: event(),
  onClick: event(),
  onUpdate: event(),

  if: {
    type: "control",
    inputs: [FLOW_IN, bool("condition", true)],
    outputs: [{ id: "true", type: "flow" }, { id: "false", type: "flow" }]
  },
  move: action("control", num("by", 1)),
  changeProp: action("control", prop(), any("val")),
  getProp: { type: "getter", inputs: [prop()], outputs: [{ id: "p", type: "float" }] },
  deltaTime: value("getter", "float"),

  createVar: action("variable",
    str("name", "myVar"),
    pin("type", "select", "number", { options: VAR_TYPES }),
    any("value")),
  setVar: action("variable", varname(), any("value")),
  getVar: value("variable", "any", varname()),

  literal: value("literal", "any", any("value")),

  add: math(num("a", 1), num("b", 1)),
  subtract: math(num("a", 1), num("b", 1)),
  mult: math(num("a", 1), num("b", 1)),
  div: math(num("a", 1), num("b", 1)),
  mod: math(num("a"), num("b", 2)),
  power: math(num("a", 2), num("b", 2)),
  min: math(num("a"), num("b")),
  max: math(num("a"), num("b")),
  abs: math(num("a")),
  negate: math(num("a")),
  sqrt: math(num("a")),
  floor: math(num("a")),
  ceil: math(num("a")),
  round: math(num("a")),
  sin: math(num("degrees")),
  cos: math(num("degrees")),
  clamp: math(num("a"), num("min"), num("max", 1)),
  random: math(num("min"), num("max", 1)),

  equal: value("logic", "bool", any("a"), any("b")),
  notEqual: value("logic", "bool", any("a"), any("b")),
  greater: compare(),
  less: compare(),
  greaterEqual: compare(),
  lessEqual: compare(),
  and: value("logic", "bool", bool("a"), bool("b")),
  or: value("logic", "bool", bool("a"), bool("b")),
  xor: value("logic", "bool", bool("a"), bool("b")),
  not: value("logic", "bool", bool("a")),

  join: value("string", "string", any("a", ""), any("b", "")),
  textLength: value("string", "float", str("text")),
  substring: value("string", "string", str("text"), num("start"), num("count", 1)),
  textContains: value("string", "bool", str("text"), str("find")),
  replace: value("string", "string", str("text"), str("find"), str("with")),
  split: value("string", "list", str("text"), str("by", " ")),
  uppercase: value("string", "string", str("text")),
  lowercase: value("string", "string", str("text")),
  toText: value("string", "string", any("value")),
  toNumber: value("string", "float", any("value", "0")),

  makeList: value("list", "list", list("items")),
  listGet: value("list", "any", list("list"), num("index")),
  listLength: value("list", "float", list("list")),
  listContains: value("list", "bool", list("list"), any("value")),
  listIndexOf: value("list", "float", list("list"), any("value")),
  listJoin: value("list", "string", list("list"), str("with", ", ")),
  listAdd: action("list", varname(), any("value")),
  listInsert: action("list", varname(), num("index"), any("value")),
  listSet: action("list", varname(), num("index"), any("value")),
  listRemove: action("list", varname(), num("index")),
  listClear: action("list", varname())
};

const CATEGORY_LABELS = {
  control: "Control",
  getter: "Getter",
  arithmetic: "Arithmetic",
  event: "Event",
  variable: "Variable",
  logic: "Logic",
  string: "String",
  list: "List",
  literal: "Literal"
};

const NODE_WIDTH = 220;
const isDropdown = p => p.type === "select" || p.type === "var";

const defaulticonSrc = "/assets/a/icons/nodes/node.png";
const nodeIcons = {};

Object.keys(node_blueprints).forEach(type => {
  const img = new Image();
  img.src = `/assets/a/icons/nodes/${type}.png`;

  img.onerror = () => {
    if (!img.src.endsWith("node.png")) {
      img.src = defaulticonSrc;
    }
  };

  nodeIcons[type] = img;
});

let currententity = null;
let graphnodes = [];
let connections = [];
let nextnodeid = 1;

let draggingnode = null;
let dragoffset = { x: 0, y: 0 };

let connectingpin = null;
let connectionDragStart = null;

let mousepos = { x: 0, y: 0 };
let selectednode = null;

let camera = { x: 0, y: 0, z: 1 };

const DRAG_THRESHOLD = 20;
const PAN_THRESHOLD = 6;

let popupConnection = null;
let popupWorldPosition = null;

let ispanning = false;
let lastmouse = { x: 0, y: 0 };

let mouseInteraction = null;
let touchInteraction = null;
let touchState = null;

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;

function getpincolor(type) {
  if (type === "flow") return "#ffffff";
  if (type === "int") return "#2e58ccff";
  if (type === "float") return "#4be6b7ff";
  if (type === "string") return "#eba016ff";
  if (type === "bool") return "#69247aff";
  if (type === "list") return "#211c33ff";
  if (type === "any") return "#95a5a6";
  return "#95a5a6";
}

function getEffectiveType(node, pin) {
  if (node && node.type === "createVar" && pin.id === "value") {
    const t = node.inputs.find(i => i.id === "type")?.value;
    if (t === "string") return "string";
    if (t === "bool") return "bool";
    if (t === "list") return "list";
    return "float";
  }
  return pin.type;
}

function pinColor(node, pin) {
  return getpincolor(getEffectiveType(node, pin));
}

function compatibleTypes(a, b) {
  if (a === "select" || a === "var" || b === "select" || b === "var") return false;
  if (a === "flow" || b === "flow") return a === b;
  return a === b || a === "any" || b === "any";
}

function addConnection(link, isFlow) {
  if (isFlow) {
    connections = connections.filter(c =>
      !(c.fromNodeId === link.fromNodeId && c.fromPinId === link.fromPinId));
  } else {
    connections = connections.filter(c =>
      !(c.toNodeId === link.toNodeId && c.toPinId === link.toPinId));
  }
  connections.push(link);
}

function setupgraphui() {
  ensureNodePopupDOM();

  window.onentityselected = name => {
    loadentitygraph(name);
  };

  ctx.font = "400 16px 'JetBrains Mono', monospace";
  ctx.fillStyle = "#ffffff";

  if (window.selectedentity) {
    loadentitygraph(window.selectedentity);
  }
}

function ensureNodePopupDOM() {
  if (document.getElementById("add-node-popup")) return;

  const overlay = document.createElement("div");
  overlay.id = "add-node-overlay";
  overlay.className = "popup-overlay";
  overlay.onclick = closeNodePopup;

  const popup = document.createElement("div");
  popup.id = "add-node-popup";
  popup.className = "popup-d paddin bg-sec";
  popup.style.display = "flex";
  popup.style.flexDirection = "column";
  popup.style.background = "#1e1f22";
  popup.style.color = "#fff";
  popup.style.padding = "20px";
  popup.style.boxSizing = "border-box";

  popup.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
        <h1 style="margin:0; font-size:18px;">add Node</h1>
        <button class="btn" onclick="closeNodePopup()" style="background:none; border:none; color:#fff; font-size:18px; cursor:pointer;">
          <img class="pix-img" src="/assets/a/icons/x.png" style="width:24px;height:24px;">
        </button>
    </div>

    <input type="text" id="node-search-input" class="inp" placeholder="search nodes..." oninput="filterNodeList(this.value)"/>
    <br>
    <div id="node-list-container" style="overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:12px;"></div>
  `;

  document.body.appendChild(overlay);
  document.body.appendChild(popup);

  if (!document.getElementById("popup-custom-styles")) {
    const style = document.createElement("style");
    style.id = "popup-custom-styles";

    style.textContent = `
      .popup-overlay {
          display: none;
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.5);
          z-index: 999;
      }

      .popup-s {
          position: fixed;
          bottom: -1px;
          left: 0;
          width: 100%;
          height: 60vh;
          border-radius: 20px 20px 0 0;
          z-index: 1000;
          transform: translateY(100%);
          transition: transform 0.3s ease;
      }

      .popup-s.active {
          transform: translateY(0);
      }
    `;

    document.head.appendChild(style);
  }
}

function openNodePopup(connection = null, worldPosition = null) {
  popupConnection = connection;
  popupWorldPosition = worldPosition;

  let availableNodes = node_blueprints;

  if (connection) {
    availableNodes = {};

    Object.keys(node_blueprints).forEach(type => {
      const blueprint = node_blueprints[type];

      const matchingPins = connection.isOutput
        ? blueprint.inputs
        : blueprint.outputs;

      if (
        matchingPins.some(pin =>
          compatibleTypes(pin.type, connection.pinType)
        )
      ) {
        availableNodes[type] = blueprint;
      }
    });
  }

  populateNodeList(availableNodes);

  document.getElementById("node-search-input").value = "";

  document.getElementById("add-node-popup").classList.add("active");
  document.getElementById("add-node-overlay").style.display = "block";

  setTimeout(() => {
    document.getElementById("node-search-input").focus();
  }, 50);
}

function closeNodePopup() {
  document.getElementById("add-node-popup").classList.remove("active");
  document.getElementById("add-node-overlay").style.display = "none";

  popupConnection = null;
  popupWorldPosition = null;
}

const collapsedCategories = new Set();

function populateNodeList(blueprints) {
  const container = document.getElementById("node-list-container");
  container.innerHTML = "";

  const byCategory = {};
  Object.keys(blueprints).forEach(type => {
    const cat = blueprints[type].type;
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(type);
  });

  Object.keys(byCategory).forEach(cat => {
    const baseColor = catcolors[cat] || "#444444";
    const collapsed = collapsedCategories.has(cat);
    const header = document.createElement("div");
    header.style.background = baseColor;
    header.style.border = "none";
    header.style.color = "#ffffff";
    header.style.height = "32px";
    header.style.minHeight = "32px";
    header.style.maxHeight = "32px";
    header.style.paddingLeft = "10px";
    header.style.paddingRight = "10px";
    header.style.display = "flex";
    header.style.alignItems = "center";
    header.style.justifyContent = "space-between";
    header.style.gap = "8px";
    header.style.boxSizing = "border-box";
    header.style.cursor = "pointer";
    header.style.width = "calc(100% + 40px)";
    const left = document.createElement("div");
    left.style.display = "flex";
    left.style.alignItems = "center";
    left.style.gap = "8px";
    left.style.height = "100%";

    const arrow = document.createElement("img");
    arrow.src = collapsed ? "/assets/a/icons/right.png" : "/assets/a/icons/down.png";
    arrow.draggable = false;
    arrow.style.width = "16px";
    arrow.style.height = "16px";
    arrow.style.imageRendering = "pixelated";
    arrow.style.pointerEvents = "none";

    const label = document.createElement("span");
    label.textContent = CATEGORY_LABELS[cat] || cat;
    label.style.fontSize = "15px";
    label.style.fontWeight = "normal";
    label.style.lineHeight = "1.2";

    left.appendChild(arrow);
    left.appendChild(label);
    header.appendChild(left);

    header.onclick = () => {
      if (collapsedCategories.has(cat)) collapsedCategories.delete(cat);
      else collapsedCategories.add(cat);
      populateNodeList(blueprints);
    };

    container.appendChild(header);

    if (collapsed) return;

    const group = document.createElement("div");
    group.style.display = "flex";
    group.style.flexDirection = "column";
    group.style.gap = "6px";
    group.style.paddingLeft = "6px";

    byCategory[cat].forEach(type => {
      const btn = document.createElement("button");

      btn.className = "btn node-item-btn";
      btn.style.width = "100%";
      btn.style.textAlign = "left";
      btn.style.padding = "10px 14px";
      btn.style.cursor = "pointer";
      btn.textContent = type;

      btn.onclick = () => {
        if (!currententity) return;

        let x;
        let y;

        if (popupWorldPosition) {
          x = popupWorldPosition.x - 75;
          y = popupWorldPosition.y - 35;
        } else {
          const centerx = camera.x + (cnv.clientWidth / 2) / camera.z;
          const centery = camera.y + (cnv.clientHeight / 2) / camera.z;

          x = centerx - 75;
          y = centery - 50;
        }

        const node = addnode(type, x, y);
        if (!node) return;

        if (popupConnection) {
          const source = popupConnection;

          const matchingPins = source.isOutput
            ? node.inputs
            : node.outputs;

          const matchingPin = matchingPins.find(pin =>
            compatibleTypes(pin.type, source.pinType)
          );

          if (matchingPin) {
            addConnection(source.isOutput
              ? { fromNodeId: source.nodeId, fromPinId: source.pinId, toNodeId: node.id, toPinId: matchingPin.id }
              : { fromNodeId: node.id, fromPinId: matchingPin.id, toNodeId: source.nodeId, toPinId: source.pinId },
              source.pinType === "flow");
          }
        }

        savegraphtoentity();
        closeNodePopup();
      };

      group.appendChild(btn);
    });

    container.appendChild(group);
  });
}

function filterNodeList(query) {
  const filtered = {};

  let availableNodes = node_blueprints;

  if (popupConnection) {
    availableNodes = {};

    Object.keys(node_blueprints).forEach(type => {
      const blueprint = node_blueprints[type];

      const matchingPins = popupConnection.isOutput
        ? blueprint.inputs
        : blueprint.outputs;

      if (
        matchingPins.some(pin =>
          compatibleTypes(pin.type, popupConnection.pinType)
        )
      ) {
        availableNodes[type] = blueprint;
      }
    });
  }

  Object.keys(availableNodes).forEach(type => {
    if (type.toLowerCase().includes(query.toLowerCase())) {
      filtered[type] = availableNodes[type];
    }
  });

  populateNodeList(filtered);
}

function screentoworld(x, y) {
  return {
    x: x / camera.z + camera.x,
    y: y / camera.z + camera.y
  };
}

function getCanvasPosition(e) {
  const rect = cnv.getBoundingClientRect();

  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top
  };
}

function updateMousePosition(e) {
  const screen = getCanvasPosition(e);
  const world = screentoworld(screen.x, screen.y);

  mousepos.x = world.x;
  mousepos.y = world.y;

  return { screen, world };
}

function loadentitygraph(entityname) {
  closeDropdown();
  currententity = entityname;
  graphnodes = [];
  connections = [];
  nextnodeid = 1;
  selectednode = null;
  camera = { x: 0, y: 0, z: 1 };

  if (!entityname || !window.game || !window.game.entities[entityname]) return;

  const entity = window.game.entities[entityname];

  let visualcomp = entity.components.find(c => c.type === "visual");

  if (!visualcomp) {
    visualcomp = { type: "visual", p: { vars: {}, nodes: [] } };
    entity.components.push(visualcomp);
  }

  const jsonnodes = visualcomp.p.nodes || [];

  const link = (from, fromPin, to, toPin) => connections.push({
    fromNodeId: from, fromPinId: fromPin, toNodeId: to, toPinId: toPin
  });
  const setvalue = (node, key, val) => {
    const target = node.inputs.find(i => i.id === key);
    if (target) target.value = val;
  };
  const ids = new Map();
  const flat = jsonnodes.filter(j => j.id !== undefined && node_blueprints[j.t]);
  flat.forEach(j => ids.set(j.id, addnode(j.t, j.uiX ?? 50, j.uiY ?? 80)));

  flat.forEach(j => {
    const node = ids.get(j.id);

    for (const [key, val] of Object.entries(j.inputs || {})) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const src = ids.get(val.from);
        if (src) link(src.id, val.pin, node.id, key);
      } else {
        setvalue(node, key, val);
      }
    }

    for (const [key, id] of Object.entries(j.next || {})) {
      const dst = ids.get(id);
      if (dst) link(node.id, key, dst.id, "flowin");
    }
  });
  function parselegacy(j, posx, posy) {
    if (!j || !j.t) return null;

    const node = addnode(j.t, j.uiX ?? posx, j.uiY ?? posy);
    if (!node) return null;

    if (typeof j.inputs === "string") {
      setvalue(node, "n", j.inputs);
    } else {
      for (const [key, val] of Object.entries(j.inputs || {})) {
        if (val && typeof val === "object" && val.t) {
          const child = parselegacy(val, posx - 250, posy + 60);
          if (child) link(child.id, child.outputs[0].id, node.id, key);
        } else {
          setvalue(node, key, val);
        }
      }
    }

    const next = parselegacy(j.to, posx + 250, posy);
    if (next) link(node.id, j.t === "if" ? "true" : "flowout", next.id, "flowin");

    return node;
  }

  jsonnodes
    .filter(j => j.id === undefined)
    .forEach((j, idx) => parselegacy(j, 50 + idx * 350, 80 + idx * 120));
}

function addnode(type, x, y, custominputs = {}) {
  const blueprint = node_blueprints[type];
  if (!blueprint) return null;

  const node = {
    id: nextnodeid++,
    type,
    x,
    y,
    width: NODE_WIDTH,
    height: Math.max(blueprint.inputs.length, blueprint.outputs.length) * 24 + 35,
    inputs: blueprint.inputs.map(i => ({
      ...i,
      value: custominputs[i.id] ?? i.default
    })),
    outputs: blueprint.outputs.map(o => ({ ...o }))
  };

  graphnodes.push(node);
  return node;
}

function savegraphtoentity() {
  if (!window.game || !currententity || !window.game.entities[currententity]) return;

  const entity = window.game.entities[currententity];

  let visualcomp = entity.components.find(c => c.type === "visual");

  if (!visualcomp) {
    visualcomp = { type: "visual", p: { vars: {}, nodes: [] } };
    entity.components.push(visualcomp);
  }

  visualcomp.p.nodes = graphnodes.map(node => {
    const inputs = {};
    const next = {};

    node.inputs.forEach(p => {
      if (p.type === "flow") return;

      const conn = connections.find(c => c.toNodeId === node.id && c.toPinId === p.id);

      if (conn) inputs[p.id] = { from: conn.fromNodeId, pin: conn.fromPinId };
      else if (p.value !== undefined) inputs[p.id] = p.value;
    });

    node.outputs.forEach(p => {
      if (p.type !== "flow") return;

      const conn = connections.find(c => c.fromNodeId === node.id && c.fromPinId === p.id);

      if (conn) next[p.id] = conn.toNodeId;
    });

    return { id: node.id, t: node.type, uiX: node.x, uiY: node.y, inputs, next };
  });
}

function getpinpos(node, pinid, isoutput) {
  const pins = isoutput ? node.outputs : node.inputs;
  const idx = pins.findIndex(p => p.id === pinid);

  const y = node.y + 35 + idx * 22;
  const x = isoutput ? node.x + node.width : node.x;

  return { x, y };
}

function getinputboxrect(node, pin) {
  const idx = node.inputs.findIndex(p => p.id === pin.id);
  const y = node.y + 35 + idx * 22 - 8;
  const x = node.x + 72;

  return { x, y, w: 90, h: 16 };
}

function startConnectionDrag(node, pin, isOutput, pos, screenPos) {
  if (!isOutput && pin.type !== "flow") {
    connections = connections.filter(c =>
      !(c.toNodeId === node.id && c.toPinId === pin.id)
    );
  }

  connectingpin = {
    nodeId: node.id,
    pinId: pin.id,
    isOutput,
    pinType: pin.type,
    x: pos.x,
    y: pos.y
  };

  connectionDragStart = {
    x: screenPos.x,
    y: screenPos.y
  };

  mousepos = { x: pos.x, y: pos.y };
}

function connectToExistingPin(targetNode, targetPin) {
  if (!connectingpin) return false;
  if (targetNode.id === connectingpin.nodeId) return false;

  if (!compatibleTypes(targetPin.type, connectingpin.pinType)) return false;

  const from = connectingpin.isOutput
    ? connectingpin
    : { nodeId: targetNode.id, pinId: targetPin.id };

  const to = connectingpin.isOutput
    ? { nodeId: targetNode.id, pinId: targetPin.id }
    : connectingpin;

  addConnection({
    fromNodeId: from.nodeId,
    fromPinId: from.pinId,
    toNodeId: to.nodeId,
    toPinId: to.pinId
  }, targetPin.type === "flow");

  return true;
}

function finishConnectionDrag(screenPos, worldPos, isTouch = false) {
  if (!connectingpin) return;

  const dragDistance = connectionDragStart
    ? Math.hypot(
      screenPos.x - connectionDragStart.x,
      screenPos.y - connectionDragStart.y
    )
    : 0;

  let connected = false;
  const hitRadius = (isTouch ? 26 : 12) / camera.z;

  for (const node of graphnodes) {
    if (node.id === connectingpin.nodeId) continue;

    const pins = connectingpin.isOutput ? node.inputs : node.outputs;

    for (const pin of pins) {
      if (!compatibleTypes(pin.type, connectingpin.pinType)) continue;

      const pos = getpinpos(node, pin.id, !connectingpin.isOutput);

      if (
        Math.hypot(worldPos.x - pos.x, worldPos.y - pos.y) < hitRadius
      ) {
        connected = connectToExistingPin(node, pin);
        break;
      }
    }

    if (connected) break;
  }

  const source = { ...connectingpin };

  connectingpin = null;
  connectionDragStart = null;

  if (!connected && dragDistance > DRAG_THRESHOLD) {
    openNodePopup(source, worldPos);
  }

  savegraphtoentity();
}

function findNodeAt(world) {
  for (let i = graphnodes.length - 1; i >= 0; i--) {
    const node = graphnodes[i];

    if (
      world.x >= node.x &&
      world.x <= node.x + node.width &&
      world.y >= node.y &&
      world.y <= node.y + node.height
    ) {
      return node;
    }
  }

  return null;
}

function findPinAt(world, node, isOutput, pointerType = "mouse") {
  const pins = isOutput ? node.outputs : node.inputs;
  const hitRadius = (pointerType === "touch" ? 24 : 10) / camera.z;

  for (const pin of pins) {
    const pos = getpinpos(node, pin.id, isOutput);

    if (Math.hypot(world.x - pos.x, world.y - pos.y) < hitRadius) {
      return pin;
    }
  }

  return null;
}

function findInputBoxAt(world, node) {
  for (const pin of node.inputs) {
    if (pin.type === "flow") continue;

    if (connections.some(c =>
      c.toNodeId === node.id && c.toPinId === pin.id
    )) continue;

    const r = getinputboxrect(node, pin);

    if (
      world.x >= r.x &&
      world.x <= r.x + r.w &&
      world.y >= r.y &&
      world.y <= r.y + r.h
    ) {
      return pin;
    }
  }

  return null;
}

function variableNames() {
  const entity = window.game?.entities[currententity];
  const saved = entity?.components.find(c => c.type === "visual")?.p.vars || {};
  const names = new Set(Object.keys(saved));

  graphnodes
    .filter(n => n.type === "createVar")
    .forEach(n => {
      const name = n.inputs.find(i => i.id === "name")?.value;
      if (name) names.add(String(name));
    });

  return [...names];
}

function closeDropdown() {
  document.getElementById("node-dropdown")?.remove();
  document.removeEventListener("pointerdown", outsideDropdown, true);
}

function outsideDropdown(e) {
  if (!document.getElementById("node-dropdown")?.contains(e.target)) closeDropdown();
}

function openDropdown(node, target) {
  closeDropdown();

  const options = target.type === "var"
    ? variableNames().map(n => [n, n])
    : target.options;

  const menu = document.createElement("div");
  menu.id = "node-dropdown";

  const r = getinputboxrect(node, target);
  const rect = cnv.getBoundingClientRect();
  const left = rect.left + (r.x - camera.x) * camera.z;
  const top = rect.top + (r.y + r.h - camera.y) * camera.z;

  menu.style.cssText =
    "position:fixed;z-index:1001;min-width:150px;max-height:240px;overflow-y:auto;" +
    "background:#1e1f22;border:1px solid #fff;font:12px 'JetBrains Mono',monospace;";
  menu.style.left = Math.max(4, Math.min(left, window.innerWidth - 170)) + "px";
  menu.style.top = Math.max(4, Math.min(top, window.innerHeight - 250)) + "px";

  const addItem = (text, onclick) => {
    const item = document.createElement("button");
    item.textContent = text;
    item.style.cssText =
      "display:block;width:100%;text-align:left;padding:8px 10px;border:none;" +
      "background:transparent;color:#fff;font:inherit;cursor:pointer;";
    item.onclick = onclick;
    menu.appendChild(item);
  };

  options.forEach(([val, label]) => addItem(label, () => {
    target.value = val;

    if (node.type === "createVar" && target.id === "type") {
      const valueInput = node.inputs.find(i => i.id === "value");
      if (valueInput) {
        if (val === "string") valueInput.value = "";
        else if (val === "bool") valueInput.value = false;
        else if (val === "list") valueInput.value = [];
        else valueInput.value = 0;
      }
    }

    closeDropdown();
    savegraphtoentity();
  }));

  if (target.type === "var") {
    addItem("+ type a name...", () => {
      closeDropdown();
      const name = prompt("variable name:", target.value ?? "");
      if (name === null) return;
      target.value = name.trim();
      savegraphtoentity();
    });
  }

  document.body.appendChild(menu);
  document.addEventListener("pointerdown", outsideDropdown, true);
}

function parseValue(type, text) {
  if (type === "string") return text;
  if (type === "float") return Number.isFinite(Number(text)) ? Number(text) : 0;
  if (type === "bool") return text === "true" || text === true;

  let parsed = text;
  try {
    parsed = JSON.parse(text);
  } catch { }

  if (type === "list") {
    if (Array.isArray(parsed)) return parsed;
    return text.trim() === "" ? [] : text.split(",").map(s => s.trim());
  }
  if (parsed === null || (typeof parsed === "object" && !Array.isArray(parsed))) return text;
  return parsed;
}

function listItemText(v) {
  if (typeof v === "string") return v;
  if (v === null) return "null";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

function formatValue(val, type) {
  if (val === undefined) return "";
  if (type === "list") {
    if (!Array.isArray(val) || val.length === 0) return "[]";
    return "[" + val.map(listItemText).join(", ") + "]";
  }
  return typeof val === "object" ? JSON.stringify(val) : String(val);
}

function editInputValue(node, target) {
  if (isDropdown(target)) {
    openDropdown(node, target);
    return;
  }

  const effectiveType = getEffectiveType(node, target);

  if (effectiveType === "bool") {
    target.value = !(target.value === true || target.value === "true");
    savegraphtoentity();
    return;
  }

  const hint = effectiveType === "list" ? " (like [1, 2, 3] or a, b, c)" : "";
  const current = effectiveType === "any" && typeof target.value === "string"
    ? (parseValue("any", target.value) === target.value ? target.value : JSON.stringify(target.value))
    : formatValue(target.value, effectiveType);
  const text = prompt(`enter value for ${target.id}${hint}:`, current);

  if (text === null) return;

  target.value = parseValue(effectiveType, text);
  savegraphtoentity();
}

function beginNodeInteraction(screen, world, pointerType) {
  for (let i = graphnodes.length - 1; i >= 0; i--) {
    const node = graphnodes[i];

    const inputBox = findInputBoxAt(world, node);

    if (inputBox) {
      if (pointerType !== "touch") {
        editInputValue(node, inputBox);
        return "handled";
      }

      continue;
    }

    const inputPin = findPinAt(world, node, false, pointerType);

    if (inputPin) {
      startConnectionDrag(node, inputPin, false, getpinpos(node, inputPin.id, false), screen);
      return "handled";
    }

    const outputPin = findPinAt(world, node, true, pointerType);

    if (outputPin) {
      startConnectionDrag(node, outputPin, true, getpinpos(node, outputPin.id, true), screen);
      return "handled";
    }
  }

  const node = findNodeAt(world);

  if (node) {
    draggingnode = node;
    selectednode = node;

    dragoffset = {
      x: world.x - node.x,
      y: world.y - node.y
    };

    return "node";
  }

  selectednode = null;
  return "empty";
}

function getTwoFingerMid(touches) {
  return {
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2
  };
}

function getTwoFingerDist(touches) {
  const dx = touches[1].clientX - touches[0].clientX;
  const dy = touches[1].clientY - touches[0].clientY;

  return Math.hypot(dx, dy);
}

function getTouchPosition(touch) {
  const rect = cnv.getBoundingClientRect();

  return {
    x: touch.clientX - rect.left,
    y: touch.clientY - rect.top
  };
}

function cancelInteractions() {
  draggingnode = null;
  connectingpin = null;
  connectionDragStart = null;
  ispanning = false;
  mouseInteraction = null;
  touchInteraction = null;
  touchState = null;
}

cnv.style.touchAction = "none";
cnv.style.userSelect = "none";
cnv.style.webkitUserSelect = "none";

cnv.addEventListener("mousedown", e => {
  if (e.button !== 0 && e.button !== 1) return;

  e.preventDefault();

  const screen = getCanvasPosition(e);
  const world = screentoworld(screen.x, screen.y);

  mousepos = { ...world };

  if (e.button === 1) {
    ispanning = true;
    lastmouse.x = e.clientX;
    lastmouse.y = e.clientY;
    return;
  }

  const result = beginNodeInteraction(screen, world, "mouse");

  if (result === "empty") {
    mouseInteraction = {
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };
  }
});

cnv.addEventListener("contextmenu", e => {
  e.preventDefault();

  if (document.getElementById("add-node-popup")?.classList.contains("active")) {
    return;
  }

  const screen = getCanvasPosition(e);
  const world = screentoworld(screen.x, screen.y);

  if (connectingpin) {
    connectingpin = null;
    connectionDragStart = null;
  }

  draggingnode = null;
  mouseInteraction = null;

  openNodePopup(null, world);
});

window.addEventListener("mousemove", e => {
  const { screen, world } = updateMousePosition(e);

  if (ispanning) {
    const dx = e.clientX - lastmouse.x;
    const dy = e.clientY - lastmouse.y;

    camera.x -= dx / camera.z;
    camera.y -= dy / camera.z;

    lastmouse.x = e.clientX;
    lastmouse.y = e.clientY;
    return;
  }

  if (connectingpin) return;

  if (draggingnode) {
    draggingnode.x = world.x - dragoffset.x;
    draggingnode.y = world.y - dragoffset.y;
    return;
  }

  if (mouseInteraction) {
    const distance = Math.hypot(
      e.clientX - mouseInteraction.startX,
      e.clientY - mouseInteraction.startY
    );

    if (distance > PAN_THRESHOLD) {
      mouseInteraction.moved = true;
    }
  }
});

window.addEventListener("mouseup", e => {
  if (e.button === 1) {
    ispanning = false;
    return;
  }

  if (e.button !== 0) return;

  const { screen, world } = updateMousePosition(e);

  if (connectingpin) {
    finishConnectionDrag(screen, world);
  }

  if (draggingnode) {
    draggingnode = null;
    savegraphtoentity();
  }

  if (mouseInteraction) {
    if (!mouseInteraction.moved) {
      openNodePopup();
    }

    mouseInteraction = null;
  }
});

cnv.addEventListener("auxclick", e => {
  if (e.button === 1) e.preventDefault();
});

cnv.addEventListener("touchstart", e => {
  e.preventDefault();

  if (e.touches.length === 2) {
    touchInteraction = null;

    const mid = getTwoFingerMid(e.touches);
    const rect = cnv.getBoundingClientRect();

    touchState = {
      startTime: Date.now(),
      startMid: mid,
      startDist: getTwoFingerDist(e.touches),
      moved: false,
      startCamera: {
        x: camera.x,
        y: camera.y,
        z: camera.z
      },
      startWorld: screentoworld(
        mid.x - rect.left,
        mid.y - rect.top
      )
    };

    draggingnode = null;
    connectingpin = null;
    connectionDragStart = null;

    return;
  }

  if (e.touches.length !== 1 || touchState) return;

  const t = e.touches[0];
  const screen = getTouchPosition(t);
  const world = screentoworld(screen.x, screen.y);

  mousepos = { ...world };

  const result = beginNodeInteraction(screen, world, "touch");

  if (result === "node") {
    touchInteraction = {
      type: "node",
      startClientX: t.clientX,
      startClientY: t.clientY,
      moved: false
    };

    return;
  }

  if (result === "handled") {
    touchInteraction = {
      type: "handled",
      startClientX: t.clientX,
      startClientY: t.clientY,
      moved: false
    };

    return;
  }

  touchInteraction = {
    type: "pan",
    startClientX: t.clientX,
    startClientY: t.clientY,
    lastClientX: t.clientX,
    lastClientY: t.clientY,
    moved: false
  };
}, { passive: false });

cnv.addEventListener("touchmove", e => {
  e.preventDefault();

  if (e.touches.length === 2 && touchState) {
    const mid = getTwoFingerMid(e.touches);
    const dist = getTwoFingerDist(e.touches);

    const midpointMovement = Math.hypot(
      mid.x - touchState.startMid.x,
      mid.y - touchState.startMid.y
    );

    const distanceMovement = Math.abs(
      dist - touchState.startDist
    );

    if (midpointMovement > 6 || distanceMovement > 6) {
      touchState.moved = true;
    }

    if (!touchState.moved) return;

    const rect = cnv.getBoundingClientRect();

    const mx = mid.x - rect.left;
    const my = mid.y - rect.top;

    const zoomFactor = touchState.startDist > 0
      ? dist / touchState.startDist
      : 1;

    camera.z = Math.max(
      MIN_ZOOM,
      Math.min(
        MAX_ZOOM,
        touchState.startCamera.z * zoomFactor
      )
    );

    camera.x = touchState.startWorld.x - mx / camera.z;
    camera.y = touchState.startWorld.y - my / camera.z;

    return;
  }

  if (!touchInteraction || e.touches.length !== 1) return;

  const t = e.touches[0];
  const ti = touchInteraction;

  const screen = getTouchPosition(t);
  const world = screentoworld(screen.x, screen.y);

  mousepos = { ...world };

  const movement = Math.hypot(
    t.clientX - ti.startClientX,
    t.clientY - ti.startClientY
  );

  if (movement > PAN_THRESHOLD) {
    ti.moved = true;
  }

  if (ti.type === "node") {
    if (!draggingnode) return;

    draggingnode.x = world.x - dragoffset.x;
    draggingnode.y = world.y - dragoffset.y;
    return;
  }

  if (ti.type === "handled") {
    return;
  }

  if (ti.type === "pan") {
    if (!ti.moved) return;

    const dx = t.clientX - ti.lastClientX;
    const dy = t.clientY - ti.lastClientY;

    camera.x -= dx / camera.z;
    camera.y -= dy / camera.z;

    ti.lastClientX = t.clientX;
    ti.lastClientY = t.clientY;
  }
}, { passive: false });

cnv.addEventListener("touchend", e => {
  if (touchState) {
    if (e.touches.length < 2) {
      touchState = null;

      if (e.touches.length === 1) {
        const remaining = e.touches[0];

        touchInteraction = {
          type: "pan",
          startClientX: remaining.clientX,
          startClientY: remaining.clientY,
          lastClientX: remaining.clientX,
          lastClientY: remaining.clientY,
          moved: true
        };
      } else {
        touchInteraction = null;
      }
    }

    return;
  }

  if (e.touches.length !== 0 || !touchInteraction) return;

  const ti = touchInteraction;
  const endedTouch = e.changedTouches[0];

  touchInteraction = null;

  let screen = mousepos;
  let world = { x: mousepos.x, y: mousepos.y };

  if (endedTouch) {
    screen = getTouchPosition(endedTouch);
    world = screentoworld(screen.x, screen.y);
    mousepos = { ...world };
  }

  if (ti.type === "node" && draggingnode) {
    const tapped = draggingnode;
    draggingnode = null;
    savegraphtoentity();

    const box = !ti.moved && findInputBoxAt(world, tapped);
    if (box) editInputValue(tapped, box);
  }

  if (ti.type === "pan" && !ti.moved) {
    openNodePopup();
  }

  if (connectingpin) {
    finishConnectionDrag(screen, world, true);
  }
}, { passive: false });

cnv.addEventListener("touchcancel", () => {
  cancelInteractions();
}, { passive: false });

cnv.addEventListener("wheel", e => {
  e.preventDefault();
  closeDropdown();

  const rect = cnv.getBoundingClientRect();

  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  const before = screentoworld(mx, my);

  const zoomFactor = Math.exp(-e.deltaY * 0.001);

  camera.z = Math.max(
    MIN_ZOOM,
    Math.min(MAX_ZOOM, camera.z * zoomFactor)
  );

  const after = screentoworld(mx, my);

  camera.x += before.x - after.x;
  camera.y += before.y - after.y;
}, { passive: false });

window.addEventListener("keydown", e => {
  if (
    (e.key === "Delete" || e.key === "Backspace") &&
    selectednode
  ) {
    if (document.activeElement.tagName === "INPUT") return;

    graphnodes = graphnodes.filter(n => n.id !== selectednode.id);

    connections = connections.filter(c =>
      c.fromNodeId !== selectednode.id &&
      c.toNodeId !== selectednode.id
    );

    selectednode = null;
    savegraphtoentity();
  }
});

function render() {
  const dpr = window.devicePixelRatio || 1;
  const width = cnv.width / dpr;
  const height = cnv.height / dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#28292b";
  ctx.fillRect(0, 0, width, height);

  ctx.save();

  ctx.scale(camera.z, camera.z);
  ctx.translate(-camera.x, -camera.y);

  connections.forEach(conn => {
    const fromnode = graphnodes.find(n => n.id === conn.fromNodeId);
    const tonode = graphnodes.find(n => n.id === conn.toNodeId);

    if (!fromnode || !tonode) return;

    const frompin = fromnode.outputs.find(p => p.id === conn.fromPinId);
    const inpin = tonode.inputs.find(p => p.id === conn.toPinId);

    const p1 = getpinpos(fromnode, conn.fromPinId, true);
    const p2 = getpinpos(tonode, conn.toPinId, false);

    const gradient = ctx.createLinearGradient(
      p1.x,
      p1.y,
      p2.x,
      p2.y
    );

    gradient.addColorStop(
      0,
      frompin ? pinColor(fromnode, frompin) : "#ffffff"
    );

    gradient.addColorStop(
      1,
      inpin ? pinColor(tonode, inpin) : "#ffffff"
    );

    ctx.beginPath();
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;

    ctx.moveTo(p1.x, p1.y);

    ctx.bezierCurveTo(
      p1.x + 40,
      p1.y,
      p2.x - 40,
      p2.y,
      p2.x,
      p2.y
    );

    ctx.stroke();
  });

  if (connectingpin) {
    ctx.beginPath();

    ctx.strokeStyle = getpincolor(connectingpin.pinType);
    ctx.lineWidth = 2;

    ctx.moveTo(connectingpin.x, connectingpin.y);
    ctx.lineTo(mousepos.x, mousepos.y);

    ctx.stroke();
  }

  ctx.imageSmoothingEnabled = false;

  graphnodes.forEach(node => {
    ctx.fillStyle =
      selectednode && selectednode.id === node.id
        ? "#424242ff"
        : "#1f1f1fff";

    ctx.lineWidth = selectednode && selectednode.id === node.id ? 2 : 1;

    ctx.fillRect(
      node.x,
      node.y,
      node.width,
      node.height
    );

    ctx.fillStyle = catcolors[node_blueprints[node.type].type];

    ctx.fillRect(
      node.x,
      node.y,
      node.width,
      6
    );

    const icon = nodeIcons[node.type];

    if (icon && icon.complete && icon.naturalWidth !== 0) {
      ctx.drawImage(
        icon,
        node.x + 8,
        node.y + 10,
        20,
        16
      );
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "12px 'JetBrains Mono', monospace";

    ctx.fillText(
      node.type,
      node.x + 32,
      node.y + 22
    );

    node.inputs.forEach(pin => {
      const pos = getpinpos(node, pin.id, false);

      const color = pinColor(node, pin);

      ctx.beginPath();
      ctx.fillStyle = color;
      if (isDropdown(pin)) {
      } else if (pin.type === "flow") {
        ctx.strokeStyle = color;
        ctx.moveTo(pos.x - 3, pos.y - 5);
        ctx.lineTo(pos.x - 3, pos.y + 5);
        ctx.lineTo(pos.x + 5, pos.y);
        ctx.closePath();
      } else {
        ctx.arc(
          pos.x,
          pos.y,
          4,
          0,
          Math.PI * 2
        );
      }

      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "10px 'JetBrains Mono', monospace";

      ctx.fillText(
        pin.id,
        pos.x + 8,
        pos.y + 3
      );

      if (pin.type !== "flow") {
        const hasconn = connections.some(c =>
          c.toNodeId === node.id &&
          c.toPinId === pin.id
        );

        if (!hasconn) {
          const r = getinputboxrect(node, pin);

          ctx.fillStyle = "#141414";
          ctx.fillRect(r.x, r.y, r.w, r.h);

          ctx.strokeStyle = color;
          ctx.strokeRect(r.x, r.y, r.w, r.h);

          ctx.fillStyle = "#ffffff";
          ctx.font = "9px 'JetBrains Mono', monospace";

          const effType = getEffectiveType(node, pin);

          let shown = formatValue(pin.value, effType);
          if (pin.type === "select") {
            shown = pin.options.find(o => o[0] === pin.value)?.[1] ?? shown;
          }
          const max = isDropdown(pin) ? 13 : 15;
          if (shown.length > max) shown = shown.slice(0, max - 1) + "…";

          ctx.fillText(shown, r.x + 3, r.y + 12);

          if (isDropdown(pin)) {
            const ax = r.x + r.w - 11;
            const ay = r.y + r.h / 2;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.moveTo(ax - 5, ay - 3);
            ctx.lineTo(ax + 5, ay - 3);
            ctx.lineTo(ax, ay + 4);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    });

    node.outputs.forEach(pin => {
      const pos = getpinpos(node, pin.id, true);

      const color = pinColor(node, pin);

      ctx.beginPath();
      ctx.fillStyle = color;

      if (pin.type === "flow") {
        ctx.strokeStyle = color;
        ctx.moveTo(pos.x - 3, pos.y - 5);
        ctx.lineTo(pos.x - 3, pos.y + 5);
        ctx.lineTo(pos.x + 5, pos.y);
        ctx.closePath();
      } else {
        ctx.arc(
          pos.x,
          pos.y,
          4,
          0,
          Math.PI * 2
        );
      }

      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "10px 'JetBrains Mono', monospace";

      ctx.fillText(
        pin.id,
        pos.x - 8 - ctx.measureText(pin.id).width,
        pos.y + 3
      );
    });
  });

  ctx.restore();

  requestAnimationFrame(render);
}

function resizecanvas() {
  const rect = cnv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  cnv.width = Math.floor(rect.width * dpr);
  cnv.height = Math.floor(rect.height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const resizeobserver = new ResizeObserver(resizecanvas);

resizeobserver.observe(cnv);

window.addEventListener("resize", resizecanvas);

setupgraphui();
resizecanvas();
render();

window.savegraphtoentity = savegraphtoentity;
window.filterNodeList = filterNodeList;
window.closeNodePopup = closeNodePopup;
window.openNodePopup = openNodePopup;