"use client";

import { useEffect, useState } from "react";
import { getOrders } from "@/services/api";
import { getSocket, joinRoom } from "@/services/socket";
import { FaShoppingBag, FaHourglassHalf, FaCheckCircle } from "react-icons/fa";

interface Order {
  id: number;
  customer: string | null;
  status: string;
  type: string;
}

export default function TakeawayDisplay() {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    fetchOrders();
    const socket = getSocket();
    joinRoom("admin");

    socket.on("new-order", (order: Order) => {
      if (order.type === "takeaway") {
        setOrders((prev: Order[]) => {
          const exists = prev.find((o: Order) => o.id === order.id);
          if (exists) return prev;
          return [order, ...prev];
        });
      }
    });

    socket.on("order-status-updated", (updated: Order) => {
      if (updated.type === "takeaway") {
        setOrders((prev: Order[]) =>
          prev.map((o: Order) => (o.id === updated.id ? updated : o))
        );
      }
    });

    return () => {
      socket.off("new-order");
      socket.off("order-status-updated");
    };
  }, []);

  const fetchOrders = async () => {
    try {
      const res = await getOrders();
      const takeaway = res.data.filter(
        (o: Order) =>
          o.type === "takeaway" &&
          !["completed", "cancelled"].includes(o.status)
      );
      setOrders(takeaway);
    } catch {
      console.error("Failed to load orders");
    }
  };

  const preparing = orders.filter(
    (o: Order) => o.status === "pending" || o.status === "preparing"
  );
  const ready = orders.filter((o: Order) => o.status === "ready");

  return (
    <div style={{
      minHeight: "100vh",
      backgroundColor: "#0f172a",
      color: "white",
      fontFamily: "system-ui, sans-serif",
      padding: "2rem"
    }}>
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "3rem" }}>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", fontWeight: "900", color: "#f97316", display: "flex", alignItems: "center", justifyContent: "center", gap: "12px" }}>
          <FaShoppingBag /> Takeaway Orders
        </h1>
        <p style={{ color: "#64748b", fontSize: "1.1rem", marginTop: "0.5rem" }}>
          Check your order status below
        </p>
        <div style={{ color: "#334155", marginTop: "0.5rem", fontSize: "0.9rem" }}>
          <Clock />
        </div>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "2rem",
        maxWidth: "1200px",
        margin: "0 auto"
      }}>
        {/* Preparing Column */}
        <div>
          <div style={{
            backgroundColor: "#f9731620",
            border: "2px solid #f97316",
            borderRadius: "1rem",
            padding: "1rem 1.5rem",
            marginBottom: "1rem",
            textAlign: "center"
          }}>
            <h2 style={{ fontSize: "1.5rem", fontWeight: "800", color: "#f97316", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <FaHourglassHalf /> Preparing
            </h2>
          </div>

          {preparing.length === 0 ? (
            <p style={{ color: "#475569", textAlign: "center", fontSize: "1.1rem", marginTop: "2rem" }}>
              No orders preparing
            </p>
          ) : (
            preparing.map((order: Order) => (
              <div key={order.id} style={{
                backgroundColor: "#1e293b",
                border: "1px solid #f9731640",
                borderRadius: "1rem",
                padding: "1.5rem",
                marginBottom: "1rem",
                textAlign: "center"
              }}>
                <div style={{ fontSize: "2.5rem", fontWeight: "900", color: "#f97316" }}>
                  #{order.id}
                </div>
                {order.customer && (
                  <div style={{ color: "#94a3b8", marginTop: "0.25rem", fontSize: "1.1rem" }}>
                    {order.customer}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Ready Column */}
        <div>
          <div style={{
            backgroundColor: "#16a34a20",
            border: "2px solid #16a34a",
            borderRadius: "1rem",
            padding: "1rem 1.5rem",
            marginBottom: "1rem",
            textAlign: "center"
          }}>
            <h2 style={{ fontSize: "1.5rem", fontWeight: "800", color: "#16a34a", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <FaCheckCircle /> Ready for Pickup
            </h2>
          </div>

          {ready.length === 0 ? (
            <p style={{ color: "#475569", textAlign: "center", fontSize: "1.1rem", marginTop: "2rem" }}>
              No orders ready yet
            </p>
          ) : (
            ready.map((order: Order) => (
              <div key={order.id} style={{
                backgroundColor: "#1e293b",
                border: "2px solid #16a34a",
                borderRadius: "1rem",
                padding: "1.5rem",
                marginBottom: "1rem",
                textAlign: "center",
                boxShadow: "0 0 20px rgba(22,163,74,0.2)"
              }}>
                <div style={{ fontSize: "2.5rem", fontWeight: "900", color: "#16a34a" }}>
                  #{order.id}
                </div>
                {order.customer && (
                  <div style={{ color: "#94a3b8", marginTop: "0.25rem", fontSize: "1.1rem" }}>
                    {order.customer}
                  </div>
                )}
                <div style={{
                  marginTop: "0.75rem",
                  backgroundColor: "#16a34a",
                  color: "white",
                  padding: "0.4rem 1rem",
                  borderRadius: "2rem",
                  fontSize: "0.9rem",
                  fontWeight: "700",
                  display: "inline-block"
                }}>
                  Please Collect
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function Clock() {
  const [time, setTime] = useState("");

  useEffect(() => {
    const update = () => setTime(new Date().toLocaleTimeString());
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return <span>{time}</span>;
}