use serde_json::Value;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Point {
    pub x: f32,
    pub y: f32,
}

#[derive(Clone, Debug)]
pub struct Polygon {
    pub points: Vec<Point>,
}

#[derive(Clone, Copy, Debug)]
pub struct Circle {
    pub center: Point,
    pub radius: f32,
}

#[derive(Clone, Debug)]
pub enum CollisionShape {
    Polygon(Polygon),
    Circle(Circle),
}

#[derive(Clone, Debug, Default)]
pub struct Collider {
    pub shapes: Vec<CollisionShape>,
}
#[derive(Clone, Debug, Default)]
pub struct Physics {
    pub velocity: Point,
    pub mass:f32,
    pub col_layers: Vec<i32>,
    pub mask_layers: Vec<i32>,
    pub solid: bool,
}

#[derive(Clone, Debug, Default)]
pub struct PhysicsEngine;

impl PhysicsEngine {
    pub fn new() -> Self {
        PhysicsEngine
    }

    pub fn step(&mut self, _dt: f32) {}
}

pub fn parse_collider(props: &Value) -> Option<Collider> {
    let mut shapes = Vec::new();

    if let Some(shape_list) = props.get("shapes").and_then(Value::as_array) {
        for shape_json in shape_list {
            let Some(shape_type) = shape_json.get("type").and_then(Value::as_str) else {
                continue;
            };

            match shape_type {
                "polygon" => {
                    if let Some(polygon) = parse_polygon_points(
                        shape_json.get("points").and_then(Value::as_array),
                    ) {
                        shapes.push(CollisionShape::Polygon(polygon));
                    }
                }
                "circle" => {
                    let Some(center) = parse_point(shape_json.get("center")) else {
                        continue;
                    };
                    let Some(radius) = shape_json.get("radius").and_then(Value::as_f64) else {
                        continue;
                    };
                    if radius > 0.0 {
                        shapes.push(CollisionShape::Circle(Circle {
                            center,
                            radius: radius as f32,
                        }));
                    }
                }
                _ => {}
            }
        }
    } else {
        let points = props
            .get("shape")
            .and_then(|shape| shape.get("points"))
            .or_else(|| props.get("points"))
            .and_then(Value::as_array);

        if let Some(polygon) = parse_polygon_points(points) {
            shapes.push(CollisionShape::Polygon(polygon));
        }
    }

    if shapes.is_empty() {
        None
    } else {
        Some(Collider { shapes })
    }
}

fn parse_polygon_points(points_json: Option<&Vec<Value>>) -> Option<Polygon> {
    let points_json = points_json?;
    let mut points = Vec::with_capacity(points_json.len());

    for point_json in points_json {
        points.push(parse_point(Some(point_json))?);
    }

    if points.len() < 3 {
        return None;
    }

    Some(Polygon { points })
}

fn parse_point(value: Option<&Value>) -> Option<Point> {
    let value = value?;
    Some(Point {
        x: value.get("x")?.as_f64()? as f32,
        y: value.get("y")?.as_f64()? as f32,
    })
}
pub fn point_in_polygon(point: Point, polygon: &Polygon) -> bool {
    if polygon.points.len() < 3 {
        return false;
    }

    let mut inside = false;
    let mut j = polygon.points.len() - 1;

    for i in 0..polygon.points.len() {
        let a = polygon.points[i];
        let b = polygon.points[j];

        if point_on_segment(point, a, b) {
            return true;
        }

        if (a.y > point.y) != (b.y > point.y) {
            let intersection_x =
                (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x;
            if point.x < intersection_x {
                inside = !inside;
            }
        }

        j = i;
    }

    inside
}

fn point_on_segment(p: Point, a: Point, b: Point) -> bool {
    const EPSILON: f32 = 0.0001;

    let cross = (p.y - a.y) * (b.x - a.x) - (p.x - a.x) * (b.y - a.y);
    if cross.abs() > EPSILON {
        return false;
    }

    let dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
    if dot < -EPSILON {
        return false;
    }

    let length_sq = (b.x - a.x).powi(2) + (b.y - a.y).powi(2);
    dot <= length_sq + EPSILON
}
pub fn point_in_circle(point: Point, center: Point, radius: f32) -> bool {
    let dx = point.x - center.x;
    let dy = point.y - center.y;
    dx * dx + dy * dy <= radius * radius
}

pub fn instance_contains_point(
    collider: &Collider,
    instance_x: f32,
    instance_y: f32,
    instance_w: f32,
    instance_h: f32,
    rotation_degrees: f32,
    world_point: Point,
) -> bool {
    if instance_w == 0.0 || instance_h == 0.0 {
        return false;
    }
    let center_x = instance_x + instance_w * 0.5;
    let center_y = instance_y + instance_h * 0.5;
    let dx = world_point.x - center_x;
    let dy = world_point.y - center_y;

    let radians = -rotation_degrees.to_radians();
    let cos_r = radians.cos();
    let sin_r = radians.sin();

    let local_world = Point {
        x: dx * cos_r - dy * sin_r + center_x,
        y: dx * sin_r + dy * cos_r + center_y,
    };
    let local_point = Point {
        x: (local_world.x - instance_x) / instance_w,
        y: (local_world.y - instance_y) / instance_h,
    };
    collider.shapes.iter().any(|shape| {
        match shape {
            CollisionShape::Polygon(polygon) => {
                point_in_polygon(local_point, polygon)
            }
            CollisionShape::Circle(circle) => {
                let dx = (local_point.x - circle.center.x) * instance_w;
                let dy = (local_point.y - circle.center.y) * instance_h;
                let radius = circle.radius
                    * instance_w.abs().min(instance_h.abs());

                dx * dx + dy * dy <= radius * radius
            }
        }
    })
}