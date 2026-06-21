import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
    const categories = await prisma.category.findMany({
        where:   { isActive: true },
        orderBy: { sortOrder: 'asc' },
    })
    return NextResponse.json(categories)
}

export async function POST(req: NextRequest) {
    const body = await req.json()
    if (!body.name?.trim())
        return NextResponse.json({ error: 'Name is required' }, { status: 400 })

    const slug = body.name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')

    try {
        const category = await prisma.category.create({
            data: { name: body.name.trim(), slug, sortOrder: body.sortOrder ?? 0 },
        })
        return NextResponse.json(category)
    } catch (error: any) {
        if (error.code === 'P2002')
            return NextResponse.json({ error: 'Category already exists' }, { status: 409 })
        return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
    }
}