use crate::data::*;
use crate::log_to_js;
use crate::visual::*;
use crate::components::Draggable;
use macroquad::color::RED;
use macroquad::{
    color::Color,
    texture::Image,
    window::{screen_height, screen_width},
};
use std::collections::HashMap;
use crate::physics::*;
use crate::physics;
// Soup
#[derive(Clone)]
pub struct Renprop {
    pub frames: Vec<macroquad::texture::Texture2D>,
    pub size: (i64, i64),
    pub mode: String,
    pub fps: f64,
    pub initial_frame: usize,
    pub end_frame: Option<usize>,
}
#[derive(Clone)]
pub enum Props {
    Renprop(Renprop),
    Visualprop(Visualprop),
    Colliderprop(Collider),
    Physics(Physics),
    Gravity(Gravity),
    Solid(Solid),
    Draggable(Draggable),
}

#[derive(Clone)]
pub struct Component {
    pub typ: String,
    pub p: Props,
}

#[derive(Clone)]
pub struct Entity {
    pub components: HashMap<String, Component>,
}

pub struct Instance {
    pub n: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub r: f64,
    pub entity: Entity,
    pub vars: HashMap<String, Var>,
    pub nodes: Vec<Noder>,
    pub vx: f64,
    pub vy: f64,
    pub va: f64,
    pub base_w: f64,
    pub base_h: f64,
    pub started: bool,
}

pub struct Game {
    pub entities: HashMap<String, Entity>,
    pub scene: Vec<Instance>,
}

impl Game {
    pub fn new() -> Self {
        Self {
            entities: HashMap::new(),
            scene: Vec::new(),
        }
    }
}

pub trait Render {
    fn render(&self);
}

pub struct Engi {
    pub gamed: GameData,
    pub game: Game,
    pub physics: PhysicsEngine,
}

fn resolve_layer_frame(frames: &Vec<String>, frame_idx: usize) -> String {
    if frame_idx >= frames.len() {
        return String::new();
    }
    let f = &frames[frame_idx];
    if f == "?" {
        if frame_idx == 0 {
            return String::new();
        }
        return resolve_layer_frame(frames, frame_idx - 1);
    }
    f.clone()
}

