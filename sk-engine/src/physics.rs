use serde_json::Value;
use rapier2d::prelude::*;
use std::collections::HashMap;

use crate::components::DragState;
use crate::engine::Instance;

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
    pub mass: f32,
    pub friction: f32,
    pub col_layers: Vec<i32>,
    pub mask_layers: Vec<i32>,
}
#[derive(Clone, Copy, Debug)]
pub struct Gravity {
    pub x: f32,
    pub y: f32,
}

impl Default for Gravity {
    fn default() -> Self {
        Self { x: 0.0, y: 25.0 }
    }
}
#[derive(Clone, Debug, Default)]
pub struct Solid;
pub struct PhysicsEngine {
    pub world: PhysicsWorld,
    body_handles: HashMap<usize, RigidBodyHandle>,
    last_sizes: HashMap<usize, (f32, f32)>,
    drag: DragState,
    mouse_body: RigidBodyHandle,
    drag_joint: Option<ImpulseJointHandle>,
    accumulator: f32,
    fixed_dt: f32,
    time_scale: f32,
    max_steps_per_frame: usize,
}

impl Default for PhysicsEngine {
    fn default() -> Self {
        Self::new()
    }
}

const MAX_LINEAR_SPEED: f32 = 200.0;
impl PhysicsEngine {
    pub fn new() -> Self {
        let fixed_dt = 1.0 / 60.0;
        let mut world = PhysicsWorld::new();

        world.gravity = Vector::new(0.0, 0.0);
        world.integration_parameters.dt = fixed_dt;

        let mouse_body = world.insert_body(
            RigidBodyBuilder::kinematic_position_based()
                .translation(Vector::new(0.0, 0.0))
        );

        Self {
            world,
            body_handles: HashMap::new(),
            last_sizes: HashMap::new(),
            drag: DragState::new(),
            mouse_body,
            drag_joint: None,
            accumulator: 0.0,
            fixed_dt,
            time_scale: 1.0,
            max_steps_per_frame: 8,
        }
    }
    pub fn rebuild(&mut self, scene: &[Instance]) {
        self.world = PhysicsWorld::new();
        self.world.gravity = Vector::new(0.0, 0.0);
        self.world.integration_parameters.dt = self.fixed_dt;

        self.mouse_body = self.world.insert_body(
            RigidBodyBuilder::kinematic_position_based()
                .translation(Vector::new(0.0, 0.0))
        );

        self.drag_joint = None;
        self.body_handles.clear();
        self.last_sizes.clear();
        self.accumulator = 0.0;
        self.drag = DragState::new();

        for (index, instance) in scene.iter().enumerate() {
            let physics = instance.entity.components.get("physics").and_then(|component| {
                if let crate::engine::Props::Physics(value) = &component.p {
                    Some(value)
                } else {
                    None
                }
            });

            let collider = instance.entity.components.get("collider").and_then(|component| {
                if let crate::engine::Props::Colliderprop(value) = &component.p {
                    Some(value)
                } else {
                    None
                }
            });

            let is_solid = instance.entity.components.contains_key("solid");
            if physics.is_none() && collider.is_none() {
                continue;
            }

            let width = instance.w as f32;
            let height = instance.h as f32;
            let center_x = instance.x as f32 + width * 0.5;
            let center_y = instance.y as f32 + height * 0.5;
            let angle = (instance.r as f32).to_radians();

            let body_builder = if let Some(physics) = physics {
                let mut vel = Vector::new(physics.velocity.x, physics.velocity.y);
                let speed = vel.length();
                if speed > MAX_LINEAR_SPEED {
                    vel *= MAX_LINEAR_SPEED / speed;
                }
                RigidBodyBuilder::dynamic()
                    .translation(Vector::new(center_x, center_y))
                    .rotation(angle)
                    .linvel(vel)
                    .additional_mass(physics.mass.max(0.001))
                    .ccd_enabled(true)
            } else {
                RigidBodyBuilder::kinematic_position_based()
                    .translation(Vector::new(center_x, center_y))
                    .rotation(angle)
            };

            let body_handle = self.world.insert_body(body_builder);
            self.body_handles.insert(index, body_handle);
            self.last_sizes.insert(index, (width, height));

            let friction = physics.map_or(1.0, |p| p.friction);

            if let Some(collider) = collider {
                for shape in &collider.shapes {
                    for builder in shape_to_builders(shape, width, height) {
                        let builder = builder
                            .sensor(!is_solid)
                            .density(0.0)
                            .friction(friction)
                            .friction_combine_rule(CoefficientCombineRule::Multiply);
                        self.world.insert_collider(builder, Some(body_handle));
                    }
                }
            }
        }
    }

