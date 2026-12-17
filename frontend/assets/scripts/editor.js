import "/assets/scripts/graph.js";

import {
  game,
  classes,
  editorState
} from "./state.js";

import {
  addentity,
  selectentity,
  getentitysprite
} from "./entities.js";

import { initCanvas, placeentityatpixel } from "./canvas.js";
import { initEntityEditor } from "./entity_editor.js";

export function switcharoo(i) {
  window.current_panel=i;
  for (let j = 0; j < classes.length; j++) {
    const panel = document.querySelector("." + classes[j]);

    if (j === i) {
      panel.className = classes[j] + " block flex";
    } else {
      panel.className = classes[j] + " hide";
    }
  }
  if (i===2 ){
    initEntityEditor(window.selectedentity);
  }

  if (i === 3) {
    window.dispatchEvent(new Event("resize"));
  }
}
export function toggleSidebar(force) {
  const sb = document.getElementById('list-of-en');
  const bd = document.getElementById('sidebar-backdrop');
  if (!sb) return;
  const open = typeof force === 'boolean'
    ? force
    : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  if (bd) bd.classList.toggle('open', open);
}

export function rundisc() {
  if (window.savegraphtoentity) {
    window.savegraphtoentity();
  }

  switcharoo(3);

  if (editorState.isloadingengine) return;

  editorState.isloadingengine = true;

  const tryload = () => {
    const glcanvas = document.getElementById("glcanvas");

    if (window.SKEngine && window.SKEngine.is_ready()) {
      editorState.isloadingengine = false;

      try {
        window.SKEngine.load_json(JSON.stringify(game));
        console.log(JSON.stringify(game));
        console.log("game data successfully streamed to sk-engine via rundisc()");
      } catch (err) {
        console.error("failed to load json into sk-engine:", err);
      }
    } else {
      setTimeout(tryload, 500);
    }
  };

  tryload();
  window.scrollTo(0, 0)
}
window.toggleSidebar = toggleSidebar;
window.switcharoo = switcharoo;
window.addentity = addentity;
window.selectentity = selectentity;
window.rundisc = rundisc;
window.game = game;
window.getentitysprite = getentitysprite;
window.placeentityatpixel = placeentityatpixel;
window.current_panel=0;
initCanvas();