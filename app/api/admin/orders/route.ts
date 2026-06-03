

import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth-middleware';
import { SupabaseService } from '@/lib/services/supabase.service';
import { NotificationService } from '@/lib/services/notifications';
import { OrderService } from '@/lib/services/orders';
import { RefundCreditService, RefundCreditServiceError } from '@/lib/services/refunds';

type AdminAuthResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

async function requireAdmin(request: NextRequest): Promise<AdminAuthResult> {
  const user = authenticateRequest(request);

  if (!user) {
    console.warn('[Admin Orders API] Unauthorized request - missing or invalid token');
    return {
      ok: false,
      response: createAuthErrorResponse('Unauthorized: Invalid or missing authentication token', 401),
    };
  }

  try {
    await SupabaseService.requireAdmin(request.headers.get('authorization'));
    return { ok: true, userId: user.id };
  } catch (error) {
    const statusCode = typeof (error as { statusCode?: unknown }).statusCode === 'number'
      ? (error as { statusCode: number }).statusCode
      : 403;
    const message = statusCode === 401
      ? 'Unauthorized: Invalid or missing authentication token'
      : 'Unauthorized: Admin access required';

    console.warn(`[Admin Orders API] Non-admin or unauthorized user ${user.id} attempted admin orders access`);
    return {
      ok: false,
      response: createAuthErrorResponse(message, statusCode),
    };
  }
}

// ============================================
// GET: Fetch all orders for admin dashboard
// ============================================
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    console.log(`[Admin Orders API] Admin ${auth.userId} fetching all orders`);

    const ordersWithCustomers = await OrderService.listAdminOrdersWithCustomers();
    const orderCount = ordersWithCustomers.length;

    console.log(`[Admin Orders API] Successfully fetched ${orderCount} orders`);

    return createSuccessResponse({
      success: true,
      orders: ordersWithCustomers,
      count: orderCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Admin Orders API] Failed to fetch admin orders:', error);
    return NextResponse.json(
      { error: 'Failed to fetch orders from database' },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH: Update order status with smart refund
// ============================================
export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = await request.json();
    const { orderId, status, cancellationReason } = body;

    if (!orderId || !status) {
      return NextResponse.json(
        { error: 'orderId and status are required' },
        { status: 400 }
      );
    }

    console.log(`[Admin Orders API] Admin ${auth.userId} updating order ${orderId} to status: ${status}`);

    if (status !== 'cancelled') {
      const { order, oldStatus, error: updateResultError } = await OrderService.updateAdminOrderStatus(orderId, status);

      if (updateResultError === 'not_found' || !order || !oldStatus) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }

      if (updateResultError === 'update_failed') {
        return NextResponse.json({ error: 'Failed to update order status' }, { status: 500 });
      }

      console.log(`[Admin Orders API] Successfully updated order ${orderId} from ${oldStatus} to ${status}`);

      if (status !== oldStatus) {
        await NotificationService.sendAdminOrderStatusUpdateEmail(order, status);
      }

      return createSuccessResponse({
        success: true,
        message: `Order status updated to ${status}`,
        orderId,
        status,
      });
    }

    if (!cancellationReason) {
      return NextResponse.json(
        { error: 'Cancellation reason is required when cancelling an order' },
        { status: 400 }
      );
    }

    const { order, error: orderError } = await OrderService.getAdminOrderForCancellation(orderId);

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.status === 'cancelled' || order.status === 'refunded') {
      return NextResponse.json({ error: 'Order is already cancelled or refunded' }, { status: 400 });
    }

    const cancellationResult = await RefundCreditService.processAdminOrderCancellation({
      order,
      reason: cancellationReason,
    });

    switch (cancellationResult.type) {
      case 'stripe_refunded':
        await NotificationService.sendAdminStripeRefundEmail(order, cancellationReason);
        return createSuccessResponse({
          success: true,
          message: 'Order cancelled and refund processed to original payment method',
          orderId,
          refund: {
            method: 'stripe',
            stripeRefundId: cancellationResult.stripeRefundId,
          },
        });

      case 'stripe_refund_failed':
        return NextResponse.json(
          {
            error: 'Order cancelled but refund failed. Please process refund manually.',
            details: cancellationResult.errorMessage,
          },
          { status: 500 }
        );

      case 'missing_payment_intent':
        return NextResponse.json(
          { error: 'No payment information found. Order cancelled but refund must be processed manually.' },
          { status: 400 }
        );

      case 'store_credit_refunded':
        await NotificationService.sendAdminStoreCreditRefundEmail(
          order,
          cancellationReason,
          cancellationResult.creditRestored,
          cancellationResult.newBalance
        );
        return createSuccessResponse({
          success: true,
          message: 'Order cancelled and store credit restored',
          orderId,
          refund: {
            method: 'store_credit',
            amount: cancellationResult.creditRestored,
            newBalance: cancellationResult.newBalance,
          },
        });

      case 'mixed_refund_choice_required':
        await NotificationService.sendAdminRefundChoiceEmail(
          order,
          cancellationReason,
          cancellationResult.stripeAmount,
          cancellationResult.storeCreditAmount,
          cancellationResult.totalAmount
        );
        return createSuccessResponse({
          success: true,
          message: 'Order cancelled. Customer has been emailed to choose refund method.',
          orderId,
          refund: {
            method: 'pending_user_choice',
            refundRequestId: cancellationResult.refundRequestId,
            stripeAmount: cancellationResult.stripeAmount,
            storeCreditAmount: cancellationResult.storeCreditAmount,
            totalAmount: cancellationResult.totalAmount,
          },
        });

      default:
        return NextResponse.json({ error: 'Could not determine payment scenario' }, { status: 500 });
    }
  } catch (error) {
    console.error('[Admin Orders API - PATCH] Unexpected error:', error);

    if (error instanceof RefundCreditServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
