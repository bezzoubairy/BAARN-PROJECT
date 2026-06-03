import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';
import { OrderService } from '@/lib/services/orders';
import { RefundCreditService } from '@/lib/services/refunds';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await params;

    let refund_type = null;
    try {
      const body = await request.json();
      refund_type = body.refund_type;
    } catch (e) {
      console.log('[Cancel Order API] No request body, proceeding without refund', e);
    }

    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized: Missing or invalid token' },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);

    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await authClient.auth.getUser(token);

    if (authError || !user) {
      console.error('[Cancel Order API] Auth error:', authError);
      return NextResponse.json(
        { error: 'Unauthorized: Invalid token' },
        { status: 401 }
      );
    }

    console.log('[Cancel Order API] Attempting to cancel order:', orderId, 'for user:', user.id);

    const order = await OrderService.getCancellableOrder(orderId);

    if (!order) {
      console.error('[Cancel Order API] Order not found:', orderId);
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404 }
      );
    }

    if (order.user_id !== user.id) {
      console.error('[Cancel Order API] User does not own this order:', user.id, orderId);
      return NextResponse.json(
        { error: 'You do not have permission to cancel this order' },
        { status: 403 }
      );
    }

    const cancellableStatuses = ['pending', 'confirmed', 'processing'];
    const nonCancellableStatuses = ['shipped', 'delivered', 'cancelled', 'refunded'];

    if (nonCancellableStatuses.includes(order.status)) {
      console.error('[Cancel Order API] Cannot cancel order with status:', order.status);
      return NextResponse.json(
        { error: `Cannot cancel order with status: ${order.status}. Please request a refund instead.` },
        { status: 400 }
      );
    }

    if (!cancellableStatuses.includes(order.status)) {
      console.error('[Cancel Order API] Unknown order status:', order.status);
      return NextResponse.json(
        { error: `Cannot cancel order with status: ${order.status}` },
        { status: 400 }
      );
    }

    const orderDate = new Date(order.created_at);
    const now = new Date();
    const hoursSinceOrder = (now.getTime() - orderDate.getTime()) / (1000 * 60 * 60);

    console.log('[Cancel Order API] Hours since order:', hoursSinceOrder);

    if (hoursSinceOrder > 48) {
      console.error('[Cancel Order API] Order is older than 48 hours');
      return NextResponse.json(
        { error: 'Cannot cancel order older than 48 hours. Please request a refund instead.' },
        { status: 400 }
      );
    }

    const { error: updateError } = await OrderService.updateOrderStatus(orderId, 'cancelled');

    if (updateError) {
      console.error('[Cancel Order API] Failed to update order:', updateError);
      return NextResponse.json(
        { error: 'Failed to cancel order' },
        { status: 500 }
      );
    }

    console.log('[Cancel Order API] Order cancelled successfully:', orderId);

    let refundProcessed = false;
    let refundMethod = 'none';

    if (order.payment_status === 'paid' && refund_type) {
      console.log('[Cancel Order API] Processing refund:', refund_type);

      try {
        const refundResult = await RefundCreditService.processCancellationRefund({
          userId: user.id,
          totalAmount: order.total_amount,
          refundType: refund_type,
          stripePaymentId: order.stripe_payment_id,
        });

        refundProcessed = refundResult.refundProcessed;
        refundMethod = refundResult.refundMethod;

        if (refundResult.stripeRefundId) {
          console.log('[Cancel Order API] ✅ Stripe refund created:', refundResult.stripeRefundId);
        }

        if (refundResult.storeCredit) {
          console.log('[Cancel Order API] ✅ Store credit updated. New balance:', refundResult.storeCredit.newBalance);
        }
      } catch (refundError) {
        console.error('[Cancel Order API] ❌ Refund processing failed:', refundError);
      }
    }

    try {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('email, first_name, last_name')
        .eq('id', user.id)
        .single();

      if (userProfile?.email) {
        const userName = `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() || 'Customer';

        const refundMessage = refundProcessed
          ? (refundMethod === 'stripe'
            ? '<p><strong>Refund Status:</strong> Your refund has been processed to your original payment method. Please allow 3-5 business days.</p>'
            : '<p><strong>Refund Status:</strong> €' + order.total_amount.toFixed(2) + ' has been added to your store credit.</p>')
          : '';

        await NotificationService.sendEmail({
          to: userProfile.email,
          subject: `Order #${orderId} Cancelled - BAARN`,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
                .content { background-color: #f9f9f9; padding: 30px; }
                .status-badge { display: inline-block; background-color: #f44336; color: white; padding: 10px 20px; border-radius: 20px; font-weight: bold; margin: 20px 0; }
                .details { background-color: #fff; padding: 20px; margin: 20px 0; border-radius: 8px; }
                .button { display: inline-block; background-color: #000; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
                .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BAARN</h1>
                  <p>Order Cancellation</p>
                </div>
                <div class="content">
                  <p>Hi ${userName},</p>
                  <div class="status-badge">CANCELLED</div>
                  <p>Your order has been cancelled.</p>
                  <div class="details">
                    <p><strong>Order #:</strong> ${orderId}</p>
                    <p><strong>Total:</strong> €${order.total_amount.toFixed(2)}</p>
                  </div>
                  ${refundMessage}
                  <a href="${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/orders" class="button">View Orders</a>
                  <p>Best regards,<br>The BAARN Team</p>
                </div>
                <div class="footer">
                  <p>© 2025 BAARN</p>
                </div>
              </div>
            </body>
            </html>
          `,
        });

        console.log('✅ Cancellation email sent');
      }
    } catch (emailError) {
      console.error('❌ Email failed:', emailError);
    }

    return NextResponse.json({
      message: 'Order cancelled successfully',
      data: {
        orderId,
        status: 'cancelled',
        refundProcessed,
        refundMethod,
      },
    });
  } catch (error) {
    console.error('[Cancel Order API] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