    pub fn begin_drag(
        &mut self,
        scene: &[Instance],
        world_point: Point,
    ) -> bool {
        self.end_drag();

        if !self.drag.begin(
            scene,
            world_point,
            &self.world.bodies,
            &self.body_handles,
        ) {
            return false;
        }

        let Some(index) = self.drag.target() else {
            return false;
        };
        let Some(&body_handle) = self.body_handles.get(&index) else {
            self.drag.end();
            return false;
        };
        let mouse_position =
            Vector::new(world_point.x, world_point.y);

        if let Some(mouse) = self.world.bodies.get_mut(self.mouse_body) {
            mouse.set_translation(mouse_position, true);
            mouse.set_next_kinematic_translation(mouse_position);
        }
        let joint = RevoluteJointBuilder::new()
            .local_anchor1(self.drag.anchor_local())
            .local_anchor2(Vector::new(0.0, 0.0))
            .softness(SpringCoefficients::new(8.0, 1.0))
            .build();

        self.drag_joint = Some(
            self.world.insert_impulse_joint(
                body_handle,
                self.mouse_body,
                joint,
            )
        );

        true
    }

    pub fn update_drag_point(&mut self, world_point: Point) {
        self.drag.update_point(world_point);

        if self.drag.target().is_none() {
            return;
        }

        let target = Vector::new(world_point.x, world_point.y);

        if let Some(mouse) = self.world.bodies.get_mut(self.mouse_body) {
            mouse.set_next_kinematic_translation(target);
        }
    }

    pub fn end_drag(&mut self) {
        if let Some(joint) = self.drag_joint.take() {
            self.world.remove_impulse_joint(joint);
        }

        self.drag.end();
    }
    pub fn drag_target(&self) -> Option<usize> {
        self.drag.target()
    }

    pub fn drag_anchor_world(&self) -> Option<(f32, f32)> {
        self.drag.anchor_world(&self.world.bodies, &self.body_handles)
    }

    pub fn drag_mouse_world(&self) -> Option<(f32, f32)> {
        self.drag.mouse_world()
    }

    fn apply_velocity_changes(&mut self, scene: &[Instance]) {
        let dt = self.fixed_dt;

        let handles: Vec<(usize, RigidBodyHandle)> = self
            .body_handles
            .iter()
            .map(|(&i, &h)| (i, h))
            .collect();

        for (index, handle) in handles {
            let Some(body) = self.world.bodies.get_mut(handle) else {
                continue;
            };

            if !body.is_dynamic() {
                continue;
            }

            let mut vel = body.linvel();
            let mut changed = false;

            if let Some(instance) = scene.get(index) {
                if let Some(gravity_comp) =
                    instance.entity.components.get("gravity")
                {
                    if let crate::engine::Props::Gravity(g) = &gravity_comp.p {
                        vel.x += g.x * dt;
                        vel.y += g.y * dt;
                        changed = true;
                    }
                }
            }

            if !changed {
                continue;
            }

            let speed = vel.length();

            if speed.is_finite() && speed > MAX_LINEAR_SPEED {
                vel *= MAX_LINEAR_SPEED / speed;
            }

            body.set_linvel(vel, true);
        }
    }

