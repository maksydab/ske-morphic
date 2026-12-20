
# Ske-morphic
This is repository of Ske-morphic, a visual scripting site kinda like scratch.
<img width="1164" height="895" alt="Screenshot From 2026-11-01 16-20-14" src="https://github.com/user-attachments/assets/3e9d912b-b25e-4883-b81f-2ec8d30577be" />

## Features
What it currently has:
- Engine itself:
    - Physics engine using rapier
    - Node interpretation
    - frame and layer based animation system
- Editor:
    - visual scripting
    - sprite editor
    - collision editor
    - Proper component editor
    - established design language
    - nice pixel art icons
    - a lot of new nodes
## what i want to get done
- a working sharing system for the games

## How to test
To test you simply go to https://skemorphic.anmator.art
To enter the editor please either go to right upper corner on main page where links are or go to To test you simply go to https://skemorphic.anmator.art/editor

## How to use editor
This is a short introduction on how to use editor. After booting the editor up you will get an left sidebar with list of entities press "add entity" it will add an entity, now drag it to the scene. Now that entities copy is in the scene we can press the pen icon near the entities entry on the sidebar to get to the node editor, in there you can add new nodes using the button on the right to add new nodes titled "+ Add Node" and to edit the graph you can drag the nodes around, and connect the different nodes to create new behaviors. 

Now that we have basics out of the way, we can delve deeper into how to make something with it:
Each node can be connected to other nodes under one condition, the connections match. You can get more advanced behaviours by using the node system, but if you are looking for something more performant or uniform you might want to take a look at the premade behaviours, they contain stuff like:
- physics - allows the body to have simulated physics using rapier
- Solid - allows the body to be well solid, otherwise it will jsut phase through others and others will pahse through it
- Draggable - allows the physical object to be dragged
- Gravity - easy to set up way to add gravity to your physical objects
- Collider - the collision shape that is used for simulations by the physics engine, and to detect touch

## Physics engine
I built the physics engine using highly performant rust backen, rapier. It is stiched together with the engine runtime allowing for the in engine position changes to affect the simulation. Also built based on rudimentary joint a drag. The physics engine has 3 dependant components, gravity, physics, drag and solid.

## Nodes
here i will list the most notable ones:
- Random
- changeProp
- CreateVar
- SetVar
- GetVar
- getProp
- onStart
- onClick
- negate
- onUpdate
- if