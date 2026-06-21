'use client'
import { useEffect, useState } from 'react'
import { getIncome, getOrderHistory } from '@/services/api'
import toast from 'react-hot-toast'
import { FaShoppingBag, FaChair, FaUser, FaPhone } from 'react-icons/fa'

export default function IncomeTab() {
    const [data, setData]       = useState<any>(null)
    const [history, setHistory] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [filter, setFilter]   = useState<'all' | 'dine-in' | 'takeaway'>('all')

    useEffect(() => {
        Promise.all([getIncome(), getOrderHistory()])
            .then(([inc, hist]) => {
                setData(inc.data)
                setHistory(hist.data)
            })
            .catch(() => toast.error('Failed to load income data'))
            .finally(() => setLoading(false))
    }, [])

    if (loading) return <p style={{ color: '#9ca3af' }}>Loading...</p>
    if (!data)   return <p style={{ color: '#9ca3af' }}>No data</p>

    const card = (label: string, value: string, color = '#f97316') => (
        <div style={{ backgroundColor: '#111827', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #374151', textAlign: 'center' }}>
            <div style={{ fontSize: '1.4rem', fontWeight: 700, color }}>{value}</div>
            <div style={{ fontSize: '0.8rem', color: '#9ca3af', marginTop: '4px' }}>{label}</div>
        </div>
    )

    const filteredHistory = history.filter((o) => filter === 'all' ? true : o.type === filter)

    return (
        <div>
            {/* summary cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '1.5rem' }}>
                {card('Total income',    `LKR ${data.totalIncome.toFixed(2)}`)}
                {card('Dine-in income',  `LKR ${data.dineInIncome.toFixed(2)}`,   '#3b82f6')}
                {card('Takeaway income', `LKR ${data.takeawayIncome.toFixed(2)}`, '#22c55e')}
                {card('Total orders',    data.totalOrders,    '#a855f7')}
                {card('Dine-in orders',  data.dineInOrders,   '#3b82f6')}
                {card('Takeaway orders', data.takeawayOrders, '#22c55e')}
            </div>

            {/* daily chart — simple bar */}
            <div style={{ backgroundColor: '#111827', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #374151', marginBottom: '1.5rem' }}>
                <p style={{ fontSize: '0.85rem', color: '#9ca3af', marginBottom: '0.75rem' }}>Last 7 days</p>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '80px' }}>
                    {data.dailyIncome.map((d: any) => {
                        const max = Math.max(...data.dailyIncome.map((x: any) => x.amount), 1)
                        const pct = (d.amount / max) * 100
                        return (
                            <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                                <span style={{ fontSize: '9px', color: '#555' }}>
                                    {d.amount > 0 ? `${(d.amount/1000).toFixed(1)}k` : ''}
                                </span>
                                <div style={{ width: '100%', height: `${Math.max(pct, 4)}%`, background: '#f97316', borderRadius: '3px 3px 0 0', opacity: d.amount > 0 ? 1 : 0.2 }} />
                                <span style={{ fontSize: '9px', color: '#555' }}>
                                    {new Date(d.date).toLocaleDateString('en', { weekday: 'short' })}
                                </span>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* order history */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ fontWeight: 700, fontSize: '1.1rem' }}>Order history ({filteredHistory.length})</h2>
                <div style={{ display: 'flex', gap: '6px' }}>
                    {(['all', 'dine-in', 'takeaway'] as const).map((f) => (
                        <button key={f} onClick={() => setFilter(f)} style={{ padding: '4px 12px', borderRadius: '20px', border: `1px solid ${filter === f ? '#f97316' : '#374151'}`, background: filter === f ? '#f97316' : 'transparent', color: 'white', fontSize: '12px', cursor: 'pointer' }}>
                            {f === 'all' ? 'All' : f === 'dine-in' ? 'Dine-in' : 'Takeaway'}
                        </button>
                    ))}
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {filteredHistory.length === 0
                    ? <p style={{ color: '#9ca3af' }}>No orders yet</p>
                    : filteredHistory.map((order) => (
                        <div key={order.id} style={{ backgroundColor: '#1f2937', borderRadius: '0.75rem', border: '1px solid #374151', overflow: 'hidden' }}>
                            <div style={{ padding: '0.6rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 600 }}>#{order.id}</span>
                                    <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                                        {order.type === 'takeaway' ? <FaShoppingBag style={{ verticalAlign: 'middle' }} /> : <FaChair style={{ verticalAlign: 'middle' }} />} {order.type}
                                    </span>
                                    <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                                        <FaUser style={{ verticalAlign: 'middle' }} /> {order.customer || '—'}
                                    </span>
                                    {order.takeaway?.phone && (
                                        <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                                            <FaPhone style={{ verticalAlign: 'middle' }} /> {order.takeaway.phone}
                                        </span>
                                    )}
                                    {order.bill && (
                                        <span style={{ fontSize: '0.75rem', color: '#f97316' }}>
                                            {order.bill.billNumber}
                                        </span>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                    <span style={{ fontSize: '0.75rem', color: '#555' }}>
                                        {new Date(order.createdAt).toLocaleDateString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                    <span style={{ color: order.status === 'completed' ? '#22c55e' : '#ef4444', fontSize: '0.8rem', fontWeight: 600 }}>
                                        {order.status}
                                    </span>
                                    <span style={{ color: '#f97316', fontWeight: 600 }}>
                                        LKR {order.total.toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))
                }
            </div>
        </div>
    )
}