impl Engi {
    pub fn new(gamed: GameData) -> Self {
        let mut game = Game::new();

        if let Some(entities) = gamed.data["entities"].as_object() {
            for (name, en) in entities {
                let mut components = HashMap::new();

                if let Some(comps) = en["components"].as_array() {
                    for comp in comps {
                        let typ = comp["type"].as_str().unwrap_or("unknown").to_lowercase();

                        let p = match typ.as_str() {
                            "renderer" => {
                                let w = (comp["p"]["size"]["x"].as_f64().unwrap_or(0.0) as i64).clamp(1, 512);
                                let h = (comp["p"]["size"]["y"].as_f64().unwrap_or(0.0) as i64).clamp(1, 512);
                                let mode = comp["p"]["mode"].as_str().unwrap_or("loop").to_string();
                                let fps = comp["p"]["fps"].as_f64().unwrap_or(8.0);
                                let initial_frame = comp["p"]["initialFrame"].as_u64().unwrap_or(0) as usize;
                                let end_frame_raw = comp["p"]["endFrame"].as_i64().unwrap_or(-1);
                                let end_frame = if end_frame_raw < 0 { None } else { Some(end_frame_raw as usize) };
                                let layers_json: Vec<Vec<String>> = if let Some(layers) = comp["p"]["layers"].as_array() {
                                    layers
                                        .iter()
                                        .map(|layer| {
                                            layer["frames"]
                                                .as_array()
                                                .map(|frames| {
                                                    frames
                                                        .iter()
                                                        .map(|f| f.as_str().unwrap_or("").to_string())
                                                        .collect()
                                                })
                                                .unwrap_or_default()
                                        })
                                        .collect()
                                } else if let Some(img) = comp["p"]["img"].as_str() {
                                    vec![vec![img.to_string()]]
                                } else {
                                    vec![vec!["".to_string()]]
                                };

                                let total_frames = layers_json
                                    .iter()
                                    .map(|l| l.len())
                                    .max()
                                    .unwrap_or(1)
                                    .max(1);

                                let mut frames = Vec::new();
                                for frame_idx in 0..total_frames {
                                    let mut composite: Vec<i32> = vec![-1; (w * h) as usize];
                                    for layer in &layers_json {
                                        if frame_idx >= layer.len() {
                                            continue;
                                        }
                                        let framestr = resolve_layer_frame(layer, frame_idx);
                                        if framestr.is_empty() {
                                            continue;
                                        }
                                        for (i, ch) in framestr.chars().enumerate() {
                                            if i >= (w * h) as usize {
                                                break;
                                            }
                                            if let Some(index) = CHARSET
                                                .iter()
                                                .position(|&x| x == ch as u8)
                                            {
                                                composite[i] = index as i32;
                                            }
                                        }
                                    }

                                    let pixels: Vec<Color> = composite
                                        .iter()
                                        .map(|&idx| {
                                            if idx < 0 {
                                                Color {
                                                    r: 0.0,
                                                    g: 0.0,
                                                    b: 0.0,
                                                    a: 0.0,
                                                }
                                            } else {
                                                PALETTE[idx as usize]
                                            }
                                        })
                                        .collect();

                                    let image = Image {
                                        width: w as u16,
                                        height: h as u16,
                                        bytes: pixels
                                            .iter()
                                            .flat_map(|c| {
                                                [
                                                    (c.r * 255.0) as u8,
                                                    (c.g * 255.0) as u8,
                                                    (c.b * 255.0) as u8,
                                                    (c.a * 255.0) as u8,
                                                ]
                                            })
                                            .collect(),
                                    };
                                    let texture =
                                        macroquad::texture::Texture2D::from_image(&image);
                                    texture.set_filter(
                                        macroquad::texture::FilterMode::Nearest,
                                    );
                                    frames.push(texture);
                                }

                                Props::Renprop(Renprop {
                                    frames,
                                    size: (w, h),
                                    mode,
                                    fps,
                                    initial_frame,
                                    end_frame,
                                })
                            }
                            "collider" => {
                                let Some(collider) = physics::parse_collider(&comp["p"]) else {
                                    continue;
                                };
                                Props::Colliderprop(collider)
                            }
                            "physics" => {
                                let velocity = physics::Point {
                                    x: comp["p"]["velocity"]["x"].as_f64().unwrap_or(0.0) as f32,
                                    y: comp["p"]["velocity"]["y"].as_f64().unwrap_or(0.0) as f32,
                                };
                                let mass = comp["p"]["mass"].as_f64().unwrap_or(1.0) as f32;
                                let col_layers = comp["p"]["col_layers"]
                                    .as_array()
                                    .map(|a| a.iter().filter_map(|v| v.as_i64().map(|n| n as i32)).collect())
                                    .unwrap_or_default();
                                let mask_layers = comp["p"]["mask_layers"]
                                    .as_array()
                                    .map(|a| a.iter().filter_map(|v| v.as_i64().map(|n| n as i32)).collect())
                                    .unwrap_or_default();

                                let friction = comp["p"]["friction"].as_f64().unwrap_or(0.5).max(0.0) as f32;

                                Props::Physics(Physics {
                                    velocity,
                                    mass,
                                    friction,
                                    col_layers,
                                    mask_layers,
                                })
                            }
                            "gravity" => {
                                let x = comp["p"]["x"].as_f64().unwrap_or(0.0) as f32;
                                let y = comp["p"]["y"].as_f64().unwrap_or(25.0) as f32;
                                Props::Gravity(Gravity {
                                    x: if x.is_finite() { x } else { 0.0 },
                                    y: if y.is_finite() { y } else { 0.0 },
                                })
                            }
                            "solid" => Props::Solid(Solid::default()),
                            "draggable" => Props::Draggable(Draggable::default()),
                            "visual" => Props::Visualprop(Visualprop {
                                vars: parse_vars(&comp["p"]["vars"]),
                                nodes: parse_nodes(&comp["p"]["nodes"]),
                            }),

                            _ => continue,
                        };

                        components.insert(typ.clone(), Component { typ, p });
                    }
                }

                game.entities.insert(name.clone(), Entity { components });
            }
        }

        if let Some(scene) = gamed.data["scene"].as_array() {
            for inst in scene {
                let entity_name = inst["t"].as_str().unwrap_or("unknown").to_string();

                let x = inst["p"]["x"].as_f64().unwrap_or(0.0);
                let y = inst["p"]["y"].as_f64().unwrap_or(0.0);
                let w = inst["p"]["w"].as_f64().unwrap_or(1.0);
                let h = inst["p"]["h"].as_f64().unwrap_or(1.0);
                let r = inst["p"]["r"].as_f64().unwrap_or(1.0);
                if let Some(template) = game.entities.get(&entity_name) {
                    let mut inst_vars = HashMap::new();
                    let mut inst_nodes = Vec::new();

                    if let Some(Component {
                        p: Props::Visualprop(vis),
                        ..
                    }) = template.components.get("visual")
                    {
                        inst_vars = vis.vars.clone();
                        inst_nodes = vis.nodes.clone();
                    }

                    let (vx, vy) = match template.components.get("physics") {
                        Some(Component { p: Props::Physics(ph), .. }) => {
                            (ph.velocity.x as f64, ph.velocity.y as f64)
                        }
                        _ => (0.0, 0.0),
                    };

                    game.scene.push(Instance {
                        n: entity_name.clone(),
                        x,
                        y,
                        w,
                        h,
                        r,
                        entity: template.clone(),
                        vars: inst_vars,
                        nodes: inst_nodes,
                        vx,
                        vy,
                        va: 0.0,
                        base_w: if w != 0.0 { w } else { 1.0 },
                        base_h: if h != 0.0 { h } else { 1.0 },
                        started: false,
                    });
                }
            }
        }
        macroquad::rand::srand(macroquad::miniquad::date::now() as u64);

        let mut physics = PhysicsEngine::new();
        physics.rebuild(&game.scene);

        Self {
            gamed,
            game,
            physics,
        }
    }
}

