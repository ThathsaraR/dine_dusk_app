const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

module.exports = (io) => {
  // Get all pending waiter calls
  router.get("/", async (req, res) => {
    try {
      const calls = await prisma.waiterCall.findMany({
        where: { status: "pending" },
        include: { table: true },
        orderBy: { createdAt: "asc" },
      });
      res.json(calls);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create waiter call
  router.post("/", async (req, res) => {
    try {
      const { tableId } = req.body;

      // Check if there's already a pending call for this table
      const existing = await prisma.waiterCall.findFirst({
        where: { tableId: parseInt(tableId), status: "pending" },
      });

      if (existing) {
        return res.json(existing);
      }

      const call = await prisma.waiterCall.create({
        data: { tableId: parseInt(tableId) },
        include: { table: true },
      });

      // Emit to admin and waiter screens
      io.to("admin").emit("waiter-called", call);
      io.to("kitchen").emit("waiter-called", call);

      res.json(call);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Dismiss waiter call
  router.patch("/:id/dismiss", async (req, res) => {
    try {
      const call = await prisma.waiterCall.update({
        where: { id: parseInt(req.params.id) },
        data: { status: "dismissed" },
        include: { table: true },
      });

      io.to("admin").emit("waiter-dismissed", call);
      io.to("kitchen").emit("waiter-dismissed", call);

      res.json(call);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};