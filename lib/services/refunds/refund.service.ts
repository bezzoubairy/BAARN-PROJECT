import 'server-only';

import type { PostgrestError } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { supabaseAdmin as supabase } from '@/lib/supabase-server';
import { OrderService, type AdminCancellationOrderRecord } from '@/lib/services/orders';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-11-17.clover',
});

export class RefundCreditServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500
  ) {
    super(message);
    this.name = 'RefundCreditServiceError';
  }
}

export type RefundChoiceMethod = 'store_credit' | 'original_method';
export type CancellationRefundMethod = 'original_payment' | 'store_credit';

export interface StoreCreditRecord {
  user_id: string;
  balance: number;
  total_earned: number;
  total_used: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface StoreCreditMutationResult {
  credit: StoreCreditRecord;
  previousBalance: number;
  newBalance: number;
  amountAdded: number;
}

export interface StoreCreditBalanceResult {
  credit: StoreCreditRecord;
  error: PostgrestError | null;
}

export interface CreateStripeRefundInput {
  paymentIntentId: string;
  amount: number;
  reason?: Stripe.RefundCreateParams.Reason;
}

export interface StripeRefundResult {
  stripeRefundId: string;
  status: string | null;
}

export interface ProcessCancellationRefundInput {
  userId: string;
  totalAmount: number;
  refundType: CancellationRefundMethod | string | null;
  stripePaymentId?: string | null;
}

export interface ProcessCancellationRefundResult {
  refundProcessed: boolean;
  refundMethod: 'none' | 'stripe' | 'store_credit';
  stripeRefundId: string | null;
  storeCredit: StoreCreditMutationResult | null;
}

export type AdminOrderCancellationPaymentScenario = 'stripe_only' | 'store_credit_only' | 'mixed';

export type AdminOrderCancellationOutcome =
  | {
      type: 'stripe_refunded';
      paymentScenario: 'stripe_only';
      stripeRefundId: string;
    }
  | {
      type: 'stripe_refund_failed';
      paymentScenario: 'stripe_only';
      errorMessage: string;
    }
  | {
      type: 'missing_payment_intent';
      paymentScenario: 'stripe_only';
    }
  | {
      type: 'store_credit_refunded';
      paymentScenario: 'store_credit_only';
      creditRestored: number;
      newBalance: number;
      storeCredit: StoreCreditMutationResult;
    }
  | {
      type: 'mixed_refund_choice_required';
      paymentScenario: 'mixed';
      refundRequestId: number | string;
      stripeAmount: number;
      storeCreditAmount: number;
      totalAmount: number;
    };

export interface ProcessAdminOrderCancellationInput {
  order: AdminCancellationOrderRecord;
  reason: string;
}

export interface ProcessMixedPaymentRefundChoiceInput {
  orderId: string;
  userId: string;
  chosenMethod: RefundChoiceMethod;
}

export interface RefundRequestRecord {
  id: number | string;
  order_id: number | string;
  user_id: string;
  status: string;
  total_amount: number | string | null;
  stripe_amount: number | string | null;
  store_credit_amount: number | string | null;
}

export interface MixedPaymentOrderRecord {
  id: number | string;
  user_id: string;
  stripe_payment_intent_id?: string | null;
  stripe_payment_id?: string | null;
}

export interface RefundCustomerProfileRecord {
  email: string | null;
  first_name: string | null;
  last_name: string | null;
}

export interface ProcessMixedPaymentRefundChoiceResult {
  refundRequest: RefundRequestRecord;
  order: MixedPaymentOrderRecord;
  profile: RefundCustomerProfileRecord | null;
  method: RefundChoiceMethod;
  totalAmount: number;
  stripeAmount: number;
  storeCreditAmount: number;
  stripeRefundId: string | null;
  storeCredit: StoreCreditMutationResult | null;
  customerEmail: string | null;
  customerName: string;
}

export type AdminRefundType = 'original_payment' | 'store_credit';

export interface ProcessAdminRefundApprovalInput {
  refundId: number;
  approvedBy: string;
  refundType: AdminRefundType;
  adminNotes?: string | null;
}

export interface AdminRefundOrderRecord {
  id: number | string;
  user_id?: string | null;
  total_amount?: number | string | null;
  stripe_payment_intent_id?: string | null;
}

export interface AdminRefundProfileRecord {
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}

export interface AdminRefundRecord {
  id: number;
  order_id: number;
  user_id: string;
  amount: number | string;
  status: string;
  orders?: AdminRefundOrderRecord | null;
  profiles?: AdminRefundProfileRecord | null;
}

export interface ProcessAdminRefundApprovalResult {
  refund: AdminRefundRecord;
  selectedRefundType: AdminRefundType;
  status: 'processed' | 'approved';
  stripeRefundId: string | null;
  storeCredit: StoreCreditMutationResult | null;
}

export interface ApprovedRefundOrderRecord {
  id: number | string;
  total_amount?: number | string | null;
  status?: string | null;
  stripe_payment_intent_id?: string | null;
  store_credit_used?: number | string | null;
}

export interface ApprovedRefundProfileRecord {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  store_credit?: number | string | null;
}

export interface ApprovedRefundRecord {
  id: number;
  amount: number;
  status: string;
  refund_type: 'store_credit' | 'original_payment' | string;
  order?: ApprovedRefundOrderRecord | null;
  profile?: ApprovedRefundProfileRecord | null;
}

export interface ProcessApprovedRefundExecutionResult {
  refund: ApprovedRefundRecord;
  order: ApprovedRefundOrderRecord;
  profile: ApprovedRefundProfileRecord;
  stripeRefundId: string | null;
  storeCreditRefunded: number;
}

export interface LegacyAdminPatchRefundRecord {
  id: number;
  order_id: number;
  user_id: string;
  amount: number;
  status: string;
  refund_type: string;
}

export interface ProcessLegacyAdminPatchApprovalResult {
  refund: LegacyAdminPatchRefundRecord;
  stripeRefundId: string | null;
  storeCredit: StoreCreditMutationResult | null;
}

export interface StoreCreditDebitResult {
  previousBalance: number;
  newBalance: number;
  amountDebited: number;
}

function parseAmount(value: unknown): number {
  const parsed = parseFloat(String(value ?? 0));
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildDefaultStoreCredit(userId: string): StoreCreditRecord {
  return {
    user_id: userId,
    balance: 0,
    total_earned: 0,
    total_used: 0,
  };
}

function normalizeStoreCreditRecord(userId: string, value: unknown): StoreCreditRecord {
  const record = (value || {}) as Partial<StoreCreditRecord>;

  return {
    user_id: record.user_id || userId,
    balance: parseAmount(record.balance),
    total_earned: parseAmount(record.total_earned),
    total_used: parseAmount(record.total_used),
    created_at: record.created_at ?? null,
    updated_at: record.updated_at ?? null,
  };
}

export async function getStoreCreditBalance(userId: string): Promise<StoreCreditBalanceResult> {
  const { data, error } = await supabase
    .from('store_credits')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return {
        credit: buildDefaultStoreCredit(userId),
        error: null,
      };
    }

    return {
      credit: buildDefaultStoreCredit(userId),
      error,
    };
  }

