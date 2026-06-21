import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(
    _req: NextRequest,
    context: { params: Promise<{ billNumber: string }> }
) {
    const { billNumber } = await context.params

    try {
        const bill = await (prisma as any).bill.findUnique({
            where:   { billNumber },
            include: {
                order: {
                    include: {
                        table:    true,
                        items:    { include: { menuItem: true } },
                        takeaway: true,
                    },
                },
            },
        })

        if (!bill)
            return NextResponse.json({ error: 'Bill not found' }, { status: 404 })

        return NextResponse.json(bill)
    } catch (err: any) {
        console.error('Bill fetch error:', err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}