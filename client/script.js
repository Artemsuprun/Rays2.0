// client/script.js
// BY: Artem Suprun
// 12/06/2026 


// handles the multiplayer aspect of the game.
class Multiplayer {
  constructor(player, world, username = "Guest") {
    this.player = player;
    this.world = world;
    this.username = username;

    this.socket = io(); // Connect to the server

    this.remotePlayers = new Map(); // Store remote players as a Map for easier management

    this.updateInterval = 1 / 30; // 30 updates per second
    this.updateTimer = 0;

    this.setupEvents();
  }

  setupEvents() {
    // establish connection to the server
    this.socket.on('connect', () => {
      console.log(`[CONNECT] Connected to server with ID: ${this.socket.id}`);

      this.socket.emit('start', {
        username: this.username,
        x: this.player.x,
        y: this.player.y
      });
    });

    // Receive updates from the server about other players
    this.socket.on('updatePlayers', (players) => {
      // Update the positions of other players
      this.syncPlayers(players);
    });

    // Server is full
    this.socket.on('serverFull', (message) => {
      console.error(`[SERVER FULL] ${message}`);
    });

    // Connection error
    this.socket.on('connect_error', (error) => {
      console.error(`[CONNECT ERROR] ${error.message}`);
    });

    // Handle disconnection
    this.socket.on('disconnect', (reason) => {
      console.log(`[DISCONNECT] Disconnected from server: ${reason}`);

      this.remotePlayers.clear()
      this.world.sprites = []
    });
  }

  // Synchronize remote players with the server data
  syncPlayers(players) {
    const connectedIds = new Set();

    for (const playerData of players) {
      // ignore the local player
      if (playerData.id === this.socket.id)
        continue;

      connectedIds.add(playerData.id);

      let sprite = this.remotePlayers.get(playerData.id);
      // Create a sprite for newly connected players
      if (!sprite) {
        sprite = new Sprite(
          playerData.x, 
          playerData.y, 
          playerData.color || 'blue', 
          playerData.size || 10
        );

        sprite.username = playerData.username;
        this.remotePlayers.set(playerData.id, sprite);
      }

      // Update the position of existing players
      sprite.x = playerData.x;
      sprite.y = playerData.y;
      sprite.color = playerData.color || 'blue';
      sprite.size = playerData.size || 10;
      sprite.username = playerData.username;
    }

    // Remove players that are no longer connected
    for (const id of this.remotePlayers.keys()) {
      if (!connectedIds.has(id)) {
        this.remotePlayers.delete(id);
      }
    }

    // Make remote players visible in the world
    this.world.sprites = Array.from(this.remotePlayers.values());
  }

  // Update the player's position and send it to the server at regular intervals
  update(dt) {
    if (!this.socket.connected)
      return;

    this.updateTimer += dt;

    if (this.updateTimer < this.updateInterval)
      return;

    this.updateTimer = 0;

    this.socket.emit('updatePosition', {
      x: this.player.x,
      y: this.player.y
    });
  }

  // Disconnect from the server and clean up resources
  destroy() {
    this.socket.disconnect();
    this.remotePlayers.clear();
    this.world.sprites = [];
  }
}


// Chat
// Handles the in-game multiplayer chat interface.
class Chat {
  constructor(socket) {
    this.socket = socket;

    this.messages = document.getElementById("chat-messages");
    this.form = document.getElementById("chat-form");
    this.input = document.getElementById("chat-input");

    if (!this.messages || !this.form || !this.input) {
      throw new Error("Chat interface elements were not found.");
    }

    // Bind callbacks so they can be removed later.
    this.handleSubmit = this.handleSubmit.bind(this);
    this.handleMessage = this.handleMessage.bind(this);
    this.handleInputKeyDown = this.handleInputKeyDown.bind(this);

    this.setupEvents();
  }

