import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import webpush from 'web-push'

const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || ''

if (vapidPublicKey && vapidPrivateKey) {
    webpush.setVapidDetails(
        'mailto:admin@dinedusk.com',
        vapidPublicKey,
        vapidPrivateKey
    )
}

async function emitSocket(event: string, data: any) {
    try {
        await fetch('http://localhost:5000/api/socket/emit', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ event, data }),
        })
    } catch (err) {
        console.error('Socket emit failed:', err)
    }
}

function generateBillNumber(id: number) {
    return `BILL-${String(id).padStart(4, '0')}`
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url)
    const kitchen = searchParams.get('kitchen') === 'true'
    const history = searchParams.get('history') === 'true'
    const id      = searchParams.get('id')

    if (id) {
        const order = await prisma.order.findUnique({
            where:   { id: parseInt(id) },
            include: { table: true, items: { include: { menuItem: true } } },
        })
        if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 })
        return NextResponse.json(order)
    }

    const orders = await prisma.order.findMany({
        where: kitchen
            ? { status: { notIn: ['completed', 'cancelled'] } }
            : history
            ? { status: { in:     ['completed', 'cancelled'] } }
            : undefined,
        orderBy: { createdAt: 'desc' },
        include: { table: true, items: { include: { menuItem: true } } },
    })
    return NextResponse.json(orders)
}

export async function PATCH(req: NextRequest) {
    const { searchParams } = new URL(req.url)
    const id   = searchParams.get('id')
    const body = await req.json()

    if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

    try {
        const order = await prisma.order.update({
            where:   { id: parseInt(id) },
            data:    { status: body.status },
            include: { table: true, items: { include: { menuItem: true } } },
        })

        // mark bill paid when completed — only if bill table exists in client
        try {
            if (body.status === 'completed') {
                await (prisma as any).bill.updateMany({
                    where: { orderId: order.id },
                    data:  { paidAt: new Date() },
                })
            }
        } catch (_) {}

        // Send push notification if order is takeaway and status is ready
        if (body.status === 'ready' && order.type === 'takeaway') {
            try {
                const sub = await (prisma as any).pushSubscription.findFirst({
                    where: { orderId: order.id }
                });
                if (sub) {
                    const pushSubscription = {
                        endpoint: sub.endpoint,
                        keys: {
                            p256dh: sub.p256dh,
                            auth: sub.auth
                        }
                    };
                    await webpush.sendNotification(
                        pushSubscription,
                        JSON.stringify({
                            title: 'Order Ready!',
                            body: `Your takeaway order #${order.id} is ready for pickup!`,
                            orderId: order.id
                        })
                    );
                }
            } catch (err) {
                console.error('Push notification failed:', err);
            }
        }

        await emitSocket('order-status-updated', order)
        return NextResponse.json(order)
    } catch (err: any) {
        console.error('Order update error:', err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json()

    if (!body.items || body.items.length === 0)
        return NextResponse.json({ error: 'No items' }, { status: 400 })

    if (body.type === 'takeaway') {
        if (!body.takeaway?.name?.trim())    return NextResponse.json({ error: 'Name required'    }, { status: 400 })
        if (!body.takeaway?.phone?.trim())   return NextResponse.json({ error: 'Phone required'   }, { status: 400 })
        if (!body.takeaway?.address?.trim()) return NextResponse.json({ error: 'Address required' }, { status: 400 })
    }

    const resolvedItems = body.items.map((i: any) => ({
        ...i,
        menuItemId: i.menuItemId > 10000
            ? Math.floor(i.menuItemId / 10000)
            : i.menuItemId,
    }))

    const ids = [...new Set(resolvedItems.map((i: any) => i.menuItemId))] as number[]
    const existing = await prisma.menuItem.findMany({
        where: { id: { in: ids } }, select: { id: true },
    })
    const missing = ids.filter((id) => !existing.map((e) => e.id).includes(id))
    if (missing.length > 0)
        return NextResponse.json({ error: `Menu items not found: ${missing.join(', ')}` }, { status: 400 })

    const subtotal = resolvedItems.reduce((s: number, i: any) => s + i.price * i.quantity, 0)
    const total    = parseFloat(subtotal.toFixed(2))

    try {
        // Step 1 — create the order (no nested takeaway)
        const order = await prisma.order.create({
            data: {
                tableId:  body.type === 'dine-in' ? (body.tableId ?? null) : null,
                customer: body.type === 'takeaway'
                    ? body.takeaway.name
                    : (body.customer ?? null),
                type:  body.type ?? 'dine-in',
                total,
                items: {
                    create: resolvedItems.map((i: any) => ({
                        menuItemId: i.menuItemId,
                        quantity:   i.quantity,
                        price:      i.price,
                        notes:      i.notes ?? null,
                    })),
                },
            },
            include: { table: true, items: { include: { menuItem: true } } },
        })

        // Step 2 — create takeaway details separately (uses any to bypass type)
        if (body.type === 'takeaway') {
            await (prisma as any).takeawayDetail.create({
                data: {
                    orderId: order.id,
                    name:    body.takeaway.name.trim(),
                    phone:   body.takeaway.phone.trim(),
                    address: body.takeaway.address.trim(),
                },
            })
        }

        if (body.type === 'dine-in' && body.tableId) {
            try {
                const tableIdNum = parseInt(body.tableId);
                const table = await prisma.table.update({
                    where: { id: tableIdNum },
                    data: { status: 'occupied' }
                });
                await emitSocket('table-status-updated', table);
            } catch (err) {
                console.error("Failed to update table status", err);
            }
        }

        // Step 3 — create bill separately
        const bill = await (prisma as any).bill.create({
            data: {
                orderId:    order.id,
                billNumber: generateBillNumber(order.id),
                subtotal,
                tax:        0,
                total,
            },
        })

        const orderWithBill = { ...order, bill }

        // Step 4 — SMS
        if (body.type === 'takeaway' && body.takeaway?.phone) {
            await sendSMS(body.takeaway.phone, order.id, bill.billNumber, total)
        }

        await emitSocket('new-order', orderWithBill)
        return NextResponse.json(orderWithBill)

    } catch (err: any) {
        console.error('Order create error:', err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}

async function sendSMS(phone: string, orderId: number, billNumber: string, total: number) {
    if (!process.env.TWILIO_ACCOUNT_SID) return
    try {
        const twilio = await import('twilio')
        const client = twilio.default(
            process.env.TWILIO_ACCOUNT_SID,
            process.env.TWILIO_AUTH_TOKEN
        )
        await client.messages.create({
            body: `Hi! Your takeaway order #${orderId} (${billNumber}) has been received. Total: LKR ${total.toFixed(2)}. We will notify you when it is ready!`,
            from: process.env.TWILIO_PHONE_NUMBER,
            to:   phone.startsWith('+') ? phone : `+94${phone.replace(/^0/, '')}`,
        })
    } catch (err) {
        console.error('SMS failed:', err)
    }
}