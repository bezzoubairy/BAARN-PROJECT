import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';
import {
  RefundCreditService,
  RefundCreditServiceError,
  type RefundChoiceMethod,
} from '@/lib/services/refunds';

function buildStoreCreditRefundEmail(input: {
  customerName: string;
  orderId: string;
  totalAmount: number;
}) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
        .content { background-color: #f9f9f9; padding: 30px; }
        .success-box { background-color: #d4edda; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #28a745; }
        .amount { font-size: 24px; font-weight: bold; color: #7c3aed; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>BAARN</h1>
          <p>Refund Confirmation</p>
        </div>
        <div class="content">
          <p>Hi ${input.customerName},</p>

          <div class="success-box">
            <h2 style="margin-top: 0; color: #155724;">✓ Refund Processed Successfully</h2>
            <p style="margin-bottom: 0;">Your refund for order <strong>#${input.orderId}</strong> has been completed.</p>
          </div>

          <h3>Refund Details:</h3>
          <p><strong>Refund Method:</strong> Store Credit</p>
          <p><strong>Amount:</strong> <span class="amount">€${input.totalAmount.toFixed(2)}</span></p>
          <p><strong>Status:</strong> Available Now</p>

          <p>Your store credit is now available and ready to use on your next purchase!</p>

          <p>Thank you for your understanding.</p>
          <p>Best regards,<br>The BAARN Team</p>
        </div>
        <div class="footer">
          <p>© 2025 BAARN. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

function buildOriginalMethodRefundEmail(input: {
  customerName: string;
  orderId: string;
  stripeAmount: number;
  storeCreditAmount: number;
}) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
        .content { background-color: #f9f9f9; padding: 30px; }
        .success-box { background-color: #d4edda; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #28a745; }
        .amount { font-size: 20px; font-weight: bold; color: #2563eb; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>BAARN</h1>
          <p>Refund Confirmation</p>
        </div>
        <div class="content">
          <p>Hi ${input.customerName},</p>

          <div class="success-box">
            <h2 style="margin-top: 0; color: #155724;">✓ Refund Processed Successfully</h2>
            <p style="margin-bottom: 0;">Your refund for order <strong>#${input.orderId}</strong> has been completed.</p>
          </div>

          <h3>Refund Details:</h3>
          <p><strong>Refund Method:</strong> Original Payment Method</p>
          ${input.stripeAmount > 0 ? `<p><strong>Card Refund:</strong> <span class="amount">€${input.stripeAmount.toFixed(2)}</span><br><small>Will appear in your account within 5-7 business days</small></p>` : ''}
          ${input.storeCreditAmount > 0 ? `<p><strong>Store Credit Restored:</strong> <span class="amount">€${input.storeCreditAmount.toFixed(2)}</span><br><small>Available now for your next purchase</small></p>` : ''}

          <p>Thank you for your understanding.</p>
          <p>Best regards,<br>The BAARN Team</p>
        </div>
        <div class="footer">
          <p>© 2025 BAARN. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await params;
    const body = await request.json();
    const { chosenMethod } = body;

    console.log(`[Process Refund API] Processing refund for order ${orderId}, method: ${chosenMethod}`);

    if (!chosenMethod || !['store_credit', 'original_method'].includes(chosenMethod)) {
      return NextResponse.json(
        { error: 'Invalid refund method' },
        { status: 400 }
      );
    }

    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.substring(7);
    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log(`[Process Refund API] User authenticated: ${user.id}`);

    const refundResult = await RefundCreditService.processMixedPaymentRefundChoice({
      orderId,
      userId: user.id,
      chosenMethod: chosenMethod as RefundChoiceMethod,
    });

    if (refundResult.customerEmail) {
      const html = refundResult.method === 'store_credit'
        ? buildStoreCreditRefundEmail({
          customerName: refundResult.customerName,
          orderId,
          totalAmount: refundResult.totalAmount,
        })
        : buildOriginalMethodRefundEmail({
          customerName: refundResult.customerName,
          orderId,
          stripeAmount: refundResult.stripeAmount,
          storeCreditAmount: refundResult.storeCreditAmount,
        });

      await NotificationService.sendEmail({
        to: refundResult.customerEmail,
        subject: `Refund Processed for Order #${orderId} - BAARN`,
        html,
      });

      console.log(`[Process Refund API] Confirmation email sent to: ${refundResult.customerEmail}`);
    }

    if (refundResult.method === 'store_credit') {
      return NextResponse.json({
        success: true,
        message: 'Refund processed as store credit',
        amount: refundResult.totalAmount,
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Refund processed to original payment method',
      stripeAmount: refundResult.stripeAmount,
      storeCreditAmount: refundResult.storeCreditAmount,
    });
  } catch (error) {
    console.error('[Process Refund API] Error:', error);

    if (error instanceof RefundCreditServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