  // Register chat event listeners.
  setupEvents() {
    this.form.addEventListener("submit", this.handleSubmit);

    this.input.addEventListener(
      "keydown",
      this.handleInputKeyDown
    );

    this.socket.on("chatMessage", this.handleMessage);
  }

  // Send a message to the server.
  handleSubmit(event) {
    event.preventDefault();

    const message = this.input.value.trim();

    if (!message || !this.socket.connected)
      return;

    this.socket.emit("chatMessage", message);

    this.input.value = "";
  }

  // Handle incoming messages.
  handleMessage(data) {
    const messageElement = document.createElement("div");
    messageElement.className = "chat-message";

    const usernameElement = document.createElement("span");
    usernameElement.className = "chat-username";
    usernameElement.textContent = data.username + ":";

    const textElement = document.createElement("span");
    textElement.className = "chat-text";
    textElement.textContent = " " + data.message;

    messageElement.appendChild(usernameElement);
    messageElement.appendChild(textElement);

    this.messages.appendChild(messageElement);

    // Automatically scroll to the newest message.
    this.messages.scrollTop = this.messages.scrollHeight;
  }

  // Escape removes focus from the chat input.
  handleInputKeyDown(event) {
    if (event.key === "Escape") {
      this.input.blur();
    }
  }

  // Clean up event listeners.
  destroy() {
    this.form.removeEventListener("submit", this.handleSubmit);

    this.input.removeEventListener(
      "keydown",
      this.handleInputKeyDown
    );

    this.socket.off("chatMessage", this.handleMessage);
  }
}


// This part of the program is very similar to another program I've made, called Rays.
// I'm reusing the code from that program to save time and effort.


// Game
// Coordinates input, updates, rendering, and the game loop.
class Game {
  constructor(player, world, raycaster, sceneView, multiplayer, chat) {
    this.player = player;
    this.world = world;
    this.raycaster = raycaster;
    this.sceneView = sceneView;
    this.multiplayer = multiplayer;
    this.chat = chat;

    this.keys = new Set();
    this.handledKeys = new Set([
      "arrowleft", "arrowright", "arrowup", "arrowdown",
      "w", "a", "s", "d"
    ]);

    this.lastTimestamp = null;
    this.animationFrameId = null;
    this.isRunning = false;

    // Create the callback once so it can also be cancelled.
    this.boundGameLoop = this.gameLoop.bind(this);

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.clearKeys = this.clearKeys.bind(this);

    this.setupInput();
  }

  // Sets up event listeners for keyboard input.
  setupInput() {
    document.addEventListener("keydown", this.handleKeyDown);
    document.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.clearKeys);
  }

  // Handles keydown events and adds the key to the set of pressed keys.
  handleKeyDown(event) {
    // Don't process game controls while typing.
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("input, textarea, select, [contenteditable='true']")
    ) {
      return;
    }

    const key = event.key.toLowerCase();

    if (!this.handledKeys.has(key)) return;

    event.preventDefault();
    this.keys.add(key);
  }

  // Handles keyup events and removes the key from the set of pressed keys.
  handleKeyUp(event) {
    const key = event.key.toLowerCase();

    if (!this.handledKeys.has(key)) return;

    event.preventDefault();
    this.keys.delete(key);
  }

  // Clears all pressed keys, typically called when the window loses focus.
  clearKeys() {
    this.keys.clear();
  }

  // Starts the game loop.
  start() {
    // Prevent accidentally starting multiple game loops.
    if (this.isRunning) return;

    this.isRunning = true;
    this.lastTimestamp = null;
    this.animationFrameId = requestAnimationFrame(this.boundGameLoop);
  }

  // Stops the game loop and clears input state.
  stop() {
    this.isRunning = false;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    this.clearKeys();
    this.lastTimestamp = null;
  }

  // The main game loop, called once per animation frame.
  gameLoop(timestamp) {
    if (!this.isRunning) return;

    // Calculate the time delta since the last frame in seconds.
    let dt = 0;
    if (this.lastTimestamp !== null) {
      const elapsedSeconds = (timestamp - this.lastTimestamp) / 1000;

      // Avoid large movement jumps after a stalled frame.
      dt = Math.min(elapsedSeconds, 0.05);
    }
    this.lastTimestamp = timestamp;

    // Update game state and render the scene.
    this.update(dt);
    this.render();

    if (this.isRunning) 
      this.animationFrameId = requestAnimationFrame(this.boundGameLoop);
  }

  // Updates the game state based on input and elapsed time.
  update(dt) {
    // update local player movement
    this.player.update(dt, this.keys, this.world);

    // sync local player position with the server
    this.multiplayer.update(dt);
  }

  // Renders the 3D view and the 2D map.
  render() {
    this.sceneView.clear();
    this.raycaster.render3D(
      this.sceneView.ctx, 
      this.sceneView.width, 
      this.sceneView.height
    );
  }

  // Cleans up event listeners and stops the game loop.
  destroy() {
    this.stop();

    this.chat.destroy();
    this.multiplayer.destroy();

    document.removeEventListener(
      "keydown", this.handleKeyDown
    );
    document.removeEventListener(
      "keyup", this.handleKeyUp
    );
    window.removeEventListener("blur", this.clearKeys);
  }
}


