// server/index.js
// BY: Artem Suprun
// 12/06/2026 

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');


// Configurations
const PORT = 80;
const HOST = '0.0.0.0';

const TICK_RATE = 30; // 30 ticks per second
const WORLD_WIDTH = 800;
const WORLD_HEIGHT = 600;
const MAX_PLAYERS = 10;

// Initialize Express and Socket.IO
const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Store active players
const activePlayers = new Map(); // Store active players as a Map for easier management

// Serve the client files
app.use(express.static(path.join(__dirname, '../client')));


// helper functions:
// validate player coordinates
function validateCoordinates(x, y) {
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) 
        return false;
    return (x >= 0 && x <= WORLD_WIDTH && y >= 0 && y <= WORLD_HEIGHT);
}


// Handle connections and events
io.on('connection', (socket) => {
    // Inform the server host that a user has connected
    console.log(`[CONNECT] ${socket.id}`);

    // Handle the 'start' event when a player joins the game
    socket.on('start', (playerData = {}) => {
        // Prevent duplicates and enforce player limit
        if (socket.data.isActive) 
            return;
        if (activePlayers.size >= MAX_PLAYERS) {
            socket.emit('serverFull', 'Player limit reached');
            return;
        }
        
        // Validate and initialize player data
        const { x, y } = playerData;
        if (!validateCoordinates(x, y)) 
            return;
        
        // Create a new player object and add it to the active players map
        const player = {
            id: socket.id,
            username: String(playerData.username || `Player_${socket.id.substring(0, 5)}`),
            x: x,
            y: y,
            size: 10, // Default size for the player blob
            color: playerData.color || 'blue' // Default color if not provided
        }
        activePlayers.set(socket.id, player);
        socket.data.isActive = true;

        // inform the server host that a user has joined
        console.log(`[JOIN] ${player.username} (${socket.id}) | Total players: ${activePlayers.size}`);

        // Send the current state of all players to the newly connected player
        socket.emit('updatePlayers', Array.from(activePlayers.values()));
    });

    // Handle the received 'update' event when a player sends their updated data
    socket.on('updatePosition', (data = {}) => {
        if (!socket.data.isActive) 
            return;

        const player = activePlayers.get(socket.id);

        if (!player)
            return;

        const x = Number(data.x);
        const y = Number(data.y);

        if (!validateCoordinates(x, y))
            return;

        // Update the player's position
        player.x = x;
        player.y = y;
    });

    // Handle chat messages
    socket.on('chatMessage', (rawMessage) => {
        // Only active players can chat
        if (!socket.data.isActive)
            return;

        const player = activePlayers.get(socket.id);

        if (!player)
            return;

        // Validate message type.
        if (typeof rawMessage !== 'string')
            return;
        const message = rawMessage.trim();
        // Reject empty or large messages.
        if (message.length === 0 || message.length > 200)
            return;

        const now = Date.now()
        // A simple rate limiter.
        if (now - (socket.data.lastChatMessage || 0) < 500)
            return;
        socket.data.lastChatMessage = now

        // Broadcast the message to everyone..
        io.emit('chatMessage', {
            username: player.username,
            message: message,
            timeStamp: now
        })
    });

    // Handle the 'disconnect' event when a player leaves the game
    socket.on('disconnect', () => {
        // Prevent duplicate disconnect handling
        if (!socket.data.isActive) 
            return;
        
        const player = activePlayers.get(socket.id);

        activePlayers.delete(socket.id);
        socket.data.isActive = false;

        // inform the server host that a user has left
        console.log(`[DISCONNECT] ${player ? player.username : socket.id} | Total players: ${activePlayers.size}`);
    });
});


// Broadcast all active players' data to all clients at a fixed interval
setInterval(() => {
    if (activePlayers.size === 0) 
        return;

    const players = Array.from(activePlayers.values());
    io.emit('updatePlayers', players);
}, 1000 / TICK_RATE);


// Start the server
server.listen(PORT, HOST, () => {
    console.log(`Server running at http://${HOST}:${PORT}`);
});
