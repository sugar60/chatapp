const express = require("express");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const pool = require("./db");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const knownUsers = new Map();
const readReceipts = new Map();

function publishPresence() {
  io.emit("presence-list", [...knownUsers].map(([name, connections]) => ({
    name,
    online: connections.size > 0,
  })));
}

io.on("connection", (socket) => {
  socket.emit("presence-list", [...knownUsers].map(([name, connections]) => ({
    name,
    online: connections.size > 0,
  })));

  function leavePresence() {
    const name = socket.data.chatName;
    if (name) knownUsers.get(name)?.delete(socket.id);
    socket.data.chatName = null;
  }

  socket.on("set-presence-name", (value) => {
    const name = typeof value === "string" ? value.trim().slice(0, 40) : "";
    if (name === socket.data.chatName) return;
    leavePresence();
    if (name) {
      if (!knownUsers.has(name)) knownUsers.set(name, new Set());
      knownUsers.get(name).add(socket.id);
      socket.data.chatName = name;
    }
    publishPresence();
  });

  async function loadHistory() {
    try {
      const [rows] = await pool.query(`
      SELECT id, sender_name, body, created_at
      FROM messages
      ORDER BY created_at DESC, id DESC
      LIMIT 100
    `);

      const history = rows.reverse().map((row) => ({
        id: row.id,
        name: row.sender_name,
        text: row.body,
        createdAt: row.created_at.toISOString(),
      }));

      socket.emit("chat-history", history);
    } catch (error) {
      console.error("Failed to load history:", error.message);
      socket.emit("history-error");
    }
  }

  loadHistory();
  console.log("User connected:", socket.id);

  socket.on("typing", (data) => {
    const name = String(data?.name || "").trim().slice(0, 40);
    socket.broadcast.emit("user-typing", {
      id: socket.id,
      name,
      typing: Boolean(name && data?.typing),
    });
  });

  socket.on("read-messages", ({ name, ids } = {}) => {
    const reader = typeof name === "string" ? name.trim().slice(0, 40) : "";
    if (!reader || !Array.isArray(ids)) return;

    for (const id of ids.slice(0, 100)) {
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) continue;
      if (!readReceipts.has(id)) readReceipts.set(id, new Set());
      const readers = readReceipts.get(id);
      const changed = !readers.has(reader);
      readers.add(reader);
      const receipt = { id, readers: [...readers] };
      if (changed) io.emit("read-receipt", receipt);
      else socket.emit("read-receipt", receipt);
    }
  });

  socket.on("send-message", async (data) => {
    const name = String(data?.name || "")
      .trim()
      .slice(0, 40);
    const text = String(data?.text || "")
      .trim()
      .slice(0, 2000);

    if (!name || !text) return;

    const id = randomUUID();
    const createdAt = new Date();

    try {
      await pool.execute(
        `INSERT INTO messages (id, sender_name, body, created_at)
       VALUES (?, ?, ?, ?)`,
        [id, name, text, createdAt],
      );

      io.emit("receive-message", {
        id,
        name,
        text,
        createdAt: createdAt.toISOString(),
      });
    } catch (error) {
      console.error("Failed to save message:", error.message);
      socket.emit("message-error", "Message could not be saved.");
    }
  });

  socket.on("disconnect", () => {
    leavePresence();
    publishPresence();
    socket.broadcast.emit("user-typing", { id: socket.id, typing: false });
    console.log("User disconnected");
  });
});

app.use(express.static(path.join(__dirname, "..", "client", "dist")));

app.get("/", (req, res) => {
  res.send("Chat server is running!");
});

async function startServer() {
  try {
    await pool.query("SELECT 1");
    console.log("MySQL connected!");

    const port = process.env.PORT || 3000;
    server.listen(port, () => {
      console.log(`Chat server running on port ${port}`);
    });
  } catch (error) {
    console.error("Database connection failed:", error.message);
  }
}

startServer();