// CanvasView
// Manages a canvas, its drawing context, and its background.
class CanvasView {
  constructor(id, background = null) {
    this.canvas = document.getElementById(id);
    if (!this.canvas)
      throw new Error(`Canvas element "${id}" was not found.`);

    this.ctx = this.canvas.getContext("2d");
    if (!this.ctx)
      throw new Error(`Could not create a 2D context for "${id}".`);

    this.background = background;

    this.resize();
    // Automatically resize when the browser window changes.
    window.addEventListener("resize", () => this.resize());
  }

  // Resizes the canvas and updates its width and height properties.
  resize() {
    const aspectRatio = 16 / 10;

    // Available screen dimensions.
    const maxWidth = window.innerWidth;
    const maxHeight = window.innerHeight;

    // Calculate dimensions while maintaining aspect ratio.
    let width = maxWidth;
    let height = width / aspectRatio;

    if (height > maxHeight) {
      height = maxHeight;
      width = height * aspectRatio;
    }

    const dpr = window.devicePixelRatio || 1;

    // Set the displayed dimensions.
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    // Set the actual rendering resolution.
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);

    // Reset the drawing coordinate system.
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.width = width;
    this.height = height;
  }

  // Clears the canvas, filling it with the background color if specified.
  clear() {
    if (this.background !== null) {
      this.ctx.fillStyle = this.background;
      this.ctx.fillRect(0, 0, this.width, this.height);
    } else {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }
}


// Raycaster
// Casts rays against the world and renders the 3D view.
class Raycaster {
  constructor(player, world, options = {}) {
    this.player = player;
    this.world = world;

    this.maxDistance = options.maxDistance ?? 800;
    this.rayCount = options.rayCount ?? 320;

    if (!Number.isFinite(this.maxDistance) || this.maxDistance <= 0)
      throw new RangeError("maxDistance must be positive.");

    if (!Number.isInteger(this.rayCount) || this.rayCount <= 0) 
      throw new RangeError("rayCount must be a positive integer.");

    this.lastHits = [];
  }

