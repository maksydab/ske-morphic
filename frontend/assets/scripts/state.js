export const game = {
  "bg-col": 1,
  "v": 1,
  "pallete": 1,
  "entities": {},
  "scene": []
};

export const classes = ["panel-de", "panel-vc", "panel-entity", "panel-play"];

export const palette = [
  "#141414", "#28292b", "#625565", "#a46868", "#b99a76", "#6a4460", "#7f708a", "#9bb2bc", "#c9e4d5", "#ffffff",
  "#721919", "#bf241b", "#ff492b", "#ff804a", "#ba0d22", "#ff2e2e", "#ff7023", "#ff9b19", "#ffc82f", "#7f213c",
  "#a73526", "#e5652f", "#fd9341", "#ffbe5a", "#4c3a1a", "#696827", "#a9b234", "#eaf73e", "#fbff90", "#0a5c4b",
  "#119860", "#06ca6f", "#92ee60", "#dbf263", "#313638", "#2e4d48", "#47815d", "#95b682", "#bcc68e", "#005e66",
  "#008a90", "#00b39d", "#1ffcca", "#92ffe8", "#282953", "#3b3e7a", "#4362c8", "#40a0fd", "#99d7ff", "#44203c",
  "#6b3178", "#9957ba", "#ab82ff", "#f4acf8", "#782e4e", "#aa3968", "#e25c7d", "#fe7a98", "#8a0b5b", "#d20b47",
  "#ff4a78", "#ff8282", "#ffad97", "#ffd1b8"
];

export const charset = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
export const spritecache = {};

export const editorState = {
  camera: { x: -1, y: -0.5, z: 0.8 },
  ispanning: false,
  lastmouse: { x: 0, y: 0 },
  selectedentity: null,
  isloadingengine: false,
  selectedinstances: [],
  dragmode: null,
  dragstart: null,
  selectionstart: null
};