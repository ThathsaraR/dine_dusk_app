import axios from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export const api = axios.create({
  baseURL: API_BASE,
});

// Tables — still on Express
export const getTables        = () => api.get("/tables");
export const updateTableStatus = (id: number, status: string) =>
    api.patch(`/tables/${id}/status`, { status });

// ── Menu — moved to Next.js routes ───────────────────────────
export const getMenuItems  = () => axios.get("/api/menu-items");
export const getCategories = () => axios.get("/api/categories");

export const createMenuItem = (data: any) =>
    axios.post("/api/menu-items", data);

export const updateMenuItem = (id: number, data: any) =>
    axios.patch(`/api/menu-items/${id}`, data);

export const deleteMenuItem = (id: number) =>
    axios.delete(`/api/menu-items/${id}`);

export const createCategory = (name: string) =>
    axios.post("/api/categories", { name });
// ─────────────────────────────────────────────────────────────

// Orders — still on Express
export const getOrders = () =>
    axios.get('/api/orders');
export const getKitchenOrders = () =>
    axios.get('/api/orders?kitchen=true');
export const createOrder = (data: any) =>
    axios.post('/api/orders', data);
export const updateOrderStatus = (id: number, status: string) =>
    axios.patch(`/api/orders?id=${id}`, { status })

// Waiter calls — still on Express
export const callWaiter       = (tableId: number) => api.post("/waiter", { tableId });
export const getWaiterCalls   = () => api.get("/waiter");
export const dismissWaiterCall = (id: number) => api.patch(`/waiter/${id}/dismiss`);

export const getIncome = () => axios.get('/api/income')
export const getOrderHistory = () => axios.get('/api/orders?history=true')