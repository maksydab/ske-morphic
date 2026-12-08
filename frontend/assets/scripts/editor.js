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

import { initCanvas } from "./canvas.js";

export function switcharoo(i) {
  for (let j = 0; j < classes.length; j++) {
    const panel = document.querySelector("." + classes[j]);

    if (j === i) {
      panel.className = classes[j] + " block";
    } else {
      panel.className = classes[j] + " hide";
    }
  }

  if (i === 2) {
    window.dispatchEvent(new Event("resize"));
  }
}

export function rundisc() {
  if (window.savegraphtoentity) {
    window.savegraphtoentity();
  }

  switcharoo(2);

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
}
window.switcharoo = switcharoo;
window.addentity = addentity;
window.selectentity = selectentity;
window.rundisc = rundisc;
window.game = game;
window.getentitysprite = getentitysprite;
initCanvas();