'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import toast, { Toaster } from 'react-hot-toast';
import { format } from 'date-fns';
import RefundRequestModal from '@/components/RefundRequestModal';

interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products: {
    id: number;
    name: string;
    image_url: string;
  };
}

interface Order {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string;
  order_items: OrderItem[];
}

export default function OrderDetailsPage() {
  const { user, session, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const orderId = params?.id as string;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRefundModal, setShowRefundModal] = useState(false);

  // Fetch order details
  useEffect(() => {
    if (authLoading) return;

    if (!user || !session?.access_token) {
      router.push('/');
      return;
    }

    const fetchOrder = async () => {
      try {
        setError(null);
        console.log('[Order Details] Fetching order:', orderId);

        const response = await fetch(`/api/orders/${orderId}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          const errorData = await response.json();
          console.error('[Order Details] API error:', errorData);
          setError(errorData.error || 'Failed to fetch order');
          setLoading(false);
          return;
        }

        const data = await response.json();
        console.log('[Order Details] Order fetched:', data);
        setOrder(data.data || data);
      } catch (err) {
        console.error('[Order Details] Error:', err);
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [authLoading, user, session?.access_token, orderId, router]);

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), 'MMM dd, yyyy');
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
      case 'confirmed':
      case 'delivered':
        return 'bg-gray-100 text-gray-800';
      case 'pending':
        return 'bg-gray-100 text-gray-800';
      case 'cancelled':
      case 'refunded':
        return 'bg-gray-100 text-gray-800';
      case 'processing':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Loading state
  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
          <p className="text-xl text-gray-600">Loading order details...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="text-gray-700 text-6xl mb-4">⚠️</div>
          <p className="text-xl text-gray-600 mb-4">{error}</p>
          <Link href="/orders" className="inline-block bg-black hover:bg-gray-800 text-white px-6 py-2 rounded-lg font-medium">
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-gray-600 mb-4">Order not found</p>
          <Link href="/orders" className="inline-block bg-black hover:bg-gray-800 text-white px-6 py-2 rounded-lg font-medium">
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Toaster position="top-right" />

      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link href="/orders" className="text-black hover:text-gray-700 font-medium mb-4 inline-block">
            ← Back to Orders
          </Link>
          <h1 className="text-4xl font-bold text-gray-900">Order #{order.id}</h1>
        </div>

        {/* Order Summary Card */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-gray-600">Order Date</p>
              <p className="text-lg font-semibold text-gray-900">{formatDate(order.created_at)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Amount</p>
              <p className="text-lg font-semibold text-gray-900">€{order.total_amount.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Status</p>
              <span className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${getStatusColor(order.status)}`}>
                {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
              </span>
            </div>
            <div>
              <p className="text-sm text-gray-600">Payment Status</p>
              <span className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                order.payment_status === 'paid' 
                  ? 'bg-gray-100 text-gray-800' 
                  : 'bg-gray-100 text-gray-800'
              }`}>
                {order.payment_status.charAt(0).toUpperCase() + order.payment_status.slice(1)}
              </span>
            </div>
          </div>
        </div>

        {/* Order Items */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Order Items</h2>
          <div className="space-y-4">
            {order.order_items && order.order_items.length > 0 ? (
              order.order_items.map((item) => (
                <div key={item.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition">
                  <div className="flex gap-4">
                    {/* Product Image */}
                    {item.products?.image_url && (
                      <div className="relative w-24 h-24 flex-shrink-0 bg-gray-100 rounded-lg overflow-hidden">
                        <Image
                          src={item.products.image_url}
                          alt={item.products.name}
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                    )}

                    {/* Product Details */}
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {item.products?.name}
                      </h3>
                      <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
                        <div>
                          <p className="text-gray-500">Quantity</p>
                          <p className="font-medium text-gray-900">{item.quantity}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Price per Item</p>
                          <p className="font-medium text-gray-900">€{item.price_at_purchase.toFixed(2)}</p>
                        </div>
                      </div>
                    </div>

                    {/* Item Subtotal */}
                    <div className="text-right">
                      <p className="text-sm text-gray-600 mb-2">Subtotal</p>
                      <p className="text-2xl font-bold text-gray-900">
                        €{(item.quantity * item.price_at_purchase).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* View Product Link */}
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <Link
                      href={`/product/${item.product_id}`}
                      className="text-black hover:text-gray-700 font-medium text-sm"
                    >
                      View Product →
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-500 italic">No items found for this order.</p>
            )}
          </div>
        </div>

        {/* Shipping Address */}
        {order.shipping_address && (
          <div className="bg-white rounded-lg shadow p-6 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Shipping Address</h2>
            <p className="text-gray-700 whitespace-pre-line">{order.shipping_address}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex gap-3 flex-wrap">
            <Link
              href="/orders"
              className="px-6 py-3 bg-gray-200 text-gray-900 rounded-lg hover:bg-gray-300 transition font-medium"
            >
              Back to Orders
            </Link>

            {/* Request Refund Button - Only for confirmed/delivered orders */}
            {(order.status === 'confirmed' || order.status === 'delivered') && (
              <button
                onClick={() => setShowRefundModal(true)}
                className="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition font-medium"
              >
                Request Refund
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Refund Request Modal */}
      <RefundRequestModal
        isOpen={showRefundModal}
        onClose={() => setShowRefundModal(false)}
        order={order}
        onSuccess={() => {
          // Reload order
          window.location.reload();
        }}
        accessToken={session?.access_token}
      />
    </div>
  );
}