  // Finds the closest wall intersection along one ray.
  castRay(angle) {
    const px = this.player.x;
    const py = this.player.y;

    const rayX = Math.cos(angle);
    const rayY = Math.sin(angle);

    let closestHit = null; // Stores the closest intersection found so far.

    // Check each wall for intersection with the ray.
    for (const wall of this.world.walls) {
      const wallX = wall.x2 - wall.x1;
      const wallY = wall.y2 - wall.y1;

      const offsetX = wall.x1 - px;
      const offsetY = wall.y1 - py;

      // 2D cross product.
      const denominator = rayX * wallY - rayY * wallX;

      // Parallel lines do not have a unique intersection.
      if (Math.abs(denominator) < 1e-9) 
        continue;

      const distance = (offsetX * wallY - offsetY * wallX) / denominator;

      const wallPosition = (offsetX * rayY - offsetY * rayX) / denominator;

      // distance: position along the ray.
      // wallPosition: position along the wall segment.
      if (distance < 0 || distance > this.maxDistance || wallPosition < 0 || wallPosition > 1) 
        continue;

      // If this intersection is closer than any previously found, store it.
      if (closestHit === null || distance < closestHit.distance) {
        closestHit = {
          x: px + rayX * distance,
          y: py + rayY * distance,
          distance,
          wall
        };
      }
    }

    return closestHit;
  }

  // Casts rays across the player's field of view.
  castAll() {
    const hits = [];
    const startAngle = this.player.angle - this.player.fov / 2;
    const angleStep = this.player.fov / this.rayCount;

    // Cast each ray and store the results.
    for (let i = 0; i < this.rayCount; i++) {
      const angle = startAngle + (i + 0.5) * angleStep;

      hits.push({
        angle,
        hit: this.castRay(angle)
      });
    }

    this.lastHits = hits;
    return hits;
  }

