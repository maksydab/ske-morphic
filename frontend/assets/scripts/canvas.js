import { game, palette, editorState } from "./state.js";
import { getentitysprite, getentityframecount, getentityframe } from "./entities.js";

let cnv;
let ctx;

function getviewport() {
  const rect = cnv.getBoundingClientRect();
  const boardsize = Math.min(rect.width, rect.height);
  const unit = boardsize / 10;

  return {
    width: rect.width,
    height: rect.height,
    boardSize: boardsize,
    unit,
    offsetX: (rect.width - boardsize) / 2,
    offsetY: (rect.height - boardsize) / 2
  };
}

function worldtopixel(x, y) {
  const v = getviewport();

  return {
    x: v.offsetX + (x - editorState.camera.x) * v.unit * editorState.camera.z + (v.boardSize / 2) * (1 - editorState.camera.z),
    y: v.offsetY + (y - editorState.camera.y) * v.unit * editorState.camera.z + (v.boardSize / 2) * (1 - editorState.camera.z)
  };
}

function pixeltoworld(x, y) {
  const v = getviewport();

  return {
    x: editorState.camera.x + (x - v.offsetX - (v.boardSize / 2) * (1 - editorState.camera.z)) / (v.unit * editorState.camera.z),
    y: editorState.camera.y + (y - v.offsetY - (v.boardSize / 2) * (1 - editorState.camera.z)) / (v.unit * editorState.camera.z)
  };
}

function mousepos(e) {
  const rect = cnv.getBoundingClientRect();

  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top
  };
}

function getlocalmouse(inst, mx, my) {
  const center = getinstcenter(inst);
  const angle = -(inst.p.r || 0) * Math.PI / 180;

  const dx = mx - center.x;
  const dy = my - center.y;

  return {
    x: dx * Math.cos(angle) - dy * Math.sin(angle),
    y: dx * Math.sin(angle) + dy * Math.cos(angle)
  };
}

function getinstcenter(inst) {
  return worldtopixel(
    inst.p.x + inst.p.w / 2,
    inst.p.y + inst.p.h / 2
  );
}

function getselectionhandle(inst, mx, my, touchmode) {
  const local = getlocalmouse(inst, mx, my);
  const scale = getviewport().unit * editorState.camera.z;
  const w = inst.p.w * scale;
  const h = inst.p.h * scale;
  const hit = touchmode ? 24 : 10;

  if (
    Math.abs(local.x) <= hit &&
    Math.abs(local.y - (-h / 2 - 25)) <= hit
  ) {
    return "rotate";
  }

  const handles = [
    { x: -1, y: -1 },
    { x: 0, y: -1 },
    { x: 1, y: -1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: 1 },
    { x: 1, y: 1 }
  ];

  for (const handle of handles) {
    const hx = handle.x * w / 2;
    const hy = handle.y * h / 2;

    if (
      Math.abs(local.x - hx) <= hit &&
      Math.abs(local.y - hy) <= hit
    ) {
      return handle;
    }
  }

  return null;
}

// courtesy of our fav ram eating evil black box
function hitinstance(inst, mx, my) {
  const center = getinstcenter(inst);
  const p = inst.p;
  const angle = -(p.r || 0) * Math.PI / 180;

  const dx = mx - center.x;
  const dy = my - center.y;

  const localx = dx * Math.cos(angle) - dy * Math.sin(angle);
  const localy = dx * Math.sin(angle) + dy * Math.cos(angle);

  const w = p.w * getviewport().unit * editorState.camera.z;
  const h = p.h * getviewport().unit * editorState.camera.z;

  return (
    Math.abs(localx) <= w / 2 &&
    Math.abs(localy) <= h / 2
  );
}

function findinst(mx, my) {
  for (let jj = game.scene.length - 1; jj >= 0; jj--) {
    if (hitinstance(game.scene[jj], mx, my)) {
      return jj;
    }
  }

  return -1;
}

