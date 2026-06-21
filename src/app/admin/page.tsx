"use client";

import PinGuard from "@/components/PinGuard";
import { useEffect, useState, useRef } from "react";
import {
    getMenuItems,
    getCategories,
    getTables,
    getOrders,
    updateOrderStatus,
    createMenuItem,
    createCategory,
    deleteMenuItem,
    updateMenuItem,
} from "@/services/api";
import toast from "react-hot-toast";
import IncomeTab from '@/components/admin/IncomeTab';
import { FaHamburger, FaFolderOpen, FaChair, FaClipboardList, FaDollarSign, FaUtensils, FaUser, FaShoppingBag, FaCamera, FaTools, FaBell, FaHourglassHalf, FaCheckCircle, FaTimesCircle, FaSync, FaTimes, FaCheck } from "react-icons/fa";

interface MenuItem {
    id: number;
    name: string;
    price: number;
    isAvailable: boolean;
    image: string | null;
    hasPortion: boolean;
    portions: { id: number; label: string; price: number }[];
    category: { id: number; name: string };
}

interface Category {
    id: number;
    name: string;
}

interface Table {
    id: number;
    tableNo: number;
    status: string;
}

interface OrderItem {
    id: number;
    quantity: number;
    price: number;
    menuItem: { name: string };
}

interface Order {
    id: number;
    customer: string | null;
    status: string;
    type: string;
    total: number;
    createdAt: string;
    table: { tableNo: number } | null;
    items: OrderItem[];
}

type Portion = { label: string; price: string };

