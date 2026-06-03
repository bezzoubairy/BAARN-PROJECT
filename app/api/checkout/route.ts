import { NextRequest, NextResponse } from 'next/server';
import { PaymentService, PaymentServiceError } from '@/lib/services/payments';

export async function POST(request: NextRequest) {
  try {
    const { items, shippingInfo, userId, storeCreditUsed = 0 } = await request.json();

    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    const session = await PaymentService.createCheckoutSession({
      items,
      shippingInfo,
      userId,
      storeCreditUsed,
    });

    return NextResponse.json({ url: session.url });
  } catch (error: unknown) {
    console.error('Stripe checkout error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const status = error instanceof PaymentServiceError ? error.statusCode : 500;

    return NextResponse.json(
      { error: errorMessage },
      { status }
    );
  }
}