function drawselectedcollider() {
  
  if (editorState.selectedinstances.length === 0) return;

  const index = editorState.selectedinstances[0];
  const inst = game.scene[index];
  if (!inst) return;
  
  const entity = game.entities[inst.t];
  if (!entity) return;
  const components = entity.components;
  if (!Array.isArray(components)) return;

  const colliderComponent = components.find(
    component => component.type === "Collider"
  );

  if (!colliderComponent) return;

  const collider = colliderComponent.p;

  if (!collider || !Array.isArray(collider.shapes)) return;
  const topLeft = worldtopixel(inst.p.x, inst.p.y);
  const bottomRight = worldtopixel(
    inst.p.x + inst.p.w,
    inst.p.y + inst.p.h
  );
  
  const w = bottomRight.x - topLeft.x;
  const h = bottomRight.y - topLeft.y;
  const cx = topLeft.x + w / 2;
  const cy = topLeft.y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((inst.p.r || 0) * Math.PI / 180);

  for (const shape of collider.shapes) {
    let path = null;
    let extent = Math.max(Math.abs(w), Math.abs(h));

    if (shape.type === "polygon") {
      if (!Array.isArray(shape.points) || shape.points.length < 3) {
        continue;
      }

      path = new Path2D();

      shape.points.forEach((point, i) => {
        const x = (point.x - 0.5) * w;
        const y = (point.y - 0.5) * h;

        extent = Math.max(extent, Math.abs(x), Math.abs(y));

        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });

      path.closePath();
    }

    else if (shape.type === "circle") {
      if (!shape.center || typeof shape.radius !== "number") {
        continue;
      }

      const x = (shape.center.x - 0.5) * w;
      const y = (shape.center.y - 0.5) * h;
      const rx = shape.radius * Math.abs(w);
      const ry = shape.radius * Math.abs(h);

      extent = Math.max(
        extent,
        Math.abs(x) + rx,
        Math.abs(y) + ry
      );

      path = new Path2D();
      path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    }

    if (!path) continue;

    ctx.save();
    ctx.clip(path);

    ctx.strokeStyle = "rgb(255, 255, 255)";
    ctx.lineWidth = 2;

    const bound = extent + 100;
    const spacing = 8;

    for (let d = -2 * extent - bound; d <= 2 * extent + bound; d += spacing) {
      ctx.beginPath();
      ctx.moveTo(d, -bound);
      ctx.lineTo(d + 2 * bound, bound);
      ctx.stroke();
    }

    ctx.restore();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke(path);
  }

  ctx.restore();
}

// for rendering in the play
function drawselection() {
  if (editorState.selectedinstances.length === 0) return;

  const index = editorState.selectedinstances[0];
  const inst = game.scene[index];

  if (!inst) return;

  const p = inst.p;
  const center = getinstcenter(inst);
  const scale = getviewport().unit * editorState.camera.z;
  const w = p.w * scale;
  const h = p.h * scale;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate((p.r || 0) * Math.PI / 180);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);

  const handleSize = 7;

  ctx.fillStyle = "#707070";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.lineTo(0, -h / 2 - 25);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -h / 2 - 25, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#707070";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      if (x === 0 && y === 0) continue;

      const hx = x * w / 2;
      const hy = y * h / 2;

      ctx.fillRect(
        hx - handleSize / 2,
        hy - handleSize / 2,
        handleSize,
        handleSize
      );

      ctx.strokeRect(
        hx - handleSize / 2,
        hy - handleSize / 2,
        handleSize,
        handleSize
      );
    }
  }

  ctx.restore();
}

