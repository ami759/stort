import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  try {
    const { orderId } = await req.json();
    const order = await prisma.order.findUnique({ where: { id: orderId } });

    if (!order || order.status !== 'PENDING_PAYMENT') {
      return NextResponse.json({ error: 'سفارش نامعتبر است' }, { status: 400 });
    }

    const response = await fetch('https://api.zarinpal.com/pg/v4/payment/request.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: process.env.ZARINPAL_MERCHANT_ID,
        amount: Number(order.payableAmount) * 10,
        callback_url: `${process.env.NEXT_PUBLIC_SITE_URL}/api/payment/verify?orderId=${order.id}`,
        description: `پرداخت سفارش ${order.orderNumber} - AMIR STORE`,
      }),
    });

    const result = await response.json();

    if (result.data && result.data.code === 100) {
      await prisma.paymentTransaction.create({
        data: {
          orderId: order.id,
          gateway: 'ZARINPAL',
          authority: result.data.authority,
          amount: order.payableAmount,
          status: 'INITIATED',
        },
      });

      return NextResponse.json({
        paymentUrl: `https://www.zarinpal.com/pg/StartPay/${result.data.authority}`,
      });
    }

    return NextResponse.json({ error: 'خطا در اتصال به درگاه پرداخت' }, { status: 500 });
  } catch (error) {
    return NextResponse.json({ error: 'خطای داخلی سرور' }, { status: 500 });
  }
}