pub const PALETTE: [Color; 64] = [
    Color {
        r: 0.078,
        g: 0.078,
        b: 0.078,
        a: 1.0,
    }, // #141414
    Color {
        r: 0.157,
        g: 0.161,
        b: 0.169,
        a: 1.0,
    }, // #28292b
    Color {
        r: 0.384,
        g: 0.333,
        b: 0.396,
        a: 1.0,
    }, // #625565
    Color {
        r: 0.643,
        g: 0.408,
        b: 0.408,
        a: 1.0,
    }, // #a46868
    Color {
        r: 0.725,
        g: 0.604,
        b: 0.463,
        a: 1.0,
    }, // #b99a76
    Color {
        r: 0.416,
        g: 0.267,
        b: 0.376,
        a: 1.0,
    }, // #6a4460
    Color {
        r: 0.498,
        g: 0.439,
        b: 0.541,
        a: 1.0,
    }, // #7f708a
    Color {
        r: 0.608,
        g: 0.698,
        b: 0.737,
        a: 1.0,
    }, // #9bb2bc
    Color {
        r: 0.788,
        g: 0.894,
        b: 0.835,
        a: 1.0,
    }, // #c9e4d5
    Color {
        r: 1.000,
        g: 1.000,
        b: 1.000,
        a: 1.0,
    }, // #ffffff
    Color {
        r: 0.447,
        g: 0.098,
        b: 0.098,
        a: 1.0,
    }, // #721919
    Color {
        r: 0.749,
        g: 0.141,
        b: 0.106,
        a: 1.0,
    }, // #bf241b
    Color {
        r: 1.000,
        g: 0.286,
        b: 0.169,
        a: 1.0,
    }, // #ff492b
    Color {
        r: 1.000,
        g: 0.502,
        b: 0.290,
        a: 1.0,
    }, // #ff804a
    Color {
        r: 0.729,
        g: 0.051,
        b: 0.133,
        a: 1.0,
    }, // #ba0d22
    Color {
        r: 1.000,
        g: 0.180,
        b: 0.180,
        a: 1.0,
    }, // #ff2e2e
    Color {
        r: 1.000,
        g: 0.439,
        b: 0.137,
        a: 1.0,
    }, // #ff7023
    Color {
        r: 1.000,
        g: 0.608,
        b: 0.098,
        a: 1.0,
    }, // #ff9b19
    Color {
        r: 1.000,
        g: 0.784,
        b: 0.184,
        a: 1.0,
    }, // #ffc82f
    Color {
        r: 0.498,
        g: 0.129,
        b: 0.235,
        a: 1.0,
    }, // #7f213c
    Color {
        r: 0.655,
        g: 0.208,
        b: 0.149,
        a: 1.0,
    }, // #a73526
    Color {
        r: 0.898,
        g: 0.396,
        b: 0.184,
        a: 1.0,
    }, // #e5652f
    Color {
        r: 0.992,
        g: 0.576,
        b: 0.255,
        a: 1.0,
    }, // #fd9341
    Color {
        r: 1.000,
        g: 0.745,
        b: 0.353,
        a: 1.0,
    }, // #ffbe5a
    Color {
        r: 0.298,
        g: 0.227,
        b: 0.102,
        a: 1.0,
    }, // #4c3a1a
    Color {
        r: 0.412,
        g: 0.408,
        b: 0.153,
        a: 1.0,
    }, // #696827
    Color {
        r: 0.663,
        g: 0.698,
        b: 0.204,
        a: 1.0,
    }, // #a9b234
    Color {
        r: 0.918,
        g: 0.969,
        b: 0.243,
        a: 1.0,
    }, // #eaf73e
    Color {
        r: 0.984,
        g: 1.000,
        b: 0.565,
        a: 1.0,
    }, // #fbff90
    Color {
        r: 0.039,
        g: 0.361,
        b: 0.294,
        a: 1.0,
    }, // #0a5c4b
    Color {
        r: 0.067,
        g: 0.596,
        b: 0.376,
        a: 1.0,
    }, // #119860
    Color {
        r: 0.024,
        g: 0.792,
        b: 0.435,
        a: 1.0,
    }, // #06ca6f
    Color {
        r: 0.573,
        g: 0.933,
        b: 0.376,
        a: 1.0,
    }, // #92ee60
    Color {
        r: 0.859,
        g: 0.949,
        b: 0.388,
        a: 1.0,
    }, // #dbf263
    Color {
        r: 0.192,
        g: 0.212,
        b: 0.220,
        a: 1.0,
    }, // #313638
    Color {
        r: 0.180,
        g: 0.302,
        b: 0.282,
        a: 1.0,
    }, // #2e4d48
    Color {
        r: 0.278,
        g: 0.506,
        b: 0.365,
        a: 1.0,
    }, // #47815d
    Color {
        r: 0.584,
        g: 0.714,
        b: 0.510,
        a: 1.0,
    }, // #95b682
    Color {
        r: 0.737,
        g: 0.776,
        b: 0.557,
        a: 1.0,
    }, // #bcc68e
    Color {
        r: 0.000,
        g: 0.369,
        b: 0.400,
        a: 1.0,
    }, // #005e66
    Color {
        r: 0.000,
        g: 0.541,
        b: 0.565,
        a: 1.0,
    }, // #008a90
    Color {
        r: 0.000,
        g: 0.702,
        b: 0.616,
        a: 1.0,
    }, // #00b39d
    Color {
        r: 0.122,
        g: 0.988,
        b: 0.792,
        a: 1.0,
    }, // #1ffcca
    Color {
        r: 0.573,
        g: 1.000,
        b: 0.910,
        a: 1.0,
    }, // #92ffe8
    Color {
        r: 0.157,
        g: 0.161,
        b: 0.325,
        a: 1.0,
    }, // #282953
    Color {
        r: 0.231,
        g: 0.243,
        b: 0.478,
        a: 1.0,
    }, // #3b3e7a
    Color {
        r: 0.263,
        g: 0.384,
        b: 0.784,
        a: 1.0,
    }, // #4362c8
    Color {
        r: 0.251,
        g: 0.627,
        b: 0.992,
        a: 1.0,
    }, // #40a0fd
    Color {
        r: 0.600,
        g: 0.843,
        b: 1.000,
        a: 1.0,
    }, // #99d7ff
    Color {
        r: 0.267,
        g: 0.125,
        b: 0.235,
        a: 1.0,
    }, // #44203c
    Color {
        r: 0.420,
        g: 0.192,
        b: 0.471,
        a: 1.0,
    }, // #6b3178
    Color {
        r: 0.600,
        g: 0.341,
        b: 0.729,
        a: 1.0,
    }, // #9957ba
    Color {
        r: 0.671,
        g: 0.510,
        b: 1.000,
        a: 1.0,
    }, // #ab82ff
    Color {
        r: 0.957,
        g: 0.675,
        b: 0.973,
        a: 1.0,
    }, // #f4acf8
    Color {
        r: 0.471,
        g: 0.180,
        b: 0.306,
        a: 1.0,
    }, // #782e4e
    Color {
        r: 0.667,
        g: 0.224,
        b: 0.408,
        a: 1.0,
    }, // #aa3968
    Color {
        r: 0.886,
        g: 0.361,
        b: 0.490,
        a: 1.0,
    }, // #e25c7d
    Color {
        r: 0.996,
        g: 0.478,
        b: 0.596,
        a: 1.0,
    }, // #fe7a98
    Color {
        r: 0.541,
        g: 0.043,
        b: 0.357,
        a: 1.0,
    }, // #8a0b5b
    Color {
        r: 0.824,
        g: 0.043,
        b: 0.278,
        a: 1.0,
    }, // #d20b47
    Color {
        r: 1.000,
        g: 0.290,
        b: 0.471,
        a: 1.0,
    }, // #ff4a78
    Color {
        r: 1.000,
        g: 0.510,
        b: 0.510,
        a: 1.0,
    }, // #ff8282
    Color {
        r: 1.000,
        g: 0.678,
        b: 0.592,
        a: 1.0,
    }, // #ffad97
    Color {
        r: 1.000,
        g: 0.820,
        b: 0.722,
        a: 1.0,
    }, // #ffd1b8
];