function renderr() {
  const dpr = window.devicePixelRatio || 1;
  const width = cnv.width / dpr;
  const height = cnv.height / dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = palette[game["bg-col"]];
  ctx.fillRect(0, 0, width, height);

  const p0 = worldtopixel(0, 0);
  const p10 = worldtopixel(10, 10);

  ctx.beginPath();
  ctx.strokeStyle = "green";
  ctx.lineWidth = 2;
  ctx.moveTo(p0.x, -10000);
  ctx.lineTo(p0.x, 10000);
  ctx.stroke();

  ctx.beginPath();
  ctx.strokeStyle = "red";
  ctx.lineWidth = 2;
  ctx.moveTo(-10000, p0.y);
  ctx.lineTo(10000, p0.y);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(p0.x, p0.y, p10.x - p0.x, p10.y - p0.y);

  if (game.scene) {
    for (const inst of game.scene) {
      const topleft = worldtopixel(inst.p.x, inst.p.y);
      const bottomright = worldtopixel(
        inst.p.x + inst.p.w,
        inst.p.y + inst.p.h
      );

      const wpx = bottomright.x - topleft.x;
      const hpx = bottomright.y - topleft.y;

      const framecount = getentityframecount(inst.t);
      const frame = 0;
      const sprite = getentitysprite(inst.t, frame);

      if (sprite) {
        ctx.save();

        ctx.imageSmoothingEnabled = false;

        const cx = topleft.x + wpx / 2;
        const cy = topleft.y + hpx / 2;

        ctx.translate(cx, cy);
        ctx.rotate((inst.p.r || 0) * Math.PI / 180);
        ctx.drawImage(sprite, -wpx / 2, -hpx / 2, wpx, hpx);

        ctx.restore();
      } else {
        ctx.fillStyle = "#ff492b";
        ctx.fillRect(topleft.x, topleft.y, wpx, hpx);
      }
    }
  }
  drawselectedcollider();
  drawselection();
  
  requestAnimationFrame(renderr);
}

