const express = require("express");
const router = express.Router();
const prisma = require("../prismaClient");

// Get all menu items
router.get("/", async (req, res) => {
  try {
    const menuItems = await prisma.menuItem.findMany({
      include: { category: true },
    });
    res.json(menuItems);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all categories
router.get("/categories", async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      include: { menuItems: true },
    });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create category
router.post("/categories", async (req, res) => {
  try {
    const { name } = req.body;
    const category = await prisma.category.create({
      data: { name },
    });
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create menu item
router.post("/", async (req, res) => {
  try {
    const { name, description, price, image, categoryId } = req.body;
    const menuItem = await prisma.menuItem.create({
      data: {
        name,
        description,
        price: parseFloat(price),
        image,
        categoryId: parseInt(categoryId),
      },
      include: { category: true },
    });
    res.json(menuItem);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update menu item
router.patch("/:id", async (req, res) => {
  try {
    const { name, description, price, image, isAvailable, categoryId } =
      req.body;
    const menuItem = await prisma.menuItem.update({
      where: { id: parseInt(req.params.id) },
      data: {
        name,
        description,
        price: price ? parseFloat(price) : undefined,
        image,
        isAvailable,
        categoryId: categoryId ? parseInt(categoryId) : undefined,
      },
      include: { category: true },
    });
    res.json(menuItem);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete menu item
router.delete("/:id", async (req, res) => {
  try {
    await prisma.menuItem.delete({
      where: { id: parseInt(req.params.id) },
    });
    res.json({ message: "Menu item deleted" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;