import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export interface OrderProductImageRecord {
  id: number;
  image_url: string | null;
  is_main: boolean | null;
}

export interface OrderProductRecord {
  id: number;
  name: string | null;
  price: number | null;
  product_images?: OrderProductImageRecord[] | null;
}

export interface RawOrderItemRecord {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products?: OrderProductRecord | OrderProductRecord[] | null;
}

export interface TransformedOrderItemRecord {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products: {
    id: number | undefined;
    name: string | null | undefined;
    price: number | null | undefined;
    image_url: string | null;
  };
}

export interface OrderWithItemsRecord {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string | null;
  shipping_cost?: number | null;
  store_credit_used?: number | null;
  order_items?: RawOrderItemRecord[] | null;
}

export interface TransformedOrderRecord extends Omit<OrderWithItemsRecord, 'order_items'> {
  order_items: TransformedOrderItemRecord[];
}

export interface ManualOrderItemInput {
  id: number;
  quantity: number;
  price: number;
}

export interface ManualOrderInput {
  userId: string;
  items: ManualOrderItemInput[];
  totalAmount: number;
  shippingCost: number;
  shippingAddress: string;
  paymentMethod: string;
  storeCreditUsed: number;
}

export interface ManualOrderResult {
  order: {
    id: number;
    total_amount: number;
    status: string;
  } | null;
  error: string | null;
}

export interface CancellableOrderRecord {
  id: number;
  user_id: string;
  status: string;
  total_amount: number;
  created_at: string;
  stripe_payment_id: string | null;
  payment_status: string | null;
}

export interface AdminOrderWithCustomer {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string | null;
  shipping_cost: number;
  user_id: string;
  is_cancelled: boolean;
  cancelled_at: string | null;
  profile: {
    first_name: string | null;
    last_name: string | null;
    email: string | null;
  } | null;
}

export interface AdminStatusOrderRecord {
  id: number;
  user_id: string;
  total_amount: number;
  status: string;
}

export interface AdminStatusUpdateResult {
  order: AdminStatusOrderRecord | null;
  oldStatus: string | null;
  error: 'not_found' | 'update_failed' | null;
}

export interface ExistingStripeSessionOrderRecord {
  id: number;
}

export interface StripeCheckoutOrderInput {
  userId: string;
  totalAmount: number;
  shippingAddress: string;
  shippingCost: number;
  stripePaymentId: string;
  stripeSessionId: string;
  paymentMethod: string;
  storeCreditUsed: number;
}

export interface StripeCheckoutOrderRecord {
  id: number;
  total_amount: number;
  created_at: string;
}

export interface CreateOrderItemInput {
  orderId: number;
  productId: number;
  quantity: number;
  priceAtPurchase: number;
}

export interface AdminCancellationOrderRecord {
  id: number;
  user_id: string;
  total_amount: number | string;
  status: string;
  store_credit_used: number | string | null;
  stripe_payment_intent_id?: string | null;
  stripe_payment_id?: string | null;
}

interface RawAdminProfileRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
}

function normalizeOrderItemProduct(product: RawOrderItemRecord['products']): OrderProductRecord | null {
  if (Array.isArray(product)) {
    return product[0] || null;
  }

  return product || null;
}

function transformOrderItems(items: RawOrderItemRecord[] | null | undefined, placeholderImage: string | null): TransformedOrderItemRecord[] {
  return items?.map((item) => {
    const product = normalizeOrderItemProduct(item.products);
    const productImages = product?.product_images || [];
    const mainImage = productImages.find((img) => img.is_main) || productImages[0];

    return {
      id: item.id,
      product_id: item.product_id,
      quantity: item.quantity,
      price_at_purchase: item.price_at_purchase,
      products: {
        id: product?.id,
        name: product?.name,
        price: product?.price,
        image_url: mainImage?.image_url || placeholderImage,
      },
    };
  }) || [];
}

