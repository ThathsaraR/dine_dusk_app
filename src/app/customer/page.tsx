"use client";

import { useEffect, useState, useRef } from "react";
import { getMenuItems, getCategories, getTables, createOrder, callWaiter } from "@/services/api";
import { getSocket, joinRoom } from "@/services/socket";
import { useCartStore } from "@/store/cartStore";
import toast from "react-hot-toast";
import { FaHourglassHalf, FaFire, FaCheckCircle, FaGift, FaChair, FaShoppingBag, FaUtensils, FaBell, FaReceipt, FaUser, FaPhone, FaMapMarkerAlt, FaShoppingCart } from "react-icons/fa";
import { MdCancel } from "react-icons/md";

interface Portion { id: number; label: string; price: number }
interface MenuItem {
    id: number; name: string; price: number; image: string | null;
    isAvailable: boolean; hasPortion: boolean; portions: Portion[];
    category: { id: number; name: string };
}
interface Category { id: number; name: string }
interface Table { id: number; tableNo: number; status: string }
interface CardState { selectedPortionId: number | null; qty: number }
interface ActiveOrder {
    id:     number
    status: string
    total:  number
    type:   string
    table?: { tableNo: number } | null
    items?: { id: number; quantity: number; price: number; menuItem: { name: string } }[]
    bill?:  {                          // ← add this
        billNumber: string
        subtotal:   number
        tax:        number
        total:      number
    } | null
}

const STATUS_MAP: Record<string, { icon: React.ReactNode; label: string; desc: string; color: string }> = {
    pending: { icon: <FaHourglassHalf />, label: "Order received", desc: "Your order is in the queue", color: "#f97316" },
    preparing: { icon: <FaFire />, label: "Being prepared", desc: "The kitchen is working on it", color: "#3b82f6" },
    ready: { icon: <FaCheckCircle />, label: "Ready!", desc: "Your order is ready for pickup", color: "#22c55e" },
    completed: { icon: <FaGift />, label: "Completed", desc: "Enjoy your meal!", color: "#a855f7" },
};
const STATUS_STEPS = ["pending", "preparing", "ready", "completed"];

