"use client";

import PinGuard from "@/components/PinGuard";
import { useEffect, useState } from "react";
import { getKitchenOrders, updateOrderStatus, getWaiterCalls, dismissWaiterCall } from "@/services/api";
import { getSocket, joinRoom } from "@/services/socket";
import toast from "react-hot-toast";
import { MdKitchen, MdCancel } from "react-icons/md";
import { FaCircle, FaBell, FaUtensils, FaChair, FaShoppingBag, FaClock, FaFire, FaCheckCircle } from "react-icons/fa";

interface OrderItem {
  id: number;
  quantity: number;
  notes: string | null;
  menuItem: { name: string; price: number };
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

export default function KitchenPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [waiterCalls, setWaiterCalls] = useState<any[]>([]);

  useEffect(() => {
    fetchOrders();
    const cleanup = setupSocket();
    return cleanup;
  }, []);

  const fetchOrders = async () => {
    try {
      const [ordersRes, callsRes] = await Promise.all([
        getKitchenOrders(),
        getWaiterCalls(),
      ]);
      setOrders(ordersRes.data);
      setWaiterCalls(callsRes.data);
    } catch {
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  const setupSocket = () => {
    const socket = getSocket();
    joinRoom("kitchen");

    socket.on("new-order", (order: Order) => {
      setOrders((prev) => {
        // Prevent duplicate if order already exists
        const exists = prev.find((o) => o.id === order.id);
        if (exists) return prev;
        return [order, ...prev];
      });
      toast.success(`🆕 New order from ${order.customer || "Customer"}!`);
    });

    socket.on("order-status-updated", (updatedOrder: Order) => {
      setOrders((prev) =>
        prev
          .map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          .filter((o) => !["completed", "cancelled"].includes(o.status))
      );
    });

    socket.on("waiter-called", (call: any) => {
      setWaiterCalls((prev) => {
        const exists = prev.find((c) => c.id === call.id);
        if (exists) return prev;
        return [...prev, call];
      });
      toast(`🔔 Table ${call.table.tableNo} needs a waiter!`, {
        duration: 8000,
        style: { background: "#f59e0b", color: "white" }
      });
    });

    socket.on("waiter-dismissed", (call: any) => {
      setWaiterCalls((prev) => prev.filter((c) => c.id !== call.id));
    });

    return () => {
      socket.off("new-order");
      socket.off("order-status-updated");
    };
  };

  const handleStatusChange = async (id: number, status: string) => {
    const order = orders.find(o => o.id === id);
    try {
      await updateOrderStatus(id, status);
      if (status === "completed" || status === "cancelled") {
        setOrders((prev) => prev.filter((o) => o.id !== id));
      } else {
        setOrders((prev) =>
          prev.map((o) => (o.id === id ? { ...o, status } : o))
        );
      }
      
      if (status === "ready" && order?.type === "takeaway") {
        toast.success(`Order ready! 📱 Notification sent to customer.`);
      } else {
        toast.success(`Order ${status}!`);
      }
    } catch {
      toast.error("Failed to update order");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending": return "#f97316";
      case "preparing": return "#2563eb";
      case "ready": return "#16a34a";
      default: return "#6b7280";
    }
  };

  const getNextAction = (status: string) => {
    switch (status) {
      case "pending": return { label: "Start Preparing", next: "preparing", color: "#2563eb" };
      case "preparing": return { label: "Mark Ready", next: "ready", color: "#16a34a" };
      case "ready": return { label: "Complete", next: "completed", color: "#9333ea" };
      default: return null;
    }
  };

  const getTimeAgo = (dateStr: string) => {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  const pending = orders.filter((o) => o.status === "pending");
  const preparing = orders.filter((o) => o.status === "preparing");
  const ready = orders.filter((o) => o.status === "ready");

  if (loading) return (
    <div style={{
      minHeight: "100vh",
      backgroundColor: "#111827",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "white",
      fontSize: "1.2rem"
    }}>
      Loading orders...
    </div>
  );

  const OrderCard = ({ order }: { order: Order }) => {
    const action = getNextAction(order.status);
    return (
      <div style={{
        backgroundColor: "#1f2937",
        borderRadius: "1rem",
        border: `2px solid ${getStatusColor(order.status)}`,
        overflow: "hidden",
        marginBottom: "1rem"
      }}>
        {/* Card Header */}
        <div style={{
          backgroundColor: getStatusColor(order.status),
          padding: "0.75rem 1rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <div>
            <span style={{ fontWeight: "700", fontSize: "1rem" }}>
              Order #{order.id}
            </span>
            {order.table && (
              <span style={{ marginLeft: "0.75rem", fontSize: "0.85rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <FaChair /> Table {order.table.tableNo}
              </span>
            )}
            {order.type === "takeaway" && (
              <span style={{ marginLeft: "0.75rem", fontSize: "0.85rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <FaShoppingBag /> Takeaway
              </span>
            )}
          </div>
          <span style={{ fontSize: "0.8rem", opacity: 0.9 }}>
            {getTimeAgo(order.createdAt)}
          </span>
        </div>

        {/* Customer */}
        <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid #374151" }}>
          <span style={{ color: "#9ca3af", fontSize: "0.85rem" }}>Customer: </span>
          <span style={{ fontWeight: "600" }}>{order.customer || "—"}</span>
        </div>

        {/* Items */}
        <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid #374151" }}>
          {order.items.map((item) => (
            <div key={item.id} style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "0.4rem",
              fontSize: "0.95rem"
            }}>
              <span>
                <span style={{ color: "#f97316", fontWeight: "700" }}>
                  x{item.quantity}
                </span>
                {" "}{item.menuItem.name}
                {item.notes && (
                  <span style={{ color: "#9ca3af", fontSize: "0.8rem" }}>
                    {" "}({item.notes})
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div style={{
          padding: "0.75rem 1rem",
          display: "flex",
          gap: "0.5rem",
          flexWrap: "wrap"
        }}>
          {action && (
            <button
              onClick={() => handleStatusChange(order.id, action.next)}
              style={{
                flex: 1,
                padding: "0.6rem",
                backgroundColor: action.color,
                color: "white",
                border: "none",
                borderRadius: "0.5rem",
                cursor: "pointer",
                fontWeight: "600",
                fontSize: "0.9rem"
              }}
            >
              {action.label}
            </button>
          )}
          <button
            onClick={() => handleStatusChange(order.id, "cancelled")}
            style={{
              padding: "0.6rem 1rem",
              backgroundColor: "#dc2626",
              color: "white",
              border: "none",
              borderRadius: "0.5rem",
              cursor: "pointer",
              fontWeight: "600",
              fontSize: "0.9rem"
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  };

  return (
    <PinGuard role="kitchen">
      <div style={{ minHeight: "100vh", backgroundColor: "#111827", color: "white" }}>
        {/* Header */}
        <div style={{
          backgroundColor: "#1f2937",
          padding: "1rem 1.5rem",
          borderBottom: "1px solid #374151",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          position: "sticky",
          top: 0,
          zIndex: 100
        }}>
          <h1 style={{ fontSize: "1.5rem", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}>
            <MdKitchen size={24} /> Kitchen Dashboard
          </h1>
          <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
            <span style={{ color: "#4ade80", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "4px" }}>
              <FaCircle size={8} /> Live
            </span>
            <a href="/" style={{ color: "#9ca3af", textDecoration: "none", fontSize: "0.9rem" }}>← Home</a>
          </div>
        </div>

        {/* Stats Bar */}
        <div style={{
          display: "flex",
          gap: "1rem",
          padding: "1rem 1.5rem",
          backgroundColor: "#1f2937",
          borderBottom: "1px solid #374151"
        }}>
          {[
            { label: "Pending", count: pending.length, color: "#f97316" },
            { label: "Preparing", count: preparing.length, color: "#2563eb" },
            { label: "Ready", count: ready.length, color: "#16a34a" },
          ].map((stat) => (
            <div key={stat.label} style={{
              backgroundColor: "#374151",
              padding: "0.5rem 1.25rem",
              borderRadius: "0.75rem",
              textAlign: "center",
              flex: 1
            }}>
              <div style={{ fontSize: "1.5rem", fontWeight: "700", color: stat.color }}>
                {stat.count}
              </div>
              <div style={{ fontSize: "0.8rem", color: "#9ca3af" }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Waiter Calls */}
        {waiterCalls.length > 0 && (
          <div style={{
            padding: "0.75rem 1.5rem",
            backgroundColor: "#f59e0b10",
            borderBottom: "1px solid #f59e0b40",
            display: "flex",
            gap: "0.75rem",
            flexWrap: "wrap",
            alignItems: "center"
          }}>
            <span style={{ color: "#f59e0b", fontWeight: "700", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "6px" }}>
              <FaBell /> Waiter Needed:
            </span>
            {waiterCalls.map((call) => (
              <div key={call.id} style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                backgroundColor: "#f59e0b20",
                border: "1px solid #f59e0b",
                padding: "0.3rem 0.75rem",
                borderRadius: "2rem"
              }}>
                <span style={{ fontSize: "0.85rem", fontWeight: "600" }}>
                  Table {call.table.tableNo}
                </span>
                <button
                  onClick={async () => {
                    await dismissWaiterCall(call.id);
                    setWaiterCalls((prev) => prev.filter((c) => c.id !== call.id));
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#f59e0b",
                    cursor: "pointer",
                    fontSize: "1rem",
                    padding: "0",
                    display: "flex",
                    alignItems: "center"
                  }}
                >
                  <MdCancel size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Orders Grid */}
        {orders.length === 0 ? (
          <div style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "50vh",
            color: "#9ca3af"
          }}>
            <div style={{ marginBottom: "1rem" }}><FaUtensils size={64} /></div>
            <p style={{ fontSize: "1.2rem" }}>No active orders</p>
            <p style={{ fontSize: "0.9rem", marginTop: "0.5rem" }}>
              New orders will appear here automatically
            </p>
          </div>
        ) : (
          <div style={{
            padding: "1.5rem",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1.5rem",
            alignItems: "start"
          }}>
            {/* Pending Column */}
            <div>
              <h2 style={{
                fontSize: "1rem",
                fontWeight: "700",
                color: "#f97316",
                marginBottom: "1rem",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}>
                <FaClock /> Pending ({pending.length})
              </h2>
              {pending.length === 0
                ? <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>No pending orders</p>
                : pending.map((o) => <OrderCard key={o.id} order={o} />)
              }
            </div>

            {/* Preparing Column */}
            <div>
              <h2 style={{
                fontSize: "1rem",
                fontWeight: "700",
                color: "#2563eb",
                marginBottom: "1rem",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}>
                <FaFire /> Preparing ({preparing.length})
              </h2>
              {preparing.length === 0
                ? <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>No orders being prepared</p>
                : preparing.map((o) => <OrderCard key={o.id} order={o} />)
              }
            </div>

            {/* Ready Column */}
            <div>
              <h2 style={{
                fontSize: "1rem",
                fontWeight: "700",
                color: "#16a34a",
                marginBottom: "1rem",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}>
                <FaCheckCircle /> Ready ({ready.length})
              </h2>
              {ready.length === 0
                ? <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>No orders ready</p>
                : ready.map((o) => <OrderCard key={o.id} order={o} />)
              }
            </div>
          </div>
        )}
      </div>
    </PinGuard>
  );
}