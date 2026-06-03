import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface RouteParams {
  params: Promise<{ id: string }>;
}

async function verifyUser(authHeader: string | null): Promise<{ userId: string | null; isAdmin: boolean }> {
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

// Fetch single refund details
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const refundId = parseInt(id, 10);

    console.log('[Refund API GET] Fetching refund ID:', refundId);

    if (isNaN(refundId)) {
      console.log('[Refund API GET] Invalid refund ID');
      return NextResponse.json({ error: 'Invalid refund ID' }, { status: 400 });
    }

    const { userId, isAdmin } = await verifyUser(request.headers.get('authorization'));

    if (!userId) {
      console.log('[Refund API GET] Unauthorized - no user ID');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[Refund API GET] User ID:', userId, 'Is Admin:', isAdmin);

    const { data: refund, error: refundError } = await supabase
      .from('refunds')
      .select('*')
      .eq('id', refundId)
      .single();

    console.log('[Refund API GET] Refund query result:', { refund, error: refundError });

    if (refundError) {
      console.error('[Refund API GET] Refund query error:', refundError);
      return NextResponse.json({ error: 'Refund not found', details: refundError.message }, { status: 404 });
    }

    if (!refund) {
      console.log('[Refund API GET] No refund found with ID:', refundId);
      return NextResponse.json({ error: 'Refund not found' }, { status: 404 });
    }

    // Non-admins can only view their own refunds
    if (!isAdmin && refund.user_id !== userId) {
      console.log('[Refund API GET] Access denied - user does not own refund');
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Fetch the related order
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, total_amount, status, stripe_payment_intent_id, store_credit_used')
      .eq('id', refund.order_id)
      .single();

    if (!orderError && order) {
      refund.order = order;
    }

    // Fetch the user profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, email')
      .eq('id', refund.user_id)
      .single();

    if (!profileError && profile) {
      refund.profile = profile;
    }

    console.log('[Refund API GET] Successfully fetched refund with relations');

    return NextResponse.json(refund);

  } catch (error) {
    console.error('[Refund API GET] Unexpected error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// Update refund (admin only for status changes)
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const refundId = parseInt(id, 10);

    console.log('[Refund API PATCH] Starting - ID:', refundId);

    if (isNaN(refundId)) {
      console.log('[Refund API PATCH] Invalid ID');
      return NextResponse.json({ error: 'Invalid refund ID' }, { status: 400 });
    }

    const authHeader = request.headers.get('authorization');
    console.log('[Refund API PATCH] Auth header present:', !!authHeader);

    const { userId, isAdmin } = await verifyUser(authHeader);
    console.log('[Refund API PATCH] User ID:', userId, 'Is Admin:', isAdmin);

    if (!userId) {
      console.log('[Refund API PATCH] No user ID - Unauthorized');
      return NextResponse.json({ error: 'Unauthorized - No valid session' }, { status: 401 });
    }

    if (!isAdmin) {
      console.log('[Refund API PATCH] User is not admin');
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    console.log('[Refund API PATCH] Body:', body);

    // Get current refund with profile for email
    const { data: currentRefund, error: fetchError } = await supabase
      .from('refunds')
      .select(`
        *,
        profile:profiles!refunds_user_id_fkey (
          first_name,
          last_name,
          email
        )
      `)
      .eq('id', refundId)
      .single();

    console.log('[Refund API PATCH] Fetch result:', { 
      found: !!currentRefund, 
      error: fetchError?.message 
    });

    if (fetchError || !currentRefund) {
      console.error('[Refund API PATCH] Refund not found:', fetchError);
      return NextResponse.json({ 
        error: 'Refund not found',
        details: fetchError?.message 
      }, { status: 404 });
    }

    // Build update object
    const updateData: Record<string, any> = {};

    if (body.status) {
      updateData.status = body.status;
      
      if (body.status === 'approved') {
        updateData.approved_at = new Date().toISOString();
      }
    }

    if (body.admin_notes !== undefined) {
      updateData.admin_notes = body.admin_notes;
    }

    if (body.return_requested !== undefined) {
      updateData.return_requested = body.return_requested;
    }

    if (body.return_tracking_number !== undefined) {
      updateData.return_tracking_number = body.return_tracking_number;
    }

    if (body.return_received_at !== undefined) {
      updateData.return_received_at = body.return_received_at;
    }

    // Handle partial refund amount update
    if (body.amount !== undefined) {
      updateData.amount = body.amount;
    }

    console.log('[Refund API PATCH] Updating with:', updateData);

    const { data: updatedRefund, error: updateError } = await supabase
      .from('refunds')
      .update(updateData)
      .eq('id', refundId)
      .select()
      .single();

    if (updateError) {
      console.error('[Refund API PATCH] Update error:', updateError);
      return NextResponse.json({ 
        error: 'Failed to update refund',
        details: updateError.message 
      }, { status: 500 });
    }

    console.log('[Refund API PATCH] Update successful');

    // Send email notification based on status change
    try {
      const profile = currentRefund.profile;
      if (profile?.email && body.status) {
        let subject = '';
        let content = '';

        switch (body.status) {
          case 'approved':
            subject = `Refund Approved - Order #${currentRefund.order_id}`;
            content = `
              <h2 style="color: #10B981;">Refund Request Approved</h2>
              <p>Dear ${profile.first_name || 'Customer'},</p>
              <p>Great news! Your refund request for Order #${currentRefund.order_id} has been approved.</p>
              <p><strong>Amount:</strong> €${(updateData.amount || currentRefund.amount).toFixed(2)}</p>
              <p>Your refund will be processed shortly.</p>
            `;
            break;

          case 'rejected':
            subject = `Refund Request Update - Order #${currentRefund.order_id}`;
            content = `
              <h2 style="color: #EF4444;">Refund Request Declined</h2>
              <p>Dear ${profile.first_name || 'Customer'},</p>
              <p>We regret to inform you that your refund request for Order #${currentRefund.order_id} has been declined.</p>
              ${body.admin_notes ? `<p><strong>Reason:</strong> ${body.admin_notes}</p>` : ''}
              <p>If you have questions, please contact our support team.</p>
            `;
            break;

          case 'return_requested':
            subject = `Return Required - Order #${currentRefund.order_id}`;
            content = `
              <h2 style="color: #8B5CF6;">Return Required for Refund</h2>
              <p>Dear ${profile.first_name || 'Customer'},</p>
              <p>To process your refund for Order #${currentRefund.order_id}, we need you to return the item(s).</p>
              <div style="background-color: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
                <h3>Return Instructions:</h3>
                <p>${body.admin_notes || 'Please ship the items back to our return address. Once we receive and inspect the items, your refund will be processed.'}</p>
              </div>
              <p><strong>Refund Amount:</strong> €${currentRefund.amount.toFixed(2)}</p>
            `;
            break;

          case 'return_received':
            subject = `Return Received - Order #${currentRefund.order_id}`;
            content = `
              <h2 style="color: #6366F1;">Return Received</h2>
              <p>Dear ${profile.first_name || 'Customer'},</p>
              <p>We have received your returned item(s) for Order #${currentRefund.order_id}.</p>
              <p>Your refund of €${currentRefund.amount.toFixed(2)} will be processed shortly.</p>
            `;
            break;
        }

        if (subject && content) {
          await NotificationService.sendEmail({
            to: profile.email,
            subject,
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                ${content}
                <p>Thank you,  
The BAARN Team</p>
              </div>
            `
          });
          console.log('[Refund API PATCH] Email sent to:', profile.email);
        }
      }
    } catch (emailError) {
      console.error('[Refund API PATCH] Email error:', emailError);
      // Don't fail the request if email fails
    }

    console.log('[Refund API PATCH] Complete - Success');

    return NextResponse.json({
      message: `Refund ${body.status || 'updated'} successfully`,
      refund: updatedRefund
    });

  } catch (error) {
    console.error('[Refund API PATCH] Unexpected error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// Cancel/delete refund request
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const refundId = parseInt(id, 10);

    if (isNaN(refundId)) {
      return NextResponse.json({ error: 'Invalid refund ID' }, { status: 400 });
    }

    const { userId, isAdmin } = await verifyUser(request.headers.get('authorization'));

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: refund, error: fetchError } = await supabase
      .from('refunds')
      .select('*')
      .eq('id', refundId)
      .single();

    if (fetchError || !refund) {
      return NextResponse.json({ error: 'Refund not found' }, { status: 404 });
    }

    // Non-admins can only delete their own pending refunds
    if (!isAdmin) {
      if (refund.user_id !== userId) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }
      if (refund.status !== 'pending') {
        return NextResponse.json({
          error: 'Can only cancel pending refund requests'
        }, { status: 400 });
      }
    }

    const { error: deleteError } = await supabase
      .from('refunds')
      .delete()
      .eq('id', refundId);

    if (deleteError) {
      console.error('[Refund API DELETE] Delete error:', deleteError);
      return NextResponse.json({ error: 'Failed to delete refund' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Refund request cancelled successfully' });

  } catch (error) {
    console.error('[Refund API DELETE] error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
