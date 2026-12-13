use crate::data::*;
use crate::engine::Instance;
use crate::log_to_js;
use serde_json::Value;
use std::cell::Cell;
use std::collections::HashMap;
// Soup
const MAX_FLOW_STEPS: usize = 1000;
const MAX_EVALS: u32 = 10_000;

#[derive(Clone, Debug)]
pub enum Input {
    Literal(Valuer),
    Link(usize),
}

#[derive(Clone, Debug)]
pub struct Noder {
    pub kind: String,
    pub inputs: HashMap<String, Input>,
    pub next: HashMap<String, usize>,
}

#[derive(Clone)]
pub struct Visualprop {
    pub vars: HashMap<String, Var>,
    pub nodes: Vec<Noder>,
}

pub fn parse_vars(v: &Value) -> HashMap<String, Var> {
    let mut vars = HashMap::new();
    let Some(map) = v.as_object() else { return vars };
    for (name, raw) in map {
        let (vartype, valuer) = match raw.get("type").and_then(Value::as_str) {
            Some(t) => {
                let t = VarType::from_name(t);
                (t, t.coerce(Valuer::from_json(&raw["value"])))
            }
            None => {
                let value = Valuer::from_json(raw);
                (VarType::of(&value), value)
            }
        };
        vars.insert(name.clone(), Var { name: name.clone(), vartype, valuer });
    }
    vars
}

pub fn parse_nodes(v: &Value) -> Vec<Noder> {
    let Some(list) = v.as_array() else { return Vec::new() };
    let mut nodes = Vec::new();
    let mut ids = HashMap::new();
    let flat: Vec<&Value> = list.iter().filter(|n| n.get("id").is_some()).collect();
    for (index, n) in flat.iter().enumerate() {
        ids.insert(n["id"].as_u64().unwrap_or(0), index);
    }

    for n in &flat {
        let mut inputs = HashMap::new();
        if let Some(map) = n["inputs"].as_object() {
            for (pin, val) in map {
                if val.is_object() {
                    if let Some(&src) = val["from"].as_u64().and_then(|id| ids.get(&id)) {
                        inputs.insert(pin.clone(), Input::Link(src));
                    }
                } else {
                    inputs.insert(pin.clone(), Input::Literal(Valuer::from_json(val)));
                }
            }
        }
        let mut next = HashMap::new();
        if let Some(map) = n["next"].as_object() {
            for (pin, id) in map {
                if let Some(&dst) = id.as_u64().and_then(|id| ids.get(&id)) {
                    next.insert(pin.clone(), dst);
                }
            }
        }
        nodes.push(Noder {
            kind: n["t"].as_str().unwrap_or("").to_string(),
            inputs,
            next,
        });
    }
    for n in list.iter().filter(|n| n.get("id").is_none()) {
        parse_legacy(n, &mut nodes);
    }

    nodes
}

fn parse_legacy(v: &Value, nodes: &mut Vec<Noder>) -> Option<usize> {
    let kind = v.get("t")?.as_str()?.to_string();
    let index = nodes.len();
    nodes.push(Noder { kind: kind.clone(), inputs: HashMap::new(), next: HashMap::new() });

    if let Some(map) = v.get("inputs").and_then(Value::as_object) {
        for (pin, val) in map {
            let input = if val.is_object() {
                match parse_legacy(val, nodes) {
                    Some(child) => Input::Link(child),
                    None => continue,
                }
            } else {
                Input::Literal(Valuer::from_json(val))
            };
            nodes[index].inputs.insert(pin.clone(), input);
        }
    } else if let Some(s) = v.get("inputs").and_then(Value::as_str) {
        nodes[index]
            .inputs
            .insert("n".into(), Input::Literal(Valuer::String(s.into())));
    }

    if let Some(to) = v.get("to") {
        if let Some(next) = parse_legacy(to, nodes) {
            let pin = if kind == "if" { "true" } else { "flowout" };
            nodes[index].next.insert(pin.into(), next);
        }
    }
    Some(index)
}

pub fn get_prop(i: &Instance, name: &str) -> Option<f64> {
    Some(match name {
        "x" => i.x,
        "y" => i.y,
        "w" => i.w,
        "h" => i.h,
        "r" => i.r,
        "scale" | "scale_x" => i.w / i.base_w,
        "scale_y" => i.h / i.base_h,
        "vx" => i.vx,
        "vy" => i.vy,
        "va" => i.va,
        _ => return None,
    })
}

