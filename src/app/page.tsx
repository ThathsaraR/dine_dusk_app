"use client";

import Link from "next/link";
import { FaUserAlt, FaTools, FaArrowRight } from "react-icons/fa";
import { MdKitchen } from "react-icons/md";

export default function Home() {
  return (
    <main style={{
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#111827",
      color: "white",
      padding: "1.5rem",
      fontFamily: "system-ui, sans-serif"
    }}>
      {/* Logo */}
      <img
        src="/logo.jpg"
        alt="Dine x Dusk"
        style={{
          width: "120px",
          height: "120px",
          borderRadius: "50%",
          objectFit: "cover",
          marginBottom: "1.5rem",
          boxShadow: "0 0 40px rgba(249,115,22,0.3)",
          border: "3px solid #f97316"
        }}
      />

      <h1 style={{ fontSize: "clamp(1.5rem, 5vw, 2.5rem)", fontWeight: "800", marginBottom: "0.5rem", textAlign: "center" }}>
        Dine & Dusk
      </h1>
      <p style={{ color: "#6b7280", marginBottom: "3rem", textAlign: "center", fontSize: "1rem" }}>
        Smart ordering & table management
      </p>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        gap: "1rem",
        width: "100%",
        maxWidth: "800px"
      }}>
        {[
          {
            href: "/customer",
            icon: <FaUserAlt size={28} color="#f97316" />,
            title: "Customer",
            desc: "Browse menu & place orders",
            color: "#f97316",
            shadow: "rgba(249,115,22,0.3)"
          },
          {
            href: "/kitchen",
            icon: <MdKitchen size={32} color="#2563eb" />,
            title: "Kitchen",
            desc: "View & manage incoming orders",
            color: "#2563eb",
            shadow: "rgba(37,99,235,0.3)"
          },
          {
            href: "/admin",
            icon: <FaTools size={28} color="#9333ea" />,
            title: "Admin",
            desc: "Manage menu, tables & orders",
            color: "#9333ea",
            shadow: "rgba(147,51,234,0.3)"
          },
        ].map((portal) => (
          <Link key={portal.href} href={portal.href} style={{ textDecoration: "none" }}>
            <div style={{
              backgroundColor: "#1f2937",
              border: `1px solid ${portal.color}40`,
              padding: "2rem 1.5rem",
              borderRadius: "1.25rem",
              textAlign: "center",
              cursor: "pointer",
              transition: "transform 0.2s",
              boxShadow: `0 4px 24px ${portal.shadow}`,
            }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = "translateY(-4px)")}
              onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}
            >
              <div style={{
                width: "64px", height: "64px",
                backgroundColor: `${portal.color}20`,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 1rem"
              }}>
                {portal.icon}
              </div>
              <h2 style={{ fontSize: "1.25rem", fontWeight: "700", color: "white", marginBottom: "0.4rem" }}>
                {portal.title}
              </h2>
              <p style={{ color: "#6b7280", fontSize: "0.875rem" }}>{portal.desc}</p>
              <div style={{
                marginTop: "1.25rem",
                backgroundColor: portal.color,
                color: "white",
                padding: "0.5rem 1.5rem",
                borderRadius: "2rem",
                fontSize: "0.875rem",
                fontWeight: "600",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem"
              }}>
                Open <FaArrowRight size={12} />
              </div>
            </div>
          </Link>
        ))}
      </div>


      <p style={{ color: "#374151", fontSize: "0.75rem", marginTop: "3rem" }}>
        Dine & Dusk v1.0
      </p>
    </main>
  );
}