const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

// Get all tables
router.get("/", async (req, res) => {
  try {
    const tables = await prisma.table.findMany({
      include: {
        orders: {
          where: { status: { notIn: ["completed", "cancelled"] } },
        },
      },
    });
    res.json(tables);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create a table
router.post("/", async (req, res) => {
  try {
    const { tableNo } = req.body;
    const table = await prisma.table.create({
      data: { tableNo, status: "available" },
    });
    res.json(table);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update table status
router.patch("/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    const table = await prisma.table.update({
      where: { id: parseInt(req.params.id) },
      data: { status },
    });
    req.app.get("io").emit("table-status-updated", table);
    res.json(table);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete a table
router.delete("/:id", async (req, res) => {
  try {
    await prisma.table.delete({
      where: { id: parseInt(req.params.id) },
    });
    res.json({ message: "Table deleted" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;