fn set_prop(i: &mut Instance, name: &str, v: f64) {
    let (cx, cy) = (i.x + i.w * 0.5, i.y + i.h * 0.5);
    let mut recentre = false;
    match name {
        "x" => i.x = v,
        "y" => i.y = v,
        "w" => i.w = v,
        "h" => i.h = v,
        "r" => i.r = v,
        "scale" => {
            i.w = i.base_w * v;
            i.h = i.base_h * v;
            recentre = true;
        }
        "scale_x" => {
            i.w = i.base_w * v;
            recentre = true;
        }
        "scale_y" => {
            i.h = i.base_h * v;
            recentre = true;
        }
        "vx" => i.vx = v,
        "vy" => i.vy = v,
        "va" => i.va = v,
        _ => log_to_js(&format!("unknown property '{}'", name)),
    }
    if recentre {
        i.x = cx - i.w * 0.5;
        i.y = cy - i.h * 0.5;
    }
}
pub fn run_event(instance: &mut Instance, event: &str) {
    if !instance.nodes.iter().any(|n| n.kind == event) {
        return;
    }
    let nodes = std::mem::take(&mut instance.nodes);
    for (start, node) in nodes.iter().enumerate() {
        if node.kind != event {
            continue;
        }
        let mut current = node.next.get("flowout").copied();
        let mut steps = 0;
        while let Some(index) = current {
            if index == start || steps >= MAX_FLOW_STEPS {
                log_to_js("flow loop stopped");
                break;
            }
            let out = execute(&nodes, index, instance);
            current = nodes[index].next.get(out).copied();
            steps += 1;
        }
    }
    instance.nodes = nodes;
}
fn execute(nodes: &[Noder], index: usize, instance: &mut Instance) -> &'static str {
    let node = &nodes[index];
    let budget = Cell::new(MAX_EVALS);
    let arg = |pin: &str, inst: &Instance| input(nodes, node, pin, inst, &budget);

    match node.kind.as_str() {
        "if" => {
            return if arg("condition", instance).truthy() { "true" } else { "false" };
        }
        "move" => instance.x += arg("by", instance).num(),
        "changeProp" => {
            let name = arg("n", instance).text();
            let value = arg("val", instance);
            if get_prop(instance, &name).is_some() {
                set_prop(instance, &name, value.num());
            } else if let Some(var) = instance.vars.get_mut(&name) {
                var.valuer = var.vartype.coerce(value);
            }
        }
        "createVar" => {
            let name = arg("name", instance).text();
            let vartype = VarType::from_name(&arg("type", instance).text());
            let value = arg("value", instance);
            let empty = matches!(value, Valuer::Int(0))
                && matches!(vartype, VarType::String | VarType::List);
            let valuer = match (empty, vartype) {
                (true, VarType::String) => Valuer::String(String::new()),
                (true, _) => Valuer::List(Vec::new()),
                _ => vartype.coerce(value),
            };
            if !name.is_empty() {
                instance.vars.insert(name.clone(), Var { name, vartype, valuer });
            }
        }
        "setVar" => {
            let name = arg("var", instance).text();
            let value = arg("value", instance);
            match instance.vars.get_mut(&name) {
                Some(var) => var.valuer = var.vartype.coerce(value),
                None => log_to_js(&format!("no variable '{}'", name)),
            }
        }
        "listAdd" | "listInsert" | "listSet" | "listRemove" | "listClear" => {
            let name = arg("var", instance).text();
            let value = arg("value", instance);
            let at = arg("index", instance).num().floor();
            match instance.vars.get_mut(&name) {
                Some(Var { valuer: Valuer::List(list), .. }) => {
                    let valid = at >= 0.0 && (at as usize) < list.len();
                    match node.kind.as_str() {
                        "listAdd" => list.push(value),
                        "listInsert" => {
                            let i = (at.max(0.0) as usize).min(list.len());
                            list.insert(i, value);
                        }
                        "listSet" if valid => list[at as usize] = value,
                        "listRemove" if valid => {
                            list.remove(at as usize);
                        }
                        "listClear" => list.clear(),
                        _ => log_to_js(&format!("list index {} out of range", at)),
                    }
                }
                _ => log_to_js(&format!("'{}' is not a list variable", name)),
            }
        }
        other => log_to_js(&format!("node '{}' is not a flow node", other)),
    }
    "flowout"
}

