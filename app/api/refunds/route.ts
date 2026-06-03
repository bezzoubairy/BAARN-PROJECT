import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';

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

async function verifyUser(token: string): Promise<{ userId: string | null; isAdmin: boolean }> {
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

// Create new refund request
export async function POST(request: NextRequest) {
  try {
    const token = extractToken(request);
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { userId } = await verifyUser(token);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { order_id, reason, refund_type, images } = body;

    console.log('[Refunds API POST] Refund request:', { order_id, reason, refund_type, images });

    if (!order_id || !reason) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!refund_type) {
      return NextResponse.json({ error: 'Refund type is required' }, { status: 400 });
    }

    const validRefundTypes = ['original_payment', 'store_credit'];
    if (!validRefundTypes.includes(refund_type)) {
      return NextResponse.json({ 
        error: `Invalid refund type. Must be one of: ${validRefundTypes.join(', ')}` 
      }, { status: 400 });
    }

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, user_id, total_amount')
      .eq('id', order_id)
      .single();

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.user_id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { data: existingRefund } = await supabase
      .from('refunds')
      .select('id')
      .eq('order_id', order_id)
      .single();

    if (existingRefund) {
      return NextResponse.json({ error: 'Refund request already exists' }, { status: 400 });
    }

    const insertData: Record<string, unknown> = {
      order_id,
      user_id: userId,
      amount: order.total_amount,
      reason,
      refund_type,
      status: 'pending',
      requested_at: new Date().toISOString()
    };

    if (images && Array.isArray(images) && images.length > 0) {
      insertData.images = images;
    }

    const { data: refund, error: refundError } = await supabase
      .from('refunds')
      .insert(insertData)
      .select()
      .single();

    if (refundError) {
      console.error('[Refunds API POST] Failed to create refund:', refundError);
      return NextResponse.json({ 
        error: 'Failed to create refund request',
        details: refundError.message 
      }, { status: 500 });
    }

    console.log('[Refunds API POST] Refund request created:', refund.id);

    // Send confirmation email
    try {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('email, first_name, last_name')
        .eq('id', userId)
        .single();

      if (userProfile?.email) {
        const userName = `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() || 'Customer';
        
        await NotificationService.sendEmail({
          to: userProfile.email,
          subject: `Refund Request Received - Order #${order_id} - BAARN`,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
                .content { background-color: #f9f9f9; padding: 30px; }
                .details { background-color: #fff; padding: 20px; margin: 20px 0; border-radius: 8px; }
                .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BAARN</h1>
                  <p>Refund Request Received</p>
                </div>
                <div class="content">
                  <p>Hi ${userName},</p>
                  <p>We have received your refund request for Order #${order_id}.</p>
                  <div class="details">
                    <h3>Request Details</h3>
                    <p><strong>Order ID:</strong> #${order_id}</p>
                    <p><strong>Refund Amount:</strong> €${order.total_amount.toFixed(2)}</p>
                    <p><strong>Reason:</strong> ${reason}</p>
                    <p><strong>Status:</strong> Pending Review</p>
                  </div>
                  <p>Our team will review your request and get back to you within 2-3 business days.</p>
                  <p>Thank you for your patience!</p>
                  <p>Best regards,  
The BAARN Team</p>
                </div>
                <div class="footer">
                  <p>© 2025 BAARN. All rights reserved.</p>
                </div>
              </div>
            </body>
            </html>
          `
        });
      }
    } catch (emailError) {
      console.error('[Refunds API POST] Failed to send confirmation email:', emailError);
    }

    return NextResponse.json({ 
      message: 'Refund request submitted successfully',
      refund 
    }, { status: 201 });

  } catch (error) {
    console.error('[Refunds API POST] Unexpected error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