const CHARSET: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";

pub fn strtoimg(img: &str, w: i64, h: i64) -> Image {
    assert_eq!(img.len(), (w as usize) * (h as usize));

    let pixels: Vec<Color> = img
        .chars()
        .map(|c| {
            if let Some(index) = CHARSET.iter().position(|&x| x == c as u8) {
                PALETTE[index]
            } else {
                Color {
                    r: 0.0,

                    g: 0.0,
                    
                    b: 0.0,
                    
                    a: 0.0,
                }
            }
        })
        .collect();
    Image {
        width: w as u16,
        height: h as u16,
        bytes: pixels
            .iter()
            .flat_map(|c| {
                [
                    (c.r * 255.0) as u8,
                    (c.g * 255.0) as u8,
                    (c.b * 255.0) as u8,
                    (c.a * 255.0) as u8,
                ]
            })
            .collect(),
    }
}

impl Engi {
    pub fn update(&mut self) {
        let (mouse_x, mouse_y) = macroquad::input::mouse_position();
        let screen_w = screen_width();
        let screen_h = screen_height();
        let board_size = f32::min(screen_w, screen_h);
        let unit = board_size / 10.0;
        let offset_x = (screen_w - board_size) / 2.0;
        let offset_y = (screen_h - board_size) / 2.0;
        let mouse_point = physics::Point {
            x: (mouse_x - offset_x) / unit,
            y: (mouse_y - offset_y) / unit,
        };

        let mut clicked = Vec::new();

        if macroquad::input::is_mouse_button_pressed(
            macroquad::input::MouseButton::Left
        ) {
            self.physics.begin_drag(&self.game.scene, mouse_point);

            for (index, instance) in self.game.scene.iter().enumerate() {
                let Some(component) = instance.entity.components.get("collider")
                else {
                    continue;
                };

                let Props::Colliderprop(collider) = &component.p else {
                    continue;
                };

                let hit = physics::instance_contains_point(
                    collider,
                    instance.x as f32,
                    instance.y as f32,
                    instance.w as f32,
                    instance.h as f32,
                    instance.r as f32,
                    mouse_point,
                );

                if hit {
                    clicked.push(index);
                }
            }
        }

        if macroquad::input::is_mouse_button_down(
            macroquad::input::MouseButton::Left
        ) {
            self.physics.update_drag_point(mouse_point);
        }

        if macroquad::input::is_mouse_button_released(
            macroquad::input::MouseButton::Left
        ) {
            self.physics.end_drag();
        }

        for (index, instance) in self.game.scene.iter_mut().enumerate() {
            if !instance.started {
                instance.started = true;
                run_event(instance, "onStart");
            }
            if clicked.contains(&index) {
                run_event(instance, "onClick");
            }
            run_event(instance, "onUpdate");
        }

        self.physics.update(
            &mut self.game.scene,
            macroquad::time::get_frame_time(),
        );
    }
}

