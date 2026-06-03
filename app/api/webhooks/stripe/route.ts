import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { NotificationService } from '@/lib/services/notifications';
import { OrderService } from '@/lib/services/orders';
import { PaymentService } from '@/lib/services/payments';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-11-17.clover',
});

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature) {
    console.error('No Stripe signature provided');
    return NextResponse.json(
      { error: 'No signature provided' },
      { status: 400 }
    );
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return NextResponse.json(
      { error: 'Invalid signature' },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      case 'payment_intent.succeeded':
        console.log('Payment intent succeeded:', event.data.object.id);
        break;

      case 'payment_intent.payment_failed':
        console.log('Payment intent failed:', event.data.object.id);
        break;

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Error handling webhook:', error);
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    );
  }
}

async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
  console.log('Processing checkout session:', session.id);
  console.log('Session metadata:', session.metadata);
  console.log('Session customer email:', session.customer_email);

  const userId = session.client_reference_id;
  const metadata = session.metadata || {};

  if (!userId) {
    console.error('No user ID in session');
    return;
  }

  try {
    // Check if order already exists (idempotency)
    console.log('Checking for existing order with session ID:', session.id);
    const { order: existingOrder, error: existingError } = await OrderService.findOrderByStripeSessionId(session.id);

    if (existingError) {
      console.error('Error checking existing order:', existingError.message, existingError.code);
    }

    if (existingOrder) {
      console.log('Order already exists for session:', session.id);
      return;
    }

    // Get user's cart
    console.log('Fetching cart for user:', userId);
    const { cart, cartItems, cartError, cartItemsError } = await PaymentService.fetchCheckoutCartForUser(userId);

    if (cartError) {
      console.error('Error fetching cart:', cartError.message, cartError.code);
    }

    if (!cart) {
      console.error('No cart found for user:', userId);
      return;
    }

    console.log('Cart found:', cart.id);

    // Get cart items with product details
    console.log('Fetching cart items for cart:', cart.id);

    if (cartItemsError) {
      console.error('Error fetching cart items:', cartItemsError.message, cartItemsError.code);
    }

    if (!cartItems || cartItems.length === 0) {
      console.error('No cart items found');
      return;
    }

    console.log('Cart items found:', cartItems.length);

    const typedCartItems = cartItems;

    // Format shipping address
    const shippingAddress = metadata.address
      ? `${metadata.address}, ${metadata.city}, ${metadata.postalCode}, ${metadata.country}`
      : 'No address provided';

    // Calculate shipping cost (€10 standard)
    const shippingCost = 10;

    // Get store credit used from metadata
    const storeCreditUsed = parseFloat(metadata.storeCreditUsed || '0');

    console.log('[Webhook] Store credit used:', storeCreditUsed);
    console.log('[Webhook] Shipping cost:', shippingCost);

    // Create order in database
    const { order, error: orderError } = await OrderService.createStripeCheckoutOrder({
      userId,
      totalAmount: session.amount_total ? session.amount_total / 100 : 0,
      shippingAddress,
      shippingCost,
      stripePaymentId: session.payment_intent as string,
      stripeSessionId: session.id,
      paymentMethod: storeCreditUsed > 0 ? 'partial_credit' : 'stripe',
      storeCreditUsed,
    });

    if (orderError) {
      console.error('Error creating order:', orderError.message, orderError.code);
      return;
    }

    if (!order) {
      console.error('Order creation returned null');
      return;
    }

    console.log('Order created successfully:', order.id);

    // Create order items and update stock
    for (const item of typedCartItems) {
      const productPrice = item.products?.price || 0;
      const currentStock = item.products?.stock_quantity || 0;

      // Create order item
      const { error: orderItemError } = await OrderService.createOrderItem({
        orderId: order.id,
        productId: item.product_id,
        quantity: item.quantity,
        priceAtPurchase: productPrice,
      });

      if (orderItemError) {
        console.error('Error creating order item:', orderItemError);
        continue;
      }

      // Update stock
      const { newStock, error: stockError } = await PaymentService.updateCheckoutProductStock({
        productId: item.product_id,
        currentStock,
        quantity: item.quantity,
      });

      if (stockError) {
        console.error('Error updating stock for product', item.product_id, ':', stockError);
      } else {
        console.log(`Stock updated for product ${item.product_id}: ${currentStock} -> ${newStock}`);
      }
    }

    // Deduct store credit if used
    if (storeCreditUsed > 0) {
      console.log('[Webhook] Deducting store credit:', storeCreditUsed);

      const {
        creditData,
        creditFetchError,
        updateError,
        newBalance,
      } = await PaymentService.deductStoreCreditForCheckout({
        userId,
        storeCreditUsed,
      });

      if (creditFetchError) {
        console.error('[Webhook] Error fetching store credit:', creditFetchError);
      } else if (creditData) {
        if (updateError) {
          console.error('[Webhook] Failed to update store credit:', updateError);
        } else {
          console.log('[Webhook] ✅ Store credit deducted. New balance:', newBalance);
        }
      }
    }

    // Clear cart
    const { error: clearError } = await PaymentService.clearCheckoutCart(cart.id);

    if (clearError) {
      console.error('Error clearing cart:', clearError);
    }

    // Send confirmation email
    const customerEmail = session.customer_email;
    const customerName = metadata.fullName || 'Customer';

    if (customerEmail) {
      try {
        const emailContent = NotificationService.getOrderConfirmationEmail({
          customerName,
          orderId: order.id,
          orderTotal: order.total_amount,
          shippingCost: shippingCost,
          orderDate: new Date(order.created_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }),
          shippingAddress: shippingAddress,
        });

        await NotificationService.sendEmail({
          to: customerEmail,
          subject: emailContent.subject,
          html: emailContent.html,
        });

        console.log('Order confirmation email sent to:', customerEmail);
      } catch (emailError) {
        console.error('Error sending email:', emailError);
      }
    }

    console.log('Order processing completed successfully for session:', session.id);
  } catch (error) {
    console.error('Unexpected error in handleCheckoutSessionCompleted:', error);
  }
}
