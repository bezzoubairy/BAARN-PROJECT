'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAccessToken } from '@/lib/AuthContext';

interface Order {
  id: number;
  total_amount: number;
  store_credit_used: number;
  payment_method: string;
  created_at: string;
}

function OrderSuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const accessToken = useAccessToken();

  const sessionId = searchParams.get('session_id');
  const orderId = searchParams.get('order_id');

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        if (orderId) {
          const response = await fetch(`/api/orders/${orderId}`, {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          if (response.ok) {
            const data = await response.json();
            setOrder(data.order);
          } else {
            setError('Order not found');
          }
        } else if (sessionId) {
          const response = await fetch(`/api/orders/by-session/${sessionId}`, {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          if (response.ok) {
            const data = await response.json();
            setOrder(data.order);
          } else {
            setError('Order not found');
          }
        } else {
          setError('No session ID or order ID provided');
        }
      } catch {
        setError('Failed to fetch order');
      } finally {
        setLoading(false);
      }
    };

    if (accessToken) {
      fetchOrder();
    }
  }, [sessionId, orderId, accessToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4" />
          <p className="text-gray-600">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-gray-700 text-6xl mb-4">!</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Status</h1>
          <p className="text-gray-600 mb-6">{error || 'Order not found'}</p>
          <button
            onClick={() => router.push('/shop')}
            className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-900"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-3xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-8 text-center">
          <div className="text-gray-700 text-6xl mb-4">✓</div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Order Confirmed!</h1>
          <p className="text-gray-600 mb-8">Thank you for your purchase</p>

          <div className="bg-gray-50 rounded-lg p-6 mb-8">
            <div className="grid grid-cols-2 gap-4 text-left">
              <div>
                <p className="text-sm text-gray-600">Order Number</p>
                <p className="text-lg font-semibold text-gray-900">#{order.id}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Amount</p>
                <p className="text-lg font-semibold text-gray-900">€{order.total_amount.toFixed(2)}</p>
              </div>
              {order.store_credit_used > 0 && (
                <>
                  <div>
                    <p className="text-sm text-gray-600">Store Credit Used</p>
                    <p className="text-lg font-semibold text-black">€{order.store_credit_used.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Payment Method</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {order.payment_method === 'store_credit' ? 'Store Credit' : 'Store Credit + Card'}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          <p className="text-gray-600 mb-8">
            A confirmation email has been sent to your email address.
          </p>

          <div className="flex gap-4 justify-center">
            <button
              onClick={() => router.push('/orders')}
              className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-900"
            >
              View Orders
            </button>
            <button
              onClick={() => router.push('/shop')}
              className="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-300"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderSuccessFallback() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4" />
        <p className="text-gray-600">Loading order details...</p>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<OrderSuccessFallback />}>
      <OrderSuccessContent />
    </Suspense>
  );
}