export async function listUserOrders(userId: string): Promise<TransformedOrderRecord[]> {
  const { data: orders, error } = await supabase
    .from('orders')
    .select(`
      id,
      created_at,
      total_amount,
      status,
      payment_status,
      shipping_address,
      store_credit_used,
      order_items (
        id,
        product_id,
        quantity,
        price_at_purchase,
        products (
          id,
          name,
          price,
          product_images (
            id,
            image_url,
            is_main
          )
        )
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return ((orders || []) as unknown as OrderWithItemsRecord[]).map((order) => ({
    ...order,
    order_items: transformOrderItems(order.order_items, '/placeholder.png'),
  }));
}

export async function getOrderDetailForUser(orderId: number, userId: string): Promise<TransformedOrderRecord | null> {
  const { data: order, error } = await supabase
    .from('orders')
    .select(`
      id, created_at, total_amount, status, payment_status, shipping_address, shipping_cost, store_credit_used,
      order_items (
        id, product_id, quantity, price_at_purchase,
        products ( id, name, price, product_images ( id, image_url, is_main ) )
      )
    `)
    .eq('id', orderId)
    .eq('user_id', userId)
    .single();

  if (error || !order) {
    return null;
  }

  const typedOrder = order as unknown as OrderWithItemsRecord;
  return {
    ...typedOrder,
    order_items: transformOrderItems(typedOrder.order_items, null),
  };
}

export async function getOrderByStripeSessionForUser(sessionId: string, userId: string) {
  return supabase
    .from('orders')
    .select('*')
    .eq('stripe_session_id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
}

export async function findOrderByStripeSessionId(sessionId: string) {
  const { data: order, error } = await supabase
    .from('orders')
    .select('id')
    .eq('stripe_session_id', sessionId)
    .maybeSingle();

  return {
    order: order as ExistingStripeSessionOrderRecord | null,
    error,
  };
}

export async function createStripeCheckoutOrder(input: StripeCheckoutOrderInput) {
  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      user_id: input.userId,
      total_amount: input.totalAmount,
      status: 'confirmed',
      payment_status: 'paid',
      shipping_address: input.shippingAddress,
      shipping_cost: input.shippingCost,
      stripe_payment_id: input.stripePaymentId,
      stripe_session_id: input.stripeSessionId,
      payment_method: input.paymentMethod,
      store_credit_used: input.storeCreditUsed,
    })
    .select()
    .single();

  return {
    order: order as StripeCheckoutOrderRecord | null,
    error,
  };
}

export async function createOrderItem(input: CreateOrderItemInput) {
  const { error } = await supabase
    .from('order_items')
    .insert({
      order_id: input.orderId,
      product_id: input.productId,
      quantity: input.quantity,
      price_at_purchase: input.priceAtPurchase,
    });

  return { error };
}

export async function createManualOrder(input: ManualOrderInput): Promise<ManualOrderResult> {
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .insert({
      user_id: input.userId,
      total_amount: input.totalAmount + input.shippingCost,
      status: 'confirmed',
      payment_status: 'paid',
      shipping_address: input.shippingAddress,
      shipping_cost: input.shippingCost,
      payment_method: input.paymentMethod,
      store_credit_used: input.storeCreditUsed,
    })
    .select()
    .single();

  if (orderError || !order) {
    console.error('[Order Service] Failed to create order:', orderError);
    return { order: null, error: 'Failed to create order' };
  }

  const orderItems = input.items.map((item) => ({
    order_id: order.id,
    product_id: item.id,
    quantity: item.quantity,
    price_at_purchase: item.price,
  }));

  const { error: itemsError } = await supabase
    .from('order_items')
    .insert(orderItems);

  if (itemsError) {
    console.error('[Order Service] Failed to create order items:', itemsError);
    await supabase.from('orders').delete().eq('id', order.id);
    return { order: null, error: 'Failed to create order items' };
  }

  return {
    order: {
      id: order.id,
      total_amount: order.total_amount,
      status: order.status,
    },
    error: null,
  };
}

export async function getCancellableOrder(orderId: string): Promise<CancellableOrderRecord | null> {
  const { data: order, error } = await supabase
    .from('orders')
    .select('id, user_id, status, total_amount, created_at, stripe_payment_id, payment_status')
    .eq('id', orderId)
    .single();

  if (error || !order) {
    return null;
  }

  return order as CancellableOrderRecord;
}

export async function updateOrderStatus(orderId: string | number, status: string) {
  return supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId);
}

export async function listAdminOrdersWithCustomers(): Promise<AdminOrderWithCustomer[]> {
  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select(`
      id,
      created_at,
      total_amount,
      status,
      payment_status,
      shipping_address,
      shipping_cost,
      user_id,
      is_cancelled,
      cancelled_at
    `)
    .order('created_at', { ascending: false });

  if (ordersError) {
    throw ordersError;
  }

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, email');

  if (profilesError) {
    console.error('[Order Service] Failed to fetch profiles:', profilesError);
  }

  return ((orders || []) as Omit<AdminOrderWithCustomer, 'profile'>[]).map((order) => {
    const customerProfile = (profiles as RawAdminProfileRecord[] | null)?.find((profile) => profile.id === order.user_id) || null;

    return {
      ...order,
      profile: customerProfile ? {
        first_name: customerProfile.first_name,
        last_name: customerProfile.last_name,
        email: customerProfile.email,
      } : null,
    };
  });
}

export async function getAdminOrderForCancellation(orderId: number | string) {
  const { data: order, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single();

  return {
    order: order as AdminCancellationOrderRecord | null,
    error,
  };
}

export async function markAdminOrderStripeRefundMissingPaymentIntent(orderId: number | string, reason: string) {
  return supabase
    .from('orders')
    .update({
      status: 'cancelled',
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
      refund_status: 'failed',
      refund_method: 'stripe',
    })
    .eq('id', orderId);
}

export async function markAdminOrderStripeRefunded(orderId: number | string, reason: string) {
  return supabase
    .from('orders')
    .update({
      status: 'refunded',
      refund_status: 'completed',
      refund_method: 'stripe',
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
    })
    .eq('id', orderId);
}

export async function markAdminOrderStripeRefundFailed(orderId: number | string, reason: string) {
  return supabase
    .from('orders')
    .update({
      status: 'cancelled',
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
      refund_status: 'failed',
    })
    .eq('id', orderId);
}

export async function markAdminOrderStoreCreditRefunded(orderId: number | string, reason: string) {
  return supabase
    .from('orders')
    .update({
      status: 'refunded',
      refund_status: 'completed',
      refund_method: 'store_credit',
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
    })
    .eq('id', orderId);
}

export async function markAdminOrderPendingMixedRefundChoice(orderId: number | string, reason: string, deadline: string) {
  return supabase
    .from('orders')
    .update({
      status: 'cancelled',
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
      refund_status: 'pending_choice',
      refund_method: 'pending_user_choice',
      refund_choice_deadline: deadline,
    })
    .eq('id', orderId);
}

export async function updateAdminOrderStatus(orderId: number | string, status: string): Promise<AdminStatusUpdateResult> {
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, user_id, total_amount, status')
    .eq('id', orderId)
    .single();

  if (orderError || !order) {
    return { order: null, oldStatus: null, error: 'not_found' };
  }

  const typedOrder = order as AdminStatusOrderRecord;
  const oldStatus = typedOrder.status;

  const { error: updateError } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId);

  if (updateError) {
    return { order: typedOrder, oldStatus, error: 'update_failed' };
  }

  return { order: typedOrder, oldStatus, error: null };
}

export const OrderService = {
  listUserOrders,
  getOrderDetailForUser,
  getOrderByStripeSessionForUser,
  findOrderByStripeSessionId,
  createStripeCheckoutOrder,
  createOrderItem,
  createManualOrder,
  getCancellableOrder,
  updateOrderStatus,
  listAdminOrdersWithCustomers,
  getAdminOrderForCancellation,
  markAdminOrderStripeRefundMissingPaymentIntent,
  markAdminOrderStripeRefunded,
  markAdminOrderStripeRefundFailed,
  markAdminOrderStoreCreditRefunded,
  markAdminOrderPendingMixedRefundChoice,
  updateAdminOrderStatus,
};
