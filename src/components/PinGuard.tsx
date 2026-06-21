"use client";

import { useState, useEffect } from "react";
import { FaUtensils, FaTools, FaArrowLeft } from "react-icons/fa";

const PINS: Record<string, string> = {
  kitchen: "1234",
  admin: "9999",
};

export default function PinGuard({
  role,
  children,
}: {
  role: "kitchen" | "admin";
  children: React.ReactNode;
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem(`pin_${role}`);
    if (stored === PINS[role]) setUnlocked(true);
  }, [role]);

  const handleNumber = (num: string) => {
    if (pin.length >= 4) return;
    const newPin = pin + num;
    setPin(newPin);
    setError(false);

    if (newPin.length === 4) {
      if (newPin === PINS[role]) {
        sessionStorage.setItem(`pin_${role}`, newPin);
        setUnlocked(true);
      } else {
        setShake(true);
        setError(true);
        setTimeout(() => {
          setPin("");
          setShake(false);
        }, 600);
      }
    }
  };

  const handleDelete = () => {
    setPin((p) => p.slice(0, -1));
    setError(false);
  };

  if (unlocked) return <>{children}</>;

  return (
    <div style={{
      minHeight: "100vh",
      backgroundColor: "#111827",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      color: "white",
      fontFamily: "system-ui, sans-serif"
    }}>
      {/* Icon */}
      <div style={{
        width: "72px", height: "72px",
        backgroundColor: role === "kitchen" ? "#2563eb20" : "#9333ea20",
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "2rem",
        marginBottom: "1rem"
      }}>
        {role === "kitchen" ? <FaUtensils /> : <FaTools />}
      </div>

      <h1 style={{ fontSize: "1.5rem", fontWeight: "700", marginBottom: "0.25rem" }}>
        {role === "kitchen" ? "Kitchen Access" : "Admin Access"}
      </h1>
      <p style={{ color: "#6b7280", marginBottom: "2rem", fontSize: "0.9rem" }}>
        Enter your PIN to continue
      </p>

      {/* PIN Dots */}
      <div style={{
        display: "flex",
        gap: "1rem",
        marginBottom: "2rem",
        animation: shake ? "shake 0.4s ease" : "none"
      }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={{
            width: "18px", height: "18px",
            borderRadius: "50%",
            border: `2px solid ${error ? "#ef4444" : role === "kitchen" ? "#2563eb" : "#9333ea"}`,
            backgroundColor: pin.length > i
              ? (error ? "#ef4444" : role === "kitchen" ? "#2563eb" : "#9333ea")
              : "transparent",
            transition: "background-color 0.15s"
          }} />
        ))}
      </div>

      {error && (
        <p style={{ color: "#ef4444", fontSize: "0.85rem", marginBottom: "1rem" }}>
          Incorrect PIN. Try again.
        </p>
      )}

      {/* Number Pad */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: "0.75rem",
        marginBottom: "1.5rem"
      }}>
        {["1","2","3","4","5","6","7","8","9","","0","⌫"].map((key, i) => (
          <button
            key={i}
            onClick={() => key === "⌫" ? handleDelete() : key !== "" ? handleNumber(key) : null}
            style={{
              width: "72px", height: "72px",
              borderRadius: "50%",
              border: "1px solid #374151",
              backgroundColor: key === "" ? "transparent" : key === "⌫" ? "#374151" : "#1f2937",
              color: "white",
              fontSize: key === "⌫" ? "1.25rem" : "1.5rem",
              fontWeight: "600",
              cursor: key === "" ? "default" : "pointer",
              transition: "background-color 0.15s"
            }}
            onMouseEnter={(e) => {
              if (key !== "") e.currentTarget.style.backgroundColor = "#374151";
            }}
            onMouseLeave={(e) => {
              if (key !== "" && key !== "⌫") e.currentTarget.style.backgroundColor = "#1f2937";
              if (key === "⌫") e.currentTarget.style.backgroundColor = "#374151";
            }}
          >
            {key}
          </button>
        ))}
      </div>

      <a href="/" style={{ color: "#6b7280", fontSize: "0.85rem", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px" }}>
        <FaArrowLeft /> Back to Home
      </a>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-8px); }
          80% { transform: translateX(8px); }
        }
      `}</style>
    </div>
  );
}