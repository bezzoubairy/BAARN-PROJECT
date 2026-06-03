import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest, createAuthErrorResponse } from '@/lib/auth-middleware';
import { NotificationService } from '@/lib/services/notifications';
import {
  RefundCreditService,
  RefundCreditServiceError,
  type AdminRefundType,
} from '@/lib/services/refunds';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function sendRefundNotificationEmail(
  userEmail: string,
  userName: string,
  orderId: number,
  amount: number,
  refundType: string,
  status: string
) {
  try {
    const subject = status === 'approved'
      ? `Refund Approved for Order #${orderId}`
      : `Refund Request Update for Order #${orderId}`;

    const html = `
      <h2>${subject}</h2>
      <p>Hi ${userName},</p>

      ${status === 'approved' ? `
        <p>Your refund request has been approved!</p>
        <p><strong>Refund Details:</strong></p>
        <ul>
          <li>Order ID: #${orderId}</li>
          <li>Refund Amount: €${amount.toFixed(2)}</li>
          <li>Refund Method: ${refundType === 'original_payment' ? 'Original Payment Method' : 'Store Credit'}</li>
        </ul>

        ${refundType === 'original_payment'
          ? '<p>The refund has been processed to your original payment method. Please allow 3-5 business days for the funds to appear in your account.</p>'
          : '<p>The refund amount has been added to your store credit account. You can use it for future purchases.</p>'
        }
      ` : `
        <p>Your refund request has been declined.</p>
        <p>If you have questions, please contact our support team.</p>
      `}

      <p>Thank you for your business!</p>
    `;

    await NotificationService.sendEmail({
      to: userEmail,
      subject,
      html,
    });
  } catch (error) {
    console.error('Failed to send refund notification email:', error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = authenticateRequest(request);

    if (!user) {
      return createAuthErrorResponse('Unauthorized', 401);
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.is_admin) {
      console.error(`[Admin Refunds] Non-admin user ${user.id} attempted to manage refunds`);
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const refundId = parseInt(id);

    if (isNaN(refundId)) {
      return NextResponse.json(
        { error: 'Invalid refund ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { action, refund_type, admin_notes } = body;

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Must be "approve" or "reject"' },
        { status: 400 }
      );
    }

    console.log(`[Admin Refunds] Admin ${user.id} ${action}ing refund ${refundId}`);

    if (action === 'approve') {
      const selectedRefundType = (refund_type || 'original_payment') as AdminRefundType;

      try {
        const result = await RefundCreditService.processAdminRefundApproval({
          refundId,
          approvedBy: user.id,
          refundType: selectedRefundType,
          adminNotes: admin_notes || null,
        });

        const userEmail = result.refund.profiles?.email;
        const userName = `${result.refund.profiles?.first_name || ''} ${result.refund.profiles?.last_name || ''}`.trim() || 'Customer';

        if (userEmail) {
          await sendRefundNotificationEmail(
            userEmail,
            userName,
            result.refund.order_id,
            Number(result.refund.amount),
            selectedRefundType,
            'approved'
          );
        }

        return NextResponse.json({
          success: true,
          message: `Refund approved and processed as ${selectedRefundType === 'original_payment' ? 'refund to original payment method' : 'store credit'}`,
        });
      } catch (error) {
        console.error('[Admin Refunds] Error processing refund:', error);

        if (error instanceof RefundCreditServiceError) {
          return NextResponse.json(
            { error: error.message },
            { status: error.statusCode }
          );
        }

        return NextResponse.json(
          { error: 'Failed to process refund' },
          { status: 500 }
        );
      }
    }

    const { data: refund, error: refundError } = await supabase
      .from('refunds')
      .select('*, profiles(email, first_name, last_name)')
      .eq('id', refundId)
      .single();

    if (refundError || !refund) {
      console.error(`[Admin Refunds] Refund not found: ${refundId}`);
      return NextResponse.json(
        { error: 'Refund not found' },
        { status: 404 }
      );
    }

    if (refund.status !== 'pending') {
      return NextResponse.json(
        { error: `Refund has already been ${refund.status}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabase
      .from('refunds')
      .update({
        status: 'rejected',
        approved_at: new Date().toISOString(),
        approved_by: user.id,
        admin_notes: admin_notes || null,
      })
      .eq('id', refundId);

    if (updateError) {
      console.error('[Admin Refunds] Failed to reject refund:', updateError);
      return NextResponse.json(
        { error: 'Failed to reject refund' },
        { status: 500 }
      );
    }

    const userEmail = refund.profiles?.email;
    const userName = `${refund.profiles?.first_name || ''} ${refund.profiles?.last_name || ''}`.trim() || 'Customer';

    if (userEmail) {
      await sendRefundNotificationEmail(
        userEmail,
        userName,
        refund.order_id,
        refund.amount,
        '',
        'rejected'
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Refund request rejected',
    });
  } catch (error) {
    console.error('[Admin Refunds] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
