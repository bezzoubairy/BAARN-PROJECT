import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { NotificationService } from '@/lib/services/notifications';
import { OrderService } from '@/lib/services/orders';
import { RefundCreditService, RefundCreditServiceError } from '@/lib/services/refunds';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface CheckoutOrderItem {
  id: number;
  name: string;
  quantity: number;
  price: number;
}

export async function POST(request: NextRequest) {
  try {
    // Extract token
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);

    // Verify user
    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { 
      items, 
      shippingInfo, 
      userId, 
      storeCreditUsed = 0,
      paymentMethod = 'store_credit',
      totalAmount,
      shippingCost 
    } = await request.json();

    const orderItems = items as CheckoutOrderItem[];

    console.log('[Order Create API] Creating order for user:', userId);
    console.log('[Order Create API] Store credit used:', storeCreditUsed);
    console.log('[Order Create API] Payment method:', paymentMethod);

    if (userId !== user.id) {
      return NextResponse.json(
        { error: 'User ID mismatch' },
        { status: 403 }
      );
    }

    // Verify store credit balance
    if (storeCreditUsed > 0) {
      try {
        await RefundCreditService.ensureSufficientStoreCredit(userId, storeCreditUsed);
      } catch (error) {
        if (error instanceof RefundCreditServiceError) {
          return NextResponse.json(
            { error: error.message },
            { status: error.statusCode }
          );
        }

        throw error;
      }
    }

    // Format shipping address
    const shippingAddress = `${shippingInfo.address}, ${shippingInfo.city}, ${shippingInfo.postalCode}, ${shippingInfo.country}`;

    // Create order
    const { order, error: orderCreateError } = await OrderService.createManualOrder({
      userId,
      items: orderItems,
      totalAmount,
      shippingCost,
      shippingAddress,
      paymentMethod,
      storeCreditUsed,
    });

    if (orderCreateError || !order) {
      return NextResponse.json(
        { error: orderCreateError || 'Failed to create order' },
        { status: 500 }
      );
    }

    console.log('[Order Create API] Order created:', order.id);

    // Deduct store credit if used
    if (storeCreditUsed > 0) {
      try {
        const debitResult = await RefundCreditService.debitStoreCredit(userId, storeCreditUsed);

        if (debitResult) {
          console.log('[Order Create API] Store credit deducted. New balance:', debitResult.newBalance);
        }
      } catch (error) {
        console.error('[Order Create API] Failed to update store credit:', error);
      }
    }

  
    // SEND ORDER CONFIRMATION EMAIL
    
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('email, first_name, last_name')
        .eq('id', userId)
        .single();

      if (profile?.email) {
        const customerName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Customer';
        const orderTotal = (totalAmount + shippingCost).toFixed(2);
        const subtotal = totalAmount.toFixed(2);

        // Build items HTML
        const itemsHtml = orderItems.map((item) => `
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #eee;">
              <strong>${item.name}</strong>  

              <small style="color: #666;">Qty: ${item.quantity}</small>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: right;">
              €${(item.price * item.quantity).toFixed(2)}
            </td>
          </tr>
        `).join('');

        await NotificationService.sendEmail({
          to: profile.email,
          subject: `Order Confirmed - Order #${order.id} - BAARN`,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #000; color: #fff; padding: 30px; text-align: center; }
                .content { background-color: #f9f9f9; padding: 30px; }
                .success-box { background-color: #d4edda; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #28a745; text-align: center; }
                .order-details { background-color: #fff; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid #e0e0e0; }
                .payment-badge { display: inline-block; background-color: #7c3aed; color: white; padding: 5px 15px; border-radius: 20px; font-size: 14px; }
                .button { display: inline-block; background-color: #000; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
                .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
                .totals-table { width: 100%; margin-top: 15px; }
                .totals-table td { padding: 8px 0; }
                .totals-table .total-row { font-size: 18px; font-weight: bold; border-top: 2px solid #000; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BAARN</h1>
                  <p>Order Confirmation</p>
                </div>
                <div class="content">
                  <div class="success-box">
                    <h2 style="margin: 0 0 10px 0; color: #155724;">✓ Thank You for Your Order!</h2>
                    <p style="margin: 0;">Your order has been confirmed and is being processed.</p>
                  </div>
                  
                  <p>Hi ${customerName},</p>
                  <p>We're excited to confirm your order. Here are the details:</p>
                  
                  <div class="order-details">
                    <table style="width: 100%; margin-bottom: 15px;">
                      <tr>
                        <td><strong>Order Number:</strong></td>
                        <td style="text-align: right;"><strong>#${order.id}</strong></td>
                      </tr>
                      <tr>
                        <td><strong>Order Date:</strong></td>
                        <td style="text-align: right;">${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</td>
                      </tr>
                      <tr>
                        <td><strong>Payment Method:</strong></td>
                        <td style="text-align: right;"><span class="payment-badge">Store Credit</span></td>
                      </tr>
                    </table>
                    
                    <h3 style="margin: 20px 0 10px 0; border-bottom: 1px solid #eee; padding-bottom: 10px;">Order Items</h3>
                    <table style="width: 100%;">
                      ${itemsHtml}
                    </table>
                    
                    <table class="totals-table">
                      <tr>
                        <td>Subtotal:</td>
                        <td style="text-align: right;">€${subtotal}</td>
                      </tr>
                      <tr>
                        <td>Shipping:</td>
                        <td style="text-align: right;">€${shippingCost.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td>Store Credit Used:</td>
                        <td style="text-align: right; color: #7c3aed;">-€${storeCreditUsed.toFixed(2)}</td>
                      </tr>
                      <tr class="total-row">
                        <td style="padding-top: 15px;">Total Paid:</td>
                        <td style="text-align: right; padding-top: 15px;">€${orderTotal}</td>
                      </tr>
                    </table>
                  </div>
                  
                  <div class="order-details">
                    <h3 style="margin-top: 0;">Shipping Address</h3>
                    <p style="margin-bottom: 0;">
                      ${shippingInfo.fullName}  

                      ${shippingInfo.address}  

                      ${shippingInfo.city}, ${shippingInfo.postalCode}  

                      ${shippingInfo.country}
                    </p>
                  </div>
                  
                  <div style="text-align: center;">
                    <a href="${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/orders" class="button">View Your Order</a>
                  </div>
                  
                  <p>We'll send you another email when your order ships.</p>
                  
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
        } );

        console.log(`[Order Create API] Confirmation email sent to: ${profile.email}`);
      }
    } catch (emailError) {
      console.error('[Order Create API] Failed to send confirmation email:', emailError);
      // Don't fail the order if email fails
    }

    return NextResponse.json({
      success: true,
      order: {
        id: order.id,
        total_amount: order.total_amount,
        status: order.status,
      },
    });

  } catch (error) {
    console.error('[Order Create API] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
