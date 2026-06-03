import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';
import { RefundCreditService, RefundCreditServiceError } from '@/lib/services/refunds';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface RouteParams {
  params: Promise<{ id: string }>;
}

async function verifyAdmin(authHeader: string | null): Promise<{ userId: string | null; isAdmin: boolean }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { userId: null, isAdmin: false };
  }

  const token = authHeader.substring(7);

  try {
    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error } = await authClient.auth.getUser(token);

    if (error || !user) {
      return { userId: null, isAdmin: false };
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    return { userId: user.id, isAdmin: profile?.is_admin === true };
  } catch {
    return { userId: null, isAdmin: false };
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const refundId = parseInt(id, 10);

    if (isNaN(refundId)) {
      console.error('[Process Refund API] Invalid refund ID:', id);
      return NextResponse.json({ error: 'Invalid refund ID' }, { status: 400 });
    }

    const { isAdmin } = await verifyAdmin(request.headers.get('authorization'));

    if (!isAdmin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const result = await RefundCreditService.processApprovedRefundExecution(refundId);
    const { refund, order, profile, stripeRefundId, storeCreditRefunded } = result;

    try {
      if (profile.email) {
        await NotificationService.sendEmail({
          to: profile.email,
          subject: `Refund Processed - Order #${order.id}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #10B981;">Refund Processed Successfully</h2>
              <p>Dear ${profile.first_name || 'Customer'},</p>
              <p>Your refund for Order #${order.id} has been processed.</p>
              <div style="background-color: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
                <p><strong>Refund Amount:</strong> €${refund.amount.toFixed(2)}</p>
                <p><strong>Refund Method:</strong> ${refund.refund_type === 'store_credit' ? 'Store Credit' : 'Original Payment Method'}</p>
                ${stripeRefundId ? '<p><em>Card refunds may take 5-10 business days to appear on your statement.</em></p>' : ''}
                ${storeCreditRefunded > 0 && refund.refund_type === 'store_credit' ? `<p>Your new store credit balance is €${(Number(profile.store_credit || 0) + storeCreditRefunded).toFixed(2)}</p>` : ''}
              </div>
              <p>Thank you for your patience.</p>
              <p>Best regards,  
The BAARN Team</p>
            </div>
          `
        });
      }
    } catch (emailError) {
      console.error('[Process Refund API] Email error:', emailError);
    }

    return NextResponse.json({
      message: 'Refund processed successfully',
      refund: {
        id: refundId,
        status: 'refunded',
        stripe_refund_id: stripeRefundId,
        store_credit_refunded: storeCreditRefunded
      }
    });
  } catch (error) {
    console.error('[Process Refund API] Error:', error);

    if (error instanceof RefundCreditServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