    fn sync_bodies_from_scene(&mut self, scene: &[Instance]) {
        let mut size_changed = false;
        for (index, instance) in scene.iter().enumerate() {
            let Some(&last_size) = self.last_sizes.get(&index) else {
                continue;
            };
            let current = (instance.w as f32, instance.h as f32);
            if (last_size.0 - current.0).abs() > 0.01 || (last_size.1 - current.1).abs() > 0.01 {
                size_changed = true;
                break;
            }
        }

        if size_changed {
            let mut saved_velocities: HashMap<usize, (Vector, f32)> = HashMap::new();
            for (&index, &handle) in &self.body_handles {
                if let Some(body) = self.world.bodies.get(handle) {
                    if body.is_dynamic() {
                        saved_velocities.insert(index, (body.linvel(), body.angvel()));
                    }
                }
            }

            self.rebuild(scene);

            let handles: Vec<(usize, RigidBodyHandle)> = self
                .body_handles
                .iter()
                .map(|(&i, &h)| (i, h))
                .collect();
            for (index, handle) in handles {
                if let Some(&(vel, angvel)) = saved_velocities.get(&index) {
                    if let Some(body) = self.world.bodies.get_mut(handle) {
                        body.set_linvel(vel, true);
                        body.set_angvel(angvel, true);
                    }
                }
            }
            return;
        }

        let handles: Vec<(usize, RigidBodyHandle)> = self
            .body_handles
            .iter()
            .map(|(&i, &h)| (i, h))
            .collect();

        for (index, handle) in handles {
            let Some(instance) = scene.get(index) else {
                continue;
            };
            let width = instance.w as f32;
            let height = instance.h as f32;
            let center_x = instance.x as f32 + width * 0.5;
            let center_y = instance.y as f32 + height * 0.5;
            let angle = (instance.r as f32).to_radians();

            let Some(body) = self.world.bodies.get_mut(handle) else {
                continue;
            };
            let pos = body.translation();
            let rot = body.rotation().angle();

            let pos_changed =
                (pos.x - center_x).abs() > 0.001 || (pos.y - center_y).abs() > 0.001;
            let turn = (rot - angle).rem_euclid(std::f32::consts::TAU);
            let rot_changed = turn.min(std::f32::consts::TAU - turn) > 0.001;

            if !pos_changed && !rot_changed {
                continue;
            }

            if body.is_dynamic() {
                if pos_changed {
                    body.set_translation(Vector::new(center_x, center_y), true);
                }
                if rot_changed {
                    body.set_rotation(Rotation::new(angle), true);
                }
                body.set_linvel(Vector::new(0.0, 0.0), true);
                body.set_angvel(0.0, true);
            } else {
                if pos_changed {
                    body.set_translation(Vector::new(center_x, center_y), true);
                    body.set_next_kinematic_translation(Vector::new(center_x, center_y));
                }
                if rot_changed {
                    body.set_rotation(Rotation::new(angle), true);
                    body.set_next_kinematic_rotation(Rotation::new(angle));
                }
            }
        }
    }
    fn sync_velocities_from_scene(&mut self, scene: &[Instance]) {
        for (&index, &handle) in &self.body_handles {
            let (Some(instance), Some(body)) =
                (scene.get(index), self.world.bodies.get_mut(handle))
            else {
                continue;
            };
            if !body.is_dynamic() {
                continue;
            }
            let mut vel = Vector::new(instance.vx as f32, instance.vy as f32);
            let speed = vel.length();
            if speed > MAX_LINEAR_SPEED {
                vel *= MAX_LINEAR_SPEED / speed;
            }
            let spin = (instance.va as f32).to_radians();
            let old = body.linvel();
            if (old.x - vel.x).abs() > 1e-4 || (old.y - vel.y).abs() > 1e-4 {
                body.set_linvel(vel, true);
            }
            if (body.angvel() - spin).abs() > 1e-4 {
                body.set_angvel(spin, true);
            }
        }
    }

    pub fn update(&mut self, scene: &mut [Instance], frame_dt: f32) {
        if !frame_dt.is_finite() || frame_dt <= 0.0 {
            return;
        }

        self.sync_bodies_from_scene(scene);
        self.sync_velocities_from_scene(scene);

        const MAX_FRAME_DT: f32 = 0.1;
        self.accumulator += frame_dt.min(MAX_FRAME_DT) * self.time_scale;

        let mut steps = 0;
        while self.accumulator >= self.fixed_dt
            && steps < self.max_steps_per_frame
        {
            self.apply_velocity_changes(scene);
            self.world.step();
            self.accumulator -= self.fixed_dt;
            steps += 1;
        }
        if steps == self.max_steps_per_frame && self.accumulator >= self.fixed_dt {
            self.accumulator %= self.fixed_dt;
        }

        for (&index, &handle) in &self.body_handles {
            let Some(instance) = scene.get_mut(index) else {
                continue;
            };
            let Some(body) = self.world.bodies.get(handle) else {
                continue;
            };
            let is_drag_target = self.drag.target() == Some(index);
            if !body.is_dynamic() && !is_drag_target {
                continue;
            }

            let position = body.translation();
            instance.x = (position.x - instance.w as f32 * 0.5) as f64;
            instance.y = (position.y - instance.h as f32 * 0.5) as f64;
            instance.r = body.rotation().angle().to_degrees() as f64;
            instance.vx = body.linvel().x as f64;
            instance.vy = body.linvel().y as f64;
            instance.va = body.angvel().to_degrees() as f64;
        }
    }
    pub fn set_time_scale(&mut self, scale: f32) {
        if scale.is_finite() {
            self.time_scale = scale.clamp(0.0, 4.0);
        }
    }

