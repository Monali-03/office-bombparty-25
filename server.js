const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const words = new Set(require("an-array-of-english-words").map(w => w.toLowerCase()));

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));

const rooms = new Map();
const MAX_PLAYERS = 25;
const TURN_SECONDS = 12;
const SYLLABLES = ["tion","ing","pre","com","str","ough","ment","pro","ate","ight","un","th","er","an","sh","ch","oo","ar","est","out","all","and","ice","ack","ell","ore","air","amp","own","ick"];

function code() {
  let s = "";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i=0;i<5;i++) s += chars[Math.floor(Math.random()*chars.length)];
  return s;
}
function publicRoom(room) {
  return {
    code: room.code, status: room.status, hostId: room.hostId,
    players: [...room.players.values()].map(p => ({
      id:p.id, name:p.name, alive:p.alive, score:p.score
    })),
    currentPlayerId: room.currentPlayerId,
    prompt: room.prompt, secondsLeft: room.secondsLeft,
    round: room.round, winner: room.winner
  };
}
function emitRoom(room) { io.to(room.code).emit("room:update", publicRoom(room)); }
function stopTimer(room) { if (room.timer) clearInterval(room.timer); room.timer = null; }
function alivePlayers(room) { return [...room.players.values()].filter(p => p.alive); }
function choosePrompt() { return SYLLABLES[Math.floor(Math.random()*SYLLABLES.length)]; }
function nextTurn(room) {
  stopTimer(room);
  const alive = alivePlayers(room);
  if (alive.length <= 1) {
    room.status = "finished";
    room.winner = alive[0] ? alive[0].name : "No winner";
    room.currentPlayerId = null;
    emitRoom(room);
    io.to(room.code).emit("game:message", alive[0] ? `${alive[0].name} wins the Office BombParty championship!` : "Game over!");
    return;
  }
  const ids = alive.map(p=>p.id);
  let idx = ids.indexOf(room.lastPlayerId);
  room.currentPlayerId = ids[(idx + 1) % ids.length];
  room.lastPlayerId = room.currentPlayerId;
  room.prompt = choosePrompt();
  room.secondsLeft = TURN_SECONDS;
  room.status = "playing";
  emitRoom(room);
  io.to(room.code).emit("turn:start", { playerId: room.currentPlayerId, prompt: room.prompt, seconds: TURN_SECONDS });
  room.timer = setInterval(() => {
    room.secondsLeft--;
    io.to(room.code).emit("timer:tick", room.secondsLeft);
    if (room.secondsLeft <= 0) {
      stopTimer(room);
      const p = room.players.get(room.currentPlayerId);
      if (p && p.alive) {
        p.alive = false;
        io.to(room.code).emit("game:message", `${p.name} ran out of time and was eliminated! 💥`);
      }
      emitRoom(room);
      setTimeout(() => nextTurn(room), 1400);
    }
  }, 1000);
}
function createRoom(socket, name) {
  let roomCode;
  do { roomCode = code(); } while (rooms.has(roomCode));
  const room = {
    code:roomCode, hostId:socket.id, players:new Map(),
    status:"lobby", currentPlayerId:null, prompt:"", secondsLeft:TURN_SECONDS,
    round:1, winner:null, timer:null, lastPlayerId:null, usedWords:new Set()
  };
  rooms.set(roomCode, room);
  addPlayer(socket, room, name);
}
function addPlayer(socket, room, name) {
  if (room.players.size >= MAX_PLAYERS) return socket.emit("join:error", "This room is full (25 players maximum).");
  if (room.status !== "lobby") return socket.emit("join:error", "This game has already started.");
  const clean = String(name || "").trim().slice(0,18);
  if (!clean) return socket.emit("join:error", "Please enter your name.");
  if ([...room.players.values()].some(p=>p.name.toLowerCase()===clean.toLowerCase()))
    return socket.emit("join:error", "That name is already taken in this room.");
  room.players.set(socket.id, {id:socket.id,name:clean,alive:true,score:0});
  socket.join(room.code);
  socket.data.roomCode = room.code;
  socket.emit("join:success", {code:room.code, playerId:socket.id});
  emitRoom(room);
}
io.on("connection", socket => {
  socket.on("room:create", name => createRoom(socket,name));
  socket.on("room:join", ({code:roomCode,name}) => {
    const room = rooms.get(String(roomCode||"").toUpperCase());
    if (!room) return socket.emit("join:error", "Room not found. Check the code or create a new room.");
    addPlayer(socket,room,name);
  });
  socket.on("game:start", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.players.size < 2) return socket.emit("join:error","At least 2 players are needed to start.");
    if (room.status !== "lobby") return;
    room.status = "playing";
    room.lastPlayerId = null;
    io.to(room.code).emit("game:message","Game started! Type a word containing the letters shown.");
    nextTurn(room);
  });
  socket.on("word:submit", raw => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== "playing" || room.currentPlayerId !== socket.id) return;
    const p = room.players.get(socket.id);
    const word = String(raw||"").trim().toLowerCase();
    if (!p || !p.alive) return;
    if (!/^[a-z]{3,24}$/.test(word)) return socket.emit("word:result",{ok:false,message:"Use an English word (3–24 letters)."});
    if (!word.includes(room.prompt)) return socket.emit("word:result",{ok:false,message:`Your word must contain "${room.prompt}".`});
    if (!words.has(word)) return socket.emit("word:result",{ok:false,message:"That word wasn't found in the English word list. Try another!"});
    if (room.usedWords.has(word)) return socket.emit("word:result",{ok:false,message:"That word has already been used this game!"});
    room.usedWords.add(word);
    p.score++;
    stopTimer(room);
    socket.emit("word:result",{ok:true,message:`Nice! "${word}" accepted. +1 point.`});
    io.to(room.code).emit("game:message",`${p.name} played "${word}" and survived! 🎉`);
    emitRoom(room);
    setTimeout(()=>nextTurn(room),1200);
  });
  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const wasCurrent = room.currentPlayerId === socket.id;
    room.players.delete(socket.id);
    if (room.hostId === socket.id) {
      const next = room.players.keys().next();
      room.hostId = next.done ? null : next.value;
    }
    if (room.players.size === 0) {
      stopTimer(room); rooms.delete(room.code); return;
    }
    if (wasCurrent && room.status === "playing") {
      stopTimer(room);
      io.to(room.code).emit("game:message","The active player disconnected. Moving on…");
      setTimeout(()=>nextTurn(room),800);
    } else emitRoom(room);
  });
});

server.listen(PORT, () => console.log(`Office BombParty running on port ${PORT}`));
