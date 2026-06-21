import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await context.params
        const body   = await req.json()

        const order = await prisma.order.update({
            where: { id: parseInt(id) },
            data:  { status: body.status },
            include: {
                table: true,
                items: { include: { menuItem: true } },
            },
        })
        return NextResponse.json(order)
    } catch (err: any) {
        console.error('Order update error:', err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function GET(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await context.params

        const order = await prisma.order.findUnique({
            where: { id: parseInt(id) },
            include: {
                table: true,
                items: { include: { menuItem: true } },
            },
        })

        if (!order)
            return NextResponse.json({ error: 'Order not found' }, { status: 404 })

        return NextResponse.json(order)
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}