fn input(
    nodes: &[Noder],
    node: &Noder,
    pin: &str,
    instance: &Instance,
    budget: &Cell<u32>,
) -> Valuer {
    match node.inputs.get(pin) {
        Some(Input::Literal(v)) => v.clone(),
        Some(Input::Link(src)) => eval(nodes, *src, instance, budget),
        None => Valuer::Int(0),
    }
}
fn eval(nodes: &[Noder], index: usize, instance: &Instance, budget: &Cell<u32>) -> Valuer {
    let Some(left) = budget.get().checked_sub(1) else {
        return Valuer::Int(0);
    };
    budget.set(left);

    let node = &nodes[index];
    let arg = |pin: &str| input(nodes, node, pin, instance, budget);
    let num = |pin: &str| arg(pin).num();
    let text = |pin: &str| arg(pin).text();
    let flag = |pin: &str| arg(pin).truthy();
    let float = |f: f64| Valuer::Float(if f.is_finite() { f } else { 0.0 });

    match node.kind.as_str() {
        "literal" => arg("value"),
        "getProp" => float(get_prop(instance, &text("n")).unwrap_or_else(|| {
            instance.vars.get(&text("n")).map_or(0.0, |v| v.valuer.num())
        })),
        "getVar" => instance
            .vars
            .get(&text("var"))
            .map_or(Valuer::Int(0), |v| v.valuer.clone()),
        "deltaTime" => float(macroquad::time::get_frame_time() as f64),

        "add" => float(num("a") + num("b")),
        "subtract" => float(num("a") - num("b")),
        "mult" => float(num("a") * num("b")),
        "div" => float(num("a") / num("b")),
        "mod" => float(num("a").rem_euclid(num("b"))),
        "power" => float(num("a").powf(num("b"))),
        "min" => float(num("a").min(num("b"))),
        "max" => float(num("a").max(num("b"))),
        "abs" => float(num("a").abs()),
        "negate" => float(-num("a")),
        "sqrt" => float(num("a").sqrt()),
        "floor" => float(num("a").floor()),
        "ceil" => float(num("a").ceil()),
        "round" => float(num("a").round()),
        "sin" => float(num("degrees").to_radians().sin()),
        "cos" => float(num("degrees").to_radians().cos()),
        "clamp" => float(num("a").max(num("min")).min(num("max"))),
        "random" => {
            let (lo, hi) = (num("min") as f32, num("max") as f32);
            float(macroquad::rand::gen_range(lo.min(hi), lo.max(hi)) as f64)
        }

        "equal" => Valuer::Bool(arg("a").same(&arg("b"))),
        "notEqual" => Valuer::Bool(!arg("a").same(&arg("b"))),
        "greater" => Valuer::Bool(num("a") > num("b")),
        "less" => Valuer::Bool(num("a") < num("b")),
        "greaterEqual" => Valuer::Bool(num("a") >= num("b")),
        "lessEqual" => Valuer::Bool(num("a") <= num("b")),
        "and" => Valuer::Bool(flag("a") && flag("b")),
        "or" => Valuer::Bool(flag("a") || flag("b")),
        "xor" => Valuer::Bool(flag("a") != flag("b")),
        "not" => Valuer::Bool(!flag("a")),

        "join" => Valuer::String(text("a") + &text("b")),
        "textLength" => Valuer::Int(text("text").chars().count() as i64),
        "substring" => Valuer::String(
            text("text")
                .chars()
                .skip(num("start").max(0.0) as usize)
                .take(num("count").max(0.0) as usize)
                .collect(),
        ),
        "textContains" => Valuer::Bool(text("text").contains(&text("find"))),
        "replace" => {
            let (source, find) = (text("text"), text("find"));
            if find.is_empty() {
                Valuer::String(source)
            } else {
                Valuer::String(source.replace(&find, &text("with")))
            }
        }
        "split" => {
            let (source, sep) = (text("text"), text("by"));
            let parts: Vec<String> = if sep.is_empty() {
                source.chars().map(String::from).collect()
            } else {
                source.split(&sep).map(String::from).collect()
            };
            Valuer::List(parts.into_iter().map(Valuer::String).collect())
        }
        "uppercase" => Valuer::String(text("text").to_uppercase()),
        "lowercase" => Valuer::String(text("text").to_lowercase()),
        "toText" => Valuer::String(text("value")),
        "toNumber" => float(num("value")),

        "makeList" => Valuer::List(arg("items").list()),
        "listGet" => {
            let list = arg("list").list();
            let at = num("index").floor();
            if at >= 0.0 {
                list.get(at as usize).cloned().unwrap_or(Valuer::Int(0))
            } else {
                Valuer::Int(0)
            }
        }
        "listLength" => Valuer::Int(arg("list").list().len() as i64),
        "listContains" => {
            let value = arg("value");
            Valuer::Bool(arg("list").list().iter().any(|v| v.same(&value)))
        }
        "listIndexOf" => {
            let value = arg("value");
            let found = arg("list").list().iter().position(|v| v.same(&value));
            Valuer::Int(found.map_or(-1, |i| i as i64))
        }
        "listJoin" => {
            let parts: Vec<String> = arg("list").list().iter().map(Valuer::text).collect();
            Valuer::String(parts.join(&text("with")))
        }

        other => {
            log_to_js(&format!("node '{}' has no value", other));
            Valuer::Int(0)
        }
    }
}