  // Draws the rays on the 2D map for visualization.
  drawMapRays(ctx) {
    ctx.save();

    ctx.strokeStyle = "rgba(255, 50, 50, 0.20)";
    ctx.lineWidth = 2;

    // Draw each ray from the player to its endpoint.
    for (const { angle, hit } of this.lastHits) {
      let endX;
      let endY;

      if (hit) {
        // If the ray hit a wall, use the hit position.
        endX = hit.x;
        endY = hit.y;
      } else {
        // If the ray hit nothing, extend it to its maximum distance.
        endX = this.player.x + Math.cos(angle) * this.maxDistance;
        endY = this.player.y + Math.sin(angle) * this.maxDistance;
      }

      // Draw a ray from the player to its endpoint.
      ctx.beginPath();
      ctx.moveTo(this.player.x, this.player.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Renders the sprites in the 3D view, taking into account their distance and occlusion by walls.
  renderSprites(ctx, width, height) {
    const projectionPlane = width / (2 * Math.tan(this.player.fov / 2));

    // sort sprites from farthest to nearest
    const sprites = [...this.world.sprites].sort((a, b) => {
      const distanceA = Math.hypot(a.x - this.player.x, a.y - this.player.y);
      const distanceB = Math.hypot(b.x - this.player.x, b.y - this.player.y);
      return distanceB - distanceA;
    });

    for (const sprite of sprites) {
      const dx = sprite.x - this.player.x;
      const dy = sprite.y - this.player.y;

      const distance = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx) - this.player. angle;

      // Normalize angle to [-Math.PI, Math.PI]
      const relativeAngle = Math.atan2(Math.sin(angle), Math.cos(angle));

      // Don't render sprites outside the field of view
      if (Math.abs(relativeAngle) > this.player.fov / 2) 
        continue;

      // Correct distance to avoid fish-eye effect
      const correctedDistance = distance * Math.cos(relativeAngle);

      if (correctedDistance <= 0.001 || correctedDistance > this.maxDistance)
        continue;

      const screenX = width / 2 + Math.tan(relativeAngle) * projectionPlane;
      const spriteHeight = sprite.size * projectionPlane / correctedDistance;
      const spriteWidth = spriteHeight;
      const top = (height - spriteHeight) / 2;
      const left = screenX - spriteWidth / 2;

      // Check whether the sprite is hidden behind a wall
      const rayIndex = Math.floor( (relativeAngle + this.player.fov / 2) / this.player.fov * this.rayCount );
      const wallHit = this.lastHits[rayIndex]?.hit;

      if (wallHit) {
        const wallDistance = wallHit.distance * Math.cos(this.lastHits[rayIndex].angle - this.player.angle);

        if (correctedDistance > wallDistance)
          continue;
      }

      // Draw the sprite.
      ctx.fillStyle = sprite.color;
      ctx.beginPath();
      ctx.arc(screenX, top + spriteHeight / 2, spriteWidth / 2, 0, Math.PI * 2);
      ctx.fill();

      // Draw the username above the sprite.
      if (sprite.username) {
        ctx.save();

        ctx.fillStyle = "white";
        ctx.font = "14px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";

        ctx.shadowColor = "black";
        ctx.shadowBlur = 4;

        ctx.fillText(
          sprite.username,
          screenX,
          top - 5
        );

        ctx.restore();
      }
    }
  }

  // Renders the 3D view based on the rays cast and their intersections with walls.
  render3D(ctx, width, height) {
    this.drawBackground(ctx, width, height);

    const hits = this.castAll();
    const columnWidth = width / hits.length;
    
    const projectionPlane = width / (2 * Math.tan(this.player.fov / 2));
    const wallWorldHeight = 15;

    // Draw each vertical slice of the 3D view.
    for (const [index, ray] of hits.entries()) {
      const { angle, hit } = ray;

      if (!hit) continue;

      const correctedDistance = Math.max(
        0.001,
        hit.distance * Math.cos(angle - this.player.angle)
      );

      const wallHeight = Math.min(
        height * 2,
        wallWorldHeight * projectionPlane / correctedDistance
      );

      const top = (height - wallHeight) / 2;

      const brightness = this.getWallBrightness(
        hit.wall,
        correctedDistance
      );

      ctx.fillStyle =`rgb(${brightness}, ${brightness}, ${brightness})`;
      ctx.fillRect(
        index * columnWidth,
        top,
        Math.ceil(columnWidth) + 1,
        wallHeight
      );
    }

    // Draw sprites after walls to ensure proper occlusion.
    this.renderSprites(ctx, width, height);
  }

  // Draws the ceiling and floor of the 3D view.
  drawBackground(ctx, width, height) {
    // Ceiling.
    ctx.fillStyle = "#252932";
    ctx.fillRect(0, 0, width, height / 2);

    // Floor.
    ctx.fillStyle = "#4b4a45";
    ctx.fillRect(0, height / 2, width, height / 2);
  }

  // Returns a brightness value for a wall based on its distance and orientation.
  getWallBrightness(wall, distance) {
    const shade = Math.max(
      35,
      Math.min(255, 255 * (1 - distance / this.maxDistance))
    );

    // Give horizontal and vertical walls different shading.
    const dx = wall.x2 - wall.x1;
    const dy = wall.y2 - wall.y1;

    const isVertical = Math.abs(dx) < Math.abs(dy);

    return Math.round(isVertical ? shade : shade * 0.78);
  }
}


// World
// Owns the walls and handles world-level collision checks.
class World {
  constructor(walls, sprites = []) {
    this.walls = walls;
    this.sprites = sprites;
  }

  // Draws all walls in the world.
  draw(ctx) {
    for (const wall of this.walls) {
      wall.draw(ctx);
    }

    for (const sprite of this.sprites) {
      sprite.draw(ctx);
    }
  }

  // Returns true if a circle at (x, y) with the given radius collides with any wall.
  collidesWithWalls(x, y, radius) {
    for (const wall of this.walls) {
      const distance = distancePointToSegment(
        x, y,
        wall.x1, wall.y1,
        wall.x2, wall.y2
      );

      if (distance < radius) 
        return true;
    }

    return false;
  }
}


// Player
// Stores player position, orientation, and movement behavior.
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;

    this.radius = 5;
    this.angle = -Math.PI / 2;
    this.fov = Math.PI / 3;

    this.speed = 40;
    this.turnSpeed = 2.2;
  }

