
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(express.json());

const rooms = new Map();

function makeCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

io.on("connection", socket => {
  socket.on("createRoom", ({ name, password }, callback) => {
    if (!name || !password) {
      return callback({ error: "Nama dan password wajib diisi." });
    }

    let code;
    do {
      code = makeCode();
    } while (rooms.has(code));

    rooms.set(code, {
      code,
      password,
      players: [{ id: socket.id, name }],
      started: false
    });

    socket.join(code);
    callback({ room: code, players: rooms.get(code).players });
  });

  socket.on("joinRoom", ({ name, code, password }, callback) => {
    const room = rooms.get(String(code || "").toUpperCase());

    if (!room) return callback({ error: "Room tidak ditemukan." });
    if (room.password !== password) return callback({ error: "Password salah." });
    if (room.players.length >= 2) return callback({ error: "Room penuh." });
    if (room.started) return callback({ error: "Duel sudah dimulai." });

    room.players.push({ id: socket.id, name });
    socket.join(room.code);

    io.to(room.code).emit("roomUpdate", {
      players: room.players.map(p => p.name)
    });

    callback({ room: room.code });
  });

  socket.on("startDuel", callback => {
    const room = [...rooms.values()].find(r =>
      r.players.some(p => p.id === socket.id)
    );

    if (!room) return callback({ error: "Kamu belum masuk room." });
    if (room.players.length !== 2) {
      return callback({ error: "Menunggu pemain kedua." });
    }
    if (room.started) return callback({ error: "Duel sudah dimulai." });

    room.started = true;

    const rolls = room.players.map(() =>
      crypto.randomInt(1, 7)
    );

    const winner = rolls[0] === rolls[1]
      ? "SERI"
      : room.players[rolls[0] > rolls[1] ? 0 : 1].name;

    io.to(room.code).emit("duelResult", {
      players: room.players.map(p => p.name),
      rolls,
      winner
    });

    if (typeof callback === "function") callback({ success: true });
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms) {
      room.players = room.players.filter(p => p.id !== socket.id);
      if (room.players.length === 0) rooms.delete(code);
      else io.to(code).emit("roomUpdate", {
        players: room.players.map(p => p.name)
      });
    }
  });
});

app.get("/", (req, res) => {
  res.send("DICE BATTLE SERVER ONLINE 🎲");
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log("DICE BATTLE berjalan di port " + PORT);
});
             