  return {
    credit: normalizeStoreCreditRecord(userId, data),
    error: null,
  };
}

export async function ensureSufficientStoreCredit(
  userId: string,
  amount: number
): Promise<StoreCreditBalanceResult> {
  const { data: creditData, error: creditError } = await supabase
    .from('store_credits')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (creditError || !creditData) {
    throw new RefundCreditServiceError('Store credit not found', 400);
  }

  const credit = normalizeStoreCreditRecord(userId, creditData);

  if (credit.balance < amount) {
    throw new RefundCreditServiceError('Insufficient store credit balance', 400);
  }

  return { credit, error: null };
}

export async function debitStoreCredit(
  userId: string,
  amount: number
): Promise<StoreCreditDebitResult | null> {
  const amountToDebit = parseAmount(amount);

  if (amountToDebit <= 0) {
    return null;
  }

  const { data: creditData, error: creditError } = await supabase
    .from('store_credits')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (creditError || !creditData) {
    return null;
  }

  const credit = normalizeStoreCreditRecord(userId, creditData);
  const newBalance = credit.balance - amountToDebit;
  const newTotalUsed = credit.total_used + amountToDebit;

  const { error: updateError } = await supabase
    .from('store_credits')
    .update({
      balance: newBalance,
      total_used: newTotalUsed,
    })
    .eq('user_id', userId);

  if (updateError) {
    throw new RefundCreditServiceError('Failed to update store credit', 500);
  }

  return {
    previousBalance: credit.balance,
    newBalance,
    amountDebited: amountToDebit,
  };
}

