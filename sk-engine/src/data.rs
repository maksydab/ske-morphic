use serde_json::Value;

pub struct GameData {
    pub data: Value,
}

impl GameData {
    #[allow(dead_code)]
    pub fn new() -> Self {
        Self {
            data: serde_json::json!({})
        }
    }
}

#[derive(Clone, Debug)]
pub enum Valuer {
    Int(i64),
    Float(f64),
    String(String),
    Bool(bool),
    List(Vec<Valuer>),
}

impl Valuer {
    pub fn from_json(v: &Value) -> Valuer {
        match v {
            Value::Bool(b) => Valuer::Bool(*b),
            Value::Number(n) => match n.as_i64() {
                Some(i) => Valuer::Int(i),
                None => Valuer::Float(n.as_f64().unwrap_or(0.0)),
            },
            Value::String(s) => Valuer::String(s.clone()),
            Value::Array(a) => Valuer::List(a.iter().map(Valuer::from_json).collect()),
            Value::Null => Valuer::Int(0),
            other => Valuer::String(other.to_string()),
        }
    }

    pub fn num(&self) -> f64 {
        let n = match self {
            Valuer::Int(i) => *i as f64,
            Valuer::Float(f) => *f,
            Valuer::Bool(b) => if *b { 1.0 } else { 0.0 },
            Valuer::String(s) => s.trim().parse().unwrap_or(0.0),
            Valuer::List(_) => 0.0,
        };
        if n.is_finite() { n } else { 0.0 }
    }

    pub fn text(&self) -> String {
        match self {
            Valuer::Int(i) => i.to_string(),
            Valuer::Float(f) => f.to_string(),
            Valuer::Bool(b) => b.to_string(),
            Valuer::String(s) => s.clone(),
            Valuer::List(l) => {
                let parts: Vec<String> = l.iter().map(Valuer::text).collect();
                format!("[{}]", parts.join(", "))
            }
        }
    }

    pub fn truthy(&self) -> bool {
        match self {
            Valuer::Bool(b) => *b,
            Valuer::Int(i) => *i != 0,
            Valuer::Float(f) => *f != 0.0,
            Valuer::String(s) => !s.is_empty() && !s.eq_ignore_ascii_case("false") && s != "0",
            Valuer::List(l) => !l.is_empty(),
        }
    }

    pub fn list(&self) -> Vec<Valuer> {
        match self {
            Valuer::List(l) => l.clone(),
            other => vec![other.clone()],
        }
    }

    pub fn same(&self, other: &Valuer) -> bool {
        match (self, other) {
            (Valuer::String(a), Valuer::String(b)) => a == b,
            (Valuer::List(a), Valuer::List(b)) => {
                a.len() == b.len() && a.iter().zip(b).all(|(x, y)| x.same(y))
            }
            (Valuer::List(_), _) | (_, Valuer::List(_)) => false,
            (Valuer::String(a), b) => *a == b.text(),
            (a, Valuer::String(b)) => a.text() == *b,
            (a, b) => (a.num() - b.num()).abs() < 1e-9,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum VarType {
    Number,
    String,
    Bool,
    List,
}

impl VarType {
    pub fn from_name(s: &str) -> VarType {
        match s {
            "string" => VarType::String,
            "bool" => VarType::Bool,
            "list" => VarType::List,
            _ => VarType::Number,
        }
    }

    pub fn of(v: &Valuer) -> VarType {
        match v {
            Valuer::String(_) => VarType::String,
            Valuer::Bool(_) => VarType::Bool,
            Valuer::List(_) => VarType::List,
            _ => VarType::Number,
        }
    }
    pub fn coerce(self, v: Valuer) -> Valuer {
        match self {
            VarType::Number => Valuer::Float(v.num()),
            VarType::String => Valuer::String(v.text()),
            VarType::Bool => Valuer::Bool(v.truthy()),
            VarType::List => Valuer::List(v.list()),
        }
    }
}

#[derive(Clone, Debug)]
pub struct Var {
    pub name: String,
    pub vartype: VarType,
    pub valuer: Valuer,
}