const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

module.exports = (io) => {
  // Get all orders
  router.get("/", async (req, res) => {
    try {
      const orders = await prisma.order.findMany({
        include: {
          table: true,
          items: { include: { menuItem: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      res.json(orders);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get kitchen orders
  router.get("/kitchen", async (req, res) => {
    try {
      const orders = await prisma.order.findMany({
        where: { status: { in: ["pending", "preparing"] } },
        include: {
          table: true,
          items: { include: { menuItem: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      res.json(orders);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create order
  router.post("/", async (req, res) => {
    try {
      const { tableId, customer, type, items } = req.body;

      const total = items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );

      const order = await prisma.order.create({
        data: {
          tableId: tableId ? parseInt(tableId) : null,
          customer,
          type: type || "dine-in",
          status: "pending",
          total,
          items: {
            create: items.map((item) => ({
              menuItemId: parseInt(item.menuItemId),
              quantity: parseInt(item.quantity),
              price: parseFloat(item.price),
              notes: item.notes || null,
            })),
          },
        },
        include: {
          table: true,
          items: { include: { menuItem: true } },
        },
      });

      // Update table to occupied
      if (tableId) {
        await prisma.table.update({
          where: { id: parseInt(tableId) },
          data: { status: "occupied" },
        });
      }

      // 🔴 Emit to kitchen room in real-time
      io.to("kitchen").emit("new-order", order);

      // 🔴 Emit to admin room
      io.to("admin").emit("new-order", order);

      res.json(order);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Update order status
  router.patch("/:id/status", async (req, res) => {
    try {
      const { status } = req.body;

      const order = await prisma.order.update({
        where: { id: parseInt(req.params.id) },
        data: { status },
        include: {
          table: true,
          items: { include: { menuItem: true } },
        },
      });

      // Free up table when completed
      if (status === "completed" && order.tableId) {
        await prisma.table.update({
          where: { id: order.tableId },
          data: { status: "available" },
        });
      }

      // 🔴 Emit status update to all rooms
      io.to("kitchen").emit("order-status-updated", order);
      io.to("admin").emit("order-status-updated", order);
      io.to(`customer-${order.tableId}`).emit("order-status-updated", order);

      res.json(order);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};