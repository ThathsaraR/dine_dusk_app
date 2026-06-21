import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// POST /api/push-subscribe — save a push subscription for an order
export async function POST(req: NextRequest) {
    try {
        const body = await req.json()
        const { subscription, orderId } = body

        if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
            return NextResponse.json(
                { error: 'Invalid push subscription' },
                { status: 400 }
            )
        }

        // Upsert — if the same endpoint exists, update the orderId
        await (prisma as any).pushSubscription.upsert({
            where: { endpoint: subscription.endpoint },
            update: {
                orderId: orderId ? parseInt(orderId) : null,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
            },
            create: {
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                orderId: orderId ? parseInt(orderId) : null,
            },
        })

        return NextResponse.json({ ok: true })
    } catch (err: any) {
        console.error('Push subscribe error:', err)
        return NextResponse.json(
            { error: err.message },
            { status: 500 }
        )
    }
}