  // Draws the player on the 2D map.
  draw(ctx) {
    ctx.save();

    // Player body.
    ctx.fillStyle = "red";
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // Direction indicator.
    ctx.strokeStyle = "red";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(
      this.x + Math.cos(this.angle) * 22,
      this.y + Math.sin(this.angle) * 22
    );
    ctx.stroke();

    ctx.restore();
  }

  // Updates the player's position and orientation based on input.
  update(dt, keys, world) {
    this.updateRotation(dt, keys);
    this.updateMovement(dt, keys, world);
  }

  // Updates the player's orientation based on input.
  updateRotation(dt, keys) {
    if (keys.has("arrowleft") || keys.has("a")) {
      this.angle -= this.turnSpeed * dt;
    }

    if (keys.has("arrowright") || keys.has("d")) {
      this.angle += this.turnSpeed * dt;
    }
  }

  // Updates the player's position based on input and collision detection.
  updateMovement(dt, keys, world) {
    let forward = 0;

    if (keys.has("arrowup") || keys.has("w")) 
      forward += 1;

    if (keys.has("arrowdown") || keys.has("s")) 
      forward -= 1;

    if (forward === 0) 
      return;

    const distance = forward * this.speed * dt;
    const nextX = this.x + Math.cos(this.angle) * distance;
    const nextY = this.y + Math.sin(this.angle) * distance;

    // Test each axis independently to allow wall sliding.
    if (!world.collidesWithWalls(nextX, this.y, this.radius))
      this.x = nextX;

    if (!world.collidesWithWalls(this.x, nextY, this.radius)) 
      this.y = nextY;
  }
}


// Sprite
// Represents a 2D image in the world, which can be rendered in the 3D view.
class Sprite {
  constructor(x, y, color = "blue", size = 10) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size;
  }
}


// Wall
// Represents one line segment in the 2D world.
class Wall {
  constructor(x1, y1, x2, y2, color = "White") {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.color = color;
  }

  // Draws the wall on the 2D map.
  draw(ctx) {
    ctx.save();

    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(this.x1, this.y1);
    ctx.lineTo(this.x2, this.y2);
    ctx.stroke();

    ctx.restore();
  }
}


// Utility functions

// Returns the shortest distance between a point and a segment.
function distancePointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  const lengthSquared = dx * dx + dy * dy;

  // Handle a segment whose endpoints are identical.
  if (lengthSquared === 0) 
    return Math.hypot(px - x1, py - y1);

  // Project the point onto the segment and clamp the result
  // so the closest point cannot extend beyond either endpoint.
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared));
  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;

  return Math.hypot(px - closestX, py - closestY);
}


// Initialization

const sceneView = new CanvasView("rays", "#111111");

const walls = [
  // Outer boundary.
  new Wall(10, 10, 480, 10),
  new Wall(490, 20, 490, 490),
  new Wall(490, 490, 10, 490),
  new Wall(10, 490, 10, 10),

  // Internal room.
  new Wall(100, 100, 200, 100),
  new Wall(200, 100, 200, 150),
  new Wall(200, 150, 100, 150),
  new Wall(100, 150, 100, 100),

  // Corridor.
  new Wall(100, 200, 100, 400),
  new Wall(100, 400, 300, 400)
];

// Start with no remote players.
const world = new World(walls, []);

const player = new Player(
  250 + Math.random() * 80 - 40,
  250 + Math.random() * 80 - 40
);

const raycaster = new Raycaster(player, world, {
  rayCount: 320,
  maxDistance: 800
});

// Initialize multiplayer.
const username = prompt('Enter your username:') || 'Guest';

const multiplayer = new Multiplayer(
  player,
  world,
  username
);

// setup chat
const chat = new Chat(multiplayer.socket);

// Initialize game.
const game = new Game(
  player,
  world,
  raycaster,
  sceneView,
  multiplayer,
  chat
);

game.start();
