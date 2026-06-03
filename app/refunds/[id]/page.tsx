'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { format, formatDistanceToNow } from 'date-fns';
import toast, { Toaster } from 'react-hot-toast';

interface Product {
  id: number;
  name: string;
  image_url: string;
  price: number;
}

interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  product_name?: string;
  price?: number;
  products?: Product;
}

interface Order {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  shipping_cost: number;
  store_credit_used: number;
  shipping_address: string;
  order_items?: OrderItem[];
}

interface Refund {
  id: number;
  order_id: number;
  user_id: string;
  amount: number;
  reason: string;
  refund_type: string;
  status: string;
  requested_at: string;
  approved_at: string | null;
  processed_at: string | null;
  admin_notes: string | null;
  stripe_refund_id: string | null;
  store_credit_amount: number | null;
  stripe_amount: number | null;
}

export default function RefundDetailsPage() {
  const { user, session } = useAuth();
  const router = useRouter();
  const params = useParams();
  const refundId = params.id;
  
  const [refund, setRefund] = useState<Refund | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push('/');
      return;
    }

    async function fetchRefundDetails() {
      if (!user || !session?.access_token) return;

      try {
        // Fetch refund details
        const refundResponse = await fetch(`/api/refunds/${refundId}`, {
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!refundResponse.ok) {
          toast.error('Refund not found');
          router.push('/profile');
          return;
        }

        const refundData = await refundResponse.json();
        const refundInfo = refundData.refund || refundData;
        setRefund(refundInfo);

        // Fetch associated order
        if (refundInfo.order_id) {
          const orderResponse = await fetch(`/api/orders/${refundInfo.order_id}`, {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json'
            }
          });

          if (orderResponse.ok) {
            const orderData = await orderResponse.json();
            setOrder(orderData.order || orderData);
          }
        }
      } catch (error) {
        console.error('Error fetching refund:', error);
        toast.error('Failed to load refund details');
        router.push('/profile');
      } finally {
        setLoading(false);
      }
    }

    fetchRefundDetails();
  }, [user, session, refundId, router]);

  // Helper functions
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
      case 'processed':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'approved':
      case 'processing':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'pending':
      case 'pending_choice':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'rejected':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusLabel = (status: string) => {
    return status.replace('_', ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const getRefundTypeLabel = (type: string) => {
    switch (type) {
      case 'store_credit':
        return { label: 'Store Credit', icon: '🏷️', description: 'Refunded as store credit (instant)' };
      case 'original_method':
        return { label: 'Original Payment', icon: '💳', description: 'Refunded to original payment method (5-7 business days)' };
      case 'mixed':
        return { label: 'Mixed Refund', icon: '💳🏷️', description: 'Split between card and store credit' };
      default:
        return { label: 'Refund', icon: '↩️', description: 'Refund processing' };
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading refund details...</p>
        </div>
      </div>
    );
  }

  if (!refund) {
    return null;
  }

  const refundType = getRefundTypeLabel(refund.refund_type);
  const needsAction = refund.status === 'pending_choice';

  return (
    <main className="min-h-screen bg-gray-50 py-8">
      <Toaster position="top-right" />
      
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back Button */}
        <button
          onClick={() => router.push('/profile')}
          className="text-gray-600 hover:text-gray-900 mb-6 flex items-center gap-2 text-sm font-medium"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Profile
        </button>

        {/* Action Required Banner */}
        {needsAction && (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 mb-6">
            <div className="flex items-start gap-4">
              <span className="text-3xl">⚠️</span>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-gray-800 mb-2">Action Required</h2>
                <p className="text-gray-800 mb-4">
                  Please choose how you would like to receive your refund. You have 7 days to make a choice, 
                  otherwise the refund will automatically be processed as store credit.
                </p>
                <Link
                  href={`/orders/${refund.order_id}/refund-choice`}
                  className="inline-block px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-900 transition font-medium"
                >
                  Choose Refund Method
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Refund Header Card */}
        <div className="bg-white rounded-xl shadow-sm overflow-hidden mb-6">
          <div className="p-6 border-b border-gray-100">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold text-gray-900">Refund #{refund.id}</h1>
                  <span className={`px-3 py-1 rounded-full text-sm font-semibold border ${getStatusColor(refund.status)}`}>
                    {getStatusLabel(refund.status)}
                  </span>
                </div>
                <p className="text-gray-500">
                  For Order <Link href={`/orders/${refund.order_id}`} className="text-black hover:underline">#{refund.order_id}</Link>
                </p>
                <p className="text-sm text-gray-400 mt-1">
                  Requested {formatDistanceToNow(new Date(refund.requested_at), { addSuffix: true })}
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-gray-900">€{refund.amount.toFixed(2)}</p>
                <span className="text-sm text-gray-500">{refundType.icon} {refundType.label}</span>
              </div>
            </div>
          </div>

          {/* Refund Type Info */}
          <div className="p-6 bg-gray-50">
            <div className="flex items-center gap-3">
              <span className="text-2xl">{refundType.icon}</span>
              <div>
                <p className="font-medium text-gray-900">{refundType.label}</p>
                <p className="text-sm text-gray-500">{refundType.description}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Refund Timeline */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Timeline</h2>
          <div className="space-y-4">
            {/* Requested */}
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 flex-shrink-0">
                ✓
              </div>
              <div className="flex-1 pb-4 border-b border-gray-100">
                <p className="font-medium text-gray-900">Refund Requested</p>
                <p className="text-sm text-gray-500">{format(new Date(refund.requested_at), 'MMMM dd, yyyy \'at\' HH:mm')}</p>
              </div>
            </div>

            {/* Approved */}
            {refund.approved_at && (
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 flex-shrink-0">
                  ✓
                </div>
                <div className="flex-1 pb-4 border-b border-gray-100">
                  <p className="font-medium text-gray-900">Refund Approved</p>
                  <p className="text-sm text-gray-500">{format(new Date(refund.approved_at), 'MMMM dd, yyyy \'at\' HH:mm')}</p>
                </div>
              </div>
            )}

            {/* Processed */}
            {refund.processed_at && (
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 flex-shrink-0">
                  ✓
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">Refund Processed</p>
                  <p className="text-sm text-gray-500">{format(new Date(refund.processed_at), 'MMMM dd, yyyy \'at\' HH:mm')}</p>
                </div>
              </div>
            )}

            {/* Pending Steps */}
            {!refund.processed_at && refund.status !== 'rejected' && (
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0">
                  ○
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-400">
                    {needsAction ? 'Awaiting Your Choice' : 'Processing'}
                  </p>
                  <p className="text-sm text-gray-400">
                    {needsAction ? 'Please select your refund method' : 'Your refund is being processed'}
                  </p>
                </div>
              </div>
            )}

            {/* Rejected */}
            {refund.status === 'rejected' && (
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 flex-shrink-0">
                  ✕
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-700">Refund Rejected</p>
                  {refund.admin_notes && (
                    <p className="text-sm text-gray-600 mt-1">Reason: {refund.admin_notes}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Refund Breakdown */}
        {(refund.stripe_amount || refund.store_credit_amount) && (
          <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Refund Breakdown</h2>
            <div className="space-y-3">
              {refund.stripe_amount && refund.stripe_amount > 0 && (
                <div className="flex justify-between items-center p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">💳</span>
                    <div>
                      <p className="font-medium text-gray-900">Card Refund</p>
                      <p className="text-sm text-gray-500">5-7 business days</p>
                    </div>
                  </div>
                  <p className="font-bold text-gray-900">€{refund.stripe_amount.toFixed(2)}</p>
                </div>
              )}
              {refund.store_credit_amount && refund.store_credit_amount > 0 && (
                <div className="flex justify-between items-center p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">🏷️</span>
                    <div>
                      <p className="font-medium text-gray-900">Store Credit</p>
                      <p className="text-sm text-gray-500">Instant</p>
                    </div>
                  </div>
                  <p className="font-bold text-gray-900">€{refund.store_credit_amount.toFixed(2)}</p>
                </div>
              )}
              <div className="border-t border-gray-200 pt-3 mt-3">
                <div className="flex justify-between text-lg font-bold text-gray-900">
                  <span>Total Refund</span>
                  <span>€{refund.amount.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Reason */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Refund Reason</h2>
          <p className="text-gray-600">{refund.reason || 'No reason provided'}</p>
          
          {refund.admin_notes && refund.status !== 'rejected' && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg">
              <p className="text-sm font-medium text-gray-700 mb-1">Admin Notes</p>
              <p className="text-gray-600">{refund.admin_notes}</p>
            </div>
          )}
        </div>

        {/* Associated Order */}
        {order && (
          <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Associated Order</h2>
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium text-gray-900">Order #{order.id}</p>
                <p className="text-sm text-gray-500">
                  Placed on {format(new Date(order.created_at), 'MMM dd, yyyy')} • {order.order_items?.length || 0} items
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-gray-900">€{order.total_amount.toFixed(2)}</p>
                <Link
                  href={`/orders/${order.id}`}
                  className="text-sm text-black hover:underline"
                >
                  View Order →
                </Link>
              </div>
            </div>

            {/* Order Items Preview */}
            {order.order_items && order.order_items.length > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-sm font-medium text-gray-700 mb-3">Items in this order:</p>
                <div className="flex flex-wrap gap-3">
                  {order.order_items.slice(0, 4).map((item) => (
                    <div key={item.id} className="flex items-center gap-2 bg-gray-100 rounded-lg p-2">
                      {item.products?.image_url ? (
                        <Image
                          src={item.products.image_url}
                          alt={item.products?.name || 'Product'}
                          width={40}
                          height={40}
                          className="rounded object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-gray-200 rounded flex items-center justify-center">
                          📦
                        </div>
                      )}
                      <span className="text-sm text-gray-700">x{item.quantity}</span>
                    </div>
                  ))}
                  {order.order_items.length > 4 && (
                    <span className="text-sm text-gray-500 self-center">+{order.order_items.length - 4} more</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Need Help?</h2>
          <p className="text-gray-600 mb-4">
            If you have any questions about your refund or need assistance, our support team is here to help.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contact"
              className="px-6 py-3 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition font-medium"
            >
              📧 Contact Support
            </Link>
            <Link
              href={`/orders/${refund.order_id}`}
              className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
            >
              View Order Details
            </Link>
            {needsAction && (
              <Link
                href={`/orders/${refund.order_id}/refund-choice`}
                className="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-900 transition font-medium"
              >
                Choose Refund Method
              </Link>
            )}
          </div>
        </div>

        {/* Footer Help Text */}
        <div className="mt-6 text-center text-gray-500 text-sm">
          <p>
            Refund ID: #{refund.id} • 
            {refund.stripe_refund_id && ` Stripe Ref: ${refund.stripe_refund_id} • `}
            <Link href="/contact" className="text-black hover:underline">Get Help</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