impl Render for Engi {
    fn render(&self) {
        let screen_w = screen_width();
        let screen_h = screen_height();

        let board_size = f32::min(screen_w, screen_h);
        let unit = board_size / 10.0;

        let offset_x = (screen_w - board_size) / 2.0;
        let offset_y = (screen_h - board_size) / 2.0;
        let bg_col = self.gamed.data["bg-col"]
            .as_u64()
            .and_then(|i| PALETTE.get(i as usize))
            .copied()
            .unwrap_or(macroquad::prelude::BLACK);
        const DRKENIN:f32=0.03;
        let bg_col_darker = Color {r: (bg_col.r-DRKENIN).max(0.0), g: (bg_col.g-DRKENIN).max(0.0), b: (bg_col.b-DRKENIN).max(0.0),a:1.0};
        macroquad::prelude::clear_background(bg_col);
        /*let message = format!(
            "message: {}\nentities: {}\nscene: {}",
            self.gamed.data["message"].as_str().unwrap_or(""),
            self.game.entities.len(),
            self.game.scene.len()
        );*/

        for ins in &self.game.scene {
            if let Some(component) = ins.entity.components.get("renderer") {
                match &component.p {
                    Props::Renprop(renderer) => {
                        if renderer.frames.is_empty() {
                            continue;
                        }

                        let total_frames = renderer.frames.len();
                        let initial = renderer.initial_frame.min(total_frames.saturating_sub(1));
                        let end = renderer
                            .end_frame
                            .map(|e| e.min(total_frames.saturating_sub(1)))
                            .unwrap_or(total_frames.saturating_sub(1));
                        let range = end.saturating_sub(initial).saturating_add(1).max(1);
                        let fps = if renderer.fps > 0.0 { renderer.fps } else { 8.0 };
                        let frame_idx = if renderer.mode == "still" || range <= 1 {
                            initial
                        } else {
                            let raw = (macroquad::time::get_time() * fps) as usize;
                            if renderer.mode == "once" {
                                (initial + raw).min(end)
                            } else {
                                initial + (raw % range)
                            }
                        };

                        let texture = &renderer.frames[frame_idx];
                        let screen_x=offset_x + (ins.x as f32 * unit);
                        let screen_y = offset_y + (ins.y as f32 * unit);
                        let screen_w_px = ins.w as f32 * unit;
                        let screen_h_px = ins.h as f32 * unit;
                        /*log_to_js(&("r: ".to_string()+&ins.r.to_string()));
                        log_to_js(&("r: ".to_string()+&ins.r.to_string()));*/

                        macroquad::prelude::draw_texture_ex(
                            texture,
                            screen_x,
                            screen_y,
                            macroquad::prelude::WHITE,
                            macroquad::texture::DrawTextureParams {
                                dest_size: Some(macroquad::prelude::vec2(screen_w_px, screen_h_px)),
                                pivot: None,
                                rotation: (ins.r as f32).to_radians(),
                                ..Default::default()
                            },
                        );
                    }
                    Props::Visualprop(_) => {}
                    Props::Colliderprop(_) => {}
                    Props::Physics(_) => {},
                    Props::Gravity(_) => {},
                    Props::Solid(_) => {},
                    Props::Draggable(_) => {},
                }
            }
        }

        if let (Some((ax, ay)), Some((mx, my))) = (
            self.physics.drag_anchor_world(),
            self.physics.drag_mouse_world(),
        ) {
            let ax_screen = offset_x + ax * unit;
            let ay_screen = offset_y + ay * unit;
            let mx_screen = offset_x + mx * unit;
            let my_screen = offset_y + my * unit;
            let line_color = Color { r: 1.0, g: 1.0, b: 1.0, a: 0.55 };
            let circle_color = Color { r: 1.0, g: 1.0, b: 1.0, a: 0.55 };
            macroquad::prelude::draw_line(
                ax_screen, ay_screen,
                mx_screen, my_screen,
                2.0,
                line_color,
            );
            macroquad::prelude::draw_circle_lines(
                ax_screen, ay_screen,
                unit * 0.13,
                2.0,
                circle_color,
            );
        }

        /*for (i, line) in message.lines().enumerate() {
            macroquad::prelude::draw_text(
                line,
                offset_x + (0.5 * unit),
                offset_y + (1.0 * unit) + (i as f32 * 0.8 * unit),
                2.0 * unit / 3.0,
                macroquad::prelude::WHITE,
            );
        }*/
        macroquad::prelude::draw_rectangle(offset_x, offset_y-screen_h, board_size, screen_h, bg_col_darker);
        macroquad::prelude::draw_rectangle(offset_x-screen_w, offset_y, screen_w, board_size, bg_col_darker);
        macroquad::prelude::draw_rectangle(offset_x+board_size, offset_y, screen_w, board_size, bg_col_darker);
        macroquad::prelude::draw_rectangle(offset_x, offset_y+board_size, board_size, screen_h, bg_col_darker);
    }
}