export async function addStoreCredit(userId: string, amount: number): Promise<StoreCreditMutationResult> {
  const amountToAdd = parseAmount(amount);

  if (amountToAdd <= 0) {
    const { credit } = await getStoreCreditBalance(userId);
    return {
      credit,
      previousBalance: credit.balance,
      newBalance: credit.balance,
      amountAdded: 0,
    };
  }

  const { data: existingCredit, error: fetchError } = await supabase
    .from('store_credits')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (fetchError && fetchError.code !== 'PGRST116') {
    throw new RefundCreditServiceError('Failed to fetch store credit', 500);
  }

  const previousCredit = existingCredit
    ? normalizeStoreCreditRecord(userId, existingCredit)
    : buildDefaultStoreCredit(userId);

  const newBalance = previousCredit.balance + amountToAdd;
  const newTotalEarned = previousCredit.total_earned + amountToAdd;

  if (existingCredit) {
    const { error: updateError } = await supabase
      .from('store_credits')
      .update({
        balance: newBalance,
        total_earned: newTotalEarned,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (updateError) {
      throw new RefundCreditServiceError('Failed to update store credit', 500);
    }
  } else {
    const { error: insertError } = await supabase
      .from('store_credits')
      .insert({
        user_id: userId,
        balance: amountToAdd,
        total_earned: amountToAdd,
        total_used: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      throw new RefundCreditServiceError('Failed to create store credit', 500);
    }
  }

  return {
    credit: {
      ...previousCredit,
      balance: newBalance,
      total_earned: newTotalEarned,
      updated_at: new Date().toISOString(),
    },
    previousBalance: previousCredit.balance,
    newBalance,
    amountAdded: amountToAdd,
  };
}

export async function createStripeRefund(input: CreateStripeRefundInput): Promise<StripeRefundResult> {
  const amount = parseAmount(input.amount);

  if (!input.paymentIntentId) {
    throw new RefundCreditServiceError('Cannot process refund: No payment information found', 400);
  }

  if (amount <= 0) {
    throw new RefundCreditServiceError('Refund amount must be greater than zero', 400);
  }

  const refund = await stripe.refunds.create({
    payment_intent: input.paymentIntentId,
    amount: Math.round(amount * 100),
    ...(input.reason ? { reason: input.reason } : {}),
  });

  return {
    stripeRefundId: refund.id,
    status: refund.status,
  };
}

export async function processCancellationRefund(
  input: ProcessCancellationRefundInput
): Promise<ProcessCancellationRefundResult> {
  const totalAmount = parseAmount(input.totalAmount);

  if (!input.refundType || totalAmount <= 0) {
    return {
      refundProcessed: false,
      refundMethod: 'none',
      stripeRefundId: null,
      storeCredit: null,
    };
  }

  if (input.refundType === 'original_payment') {
    if (!input.stripePaymentId) {
      throw new RefundCreditServiceError('Cannot process refund: No payment information found', 400);
    }

    const stripeRefund = await createStripeRefund({
      paymentIntentId: input.stripePaymentId,
      amount: totalAmount,
      reason: 'requested_by_customer',
    });

    return {
      refundProcessed: true,
      refundMethod: 'stripe',
      stripeRefundId: stripeRefund.stripeRefundId,
      storeCredit: null,
    };
  }

  if (input.refundType === 'store_credit') {
    const storeCredit = await addStoreCredit(input.userId, totalAmount);

    return {
      refundProcessed: true,
      refundMethod: 'store_credit',
      stripeRefundId: null,
      storeCredit,
    };
  }

  return {
    refundProcessed: false,
    refundMethod: 'none',
    stripeRefundId: null,
    storeCredit: null,
  };
}

export async function processAdminOrderCancellation(
  input: ProcessAdminOrderCancellationInput
): Promise<AdminOrderCancellationOutcome> {
  const { order, reason } = input;
  const totalAmount = parseAmount(order.total_amount);
  const storeCreditUsed = parseAmount(order.store_credit_used);
  const paymentIntentId = order.stripe_payment_intent_id || order.stripe_payment_id;
  const hasStripePayment = Boolean(paymentIntentId);

  const paymentScenario: AdminOrderCancellationPaymentScenario = !hasStripePayment
    ? 'store_credit_only'
    : storeCreditUsed === 0
      ? 'stripe_only'
      : 'mixed';

  if (paymentScenario === 'stripe_only') {
    if (!paymentIntentId) {
      await OrderService.markAdminOrderStripeRefundMissingPaymentIntent(order.id, reason);
      return {
        type: 'missing_payment_intent',
        paymentScenario,
      };
    }

    try {
      const stripeRefund = await createStripeRefund({
        paymentIntentId,
        amount: totalAmount,
        reason: 'requested_by_customer',
      });

      await OrderService.markAdminOrderStripeRefunded(order.id, reason);

      return {
        type: 'stripe_refunded',
        paymentScenario,
        stripeRefundId: stripeRefund.stripeRefundId,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown Stripe error';
      await OrderService.markAdminOrderStripeRefundFailed(order.id, reason);

      return {
        type: 'stripe_refund_failed',
        paymentScenario,
        errorMessage,
      };
    }
  }

  if (paymentScenario === 'store_credit_only') {
    const storeCredit = await addStoreCredit(order.user_id, totalAmount);
    await OrderService.markAdminOrderStoreCreditRefunded(order.id, reason);

    return {
      type: 'store_credit_refunded',
      paymentScenario,
      creditRestored: totalAmount,
      newBalance: storeCredit.newBalance,
      storeCredit,
    };
  }

  const stripeAmount = hasStripePayment ? totalAmount - storeCreditUsed : 0;
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 7);

  await OrderService.markAdminOrderPendingMixedRefundChoice(order.id, reason, deadline.toISOString());

  const { data: refundRequest, error: reqError } = await supabase
    .from('refund_requests')
    .insert({
      order_id: order.id,
      user_id: order.user_id,
      total_amount: totalAmount,
      stripe_amount: stripeAmount,
      store_credit_amount: storeCreditUsed,
      status: 'pending_choice',
      cancellation_reason: reason,
      deadline: deadline.toISOString(),
    })
    .select()
    .single();

  if (reqError || !refundRequest) {
    throw new RefundCreditServiceError('Failed to create refund request.', 500);
  }

  return {
    type: 'mixed_refund_choice_required',
    paymentScenario,
    refundRequestId: (refundRequest as { id: number | string }).id,
    stripeAmount,
    storeCreditAmount: storeCreditUsed,
    totalAmount,
  };
}

export async function processMixedPaymentRefundChoice(
  input: ProcessMixedPaymentRefundChoiceInput
): Promise<ProcessMixedPaymentRefundChoiceResult> {
  const { orderId, userId, chosenMethod } = input;

  const { data: refundRequestData, error: refundError } = await supabase
    .from('refund_requests')
    .select('*')
    .eq('order_id', orderId)
    .eq('user_id', userId)
    .single();

  if (refundError || !refundRequestData) {
    throw new RefundCreditServiceError('Refund request not found', 404);
  }

  const refundRequest = refundRequestData as RefundRequestRecord;

  if (refundRequest.status !== 'pending_choice') {
    throw new RefundCreditServiceError('Refund request already processed', 400);
  }

  const { data: orderData, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single();

  if (orderError || !orderData) {
    throw new RefundCreditServiceError('Order not found', 404);
  }

  const order = orderData as MixedPaymentOrderRecord;

  const { data: profileData } = await supabase
    .from('profiles')
    .select('email, first_name, last_name')
    .eq('id', order.user_id)
    .single();

  const profile = (profileData as RefundCustomerProfileRecord | null) ?? null;
  const customerName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Customer';

  const { error: processingUpdateError } = await supabase
    .from('refund_requests')
    .update({
      status: 'processing',
      chosen_method: chosenMethod,
      choice_made_at: new Date().toISOString(),
    })
    .eq('id', refundRequest.id);

  if (processingUpdateError) {
    throw new RefundCreditServiceError('Failed to update refund request', 500);
  }

  if (chosenMethod === 'store_credit') {
    const totalAmount = parseAmount(refundRequest.total_amount);
    const storeCredit = await addStoreCredit(userId, totalAmount);

    const { error: orderUpdateError } = await supabase
      .from('orders')
      .update({
        refund_status: 'completed',
        refund_method: 'store_credit',
      })
      .eq('id', orderId);

    if (orderUpdateError) {
      throw new RefundCreditServiceError('Failed to update order refund status', 500);
    }

    const { error: requestUpdateError } = await supabase
      .from('refund_requests')
      .update({
        status: 'completed',
        processed_at: new Date().toISOString(),
      })
      .eq('id', refundRequest.id);

    if (requestUpdateError) {
      throw new RefundCreditServiceError('Failed to complete refund request', 500);
    }

    return {
      refundRequest,
      order,
      profile,
      method: chosenMethod,
      totalAmount,
      stripeAmount: 0,
      storeCreditAmount: totalAmount,
      stripeRefundId: null,
      storeCredit,
      customerEmail: profile?.email ?? null,
      customerName,
    };
  }

  const stripeAmount = parseAmount(refundRequest.stripe_amount);
  const storeCreditAmount = parseAmount(refundRequest.store_credit_amount);
  let stripeRefundId: string | null = null;

  if (stripeAmount > 0) {
    const paymentIntentId = order.stripe_payment_intent_id || order.stripe_payment_id;

    if (!paymentIntentId) {
      throw new RefundCreditServiceError('Cannot process refund: No payment information found', 400);
    }

    try {
      const stripeRefund = await createStripeRefund({
        paymentIntentId,
        amount: stripeAmount,
      });
      stripeRefundId = stripeRefund.stripeRefundId;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown Stripe error occurred';
      throw new RefundCreditServiceError(`Stripe refund failed: ${errorMessage}`, 500);
    }
  }

  const storeCredit = storeCreditAmount > 0
    ? await addStoreCredit(userId, storeCreditAmount)
    : null;

  const { error: orderUpdateError } = await supabase
    .from('orders')
    .update({
      refund_status: 'completed',
      refund_method: 'original_method',
    })
    .eq('id', orderId);

  if (orderUpdateError) {
    throw new RefundCreditServiceError('Failed to update order refund status', 500);
  }

  const { error: requestUpdateError } = await supabase
    .from('refund_requests')
    .update({
      status: 'completed',
      stripe_refund_id: stripeRefundId,
      processed_at: new Date().toISOString(),
    })
    .eq('id', refundRequest.id);

  if (requestUpdateError) {
    throw new RefundCreditServiceError('Failed to complete refund request', 500);
  }

  return {
    refundRequest,
    order,
    profile,
    method: chosenMethod,
    totalAmount: stripeAmount + storeCreditAmount,
    stripeAmount,
    storeCreditAmount,
    stripeRefundId,
    storeCredit,
    customerEmail: profile?.email ?? null,
    customerName,
  };
}

export async function processAdminRefundApproval(
  input: ProcessAdminRefundApprovalInput
): Promise<ProcessAdminRefundApprovalResult> {
  const { data: refundData, error: refundError } = await supabase
    .from('refunds')
    .select('*, orders(id, user_id, total_amount, stripe_payment_intent_id), profiles(email, first_name, last_name)')
    .eq('id', input.refundId)
    .single();

  if (refundError || !refundData) {
    throw new RefundCreditServiceError('Refund not found', 404);
  }

  const refund = refundData as AdminRefundRecord;

  if (refund.status !== 'pending') {
    throw new RefundCreditServiceError(`Refund has already been ${refund.status}`, 400);
  }

  const amount = parseAmount(refund.amount);

  if (input.refundType === 'original_payment') {
    const paymentIntentId = refund.orders?.stripe_payment_intent_id;

    if (paymentIntentId) {
      const stripeRefund = await createStripeRefund({
        paymentIntentId,
        amount,
        reason: 'requested_by_customer',
      });

      const { error: updateError } = await supabase
        .from('refunds')
        .update({
          status: 'processed',
          stripe_refund_id: stripeRefund.stripeRefundId,
          approved_at: new Date().toISOString(),
          approved_by: input.approvedBy,
          admin_notes: input.adminNotes || null,
        })
        .eq('id', input.refundId);

      if (updateError) {
        throw new RefundCreditServiceError('Failed to update refund after Stripe refund', 500);
      }

      return {
        refund,
        selectedRefundType: input.refundType,
        status: 'processed',
        stripeRefundId: stripeRefund.stripeRefundId,
        storeCredit: null,
      };
    }

    const { error: manualUpdateError } = await supabase
      .from('refunds')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
        approved_by: input.approvedBy,
        admin_notes: input.adminNotes || 'No Stripe payment intent found. Manual refund required.',
      })
      .eq('id', input.refundId);

    if (manualUpdateError) {
      throw new RefundCreditServiceError('Failed to mark refund approved for manual processing', 500);
    }

    return {
      refund,
      selectedRefundType: input.refundType,
      status: 'approved',
      stripeRefundId: null,
      storeCredit: null,
    };
  }

  const storeCredit = await addStoreCredit(refund.user_id, amount);

  const { error: transactionError } = await supabase
    .from('store_credit_transactions')
    .insert({
      user_id: refund.user_id,
      amount,
      transaction_type: 'refund',
      reference_id: input.refundId,
      description: `Refund for order #${refund.order_id}`,
    });

  if (transactionError) {
    throw new RefundCreditServiceError('Failed to record store credit transaction', 500);
  }

  const { error: updateError } = await supabase
    .from('refunds')
    .update({
      status: 'processed',
      store_credit_amount: amount,
      approved_at: new Date().toISOString(),
      approved_by: input.approvedBy,
      admin_notes: input.adminNotes || null,
    })
    .eq('id', input.refundId);

  if (updateError) {
    throw new RefundCreditServiceError('Failed to update refund after store credit processing', 500);
  }

  return {
    refund,
    selectedRefundType: input.refundType,
    status: 'processed',
    stripeRefundId: null,
    storeCredit,
  };
}

export async function processApprovedRefundExecution(
  refundId: number
): Promise<ProcessApprovedRefundExecutionResult> {
  const { data: refundData, error: refundError } = await supabase
    .from('refunds')
    .select(`
      *,
      order:orders!refunds_order_id_fkey (
        id,
        total_amount,
        status,
        stripe_payment_intent_id,
        store_credit_used
      ),
      profile:profiles!refunds_user_id_fkey (
        id,
        first_name,
        last_name,
        email,
        store_credit
      )
    `)
    .eq('id', refundId)
    .single();

  if (refundError || !refundData) {
    throw new RefundCreditServiceError('Refund not found', 404);
  }

  const refund = refundData as ApprovedRefundRecord;

  if (!['approved', 'return_received'].includes(refund.status)) {
    throw new RefundCreditServiceError(
      `Cannot process refund with status: ${refund.status}. Must be 'approved' or 'return_received'.`,
      400
    );
  }

  const order = refund.order;
  const profile = refund.profile;

  if (!order || !profile) {
    throw new RefundCreditServiceError('Order or profile not found', 404);
  }

  let stripeRefundId: string | null = null;
  let storeCreditRefunded = 0;
  const refundAmount = parseAmount(refund.amount);
  const profileStoreCredit = parseAmount(profile.store_credit);
  const orderStoreCreditUsed = parseAmount(order.store_credit_used);

  if (refund.refund_type === 'store_credit') {
    const newStoreCredit = profileStoreCredit + refundAmount;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ store_credit: newStoreCredit })
      .eq('id', profile.id);

    if (updateError) {
      throw new RefundCreditServiceError('Failed to add store credit', 500);
    }

    storeCreditRefunded = refundAmount;
  } else if (refund.refund_type === 'original_payment') {
    if (orderStoreCreditUsed > 0) {
      const newStoreCredit = profileStoreCredit + orderStoreCreditUsed;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ store_credit: newStoreCredit })
        .eq('id', profile.id);

      if (!updateError) {
        storeCreditRefunded = orderStoreCreditUsed;
      }
    }

    if (order.stripe_payment_intent_id) {
      const amountToRefundViaStripe = refundAmount - orderStoreCreditUsed;

      if (amountToRefundViaStripe > 0) {
        try {
          const stripeRefund = await createStripeRefund({
            paymentIntentId: order.stripe_payment_intent_id,
            amount: amountToRefundViaStripe,
          });

          stripeRefundId = stripeRefund.stripeRefundId;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Stripe refund failed';
          throw new RefundCreditServiceError(
            `Failed to process Stripe refund. Please try again or process manually. ${message}`,
            500
          );
        }
      }
    }
  }

  const { error: updateRefundError } = await supabase
    .from('refunds')
    .update({
      status: 'refunded',
      processed_at: new Date().toISOString(),
      stripe_refund_id: stripeRefundId,
      store_credit_refunded: storeCreditRefunded,
    })
    .eq('id', refundId);

  if (updateRefundError) {
    throw new RefundCreditServiceError('Failed to update refund status', 500);
  }

  const { error: updateOrderError } = await supabase
    .from('orders')
    .update({ status: 'refunded' })
    .eq('id', order.id);

  if (updateOrderError) {
    console.error('[RefundCreditService] Failed to update order status:', updateOrderError);
  }

  return {
    refund,
    order,
    profile,
    stripeRefundId,
    storeCreditRefunded,
  };
}