function resizecanvas() {
  const rect = cnv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  cnv.width = Math.floor(rect.width * dpr);
  cnv.height = Math.floor(rect.height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function placeentityatpixel(entityname, mx, my) {
  if (!entityname || !game.entities[entityname]) return;

  const worldpos = pixeltoworld(mx, my);

  game.scene.push({
    "t": entityname,
    "p": {
      "x": worldpos.x - 0.5,
      "y": worldpos.y - 0.5,
      "w": 1,
      "h": 1,
      "r": 0
    }
  });
}

function applyresize(ti, mx, my) {
  const inst = game.scene[ti.index];
  if (!inst) return;

  const angle = -ti.rotation * Math.PI / 180;

  const dx = mx - ti.center.x;
  const dy = my - ti.center.y;

  const localX = dx * Math.cos(angle) - dy * Math.sin(angle);
  const localY = dx * Math.sin(angle) + dy * Math.cos(angle);

  const scale = getviewport().unit * editorState.camera.z;

  let left = -ti.w / 2;
  let right = ti.w / 2;
  let top = -ti.h / 2;
  let bottom = ti.h / 2;

  const handle = ti.handle;

  if (handle.x === -1) left = localX / scale;
  if (handle.x === 1) right = localX / scale;
  if (handle.y === -1) top = localY / scale;
  if (handle.y === 1) bottom = localY / scale;

  const minSize = 0.1;

  if (right - left < minSize) {
    if (handle.x === -1) left = right - minSize;
    else right = left + minSize;
  }

  if (bottom - top < minSize) {
    if (handle.y === -1) top = bottom - minSize;
    else bottom = top + minSize;
  }

  const newWidth = right - left;
  const newHeight = bottom - top;

  const worldCenter = pixeltoworld(ti.center.x, ti.center.y);

  const localCenterX = (left + right) / 2;
  const localCenterY = (top + bottom) / 2;

  const rotation = ti.rotation * Math.PI / 180;

  const offsetX =
    localCenterX * Math.cos(rotation) -
    localCenterY * Math.sin(rotation);

  const offsetY =
    localCenterX * Math.sin(rotation) +
    localCenterY * Math.cos(rotation);

  inst.p.w = newWidth;
  inst.p.h = newHeight;

  inst.p.x = worldCenter.x + offsetX - newWidth / 2;
  inst.p.y = worldCenter.y + offsetY - newHeight / 2;
}

export function initCanvas() {
  cnv = document.getElementById("editor-canvas");
  ctx = cnv.getContext("2d");

  const resizeobserver = new ResizeObserver(resizecanvas);
  resizeobserver.observe(cnv);

  window.addEventListener("resize", resizecanvas);
  resizecanvas();

  requestAnimationFrame(renderr);

  cnv.addEventListener("mousedown", (e) => {
    if (window.__suppresscanvasclickuntil && Date.now() < window.__suppresscanvasclickuntil) {
      return;
    }

    if (e.button === 1) {
      e.preventDefault();

      editorState.ispanning = true;
      editorState.lastmouse.x = e.clientX;
      editorState.lastmouse.y = e.clientY;
    }

    if (e.button === 0) {
      const mouse = mousepos(e);

      if (editorState.selectedinstances.length > 0) {
        const selectedindex = editorState.selectedinstances[0];
        const selectedinst = game.scene[selectedindex];

        if (selectedinst) {
          const handle = getselectionhandle(
            selectedinst,
            mouse.x,
            mouse.y
          );

          if (handle === "rotate") {
            const center = getinstcenter(selectedinst);

            editorState.dragmode = "rotate";
            editorState.dragstart = {
              index: selectedindex,
              startangle: Math.atan2(
                mouse.y - center.y,
                mouse.x - center.x
              ),
              rotation: selectedinst.p.r || 0
            };

            e.preventDefault();
            return;
          }

          if (handle) {
            const center = getinstcenter(selectedinst);

            editorState.dragmode = "resize";
            editorState.dragstart = {
              index: selectedindex,
              handle,
              center,
              x: selectedinst.p.x,
              y: selectedinst.p.y,
              w: selectedinst.p.w,
              h: selectedinst.p.h,
              rotation: selectedinst.p.r || 0
            };

            e.preventDefault();
            return;
          }
        }
      }

      const index = findinst(mouse.x, mouse.y);

      if (index === -1) {
        editorState.selectedinstances = [];
        editorState.dragmode = null;
        return;
      }

      if (e.shiftKey) {
        if (!editorState.selectedinstances.includes(index)) {
          editorState.selectedinstances.push(index);
        }
      } else if (!editorState.selectedinstances.includes(index)) {
        editorState.selectedinstances = [index];
      }

      editorState.dragmode = "move";

      editorState.dragstart = {
        x: mouse.x,
        y: mouse.y
      };

      editorState.selectionstart = editorState.selectedinstances.map(i => ({
        index: i,
        x: game.scene[i].p.x,
        y: game.scene[i].p.y
      }));

      e.preventDefault();
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 1) {
      editorState.ispanning = false;
    }

    if (e.button === 0) {
      editorState.dragmode = null;
      editorState.dragstart = null;
      editorState.selectionstart = null;
    }
  });

  cnv.addEventListener("mousemove", (e) => {
    if (editorState.ispanning) {
      const v = getviewport();

      const dx = e.clientX - editorState.lastmouse.x;
      const dy = e.clientY - editorState.lastmouse.y;

      editorState.camera.x -= dx / (v.unit * editorState.camera.z);
      editorState.camera.y -= dy / (v.unit * editorState.camera.z);

      editorState.lastmouse.x = e.clientX;
      editorState.lastmouse.y = e.clientY;

      return;
    }

    if (editorState.dragmode) {
      const mouse = mousepos(e);

      if (editorState.dragmode === "move") {
        const startworld = pixeltoworld(
          editorState.dragstart.x,
          editorState.dragstart.y
        );

        const currentworld = pixeltoworld(
          mouse.x,
          mouse.y
        );

        const dx = currentworld.x - startworld.x;
        const dy = currentworld.y - startworld.y;

        for (const item of editorState.selectionstart) {
          const inst = game.scene[item.index];

          inst.p.x = item.x + dx;
          inst.p.y = item.y + dy;
        }
      } else if (editorState.dragmode === "rotate") {
        const inst = game.scene[editorState.dragstart.index];
        const center = getinstcenter(inst);

        const angle = Math.atan2(
          mouse.y - center.y,
          mouse.x - center.x
        );

        const delta = angle - editorState.dragstart.startangle;

        inst.p.r = editorState.dragstart.rotation + delta * 180 / Math.PI;
      } else if (editorState.dragmode === "resize") {
        applyresize(editorState.dragstart, mouse.x, mouse.y);
      }

      e.preventDefault();
    }
  });

  cnv.addEventListener("auxclick", (e) => {
    if (e.button === 1) e.preventDefault();
  });

  cnv.addEventListener("wheel", (e) => {
    e.preventDefault();

    const rect = cnv.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const beforezoom = pixeltoworld(mx, my);
    const zoomfactor = Math.exp(-e.deltaY * 0.001);

    editorState.camera.z = Math.max(
      0.1,
      Math.min(5, editorState.camera.z * zoomfactor)
    );

    const afterzoom = pixeltoworld(mx, my);

    editorState.camera.x += beforezoom.x - afterzoom.x;
    editorState.camera.y += beforezoom.y - afterzoom.y;
  }, { passive: false });

  cnv.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  cnv.addEventListener("drop", (e) => {
    e.preventDefault();

    const entityname = e.dataTransfer.getData("entity");
    const rect = cnv.getBoundingClientRect();

    placeentityatpixel(entityname, e.clientX - rect.left, e.clientY - rect.top);
  });

  let touchState = null;
  let touchInteraction = null;

  function gettwofingermid(touches) {
    return {
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2
    };
  }

  function gettwofingerdist(touches) {
    const dx = touches[1].clientX - touches[0].clientX;
    const dy = touches[1].clientY - touches[0].clientY;
    return Math.hypot(dx, dy);
  }

  cnv.addEventListener("touchstart", (e) => {
    if (window.__suppresscanvasclickuntil && Date.now() < window.__suppresscanvasclickuntil) {
      e.preventDefault();
      return;
    }

    if (e.touches.length === 2) {
      touchInteraction = null;
      touchState = null;

      e.preventDefault();
      const mid = gettwofingermid(e.touches);
      const rect = cnv.getBoundingClientRect();
      touchState = {
        startTime: Date.now(),
        startMid: mid,
        startDist: gettwofingerdist(e.touches),
        moved: false,
        startCamera: {
          x: editorState.camera.x,
          y: editorState.camera.y,
          z: editorState.camera.z
        },
        startWorld: pixeltoworld(mid.x - rect.left, mid.y - rect.top)
      };
      return;
    }

    if (e.touches.length !== 1) return;
    if (touchState) return;

    e.preventDefault();

    const t = e.touches[0];
    const rect = cnv.getBoundingClientRect();
    const mx = t.clientX - rect.left;
    const my = t.clientY - rect.top;

    if (editorState.selectedinstances.length > 0) {
      const selectedindex = editorState.selectedinstances[0];
      const selectedinst = game.scene[selectedindex];
      if (selectedinst) {
        const handle = getselectionhandle(selectedinst, mx, my, true);
        if (handle === "rotate") {
          const center = getinstcenter(selectedinst);
          touchInteraction = {
            type: "rotate",
            index: selectedindex,
            startangle: Math.atan2(my - center.y, mx - center.x),
            rotation: selectedinst.p.r || 0,
            startClientX: t.clientX,
            startClientY: t.clientY,
            moved: false
          };
          return;
        }
        if (handle) {
          const center = getinstcenter(selectedinst);
          touchInteraction = {
            type: "resize",
            index: selectedindex,
            handle,
            center,
            x: selectedinst.p.x,
            y: selectedinst.p.y,
            w: selectedinst.p.w,
            h: selectedinst.p.h,
            rotation: selectedinst.p.r || 0,
            startClientX: t.clientX,
            startClientY: t.clientY,
            moved: false
          };
          return;
        }
      }
    }

    const index = findinst(mx, my);
    if (index !== -1) {
      if (!editorState.selectedinstances.includes(index)) {
        editorState.selectedinstances = [index];
      }
      touchInteraction = {
        type: "move",
        startClientX: t.clientX,
        startClientY: t.clientY,
        moved: false,
        startWorld: pixeltoworld(mx, my),
        selectionstart: editorState.selectedinstances.map(i => ({
          index: i,
          x: game.scene[i].p.x,
          y: game.scene[i].p.y
        }))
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

  cnv.addEventListener("touchmove", (e) => {
    if (e.touches.length === 2 && touchState) {
      e.preventDefault();
      const mid = gettwofingermid(e.touches);
      const dist = gettwofingerdist(e.touches);

      if (Math.hypot(mid.x - touchState.startMid.x, mid.y - touchState.startMid.y) > 10) {
        touchState.moved = true;
      }
      if (Math.abs(dist - touchState.startDist) > 10) {
        touchState.moved = true;
      }
      if (!touchState.moved) return;

      const rect = cnv.getBoundingClientRect();
      const mx = mid.x - rect.left;
      const my = mid.y - rect.top;

      const zoomfactor = touchState.startDist > 0 ? dist / touchState.startDist : 1;
      editorState.camera.z = Math.max(
        0.1,
        Math.min(5, touchState.startCamera.z * zoomfactor)
      );

      const v = getviewport();
      const halfBoardOffset = (v.boardSize / 2) * (1 - editorState.camera.z);
      editorState.camera.x =
        touchState.startWorld.x -
        (mx - v.offsetX - halfBoardOffset) / (v.unit * editorState.camera.z);
      editorState.camera.y =
        touchState.startWorld.y -
        (my - v.offsetY - halfBoardOffset) / (v.unit * editorState.camera.z);
      return;
    }

    if (!touchInteraction) return;
    if (e.touches.length !== 1) return;

    const t = e.touches[0];
    const rect = cnv.getBoundingClientRect();
    const mx = t.clientX - rect.left;
    const my = t.clientY - rect.top;

    if (Math.abs(t.clientX - touchInteraction.startClientX) > 6 ||
        Math.abs(t.clientY - touchInteraction.startClientY) > 6) {
      touchInteraction.moved = true;
    }

    const ti = touchInteraction;
    e.preventDefault();

    if (ti.type === "move") {
      const currentworld = pixeltoworld(mx, my);
      const dx = currentworld.x - ti.startWorld.x;
      const dy = currentworld.y - ti.startWorld.y;

      for (const item of ti.selectionstart) {
        const inst = game.scene[item.index];
        if (!inst) continue;
        inst.p.x = item.x + dx;
        inst.p.y = item.y + dy;
      }
    } else if (ti.type === "rotate") {
      const inst = game.scene[ti.index];
      if (!inst) return;
      const center = getinstcenter(inst);
      const angle = Math.atan2(my - center.y, mx - center.x);
      const delta = angle - ti.startangle;
      inst.p.r = ti.rotation + delta * 180 / Math.PI;
    } else if (ti.type === "resize") {
      applyresize(ti, mx, my);
    } else if (ti.type === "pan") {
      const v = getviewport();
      const dx = t.clientX - ti.lastClientX;
      const dy = t.clientY - ti.lastClientY;
      editorState.camera.x -= dx / (v.unit * editorState.camera.z);
      editorState.camera.y -= dy / (v.unit * editorState.camera.z);
      ti.lastClientX = t.clientX;
      ti.lastClientY = t.clientY;
    }
  }, { passive: false });

  cnv.addEventListener("touchend", (e) => {
    if (touchState) {
      if (e.touches.length < 2) {
        const elapsed = Date.now() - touchState.startTime;
        if (!touchState.moved && elapsed < 300) {
          document.dispatchEvent(new KeyboardEvent("keydown", {
            key: "z",
            code: "KeyZ",
            keyCode: 90,
            which: 90,
            ctrlKey: true,
            bubbles: true,
            cancelable: true
          }));
        }
        touchState = null;
      }
      return;
    }

    if (!touchInteraction) return;
    if (e.touches.length !== 0) return;

    const ti = touchInteraction;
    touchInteraction = null;

    if (!ti.moved && ti.type === "pan") {
      editorState.selectedinstances = [];
    }

    editorState.dragmode = null;
    editorState.dragstart = null;
    editorState.selectionstart = null;
  }, { passive: false });

  cnv.addEventListener("touchcancel", () => {
    touchState = null;
    touchInteraction = null;
    editorState.dragmode = null;
    editorState.dragstart = null;
    editorState.selectionstart = null;
  }, { passive: false });
}
