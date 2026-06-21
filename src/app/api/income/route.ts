import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
    const allOrders = await prisma.order.findMany({
        where:   { status: 'completed' },
        orderBy: { createdAt: 'desc' },
        include: {
            table: true,
            items: { include: { menuItem: true } },
        },
    })

    const dineInOrders   = allOrders.filter((o) => o.type === 'dine-in')
    const takeawayOrders = allOrders.filter((o) => o.type === 'takeaway')

    const totalIncome    = allOrders.reduce((s, o) => s + o.total, 0)
    const dineInIncome   = dineInOrders.reduce((s, o) => s + o.total, 0)
    const takeawayIncome = takeawayOrders.reduce((s, o) => s + o.total, 0)

    // daily income last 7 days
    const daily: Record<string, number> = {}
    for (let i = 6; i >= 0; i--) {
        const d = new Date()
        d.setDate(d.getDate() - i)
        daily[d.toISOString().slice(0, 10)] = 0
    }
    allOrders.forEach((o) => {
        const key = new Date(o.createdAt).toISOString().slice(0, 10)
        if (key in daily) daily[key] += o.total
    })

    return NextResponse.json({
        totalIncome,
        dineInIncome,
        takeawayIncome,
        totalOrders:    allOrders.length,
        dineInOrders:   dineInOrders.length,
        takeawayOrders: takeawayOrders.length,
        dailyIncome:    Object.entries(daily).map(([date, amount]) => ({ date, amount })),
        recentOrders:   allOrders.slice(0, 50),
    })
}