export async function processLegacyAdminPatchApproval(
  refundId: number
): Promise<ProcessLegacyAdminPatchApprovalResult> {
  const { data: refundData, error: fetchError } = await supabase
    .from('refunds')
    .select('*')
    .eq('id', refundId)
    .single();

  if (fetchError || !refundData) {
    throw new RefundCreditServiceError('Refund not found', 404);
  }

  const refund = refundData as LegacyAdminPatchRefundRecord;

  if (refund.status !== 'pending') {
    throw new RefundCreditServiceError(`Refund already ${refund.status}`, 400);
  }

  await supabase
    .from('refunds')
    .update({
      status: 'approved',
      approved_at: new Date().toISOString(),
    })
    .eq('id', refundId);

  await supabase
    .from('orders')
    .update({ status: 'refunded' })
    .eq('id', refund.order_id);

  if (['original_payment', 'stripe', 'ral_payment'].includes(refund.refund_type)) {
    try {
      const { data: order, error: orderError } = await supabase
        .from('orders')
        .select('stripe_payment_id')
        .eq('id', refund.order_id)
        .single();

      if (orderError) {
        throw new Error('Failed to fetch order');
      }

      if (!order?.stripe_payment_id) {
        throw new Error('No Stripe payment ID found');
      }

      const stripeRefund = await createStripeRefund({
        paymentIntentId: order.stripe_payment_id,
        amount: refund.amount,
        reason: 'requested_by_customer',
      });

      await supabase
        .from('refunds')
        .update({
          status: 'processed',
          processed_at: new Date().toISOString(),
          stripe_refund_id: stripeRefund.stripeRefundId,
        })
        .eq('id', refundId);

      return {
        refund,
        stripeRefundId: stripeRefund.stripeRefundId,
        storeCredit: null,
      };
    } catch (stripeError) {
      const message = stripeError instanceof Error ? stripeError.message : 'Unknown Stripe error';

      await supabase
        .from('refunds')
        .update({
          status: 'approved',
          admin_notes: `Stripe refund failed: ${message}`,
        })
        .eq('id', refundId);

      throw new RefundCreditServiceError(`Stripe refund failed: ${message}`, 500);
    }
  }

  if (['store_credit', 't_credit'].includes(refund.refund_type)) {
    const storeCredit = await addStoreCredit(refund.user_id, refund.amount);

    const { error: refundUpdateError } = await supabase
      .from('refunds')
      .update({
        status: 'processed',
        processed_at: new Date().toISOString(),
        store_credit_amount: refund.amount,
      })
      .eq('id', refundId);

    if (refundUpdateError) {
      throw new RefundCreditServiceError('Store credit processing failed', 500);
    }

    return {
      refund,
      stripeRefundId: null,
      storeCredit,
    };
  }

  return {
    refund,
    stripeRefundId: null,
    storeCredit: null,
  };
}

export const RefundCreditService = {
  getStoreCreditBalance,
  ensureSufficientStoreCredit,
  debitStoreCredit,
  addStoreCredit,
  createStripeRefund,
  processCancellationRefund,
  processAdminOrderCancellation,
  processMixedPaymentRefundChoice,
  processAdminRefundApproval,
  processApprovedRefundExecution,
  processLegacyAdminPatchApproval,
};
