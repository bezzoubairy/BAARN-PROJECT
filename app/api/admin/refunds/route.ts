import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';
import { RefundCreditService, RefundCreditServiceError } from '@/lib/services/refunds';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function extractToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

async function verifyAdmin(token: string): Promise<{ isAdmin: boolean; userId: string | null }> {
  try {
    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error } = await authClient.auth.getUser(token);

    if (error || !user) {
      return { isAdmin: false, userId: null };
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    return { isAdmin: profile?.is_admin === true, userId: user.id };
  } catch {
    return { isAdmin: false, userId: null };
  }
}

async function sendRefundNotificationEmail(
  userEmail: string,
  userName: string,
  orderId: number,
  amount: number,
  refundType: string,
  status: 'approved' | 'rejected'
) {
  try {
    console.log(`📧 Sending refund ${status} email to: ${userEmail}`);
    console.log(`📧 Refund type: ${refundType}`);

    const displayRefundType = (refundType === 'original_payment' || refundType === 'stripe' || refundType === 'ral_payment')
      ? 'Original Payment Method (Stripe)'
      : 'Store Credit';

    const subject = status === 'approved'
      ? `Refund Approved for Order #${orderId} - BAARN`
      : `Refund Request Update for Order #${orderId} - BAARN`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
          .content { background-color: #f9f9f9; padding: 30px; }
          .details { background-color: #fff; padding: 20px; margin: 20px 0; border-radius: 8px; }
          .details ul { list-style: none; padding: 0; }
          .details li { padding: 10px 0; border-bottom: 1px solid #eee; }
          .details li:last-child { border-bottom: none; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
          .button { display: inline-block; background-color: #000; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
          .status-badge { display: inline-block; background-color: ${status === 'approved' ? '#4CAF50' : '#f44336'}; color: white; padding: 10px 20px; border-radius: 20px; font-weight: bold; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>BAARN</h1>
            <p>Refund Request Update</p>
          </div>
          <div class="content">
            <p>Hi ${userName},</p>
            <div class="status-badge">${status.toUpperCase()}</div>
            ${status === 'approved' ? `
              <p>Great news! Your refund request has been approved.</p>
              <div class="details">
                <h3>Refund Details</h3>
                <ul>
                  <li><strong>Order ID:</strong> #${orderId}</li>
                  <li><strong>Refund Amount:</strong> €${amount.toFixed(2)}</li>
                  <li><strong>Refund Method:</strong> ${displayRefundType}</li>
                </ul>
              </div>
              ${(refundType === 'stripe' || refundType === 'original_payment' || refundType === 'ral_payment')
                ? '<p>The refund has been processed to your original payment method. Please allow 3-5 business days for the funds to appear in your account.</p>'
                : '<p>The refund amount has been added to your store credit account. You can use it for future purchases on our website.</p>'
              }
              <a href="${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/orders" class="button">View Your Orders</a>
            ` : `
              <p>We regret to inform you that your refund request has been declined.</p>
              <p>If you have questions about this decision, please contact our support team.</p>
            `}
            <p>Thank you for your understanding!</p>
            <p>Best regards,  
The BAARN Team</p>
          </div>
          <div class="footer">
            <p>© 2025 BAARN. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await NotificationService.sendEmail({
      to: userEmail,
      subject,
      html
    });

    console.log(`✅ Refund ${status} email sent successfully to: ${userEmail}`);
  } catch (error) {
    console.error('❌ Failed to send refund notification email:', error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const token = extractToken(request);
    if (!token) {
      return NextResponse.json({ error: 'Missing authorization token' }, { status: 401 });
    }

    const { isAdmin } = await verifyAdmin(token);
    if (!isAdmin) {
      return NextResponse.json({ error: 'You do not have admin access' }, { status: 403 });
    }

    const { data: refunds, error } = await supabase
      .from('refunds')
      .select('*')
      .order('requested_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch refunds' }, { status: 500 });
    }

    const refundsWithData = await Promise.all(
      (refunds || []).map(async (refund) => {
        const { data: order } = await supabase
          .from('orders')
          .select('id, total_amount, payment_status, stripe_session_id, stripe_payment_id')
          .eq('id', refund.order_id)
          .single();

        const { data: profile } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, email')
          .eq('id', refund.user_id)
          .single();

        return {
          ...refund,
          order: order || null,
          profile: profile || null
        };
      })
    );

    return NextResponse.json({
      data: refundsWithData || [],
      count: refundsWithData?.length || 0
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const token = extractToken(request);
    if (!token) {
      return NextResponse.json({ error: 'Missing authorization token' }, { status: 401 });
    }

    const { isAdmin } = await verifyAdmin(token);
    if (!isAdmin) {
      return NextResponse.json({ error: 'You do not have admin access' }, { status: 403 });
    }

    const body = await request.json();
    const { refundId, action, reason } = body;

    if (!refundId || !action) {
      return NextResponse.json({ error: 'Missing refundId or action' }, { status: 400 });
    }

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const { data: refund, error: fetchError } = await supabase
      .from('refunds')
      .select('*')
      .eq('id', refundId)
      .single();

    if (fetchError || !refund) {
      return NextResponse.json({ error: 'Refund not found' }, { status: 404 });
    }

    if (refund.status !== 'pending') {
      return NextResponse.json({ error: `Refund already ${refund.status}` }, { status: 400 });
    }

    console.log(`[Admin Refunds API] ${action.toUpperCase()} refund:`, refundId);
    console.log('[Admin Refunds API] Refund type:', refund.refund_type);

    const { data: customerProfile } = await supabase
      .from('profiles')
      .select('email, first_name, last_name')
      .eq('id', refund.user_id)
      .single();

    const customerEmail = customerProfile?.email;
    const customerName = customerProfile
      ? `${customerProfile.first_name || ''} ${customerProfile.last_name || ''}`.trim() || 'Customer'
      : 'Customer';

    if (action === 'reject') {
      await supabase
        .from('refunds')
        .update({
          status: 'rejected',
          approved_at: new Date().toISOString(),
          reason: reason || 'Rejected by admin'
        })
        .eq('id', refundId);

      if (customerEmail) {
        await sendRefundNotificationEmail(
          customerEmail,
          customerName,
          refund.order_id,
          refund.amount,
          refund.refund_type,
          'rejected'
        );
      }

      return NextResponse.json({ message: 'Refund rejected successfully' });
    }

    try {
      await RefundCreditService.processLegacyAdminPatchApproval(Number(refundId));
    } catch (error) {
      if (error instanceof RefundCreditServiceError && error.message.startsWith('Stripe refund failed:')) {
        return NextResponse.json({
          error: 'Stripe refund failed',
          message: error.message.replace('Stripe refund failed: ', '')
        }, { status: error.statusCode });
      }

      if (error instanceof RefundCreditServiceError && error.message.includes('Store credit')) {
        return NextResponse.json({
          error: 'Store credit processing failed',
          message: error.message
        }, { status: error.statusCode });
      }

      throw error;
    }

    if (customerEmail) {
      await sendRefundNotificationEmail(
        customerEmail,
        customerName,
        refund.order_id,
        refund.amount,
        refund.refund_type,
        'approved'
      );
    }

    return NextResponse.json({
      message: 'Refund approved and processed successfully'
    });
  } catch (error) {
    console.error('[Admin Refunds API] Unexpected error:', error);

    if (error instanceof RefundCreditServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
