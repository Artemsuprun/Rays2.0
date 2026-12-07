# Dot-Game

A browser-based multiplayer first-person game built using JavaScript, HTML Canvas, Node.js, and Socket.IO.

The project demonstrates how a 2D world can be transformed into a 3D-like environment using raycasting, while allowing multiple players to explore the same world in real time.

## Overview

This project is an exploration of the techniques behind early 3D video games, particularly raycasting.

Rather than using a traditional 3D rendering engine, the game uses mathematical raycasting to calculate wall intersections and render a first-person perspective onto an HTML Canvas.

A Node.js server powered by Socket.IO manages multiplayer connections and synchronizes player positions between connected clients.

![Image of Dot-Game gameplay.](img/r1.PNG)

## Features

- First-person 3D-style rendering using raycasting.
- Custom-built raycasting engine.
- Configurable field of view and ray count.
- Distance based shading.
- Wall collision detection.
- Sprite rendering with wall occlusion.
- Responsive canvas rendering.

## Multiplayer

- Real-time multiplayer communication using Socket.IO.
- Multiple players can explore the same environment.
- Server-managed player connections and disconnections.
- Player position synchronization.
- Remote player rendering in the 3D environment.
- Configurable max player capacity.

## Getting Started

### Prerequisites

make sure you have the following installed:

- Node.js
- npm (included with Node.js)

### Installation

1. Clone the repo:

```bash
git clone https://github.com/Artemsuprun/Rays2.0.git
```

2. Navigate into the project directory:

```bash
cd /path/to/Rays2.0/
```

3. Install the dependencies:

```bash
npm install express socket.io
```

## Running the Server

Start the Node.js server:

```bash
node server/index.js
```

By default, the server listens on port 80.

you can change server settings in the server/index.js file.

## Playing the Game

1. Open your browser.
2. In your search bar enter: http://localhost
3. Enter a username when prompted.
4. Now you're playing!

## Controls

- W / Up arrow: Move forward
- S / Down arrow: Move backward
- A / Left arrow: Rotate left
- D / Right arrow: Rotate right

## Future Improvements

I plan to improve this but it might be part of a different repo.
some things I could improve are:

- Multiple maps.
- Improved multiplayer synchronization.
- Player animations and visual effects.
- Game menus and HUD effects.
- Improve collision and physics.
- Server-authoriative movement.

## License

This project is licensed under the **MIT** license. 