    pub fn time_scale(&self) -> f32 {
        self.time_scale
    }
    pub fn step(&mut self, dt: f32) {
        if !dt.is_finite() || dt <= 0.0 {
            return;
        }
        self.accumulator += dt.min(0.1) * self.time_scale;
        let mut steps = 0;
        while self.accumulator >= self.fixed_dt && steps < self.max_steps_per_frame {
            self.world.step();
            self.accumulator -= self.fixed_dt;
            steps += 1;
        }
        if steps == self.max_steps_per_frame && self.accumulator >= self.fixed_dt {
            self.accumulator %= self.fixed_dt;
        }
    }
}

fn shape_to_builders(shape: &CollisionShape, width: f32, height: f32) -> Vec<ColliderBuilder> {
    if width.abs() <= f32::EPSILON || height.abs() <= f32::EPSILON {
        return Vec::new();
    }

    match shape {
        CollisionShape::Circle(circle) => {
            let radius = circle.radius * width.abs().min(height.abs());
            if !radius.is_finite() || radius <= 0.0 {
                return Vec::new();
            }
            let offset = Vector::new(
                (circle.center.x - 0.5) * width,
                (circle.center.y - 0.5) * height,
            );
            vec![ColliderBuilder::ball(radius).translation(offset)]
        }
        CollisionShape::Polygon(polygon) => {
            if polygon.points.len() < 3 {
                return Vec::new();
            }

            let vertices: Vec<Vector> = polygon
                .points
                .iter()
                .map(|point| {
                    Vector::new(
                        (point.x - 0.5) * width,
                        (point.y - 0.5) * height,
                    )
                })
                .collect();

            if vertices.iter().any(|point| !point.x.is_finite() || !point.y.is_finite()) {
                return Vec::new();
            }

            let mut cleaned: Vec<Vector> = Vec::with_capacity(vertices.len());
            for v in &vertices {
                let is_dup = cleaned.last().map_or(false, |last: &Vector| {
                    (last.x - v.x).abs() <= 1e-5 && (last.y - v.y).abs() <= 1e-5
                });
                if !is_dup {
                    cleaned.push(*v);
                }
            }
            while cleaned.len() >= 2 {
                let first = cleaned[0];
                let last = *cleaned.last().unwrap();
                if (first.x - last.x).abs() <= 1e-5 && (first.y - last.y).abs() <= 1e-5 {
                    cleaned.pop();
                } else {
                    break;
                }
            }
            if cleaned.len() < 3 {
                return Vec::new();
            }

            if signed_area(&cleaned) < 0.0 {
                cleaned.reverse();
            }

            if let Some(mesh) = TriMesh::from_polygon(cleaned.clone()) {
                if let Some(compound) = Compound::decompose_trimesh(&mesh) {
                    let parts = compound.shapes().to_vec();
                    if !parts.is_empty() {
                        return vec![ColliderBuilder::compound(parts)];
                    }
                }
            }

            if let Some(hull) = ColliderBuilder::convex_hull(&cleaned) {
                return vec![hull];
            }

            Vec::new()
        }
    }
}

fn signed_area(points: &[Vector]) -> f32 {
    let mut area = 0.0;
    for index in 0..points.len() {
        let a = points[index];
        let b = points[(index + 1) % points.len()];
        area += a.x * b.y - b.x * a.y;
    }
    area * 0.5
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
                    if radius.is_finite() && radius > 0.0 {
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
    let x = value.get("x")?.as_f64()? as f32;
    let y = value.get("y")?.as_f64()? as f32;
    if !x.is_finite() || !y.is_finite() {
        return None;
    }
    Some(Point { x, y })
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

    if local_point.x < 0.0 || local_point.x > 1.0 || local_point.y < 0.0 || local_point.y > 1.0 {
        return false;
    }

    collider.shapes.iter().any(|shape| match shape {
        CollisionShape::Polygon(polygon) => point_in_polygon(local_point, polygon),
        CollisionShape::Circle(circle) => {
            let dx = local_point.x - circle.center.x;
            let dy = local_point.y - circle.center.y;
            dx * dx + dy * dy <= circle.radius * circle.radius
        }
    })
}