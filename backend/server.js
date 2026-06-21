const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const tableRoutes = require("./routes/tableRoutes");
const menuRoutes = require("./routes/menuRoutes");
const socketHandler = require("./socket/socketHandler");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});
app.set("io", io);

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/tables", tableRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/orders", require("./routes/orderRoutes")(io));
app.use("/api/waiter", require("./routes/waiterRoutes")(io));

// ── Socket emit endpoint (called by Next.js API routes) ──────────
app.post("/api/socket/emit", (req, res) => {
  const { event, data } = req.body;

  if (!event || !data) {
    return res.status(400).json({ error: "event and data are required" });
  }

  io.emit(event, data);
  console.log(`[socket] emitted "${event}" →`, data?.id ?? data);

  res.json({ ok: true });
});
// ─────────────────────────────────────────────────────────────────

// Test route
app.get("/", (req, res) => {
  res.json({ message: "Restaurant API is running!" });
});

// Socket handler
socketHandler(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { io };