import 'server-only';

import type { PostgrestError } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { supabaseAdmin as supabase } from '@/lib/supabase-server';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-11-17.clover',
});

export class PaymentServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500
  ) {
    super(message);
    this.name = 'PaymentServiceError';
  }
}

export interface CheckoutItemInput {
  name: string;
  image_url: string;
  price: number;
  quantity: number;
}

export interface CheckoutShippingInfoInput {
  email: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
}

export interface CreateCheckoutSessionInput {
  items: CheckoutItemInput[];
  shippingInfo: CheckoutShippingInfoInput;
  userId: string;
  storeCreditUsed?: number;
}

export interface CreateCheckoutSessionResult {
  url: string | null;
  sessionId: string;
}

export interface VerifyPaymentSessionResult {
  paymentStatus: Stripe.Checkout.Session.PaymentStatus;
  sessionId: string;
  amountTotal: number | null;
  customerEmail: string | null;
}

export interface CheckoutCartRecord {
  id: string;
}

export interface CheckoutCartProductRecord {
  price: number;
  stock_quantity: number;
}

export interface CheckoutCartItemWithProduct {
  id: string;
  product_id: number;
  quantity: number;
  products: CheckoutCartProductRecord | null;
}

export interface FetchCheckoutCartResult {
  cart: CheckoutCartRecord | null;
  cartItems: CheckoutCartItemWithProduct[];
  cartError: PostgrestError | null;
  cartItemsError: PostgrestError | null;
}

export interface UpdateCheckoutProductStockInput {
  productId: number;
  currentStock: number;
  quantity: number;
}

export interface UpdateCheckoutProductStockResult {
  newStock: number;
  error: PostgrestError | null;
}

export interface DeductStoreCreditForCheckoutInput {
  userId: string;
  storeCreditUsed: number;
}

export interface CheckoutStoreCreditRecord {
  balance: number;
  total_used: number | null;
}

export interface DeductStoreCreditForCheckoutResult {
  creditData: CheckoutStoreCreditRecord | null;
  creditFetchError: PostgrestError | null;
  updateError: PostgrestError | null;
  newBalance: number | null;
}

export interface ClearCheckoutCartResult {
  error: PostgrestError | null;
}