export default function CustomerPage() {
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [tables, setTables] = useState<Table[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [showCart, setShowCart] = useState(false);
    const [customerName, setCustomerName] = useState("");
    const [tableId, setTableId] = useState("");
    const [orderType, setOrderType] = useState<"dine-in" | "takeaway">("dine-in");
    const [submitting, setSubmitting] = useState(false);
    const [cardStates, setCardStates] = useState<Record<number, CardState>>({});
    const [callingWaiter, setCallingWaiter] = useState(false);
    const [waiterCalled, setWaiterCalled] = useState(false);
    const [closingTable, setClosingTable] = useState(false);

    // add to state:
    const [takeawayDetails, setTakeawayDetails] = useState({
        name: "", phone: "", address: ""
    })
    const [showBill, setShowBill] = useState(false)
    const [bill, setBill] = useState<any>(null)

    // ── active orders tracker (multiple orders supported) ──────────────
    const [activeOrders, setActiveOrders] = useState<ActiveOrder[]>([]);
    const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
    // ───────────────────────────────────────────────────────────────────

    const { items, addItem, removeItem, updateQuantity, clearCart, getTotal } = useCartStore();

    useEffect(() => {
        fetchData();
        const socket = getSocket();
        joinRoom("customer");

        socket.on("order-status-updated", (updated: any) => {
            setActiveOrders((prev) =>
                prev.map((o) => o.id === updated.id ? { ...o, ...updated } : o)
            );
            const info = STATUS_MAP[updated.status];
            if (info) toast(info.label, { duration: 3000, icon: info.icon as any });

            // auto-clear completed orders after 8 seconds
            if (updated.status === "completed") {
                setTimeout(() => {
                    setActiveOrders((prev) => prev.filter((o) => o.id !== updated.id));
                    setExpandedOrderId((prev) => prev === updated.id ? null : prev);
                }, 8000);
            }
        });

        socket.on("table-status-updated", (updatedTable: any) => {
            setTables((prev) => prev.map((t) => t.id === updatedTable.id ? updatedTable : t));
        });

        return () => { 
            socket.off("order-status-updated");
            socket.off("table-status-updated");
        };
    }, []);

    const fetchData = async () => {
        try {
            const [menuRes, catRes, tableRes] = await Promise.all([
                getMenuItems(), getCategories(), getTables(),
            ]);
            const menu: MenuItem[] = menuRes.data;
            setMenuItems(menu);
            setCategories(catRes.data);
            setTables(tableRes.data);
            const init: Record<number, CardState> = {};
            menu.forEach((item) => {
                init[item.id] = {
                    selectedPortionId: item.hasPortion && item.portions.length > 0 ? item.portions[0].id : null,
                    qty: 1,
                };
            });
            setCardStates(init);
        } catch {
            toast.error("Failed to load menu");
        } finally {
            setLoading(false);
        }
    };

    const getCardPrice = (item: MenuItem) => {
        if (item.hasPortion && item.portions.length > 0) {
            const cs = cardStates[item.id];
            return item.portions.find((p) => p.id === cs?.selectedPortionId)?.price ?? item.portions[0].price;
        }
        return item.price;
    };

    const getPortionLabel = (item: MenuItem) => {
        if (!item.hasPortion) return null;
        const cs = cardStates[item.id];
        return item.portions.find((p) => p.id === cs?.selectedPortionId)?.label ?? null;
    };

    const handleAddToCart = (item: MenuItem) => {
        const cs = cardStates[item.id];
        const price = getCardPrice(item);
        const label = getPortionLabel(item);

        // use multiply so we can always recover the real id
        const cartKey = item.hasPortion && cs?.selectedPortionId
            ? item.id * 10000 + cs.selectedPortionId
            : item.id;

        addItem({
            menuItemId: cartKey,
            name: label ? `${item.name} (${label})` : item.name,
            price,
            quantity: cs?.qty ?? 1,
        });
        toast.success(`${item.name}${label ? ` (${label})` : ""} added!`);
    };

    const handleCallWaiter = async () => {
        if (!tableId) return toast.error("Select a table first!");
        setCallingWaiter(true);
        try {
            await callWaiter(parseInt(tableId));
            setWaiterCalled(true);
            toast.success("Waiter is on the way!");
            setTimeout(() => setWaiterCalled(false), 30000);
        } catch { toast.error("Failed to call waiter"); }
        finally { setCallingWaiter(false); }
    };

    const subscribeToPush = async (orderId: number) => {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
        
        try {
            const registration = await navigator.serviceWorker.ready;
            
            if (Notification.permission === 'default') {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') return;
            } else if (Notification.permission === 'denied') {
                return;
            }

            const urlBase64ToUint8Array = (base64String: string) => {
                const padding = '='.repeat((4 - base64String.length % 4) % 4);
                const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
                const rawData = window.atob(base64);
                const outputArray = new Uint8Array(rawData.length);
                for (let i = 0; i < rawData.length; ++i) {
                    outputArray[i] = rawData.charCodeAt(i);
                }
                return outputArray;
            };

            const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
            if (!vapidPublicKey) return;

            const subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
            });

            await fetch('/api/push-subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subscription, orderId })
            });

            toast.success("Notifications enabled for this order!");
        } catch (error) {
            console.error('Error subscribing to push:', error);
        }
    };

    const handlePlaceOrder = async () => {
        if (items.length === 0) return toast.error("Cart is empty!")

        if (orderType === "dine-in") {
            if (!customerName.trim()) return toast.error("Enter your name!")
            if (!tableId) return toast.error("Select a table!")
        }

        if (orderType === "takeaway") {
            if (!takeawayDetails.name.trim()) return toast.error("Enter your name!")
            if (!takeawayDetails.phone.trim()) return toast.error("Enter your phone number!")
            if (!takeawayDetails.address.trim()) return toast.error("Enter your address!")
        }

        setSubmitting(true)
        try {
            const res = await createOrder({
                tableId: orderType === "dine-in" ? parseInt(tableId) : null,
                customer: orderType === "dine-in" ? customerName : takeawayDetails.name,
                type: orderType,
                takeaway: orderType === "takeaway" ? takeawayDetails : undefined,
                items: items.map((i) => ({
                    menuItemId: i.menuItemId,
                    quantity: i.quantity,
                    price: i.price,
                    notes: i.notes ?? null,
                })),
            })

            const placed: ActiveOrder = {
                id: res.data.id,
                status: "pending",
                total: res.data.total,
                type: res.data.type,
                table: res.data.table,
                items: res.data.items,
                bill: res.data.bill,
            }

            setActiveOrders((prev) => [...prev, placed])
            setExpandedOrderId(placed.id)

            // show bill immediately
            if (res.data.bill) {
                setBill(res.data.bill)
                setShowBill(true)
            }

            clearCart()
            setShowCart(false)
            toast.success("Order placed!")

            if (orderType === "takeaway") {
                subscribeToPush(res.data.id);
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || "Failed to place order")
        } finally {
            setSubmitting(false)
        }
    }

    const handleCloseTable = async () => {
        if (!tableId || !confirm("Are you sure you want to request the bill and close this table?")) return;
        setClosingTable(true);
        try {
            await fetch(`http://localhost:5000/api/tables/${tableId}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "available" })
            });
            toast.success("Table closed! Your bill will be brought shortly.");
            setTableId("");
            setCustomerName("");
            setActiveOrders([]);
        } catch (err) {
            toast.error("Failed to close table");
        } finally {
            setClosingTable(false);
        }
    };

    const filteredItems = selectedCategory
        ? menuItems.filter((i) => i.category.id === selectedCategory)
        : menuItems;

    // ── styles ──────────────────────────────────────────────────
    const S = {
        app: { minHeight: "100vh", backgroundColor: "#0f0f0f", color: "#fff", fontFamily: "system-ui,-apple-system,sans-serif" } as React.CSSProperties,
        header: { backgroundColor: "#1a1a1a", padding: "14px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky" as const, top: 0, zIndex: 100, borderBottom: "0.5px solid #2a2a2a" },
        infoBar: { backgroundColor: "#1a1a1a", padding: "10px 20px", borderBottom: "0.5px solid #2a2a2a", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" as const },
        input: { background: "#222", border: "0.5px solid #333", borderRadius: "10px", padding: "8px 12px", color: "#fff", fontSize: "13px", outline: "none" } as React.CSSProperties,
        catPill: (a: boolean): React.CSSProperties => ({ padding: "6px 16px", borderRadius: "20px", border: `0.5px solid ${a ? "#f97316" : "#2a2a2a"}`, background: a ? "#f97316" : "transparent", color: a ? "#fff" : "#666", fontSize: "13px", cursor: "pointer", whiteSpace: "nowrap", fontWeight: a ? 500 : 400 }),
        card: (a: boolean): React.CSSProperties => ({ backgroundColor: "#1a1a1a", borderRadius: "14px", overflow: "hidden", border: "0.5px solid #222", opacity: a ? 1 : 0.5, display: "flex", flexDirection: "column" }),
        portionPill: (s: boolean): React.CSSProperties => ({ padding: "3px 10px", borderRadius: "10px", border: `0.5px solid ${s ? "#f97316" : "#2a2a2a"}`, background: s ? "rgba(249,115,22,0.1)" : "transparent", color: s ? "#f97316" : "#666", fontSize: "11px", cursor: "pointer" }),
        qtyBtn: { width: "26px", height: "26px", borderRadius: "50%", border: "0.5px solid #333", background: "transparent", color: "#fff", fontSize: "16px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" } as React.CSSProperties,
        addBtn: (a: boolean): React.CSSProperties => ({ width: "100%", padding: "8px", borderRadius: "10px", border: "none", background: a ? "#f97316" : "#222", color: a ? "#fff" : "#444", fontSize: "13px", fontWeight: 500, cursor: a ? "pointer" : "not-allowed", marginTop: "10px" }),
        typeBtn: (a: boolean): React.CSSProperties => ({ padding: "6px 16px", borderRadius: "20px", border: `0.5px solid ${a ? "#f97316" : "#333"}`, background: a ? "#f97316" : "transparent", color: a ? "#fff" : "#888", fontSize: "13px", cursor: "pointer", fontWeight: a ? 500 : 400 }),
    };

    if (loading) return <div style={{ ...S.app, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", color: "#555" }}>Loading menu...</div>;

    return (
        <div style={S.app}>

            {/* ── Header ── */}
            <div style={S.header}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#f97316" }} />
                    <span style={{ fontWeight: 500, fontSize: "15px" }}>Menu</span>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    {tableId && (
                        <button
                            onClick={handleCallWaiter}
                            disabled={callingWaiter || waiterCalled}
                            style={{ background: "transparent", border: `0.5px solid ${waiterCalled ? "#333" : "#f59e0b"}`, color: waiterCalled ? "#555" : "#f59e0b", padding: "6px 14px", borderRadius: "20px", fontSize: "12px", cursor: waiterCalled ? "not-allowed" : "pointer" }}
                        >
                            {waiterCalled ? <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><FaCheckCircle /> Called</span> : <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><FaBell /> Waiter</span>}
                        </button>
                    )}
                    {tableId && activeOrders.length > 0 && (
                        <button
                            onClick={handleCloseTable}
                            disabled={closingTable}
                            style={{ background: "#ef4444", border: "none", color: "#fff", padding: "6px 14px", borderRadius: "20px", fontSize: "12px", cursor: closingTable ? "not-allowed" : "pointer", fontWeight: 500 }}
                        >
                            {closingTable ? "Closing..." : "Request Bill & Leave"}
                        </button>
                    )}
                    <button
                        onClick={() => setShowCart(!showCart)}
                        style={{ background: items.length > 0 ? "#f97316" : "#222", border: "none", color: "#fff", padding: "7px 16px", borderRadius: "20px", fontSize: "13px", fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}
                    >
                        <FaShoppingCart />
                        {items.length > 0 && (
                            <span style={{ background: "rgba(255,255,255,0.25)", borderRadius: "10px", padding: "1px 7px", fontSize: "11px" }}>
                                {items.reduce((s, i) => s + i.quantity, 0)}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* ── Active orders pill strip ── */}
            {activeOrders.length > 0 && (
                <div style={{ backgroundColor: "#111", borderBottom: "0.5px solid #1e1e1e", padding: "8px 20px", display: "flex", gap: "8px", overflowX: "auto" }}>
                    {activeOrders.map((order) => {
                        const info = STATUS_MAP[order.status] ?? STATUS_MAP.pending;
                        const isOpen = expandedOrderId === order.id;
                        return (
                            <button
                                key={order.id}
                                onClick={() => setExpandedOrderId(isOpen ? null : order.id)}
                                style={{
                                    display: "flex", alignItems: "center", gap: "6px",
                                    padding: "5px 12px", borderRadius: "20px",
                                    border: `0.5px solid ${info.color}`,
                                    background: isOpen ? `${info.color}18` : "transparent",
                                    color: info.color, fontSize: "12px", cursor: "pointer",
                                    whiteSpace: "nowrap", flexShrink: 0,
                                }}
                            >
                                <span>{info.icon}</span>
                                <span>Order #{order.id}</span>
                                <span style={{ opacity: 0.6 }}>·</span>
                                <span style={{ opacity: 0.8 }}>{info.label}</span>
                                <span style={{ marginLeft: "2px", opacity: 0.5 }}>{isOpen ? "▲" : "▼"}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* ── Expanded order tracker panel ── */}
            {expandedOrderId !== null && (() => {
                const order = activeOrders.find((o) => o.id === expandedOrderId);
                if (!order) return null;
                const info = STATUS_MAP[order.status] ?? STATUS_MAP.pending;
                const stepIdx = STATUS_STEPS.indexOf(order.status);

                return (
                    <div style={{ backgroundColor: "#1a1a1a", borderBottom: "0.5px solid #2a2a2a", padding: "16px 20px" }}>
                        {/* tracker header */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <div style={{ width: 36, height: 36, borderRadius: "50%", border: `1.5px solid ${info.color}`, background: `${info.color}18`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px" }}>
                                    {info.icon}
                                </div>
                                <div>
                                    <p style={{ fontWeight: 500, fontSize: "14px", margin: 0 }}>{info.label}</p>
                                    <p style={{ color: "#555", fontSize: "12px", margin: 0 }}>{info.desc}</p>
                                </div>
                            </div>
                            <button onClick={() => setExpandedOrderId(null)} style={{ background: "none", border: "none", color: "#444", fontSize: "18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><MdCancel size={20} /></button>
                        </div>

                        {/* progress bar */}
                        <div style={{ display: "flex", alignItems: "center", marginBottom: "14px" }}>
                            {STATUS_STEPS.map((step, i) => (
                                <div key={step} style={{ display: "flex", alignItems: "center", flex: i < STATUS_STEPS.length - 1 ? 1 : 0 }}>
                                    <div style={{
                                        width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                                        background: i <= stepIdx ? info.color : "#222",
                                        border: `0.5px solid ${i <= stepIdx ? info.color : "#333"}`,
                                        display: "flex", alignItems: "center", justifyContent: "center",
                                        fontSize: "11px", fontWeight: 500, color: "#fff",
                                        transition: "background 0.4s",
                                    }}>
                                        {i < stepIdx ? "✓" : i + 1}
                                    </div>
                                    {i < STATUS_STEPS.length - 1 && (
                                        <div style={{ flex: 1, height: 2, background: i < stepIdx ? info.color : "#222", transition: "background 0.4s" }} />
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* order items */}
                        <div style={{ background: "#111", borderRadius: "10px", padding: "10px 14px", marginBottom: "10px" }}>
                            <p style={{ fontSize: "11px", color: "#444", letterSpacing: "0.06em", marginBottom: "8px", textTransform: "uppercase" }}>
                                Order #{order.id} · {order.type === "takeaway" ? "Takeaway" : `Table ${order.table?.tableNo}`}
                            </p>
                            {order.items?.map((item) => (
                                <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" }}>
                                    <span style={{ color: "#aaa" }}>×{item.quantity} {item.menuItem?.name}</span>
                                    <span style={{ color: info.color }}>LKR {(item.price * item.quantity).toFixed(2)}</span>
                                </div>
                            ))}
                            <div style={{ borderTop: "0.5px solid #222", marginTop: "8px", paddingTop: "8px", display: "flex", justifyContent: "space-between", fontWeight: 500, fontSize: "13px" }}>
                                <span>Total</span>
                                <span style={{ color: info.color }}>LKR {order.total?.toFixed(2)}</span>
                            </div>
                        </div>

                        {/* waiter call button */}
                        {order.status !== "completed" && order.type === "dine-in" && (
                            <button
                                onClick={handleCallWaiter}
                                disabled={callingWaiter || waiterCalled}
                                style={{ width: "100%", padding: "9px", border: `0.5px solid ${waiterCalled ? "#333" : "#f59e0b"}`, borderRadius: "10px", background: "transparent", color: waiterCalled ? "#555" : "#f59e0b", fontSize: "13px", cursor: waiterCalled ? "not-allowed" : "pointer" }}
                            >
                                {waiterCalled ? <span style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}><FaCheckCircle /> Waiter called</span> : <span style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}><FaBell /> Call waiter</span>}
                            </button>
                        )}

                        {/* auto-clear notice when completed */}
                        {order.status === "completed" && (
                            <p style={{ textAlign: "center", fontSize: "12px", color: "#555", marginTop: "8px" }}>
                                This order will clear automatically in a few seconds
                            </p>
                        )}
                    </div>
                );
            })()}

            {/* ── Order type + name + table ── */}
            {/* ── Order type + customer info ── */}
            <div style={S.infoBar}>
                <button style={S.typeBtn(orderType === "dine-in")} onClick={() => setOrderType("dine-in")}><span style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}><FaChair /> Dine in</span></button>
                <button style={S.typeBtn(orderType === "takeaway")} onClick={() => setOrderType("takeaway")}><span style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}><FaShoppingBag /> Takeaway</span></button>
            </div>

            {orderType === "dine-in" && (
                <div style={{ ...S.infoBar, borderTop: "none" }}>
                    <input
                        placeholder="Your name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        style={{ ...S.input, flex: 1, minWidth: "120px" }}
                    />
                    <select value={tableId} onChange={(e) => setTableId(e.target.value)} style={{ ...S.input, minWidth: "130px" }}>
                        <option value="">Select table</option>
                        {tables.filter((t) => t.status === "available" || t.id.toString() === tableId).map((t) => (
                            <option key={t.id} value={t.id}>Table {t.tableNo}</option>
                        ))}
                    </select>
                </div>
            )}

            {orderType === "takeaway" && (
                <div style={{ backgroundColor: "#1a1a1a", padding: "12px 20px", borderBottom: "0.5px solid #2a2a2a", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <input
                        placeholder="Full name *"
                        value={takeawayDetails.name}
                        onChange={(e) => setTakeawayDetails(p => ({ ...p, name: e.target.value }))}
                        style={S.input}
                    />
                    <input
                        placeholder="Phone number * (e.g. 0771234567)"
                        value={takeawayDetails.phone}
                        onChange={(e) => setTakeawayDetails(p => ({ ...p, phone: e.target.value }))}
                        style={S.input}
                        type="tel"
                    />
                    <input
                        placeholder="Delivery address *"
                        value={takeawayDetails.address}
                        onChange={(e) => setTakeawayDetails(p => ({ ...p, address: e.target.value }))}
                        style={S.input}
                    />
                </div>
            )}

            {/* ── Category pills ── */}
            <div style={{ display: "flex", gap: "8px", padding: "12px 20px", overflowX: "auto", borderBottom: "0.5px solid #1e1e1e" }}>
                <button style={S.catPill(selectedCategory === null)} onClick={() => setSelectedCategory(null)}>All</button>
                {categories.map((cat) => (
                    <button key={cat.id} style={S.catPill(selectedCategory === cat.id)} onClick={() => setSelectedCategory(cat.id)}>
                        {cat.name}
                    </button>
                ))}
            </div>

            {/* ── Menu grid ── */}
            <div style={{ padding: "20px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(200px, 100%), 1fr))", gap: "12px" }}>
                {filteredItems.length === 0 ? (
                    <p style={{ color: "#444", gridColumn: "1/-1", textAlign: "center", padding: "3rem 0" }}>No items in this category</p>
                ) : (
                    filteredItems.map((item) => {
                        const cs = cardStates[item.id] ?? { selectedPortionId: null, qty: 1 };
                        const price = getCardPrice(item);
                        return (
                            <div key={item.id} style={S.card(item.isAvailable)}>
                                {/* image */}
                                <div style={{ height: 110, background: "#222", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2.5rem", position: "relative", overflow: "hidden" }}>
                                    {item.image
                                        ? <img src={item.image} alt={item.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                        : <span><FaUtensils size={40} color="#555" /></span>
                                    }
                                    <span style={{ position: "absolute", top: 8, left: 8, background: "rgba(0,0,0,0.65)", color: "#ccc", fontSize: "10px", padding: "3px 8px", borderRadius: "8px" }}>
                                        {item.category.name}
                                    </span>
                                </div>
                                {/* body */}
                                <div style={{ padding: "12px", flex: 1, display: "flex", flexDirection: "column", gap: "8px" }}>
                                    <p style={{ fontSize: "14px", fontWeight: 500, color: item.isAvailable ? "#fff" : "#444" }}>{item.name}</p>

                                    {/* portions */}
                                    {item.hasPortion && item.portions.length > 0 && (
                                        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                            {item.portions.map((pt) => (
                                                <button
                                                    key={pt.id}
                                                    style={S.portionPill(cs.selectedPortionId === pt.id)}
                                                    onClick={() => item.isAvailable && setCardStates((prev) => ({ ...prev, [item.id]: { ...prev[item.id], selectedPortionId: pt.id } }))}
                                                >
                                                    {pt.label} · LKR {pt.price.toFixed(0)}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {/* price + qty */}
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto" }}>
                                        <span style={{ fontSize: "15px", fontWeight: 500, color: item.isAvailable ? "#f97316" : "#444" }}>
                                            LKR {price.toFixed(2)}
                                        </span>
                                        {item.isAvailable && (
                                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                <button style={S.qtyBtn} onClick={() => setCardStates((p) => ({ ...p, [item.id]: { ...p[item.id], qty: Math.max(1, cs.qty - 1) } }))}>−</button>
                                                <span style={{ fontSize: "13px", minWidth: "16px", textAlign: "center" }}>{cs.qty}</span>
                                                <button style={S.qtyBtn} onClick={() => setCardStates((p) => ({ ...p, [item.id]: { ...p[item.id], qty: cs.qty + 1 } }))}>+</button>
                                            </div>
                                        )}
                                    </div>

                                    <button style={S.addBtn(item.isAvailable)} onClick={() => item.isAvailable && handleAddToCart(item)} disabled={!item.isAvailable}>
                                        {item.isAvailable ? "Add to order" : "Unavailable"}
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* ── Sticky bottom order bar ── */}
            {items.length > 0 && !showCart && (
                <div style={{ position: "sticky", bottom: 0, background: "#1a1a1a", borderTop: "0.5px solid #2a2a2a", padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                        <p style={{ fontSize: "12px", color: "#555", marginBottom: "2px" }}>{items.reduce((s, i) => s + i.quantity, 0)} items</p>
                        <p style={{ fontSize: "16px", fontWeight: 500 }}>LKR {getTotal().toFixed(2)}</p>
                    </div>
                    <button onClick={() => setShowCart(true)} style={{ background: "#f97316", border: "none", color: "#fff", padding: "10px 22px", borderRadius: "20px", fontSize: "14px", fontWeight: 500, cursor: "pointer" }}>
                        View order →
                    </button>
                </div>
            )}

            {/* ── Cart sidebar ── */}
            {showCart && (
                <div style={{ position: "fixed", top: 0, right: 0, width: "min(360px,100vw)", height: "100vh", background: "#1a1a1a", borderLeft: "0.5px solid #2a2a2a", zIndex: 200, display: "flex", flexDirection: "column" }}>
                    <div style={{ padding: "16px 20px", borderBottom: "0.5px solid #2a2a2a", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 500, fontSize: "15px" }}>Your order</span>
                        <button onClick={() => setShowCart(false)} style={{ background: "none", border: "none", color: "#555", fontSize: "20px", cursor: "pointer", display: "flex", alignItems: "center" }}><MdCancel size={20} /></button>
                    </div>

                    {items.length === 0 ? (
                        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#444", fontSize: "14px" }}>Cart is empty</div>
                    ) : (
                        <>
                            <div style={{ flex: 1, overflowY: "auto", padding: "16px" }}>
                                {items.map((item) => (
                                    <div key={item.menuItemId} style={{ background: "#222", borderRadius: "12px", padding: "12px", marginBottom: "10px" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                                            <span style={{ fontSize: "14px", fontWeight: 500 }}>{item.name}</span>
                                            <span style={{ color: "#f97316", fontSize: "14px" }}>LKR {(item.price * item.quantity).toFixed(2)}</span>
                                        </div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <button onClick={() => updateQuantity(item.menuItemId, item.quantity - 1)} style={S.qtyBtn}>−</button>
                                            <span style={{ fontSize: "13px", minWidth: "20px", textAlign: "center" }}>{item.quantity}</span>
                                            <button onClick={() => updateQuantity(item.menuItemId, item.quantity + 1)} style={S.qtyBtn}>+</button>
                                            <button onClick={() => removeItem(item.menuItemId)} style={{ marginLeft: "auto", background: "none", border: "none", color: "#555", fontSize: "12px", cursor: "pointer" }}>Remove</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div style={{ padding: "16px 20px", borderTop: "0.5px solid #2a2a2a" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "14px" }}>
                                    <span style={{ color: "#888", fontSize: "14px" }}>Total</span>
                                    <span style={{ color: "#f97316", fontWeight: 500, fontSize: "16px" }}>LKR {getTotal().toFixed(2)}</span>
                                </div>
                                <button
                                    onClick={handlePlaceOrder}
                                    disabled={submitting}
                                    style={{ width: "100%", padding: "12px", background: submitting ? "#333" : "#f97316", border: "none", borderRadius: "12px", color: "#fff", fontSize: "15px", fontWeight: 500, cursor: submitting ? "not-allowed" : "pointer" }}
                                >
                                    {submitting ? "Placing order..." : "Place order"}
                                </button>
                            </div>
                        </>
                    )}
                </div>
            )}
            {/* ── Bill modal ── */}
    {showBill && bill && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
            <div style={{ background: "#1a1a1a", borderRadius: "16px", padding: "24px", width: "100%", maxWidth: "360px", border: "0.5px solid #2a2a2a" }}>
                <div style={{ textAlign: "center", marginBottom: "20px" }}>
                    <div style={{ fontSize: "2rem", marginBottom: "8px", display: "flex", justifyContent: "center", color: "#f97316" }}><FaReceipt /></div>
                    <h2 style={{ fontWeight: 600, fontSize: "18px", margin: 0 }}>Order Confirmed</h2>
                    <p style={{ color: "#555", fontSize: "13px", marginTop: "4px" }}>Your order has been received</p>
                </div>
                <div style={{ background: "#111", borderRadius: "10px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: "#666", fontSize: "12px" }}>Bill number</span>
                    <span style={{ fontWeight: 600, fontSize: "15px", color: "#f97316" }}>{bill.billNumber}</span>
                </div>
                {bill.order?.type === "takeaway" && bill.order?.takeaway && (
                    <div style={{ background: "#111", borderRadius: "10px", padding: "12px 16px", marginBottom: "16px" }}>
                        <p style={{ fontSize: "11px", color: "#555", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Delivery details</p>
                        <p style={{ fontSize: "13px", color: "#ccc", margin: "0 0 4px", display: "flex", alignItems: "center", gap: "6px" }}><FaUser color="#888" /> {bill.order.takeaway.name}</p>
                        <p style={{ fontSize: "13px", color: "#ccc", margin: "0 0 4px", display: "flex", alignItems: "center", gap: "6px" }}><FaPhone color="#888" /> {bill.order.takeaway.phone}</p>
                        <p style={{ fontSize: "13px", color: "#ccc", margin: 0, display: "flex", alignItems: "center", gap: "6px" }}><FaMapMarkerAlt color="#888" /> {bill.order.takeaway.address}</p>
                    </div>
                )}
                <div style={{ background: "#111", borderRadius: "10px", padding: "12px 16px", marginBottom: "16px" }}>
                    <p style={{ fontSize: "11px", color: "#555", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Items</p>
                    {bill.order?.items?.map((item: any) => (
                        <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" }}>
                            <span style={{ color: "#aaa" }}>×{item.quantity} {item.menuItem?.name}</span>
                            <span style={{ color: "#fff" }}>LKR {(item.price * item.quantity).toFixed(2)}</span>
                        </div>
                    ))}
                    {bill.tax > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginTop: "8px", color: "#666" }}>
                            <span>Tax</span>
                            <span>LKR {bill.tax.toFixed(2)}</span>
                        </div>
                    )}
                    <div style={{ borderTop: "0.5px solid #222", marginTop: "8px", paddingTop: "8px", display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                        <span>Total</span>
                        <span style={{ color: "#f97316" }}>LKR {bill.total.toFixed(2)}</span>
                    </div>
                </div>
                {bill.order?.type === "takeaway" && (
                    <p style={{ fontSize: "12px", color: "#555", textAlign: "center", marginBottom: "16px" }}>
                        A confirmation SMS has been sent to {bill.order?.takeaway?.phone}
                    </p>
                )}
                <button
                    onClick={() => setShowBill(false)}
                    style={{ width: "100%", padding: "12px", background: "#f97316", border: "none", borderRadius: "12px", color: "#fff", fontSize: "14px", fontWeight: 500, cursor: "pointer" }}
                >
                    Got it, track my order
                </button>
            </div>
        </div>
    )}
</div> 
    )
}