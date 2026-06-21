import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
    const items = await prisma.menuItem.findMany({
        where:   { isAvailable: true },
        orderBy: { sortOrder: 'asc' },
        include: {
            category: true,
            portions: {               // ← this was missing
                orderBy: { sortOrder: 'asc' },
            },
        },
    })
    return NextResponse.json(items)
}

export async function POST(req: NextRequest) {
    const body = await req.json()

    if (!body.name || !body.categoryId) {
        return NextResponse.json({ error: 'Name and category required' }, { status: 400 })
    }

    const item = await prisma.menuItem.create({
        data: {
            name:       body.name,
            price:      body.hasPortion ? 0 : parseFloat(body.price) || 0,
            categoryId: parseInt(body.categoryId),
            image:      body.image   ?? null,
            hasPortion: body.hasPortion ?? false,
            sortOrder:  body.sortOrder  ?? 0,
            // ← this block was missing or broken
            portions: body.hasPortion && Array.isArray(body.portions) && body.portions.length > 0
                ? {
                    create: body.portions.map((p: any, i: number) => ({
                        label:     p.label,
                        price:     parseFloat(p.price),
                        sortOrder: i,
                    })),
                }
                : undefined,
        },
        include: {
            category: true,
            portions: { orderBy: { sortOrder: 'asc' } },
        },
    })

    return NextResponse.json(item)
}