export async function createCheckoutSession(
  input: CreateCheckoutSessionInput
): Promise<CreateCheckoutSessionResult> {
  const { items, shippingInfo, userId, storeCreditUsed = 0 } = input;

  console.log('Creating Stripe checkout session...');
  console.log('Items:', items);
  console.log('Shipping info:', shippingInfo);
  console.log('User ID:', userId);
  console.log('Store credit used:', storeCreditUsed);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingCost = 10;
  const totalBeforeCredit = subtotal + shippingCost;
  const amountToPay = Math.max(0, totalBeforeCredit - storeCreditUsed);

  console.log('Subtotal:', subtotal);
  console.log('Shipping:', shippingCost);
  console.log('Total before credit:', totalBeforeCredit);
  console.log('Amount to pay with Stripe:', amountToPay);

  if (amountToPay <= 0) {
    throw new PaymentServiceError(
      'Order is fully paid with store credit. Use direct order creation instead.',
      400
    );
  }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map((item) => ({
    price_data: {
      currency: 'eur',
      product_data: {
        name: item.name,
        images: [item.image_url],
      },
      unit_amount: Math.round(item.price * 100),
    },
    quantity: item.quantity,
  }));

  lineItems.push({
    price_data: {
      currency: 'eur',
      product_data: {
        name: 'Shipping',
      },
      unit_amount: 1000,
    },
    quantity: 1,
  });

  let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined = undefined;

  if (storeCreditUsed > 0) {
    try {
      const coupon = await stripe.coupons.create({
        amount_off: Math.round(storeCreditUsed * 100),
        currency: 'eur',
        duration: 'once',
        name: `Store Credit: €${storeCreditUsed.toFixed(2)}`,
      });

      discounts = [
        {
          coupon: coupon.id,
        },
      ];
    } catch (couponError) {
      console.error('Failed to create coupon:', couponError);
    }
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    client_reference_id: userId,
    line_items: lineItems,
    mode: 'payment',
    discounts,
    success_url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/order/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/order/cancel`,
    customer_email: shippingInfo.email,
    metadata: {
      fullName: shippingInfo.fullName,
      phone: shippingInfo.phone,
      address: shippingInfo.address,
      city: shippingInfo.city,
      postalCode: shippingInfo.postalCode,
      country: shippingInfo.country,
      storeCreditUsed: storeCreditUsed.toString(),
    },
    shipping_options: [
      {
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: {
            amount: 1000,
            currency: 'eur',
          },
          display_name: 'Standard Shipping',
          delivery_estimate: {
            minimum: {
              unit: 'business_day',
              value: 5,
            },
            maximum: {
              unit: 'business_day',
              value: 7,
            },
          },
        },
      },
    ],
  });

  console.log('Stripe session created:', session.id);

  return {
    url: session.url,
    sessionId: session.id,
  };
}

export async function verifyPaymentSession(
  sessionId: string
): Promise<VerifyPaymentSessionResult | null> {
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (!session) {
    return null;
  }

  return {
    paymentStatus: session.payment_status,
    sessionId: session.id,
    amountTotal: session.amount_total,
    customerEmail: session.customer_email,
  };
}

export async function fetchCheckoutCartForUser(
  userId: string
): Promise<FetchCheckoutCartResult> {
  const { data: cart, error: cartError } = await supabase
    .from('cart')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (cartError || !cart) {
    return {
      cart: (cart as CheckoutCartRecord | null) ?? null,
      cartItems: [],
      cartError,
      cartItemsError: null,
    };
  }

  const { data: cartItems, error: cartItemsError } = await supabase
    .from('cart_items')
    .select(`
      id,
      product_id,
      quantity,
      products (
        price,
        stock_quantity
      )
    `)
    .eq('cart_id', cart.id);

  return {
    cart: cart as CheckoutCartRecord,
    cartItems: (cartItems as unknown as CheckoutCartItemWithProduct[] | null) ?? [],
    cartError: null,
    cartItemsError,
  };
}

export async function updateCheckoutProductStock(
  input: UpdateCheckoutProductStockInput
): Promise<UpdateCheckoutProductStockResult> {
  const { productId, currentStock, quantity } = input;
  const newStock = Math.max(0, currentStock - quantity);

  const { error } = await supabase
    .from('products')
    .update({ stock_quantity: newStock })
    .eq('id', productId);

  return {
    newStock,
    error,
  };
}

export async function deductStoreCreditForCheckout(
  input: DeductStoreCreditForCheckoutInput
): Promise<DeductStoreCreditForCheckoutResult> {
  const { userId, storeCreditUsed } = input;

  const { data: creditData, error: creditFetchError } = await supabase
    .from('store_credits')
    .select('balance, total_used')
    .eq('user_id', userId)
    .single();

  if (creditFetchError || !creditData) {
    return {
      creditData: (creditData as CheckoutStoreCreditRecord | null) ?? null,
      creditFetchError,
      updateError: null,
      newBalance: null,
    };
  }

  const typedCreditData = creditData as CheckoutStoreCreditRecord;
  const newBalance = Math.max(0, typedCreditData.balance - storeCreditUsed);
  const newTotalUsed = (typedCreditData.total_used || 0) + storeCreditUsed;

  const { error: updateError } = await supabase
    .from('store_credits')
    .update({
      balance: newBalance,
      total_used: newTotalUsed,
    })
    .eq('user_id', userId);

  return {
    creditData: typedCreditData,
    creditFetchError: null,
    updateError,
    newBalance,
  };
}

export async function clearCheckoutCart(cartId: string): Promise<ClearCheckoutCartResult> {
  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('cart_id', cartId);

  return { error };
}

export const PaymentService = {
  createCheckoutSession,
  verifyPaymentSession,
  fetchCheckoutCartForUser,
  updateCheckoutProductStock,
  deductStoreCreditForCheckout,
  clearCheckoutCart,
};
