
use crate::engine::Instance;
use crate::physics::Point;
use rapier2d::prelude::*;
use std::collections::HashMap;

#[derive(Clone, Debug, Default)]
pub struct Draggable;

pub struct DragState {
    target: Option<usize>,
    drag_point: Vector,
    anchor_local: Vector,
}
// Soup
impl DragState {
    pub fn new() -> Self {
        Self {
            target: None,
            drag_point: Vector::new(0.0, 0.0),
            anchor_local: Vector::new(0.0, 0.0),
        }
    }

    pub fn target(&self) -> Option<usize> {
        self.target
    }

    pub fn anchor_local(&self) -> Vector {
        self.anchor_local
    }

    pub fn begin(
        &mut self,
        scene: &[Instance],
        world_point: Point,
        bodies: &RigidBodySet,
        handles: &HashMap<usize, RigidBodyHandle>,
    ) -> bool {
        for (index, instance) in scene.iter().enumerate() {
            if !instance.entity.components.contains_key("draggable") {
                continue;
            }

            let Some(component) =
                instance.entity.components.get("collider")
            else {
                continue;
            };

            let crate::engine::Props::Colliderprop(collider) =
                &component.p
            else {
                continue;
            };

            let hit = crate::physics::instance_contains_point(
                collider,
                instance.x as f32,
                instance.y as f32,
                instance.w as f32,
                instance.h as f32,
                instance.r as f32,
                world_point,
            );

            if !hit {
                continue;
            }

            let Some(&handle) = handles.get(&index) else {
                continue;
            };

            let Some(body) = bodies.get(handle) else {
                continue;
            };
            if !body.is_dynamic() {
                continue;
            }

            let pos = body.translation();
            let angle = body.rotation().angle();
            let dx = world_point.x - pos.x;
            let dy = world_point.y - pos.y;

            let cos_a = (-angle).cos();
            let sin_a = (-angle).sin();

            self.anchor_local = Vector::new(
                dx * cos_a - dy * sin_a,
                dx * sin_a + dy * cos_a,
            );

            self.target = Some(index);
            self.drag_point =
                Vector::new(world_point.x, world_point.y);

            return true;
        }

        false
    }

    pub fn update_point(&mut self, world_point: Point) {
        if self.target.is_some() {
            self.drag_point =
                Vector::new(world_point.x, world_point.y);
        }
    }

    pub fn end(&mut self) {
        self.target = None;
    }

    pub fn mouse_world(&self) -> Option<(f32, f32)> {
        self.target
            .map(|_| (self.drag_point.x, self.drag_point.y))
    }

    pub fn anchor_world(
        &self,
        bodies: &RigidBodySet,
        handles: &HashMap<usize, RigidBodyHandle>,
    ) -> Option<(f32, f32)> {
        let index = self.target?;
        let &handle = handles.get(&index)?;
        let body = bodies.get(handle)?;

        let pos = body.translation();
        let angle = body.rotation().angle();

        let cos_a = angle.cos();
        let sin_a = angle.sin();

        let wx = pos.x
            + self.anchor_local.x * cos_a
            - self.anchor_local.y * sin_a;

        let wy = pos.y
            + self.anchor_local.x * sin_a
            + self.anchor_local.y * cos_a;

        Some((wx, wy))
    }
}