export default function AdminPage() {
    const [activeTab, setActiveTab] = useState<"menu" | "tables" | "categories">("menu");
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [tables, setTables] = useState<Table[]>([]);
    const [loading, setLoading] = useState(true);
    const [orders, setOrders] = useState<Order[]>([]);
    const [showBill, setShowBill] = useState(false);
    const [bill, setBill] = useState<any>(null);

    // ── menu form state ───────────────────────────────────────────
    const [menuForm, setMenuForm] = useState({
        name: "", price: "", categoryId: "", image: ""
    });
    const [imagePreview, setImagePreview] = useState("");
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [hasPortion, setHasPortion] = useState(false);
    const [portions, setPortions] = useState<Portion[]>([
        { label: "", price: "" },
        { label: "", price: "" },
    ]);
    // ─────────────────────────────────────────────────────────────

    const [categoryName, setCategoryName] = useState("");
    const [tableNo, setTableNo] = useState("");

    useEffect(() => {
        fetchAll();
        const { getSocket, joinRoom } = require("@/services/socket");
        const socket = getSocket();
        joinRoom("admin");
        socket.on("new-order", (order: Order) => {
            setOrders((prev) => {
                const exists = prev.find((o) => o.id === order.id);
                if (exists) return prev;
                return [order, ...prev];
            });
            toast.success(`New order #${order.id} received!`, { icon: <FaBell style={{ color: '#f59e0b' }} /> });
        });
        socket.on("order-status-updated", (updated: Order) => {
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        });
        return () => {
            socket.off("new-order");
            socket.off("order-status-updated");
        };
    }, []);

    const fetchAll = async () => {
        try {
            const [menuRes, catRes, tableRes, orderRes] = await Promise.all([
                getMenuItems(), getCategories(), getTables(), getOrders()
            ]);
            setMenuItems(menuRes.data);
            setCategories(catRes.data);
            setTables(tableRes.data);
            setOrders(orderRes.data);
        } catch {
            toast.error("Failed to load data");
        } finally {
            setLoading(false);
        }
    };

    // ── image upload ──────────────────────────────────────────────
    const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const allowed = ["image/jpeg", "image/png", "image/webp"];
        if (!allowed.includes(file.type)) return toast.error("Only JPG, PNG or WEBP allowed");
        if (file.size > 5 * 1024 * 1024) return toast.error("Max file size is 5MB");

        setImagePreview(URL.createObjectURL(file));
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append("image", file);
            const res = await fetch("/api/upload", { method: "POST", body: fd });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setMenuForm((prev) => ({ ...prev, image: data.url }));
            toast.success("Image uploaded!");
        } catch (err: any) {
            toast.error(err.message || "Upload failed");
            setImagePreview("");
        } finally {
            setUploading(false);
        }
    };

    const clearImage = () => {
        setImagePreview("");
        setMenuForm((prev) => ({ ...prev, image: "" }));
        if (fileInputRef.current) fileInputRef.current.value = "";
    };
    // ─────────────────────────────────────────────────────────────

    // ── portion helpers ───────────────────────────────────────────
    const updatePortion = (i: number, field: keyof Portion, value: string) =>
        setPortions((prev) => prev.map((p, idx) => idx === i ? { ...p, [field]: value } : p));

    const addPortion = () => setPortions((prev) => [...prev, { label: "", price: "" }]);

    const removePortion = (i: number) =>
        setPortions((prev) => prev.filter((_, idx) => idx !== i));
    // ─────────────────────────────────────────────────────────────

    const resetMenuForm = () => {
        setMenuForm({ name: "", price: "", categoryId: "", image: "" });
        setImagePreview("");
        setHasPortion(false);
        setPortions([{ label: "", price: "" }, { label: "", price: "" }]);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleAddMenuItem = async () => {
        const { name, price, categoryId } = menuForm;

        if (!name || !categoryId) return toast.error("Name and category are required");
        if (hasPortion) {
            const invalid = portions.some((p) => !p.label.trim() || !p.price);
            if (invalid) return toast.error("Fill in all portion labels and prices");
        } else {
            if (!price) return toast.error("Price is required");
        }
        if (uploading) return toast.error("Wait for image to finish uploading");

        try {
            await createMenuItem({
                name: menuForm.name,
                price: hasPortion ? 0 : parseFloat(menuForm.price),
                categoryId: parseInt(menuForm.categoryId),
                image: menuForm.image || null,
                hasPortion,
                portions: hasPortion
                    ? portions.map((p, i) => ({ label: p.label.trim(), price: parseFloat(p.price), sortOrder: i }))
                    : [],
            });
            resetMenuForm();
            toast.success("Menu item added!");
            fetchAll();
        } catch {
            toast.error("Failed to add menu item");
        }
    };

    const handleAddCategory = async () => {
        if (!categoryName.trim()) return toast.error("Enter category name");
        try {
            await createCategory(categoryName.trim());
            setCategoryName("");
            toast.success("Category added!");
            fetchAll();
        } catch {
            toast.error("Failed to add category");
        }
    };

    const handleToggleAvailable = async (item: MenuItem) => {
        try {
            await updateMenuItem(item.id, { isAvailable: !item.isAvailable });
            toast.success("Updated!");
            fetchAll();
        } catch {
            toast.error("Failed to update");
        }
    };

    const handleDeleteMenuItem = async (id: number) => {
        if (!confirm("Delete this item?")) return;
        try {
            await deleteMenuItem(id);
            toast.success("Deleted!");
            fetchAll();
        } catch {
            toast.error("Failed to delete");
        }
    };

    const handleAddTable = async () => {
        if (!tableNo) return toast.error("Enter table number");
        try {
            const { default: axios } = await import("axios");
            await axios.post("http://localhost:5000/api/tables", { tableNo: parseInt(tableNo) });
            setTableNo("");
            toast.success("Table added!");
            fetchAll();
        } catch {
            toast.error("Table number may already exist");
        }
    };

    const handleDeleteTable = async (id: number) => {
        if (!confirm("Delete this table?")) return;
        try {
            const { default: axios } = await import("axios");
            await axios.delete(`http://localhost:5000/api/tables/${id}`);
            toast.success("Table deleted!");
            fetchAll();
        } catch {
            toast.error("Failed to delete table");
        }
    };

    const handleFreeTable = async (id: number) => {
        if (!confirm("Force table to be available?")) return;
        try {
            const { default: axios } = await import("axios");
            await axios.patch(`http://localhost:5000/api/tables/${id}/status`, { status: "available" });
            toast.success("Table is now available!");
            fetchAll();
        } catch {
            toast.error("Failed to update status");
        }
    };

    // ── styles ────────────────────────────────────────────────────
    const tabStyle = (tab: string) => ({
        padding: "0.6rem 1.5rem",
        border: "none",
        borderRadius: "0.5rem",
        cursor: "pointer",
        fontWeight: "600",
        backgroundColor: activeTab === tab ? "#f97316" : "#374151",
        color: "white",
    });

    const inputStyle: React.CSSProperties = {
        padding: "0.5rem 1rem",
        borderRadius: "0.5rem",
        border: "1px solid #374151",
        backgroundColor: "#374151",
        color: "white",
        width: "100%",
        marginBottom: "0.5rem",
        boxSizing: "border-box",
    };

    const btnStyle = (color = "#f97316"): React.CSSProperties => ({
        padding: "0.5rem 1.25rem",
        backgroundColor: color,
        color: "white",
        border: "none",
        borderRadius: "0.5rem",
        cursor: "pointer",
        fontWeight: "600",
    });
    // ─────────────────────────────────────────────────────────────

    if (loading) return (
        <div style={{ minHeight: "100vh", backgroundColor: "#111827", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
            Loading...
        </div>
    );

    return (
        <PinGuard role="admin">
            <div style={{ minHeight: "100vh", backgroundColor: "#111827", color: "white" }}>

                {/* Header */}
                <div style={{ backgroundColor: "#1f2937", padding: "1rem 1.5rem", borderBottom: "1px solid #374151", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h1 style={{ fontSize: "1.5rem", fontWeight: "bold", display: "flex", alignItems: "center" }}><FaTools style={{ marginRight: '8px' }} /> Admin Dashboard</h1>
                    <a href="/" style={{ color: "#9ca3af", textDecoration: "none", fontSize: "0.9rem" }}>← Home</a>
                </div>

                {/* Tabs */}
                <div style={{ padding: "1rem 1.5rem", display: "flex", gap: "0.75rem", borderBottom: "1px solid #374151", backgroundColor: "#1f2937" }}>
                    <button style={tabStyle("menu")} onClick={() => setActiveTab("menu")}><FaHamburger style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} /> Menu Items</button>
                    <button style={tabStyle("categories")} onClick={() => setActiveTab("categories")}><FaFolderOpen style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} /> Categories</button>
                    <button style={tabStyle("tables")} onClick={() => setActiveTab("tables")}><FaChair style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} /> Tables</button>
                    <button style={tabStyle("orders")} onClick={() => setActiveTab("orders" as any)}><FaClipboardList style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} /> Orders</button>
                    <button style={tabStyle("income")} onClick={() => setActiveTab("income" as any)}><FaDollarSign style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} /> Income</button>
                </div>

                <div style={{ padding: "1.5rem", maxWidth: "900px", margin: "0 auto" }}>

                    {activeTab === ("income" as any) && (
                        <IncomeTab />
                    )}

                    {/* ── CATEGORIES TAB ── */}
                    {activeTab === "categories" && (
                        <div>
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>Add Category</h2>
                            <div style={{ display: "flex", gap: "0.75rem", marginBottom: "2rem" }}>
                                <input
                                    placeholder="Category name (e.g. Burgers)"
                                    value={categoryName}
                                    onChange={(e) => setCategoryName(e.target.value)}
                                    style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                                />
                                <button style={btnStyle()} onClick={handleAddCategory}>Add</button>
                            </div>
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>
                                All Categories ({categories.length})
                            </h2>
                            {categories.length === 0 ? (
                                <p style={{ color: "#9ca3af" }}>No categories yet</p>
                            ) : (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                                    {categories.map((cat) => (
                                        <span key={cat.id} style={{ backgroundColor: "#374151", padding: "0.4rem 1rem", borderRadius: "2rem", fontSize: "0.9rem" }}>
                                            {cat.name}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── MENU TAB ── */}
                    {activeTab === "menu" && (
                        <div>
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>Add Menu Item</h2>
                            <div style={{ backgroundColor: "#1f2937", padding: "1.25rem", borderRadius: "1rem", marginBottom: "2rem", border: "1px solid #374151" }}>

                                {/* name */}
                                <input
                                    placeholder="Item name *"
                                    value={menuForm.name}
                                    onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })}
                                    style={inputStyle}
                                />

                                {/* category */}
                                <select
                                    value={menuForm.categoryId}
                                    onChange={(e) => setMenuForm({ ...menuForm, categoryId: e.target.value })}
                                    style={{ ...inputStyle, backgroundColor: "#374151" }}
                                >
                                    <option value="">Select category *</option>
                                    {categories.map((cat) => (
                                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                                    ))}
                                </select>

                                {/* image upload */}
                                <div style={{ marginBottom: "0.75rem" }}>
                                    <p style={{ fontSize: "0.85rem", color: "#9ca3af", marginBottom: "0.4rem" }}>
                                        Item image (JPG, PNG, WEBP · max 5MB)
                                    </p>
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        style={{
                                            border: "2px dashed #4b5563",
                                            borderRadius: "0.75rem",
                                            padding: "1.25rem",
                                            textAlign: "center",
                                            cursor: "pointer",
                                            backgroundColor: "#111827",
                                        }}
                                        onMouseEnter={e => (e.currentTarget.style.borderColor = "#f97316")}
                                        onMouseLeave={e => (e.currentTarget.style.borderColor = "#4b5563")}
                                    >
                                        {imagePreview ? (
                                            <div style={{ position: "relative" }}>
                                                <img
                                                    src={imagePreview}
                                                    alt="Preview"
                                                    style={{ width: "100%", maxHeight: "180px", objectFit: "cover", borderRadius: "0.5rem" }}
                                                />
                                                {uploading && (
                                                    <div style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "0.5rem", gap: "6px" }}>
                                                        <FaHourglassHalf /> Uploading...
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div style={{ color: "#6b7280" }}>
                                                <div style={{ fontSize: "2rem", marginBottom: "0.4rem" }}><FaCamera /></div>
                                                <div style={{ fontSize: "0.9rem" }}>Click to upload image</div>
                                            </div>
                                        )}
                                    </div>
                                    <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} style={{ display: "none" }} />
                                    {imagePreview && !uploading && (
                                        <button type="button" onClick={clearImage} style={{ ...btnStyle("#4b5563"), marginTop: "0.5rem", fontSize: "0.8rem", padding: "0.3rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                            <FaTimes /> Remove image
                                        </button>
                                    )}
                                    {menuForm.image && !uploading && (
                                        <p style={{ fontSize: "0.75rem", color: "#4ade80", marginTop: "0.3rem", display: "flex", alignItems: "center", gap: "4px" }}><FaCheck /> Saved: {menuForm.image}</p>
                                    )}
                                </div>

                                {/* ── portions toggle ── */}
                                <div style={{ marginBottom: "0.75rem" }}>
                                    <label style={{ display: "flex", alignItems: "center", gap: "0.6rem", cursor: "pointer", userSelect: "none" }}>
                                        {/* toggle switch */}
                                        <div
                                            onClick={() => setHasPortion(p => !p)}
                                            style={{
                                                width: 40, height: 22,
                                                borderRadius: 11,
                                                backgroundColor: hasPortion ? "#f97316" : "#4b5563",
                                                position: "relative",
                                                transition: "background 0.2s",
                                                flexShrink: 0,
                                                cursor: "pointer",
                                            }}
                                        >
                                            <div style={{
                                                position: "absolute",
                                                top: 3, left: hasPortion ? 21 : 3,
                                                width: 16, height: 16,
                                                borderRadius: "50%",
                                                backgroundColor: "white",
                                                transition: "left 0.2s",
                                            }} />
                                        </div>
                                        <span style={{ fontSize: "0.9rem", color: "#d1d5db" }}>
                                            This item has size portions
                                            <span style={{ color: "#9ca3af", fontSize: "0.8rem", marginLeft: "0.4rem" }}>
                                                (e.g. Half / Full, Small / Large)
                                            </span>
                                        </span>
                                    </label>
                                </div>

                                {/* ── if NO portions: single price ── */}
                                {!hasPortion && (
                                    <input
                                        placeholder="Price (LKR) *"
                                        type="number"
                                        step="0.01"
                                        value={menuForm.price}
                                        onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })}
                                        style={inputStyle}
                                    />
                                )}

                                {/* ── if HAS portions: portion rows ── */}
                                {hasPortion && (
                                    <div style={{ backgroundColor: "#111827", borderRadius: "0.75rem", padding: "1rem", marginBottom: "0.75rem", border: "1px solid #374151" }}>
                                        <p style={{ fontSize: "0.85rem", color: "#9ca3af", marginBottom: "0.75rem" }}>
                                            Define each size and its price
                                        </p>

                                        {/* header row */}
                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 32px", gap: "0.5rem", marginBottom: "0.4rem" }}>
                                            <span style={{ fontSize: "0.75rem", color: "#6b7280", paddingLeft: "0.25rem" }}>Label</span>
                                            <span style={{ fontSize: "0.75rem", color: "#6b7280", paddingLeft: "0.25rem" }}>Price (LKR)</span>
                                            <span />
                                        </div>

                                        {portions.map((p, i) => (
                                            <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 32px", gap: "0.5rem", marginBottom: "0.5rem", alignItems: "center" }}>
                                                <input
                                                    placeholder={i === 0 ? "e.g. Half" : i === 1 ? "e.g. Full" : "Label"}
                                                    value={p.label}
                                                    onChange={(e) => updatePortion(i, "label", e.target.value)}
                                                    style={{ ...inputStyle, marginBottom: 0 }}
                                                />
                                                <input
                                                    placeholder="0.00"
                                                    type="number"
                                                    step="0.01"
                                                    value={p.price}
                                                    onChange={(e) => updatePortion(i, "price", e.target.value)}
                                                    style={{ ...inputStyle, marginBottom: 0 }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removePortion(i)}
                                                    disabled={portions.length <= 1}
                                                    style={{
                                                        width: 32, height: 32,
                                                        borderRadius: "0.4rem",
                                                        border: "none",
                                                        backgroundColor: portions.length <= 1 ? "#1f2937" : "#7f1d1d",
                                                        color: portions.length <= 1 ? "#4b5563" : "#fca5a5",
                                                        cursor: portions.length <= 1 ? "not-allowed" : "pointer",
                                                        fontSize: "1rem",
                                                        display: "flex", alignItems: "center", justifyContent: "center",
                                                    }}
                                                >
                                                    <FaTimes />
                                                </button>
                                            </div>
                                        ))}

                                        <button
                                            type="button"
                                            onClick={addPortion}
                                            style={{ ...btnStyle("#374151"), fontSize: "0.85rem", padding: "0.4rem 1rem", marginTop: "0.25rem" }}
                                        >
                                            + Add another size
                                        </button>
                                    </div>
                                )}

                                <button
                                    onClick={handleAddMenuItem}
                                    disabled={uploading}
                                    style={{ ...btnStyle(), width: "100%", padding: "0.75rem", opacity: uploading ? 0.6 : 1 }}
                                >
                                    {uploading ? "Uploading image..." : "Add Menu Item"}
                                </button>
                            </div>

                            {/* ── items list ── */}
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>
                                All Items ({menuItems.length})
                            </h2>
                            {menuItems.length === 0 ? (
                                <p style={{ color: "#9ca3af" }}>No menu items yet. Add a category first!</p>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                    {menuItems.map((item) => (
                                        <div key={item.id} style={{
                                            backgroundColor: "#1f2937",
                                            borderRadius: "0.75rem",
                                            border: "1px solid #374151",
                                            display: "flex",
                                            alignItems: "center",
                                            overflow: "hidden",
                                            gap: "1rem",
                                        }}>
                                            {/* thumbnail */}
                                            {item.image ? (
                                                <img src={item.image} alt={item.name} style={{ width: 72, height: 72, objectFit: "cover", flexShrink: 0 }} />
                                            ) : (
                                                <div style={{ width: 72, height: 72, flexShrink: 0, backgroundColor: "#374151", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem" }}>
                                                    <FaUtensils />
                                                </div>
                                            )}

                                            {/* info */}
                                            <div style={{ flex: 1, padding: "0.5rem 0" }}>
                                                <div style={{ fontWeight: "600" }}>{item.name}</div>
                                                <div style={{ fontSize: "0.8rem", color: "#9ca3af" }}>{item.category.name}</div>

                                                {/* portions or price */}
                                                {item.hasPortion && item.portions?.length > 0 ? (
                                                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.3rem" }}>
                                                        {item.portions.map((pt) => (
                                                            <span key={pt.id} style={{
                                                                backgroundColor: "#374151",
                                                                padding: "0.15rem 0.6rem",
                                                                borderRadius: "2rem",
                                                                fontSize: "0.75rem",
                                                                color: "#f97316",
                                                            }}>
                                                                {pt.label} · LKR {pt.price.toFixed(2)}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div style={{ color: "#f97316", fontWeight: "700", marginTop: "0.2rem" }}>
                                                        LKR {item.price.toFixed(2)}
                                                    </div>
                                                )}
                                            </div>

                                            {/* actions */}
                                            <div style={{ display: "flex", gap: "0.5rem", padding: "0 1rem", flexShrink: 0 }}>
                                                <button onClick={() => handleToggleAvailable(item)} style={btnStyle(item.isAvailable ? "#16a34a" : "#4b5563")}>
                                                    {item.isAvailable ? <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><FaCheckCircle /> Available</span> : <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><FaTimesCircle /> Unavailable</span>}
                                                </button>
                                                <button onClick={() => handleDeleteMenuItem(item.id)} style={btnStyle("#dc2626")}>
                                                    Delete
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── TABLES TAB ── */}
                    {activeTab === "tables" && (
                        <div>
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>Add Table</h2>
                            <div style={{ display: "flex", gap: "0.75rem", marginBottom: "2rem" }}>
                                <input
                                    placeholder="Table number (e.g. 1)"
                                    type="number"
                                    value={tableNo}
                                    onChange={(e) => setTableNo(e.target.value)}
                                    style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                                />
                                <button style={btnStyle()} onClick={handleAddTable}>Add</button>
                            </div>
                            <h2 style={{ fontWeight: "700", marginBottom: "1rem", fontSize: "1.2rem" }}>All Tables ({tables.length})</h2>
                            {tables.length === 0 ? (
                                <p style={{ color: "#9ca3af" }}>No tables yet</p>
                            ) : (
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "0.75rem" }}>
                                    {tables.map((table) => (
                                        <div key={table.id} style={{
                                            backgroundColor: "#1f2937", padding: "1rem", borderRadius: "0.75rem",
                                            border: `1px solid ${table.status === "available" ? "#16a34a" : "#dc2626"}`,
                                            textAlign: "center"
                                        }}>
                                            <div style={{ fontSize: "2rem" }}><FaChair /></div>
                                            <div style={{ fontWeight: "700", fontSize: "1.1rem" }}>Table {table.tableNo}</div>
                                            <div style={{ fontSize: "0.8rem", color: table.status === "available" ? "#4ade80" : "#f87171", marginBottom: "0.5rem" }}>
                                                {table.status}
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                {table.status !== 'available' && (
                                                    <button onClick={() => handleFreeTable(table.id)} style={{ ...btnStyle("#16a34a"), fontSize: "0.8rem", padding: "0.3rem 0.75rem" }}>
                                                        Make Free
                                                    </button>
                                                )}
                                                <button onClick={() => handleDeleteTable(table.id)} style={{ ...btnStyle("#dc2626"), fontSize: "0.8rem", padding: "0.3rem 0.75rem" }}>
                                                    Delete
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── ORDERS TAB ── */}
                    {activeTab === ("orders" as any) && (
                        <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                                <h2 style={{ fontWeight: "700", fontSize: "1.2rem", display: "flex", alignItems: "center" }}><FaClipboardList style={{ marginRight: '8px' }} /> All Orders ({orders.length})</h2>
                                <button onClick={fetchAll} style={{ ...btnStyle("#374151"), display: "flex", alignItems: "center", gap: "6px" }}><FaSync /> Refresh</button>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.75rem", marginBottom: "1.5rem" }}>
                                {[
                                    { label: "Pending", status: "pending", color: "#f97316" },
                                    { label: "Preparing", status: "preparing", color: "#2563eb" },
                                    { label: "Ready", status: "ready", color: "#16a34a" },
                                    { label: "Completed", status: "completed", color: "#9333ea" },
                                ].map((stat) => (
                                    <div key={stat.status} style={{ backgroundColor: "#1f2937", padding: "0.75rem", borderRadius: "0.75rem", border: `1px solid ${stat.color}`, textAlign: "center" }}>
                                        <div style={{ fontSize: "1.5rem", fontWeight: "700", color: stat.color }}>
                                            {orders.filter((o) => o.status === stat.status).length}
                                        </div>
                                        <div style={{ fontSize: "0.8rem", color: "#9ca3af" }}>{stat.label}</div>
                                    </div>
                                ))}
                            </div>
                            {orders.length === 0 ? (
                                <p style={{ color: "#9ca3af" }}>No orders yet</p>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                    {orders.map((order) => (
                                        <div key={order.id} style={{ backgroundColor: "#1f2937", borderRadius: "0.75rem", border: "1px solid #374151", overflow: "hidden" }}>
                                            <div style={{ padding: "0.75rem 1rem", backgroundColor: "#374151", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                                                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                                                    <span style={{ fontWeight: "700" }}>Order #{order.id}</span>
                                                    {order.table && <span style={{ fontSize: "0.85rem", color: "#d1d5db" }}><FaChair style={{ verticalAlign: 'text-bottom' }} /> Table {order.table.tableNo}</span>}
                                                    <span style={{ fontSize: "0.85rem", color: "#d1d5db" }}>{order.type === "takeaway" ? <><FaShoppingBag style={{ verticalAlign: 'text-bottom' }} /> Takeaway</> : <><FaChair style={{ verticalAlign: 'text-bottom' }} /> Dine-in</>}</span>
                                                    <span style={{ fontSize: "0.85rem", color: "#d1d5db" }}><FaUser style={{ verticalAlign: 'text-bottom' }} /> {order.customer || "—"}</span>
                                                </div>
                                                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                                                    <span style={{
                                                        padding: "0.25rem 0.75rem", borderRadius: "2rem", fontSize: "0.8rem", fontWeight: "600", color: "white",
                                                        backgroundColor:
                                                            order.status === "pending" ? "#f97316" :
                                                                order.status === "preparing" ? "#2563eb" :
                                                                    order.status === "ready" ? "#16a34a" :
                                                                        order.status === "completed" ? "#9333ea" : "#4b5563",
                                                    }}>
                                                        {order.status}
                                                    </span>
                                                    <span style={{ color: "#f97316", fontWeight: "700" }}>${order.total.toFixed(2)}</span>
                                                </div>
                                            </div>
                                            <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid #374151" }}>
                                                {order.items.map((item) => (
                                                    <span key={item.id} style={{ display: "inline-block", backgroundColor: "#374151", padding: "0.2rem 0.6rem", borderRadius: "0.4rem", fontSize: "0.85rem", marginRight: "0.4rem", marginBottom: "0.3rem" }}>
                                                        x{item.quantity} {item.menuItem.name}
                                                    </span>
                                                ))}
                                            </div>
                                            {!["completed", "cancelled"].includes(order.status) && (
                                                <div style={{ padding: "0.6rem 1rem", display: "flex", gap: "0.5rem" }}>
                                                    {order.status === "pending" && <button onClick={async () => { await updateOrderStatus(order.id, "preparing"); fetchAll(); }} style={btnStyle("#2563eb")}>Start Preparing</button>}
                                                    {order.status === "preparing" && <button onClick={async () => { await updateOrderStatus(order.id, "ready"); fetchAll(); }} style={btnStyle("#16a34a")}>Mark Ready</button>}
                                                    {order.status === "ready" && <button onClick={async () => { await updateOrderStatus(order.id, "completed"); fetchAll(); }} style={btnStyle("#9333ea")}>Complete</button>}
                                                    <button onClick={async () => { if (!confirm("Cancel this order?")) return; await updateOrderStatus(order.id, "cancelled"); fetchAll(); }} style={btnStyle("#dc2626")}>Cancel</button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </PinGuard>
    );
}