'use client';

import { useEffect, useState } from 'react';
import { useAuth, useAccessToken } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { format } from 'date-fns';
import RefundRequestModal from '@/components/RefundRequestModal';
import CancelOrderModal from '@/components/CancelOrderModal';

interface OrderItem {
  id: string;
  product_id: string;
  quantity: number;
  price_at_purchase: number;
  products: {
    id: string;
    name: string;
  };
}

interface Order {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  payment_status: string;
  refund_status?: string;
  refund_method?: string;
  cancellation_reason?: string;
  refund_choice_deadline?: string;
  store_credit_used?: number;
  order_items: OrderItem[];
}

export default function OrdersPage() {
  const { user, isLoading: authLoading } = useAuth();
  const accessToken = useAccessToken();
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedCancelOrder, setSelectedCancelOrder] = useState<Order | null>(null);

  // Show success toast if redirected from refund choice
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('refund_success') === 'true') {
        toast.success('Refund choice submitted successfully!');
        window.history.replaceState({}, '', '/orders');
      }
    }
  }, []);

  useEffect(() => {
  if (!authLoading && !user) {
    // User not authenticated 
    setLoading(false);
    return;
  }


    if (!accessToken) {
      return;
    }

    const fetchOrders = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/orders', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch orders');
        }

        const data = await response.json();
        setOrders(data.data || []);
      } catch (error) {
        console.error('Error fetching orders:', error);
        toast.error('Failed to load orders');
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [user, accessToken, router, authLoading]);

  const handleRefund = (order: Order) => {
    setSelectedOrder(order);
    setRefundModalOpen(true);
  };

  const handleCancel = (order: Order) => {
    setSelectedCancelOrder(order);
    setCancelModalOpen(true);
  };

  const canCancelOrder = (order: Order): boolean => {
    const cancellableStatuses = ['pending', 'confirmed', 'processing'];
    
    if (['cancelled', 'refunded', 'shipped', 'delivered'].includes(order.status)) {
      return false;
    }
    
    const orderDate = new Date(order.created_at);
    const now = new Date();
    const hoursSinceOrder = (now.getTime() - orderDate.getTime()) / (1000 * 60 * 60);
    
    return cancellableStatuses.includes(order.status) && hoursSinceOrder <= 48;
  };

  const canRefundOrder = (order: Order): boolean => {
    return ['shipped', 'delivered'].includes(order.status) && 
           order.status !== 'cancelled' && 
           order.status !== 'refunded';
  };

  const getDaysRemaining = (deadline: string) => {
    const deadlineDate = new Date(deadline);
    const now = new Date();
    const daysRemaining = Math.ceil((deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysRemaining);
  };

  const getRefundStatusBadge = (order: Order) => {
    if (!order.refund_status || order.refund_status === 'none') return null;

    const badges = {
      pending_choice: {
        color: 'bg-gray-100 text-gray-800 border-gray-300',
        icon: '⏳',
        text: 'Refund Choice Pending',
      },
      processing: {
        color: 'bg-gray-100 text-gray-800 border-gray-300',
        icon: '⚙️',
        text: 'Refund Processing',
      },
      completed: {
        color: 'bg-gray-100 text-gray-800 border-gray-300',
        icon: '✓',
        text: 'Refund Completed',
      },
    };

    const badge = badges[order.refund_status as keyof typeof badges];
    if (!badge) return null;

    return (
      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border ${badge.color}`}>
        <span>{badge.icon}</span>
        {badge.text}
      </span>
    );
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
          <p className="text-gray-600">Loading orders...</p>
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 py-12">
        <div className="max-w-4xl mx-auto px-4">
          <div className="bg-white rounded-lg shadow-md p-12 text-center">
            <h1 className="text-3xl font-bold text-gray-900 mb-4">No Orders Yet</h1>
            <p className="text-gray-600 mb-8">You have not placed any orders yet.</p>
            <Link
              href="/shop"
              className="inline-block px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-900 transition-colors font-medium"
            >
              Start Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto px-4">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">My Orders</h1>

        <div className="space-y-6">
          {orders.map((order) => {
            const needsRefundChoice = order.status === 'cancelled' && order.refund_status === 'pending_choice';
            const daysRemaining = order.refund_choice_deadline ? getDaysRemaining(order.refund_choice_deadline) : 0;

            return (
              <div key={order.id} className="bg-white rounded-lg shadow-md overflow-hidden">
                {/* Urgent Refund Choice Banner */}
                {needsRefundChoice && daysRemaining > 0 && (
                  <div className="bg-gradient-to-r from-gray-300 to-gray-500 p-4">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">⚠️</span>
                        <div>
                          <p className="font-bold text-gray-900">Action Required: Choose Your Refund Method</p>
                          <p className="text-sm text-gray-800">
                            You have <strong>{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</strong> remaining to choose
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/orders/${order.id}/refund-choice`}
                        className="px-6 py-3 bg-white text-gray-900 rounded-lg hover:bg-gray-100 transition font-semibold shadow-md"
                      >
                        Choose Now →
                      </Link>
                    </div>
                  </div>
                )}

                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <p className="text-sm text-gray-600">Order ID</p>
                      <p className="text-lg font-bold text-gray-900">#{order.id}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">Order Date</p>
                      <p className="text-lg font-medium text-gray-900">
                        {format(new Date(order.created_at), 'MMM dd, yyyy')}
                      </p>
                    </div>
                  </div>

                  {/* Cancellation Reason */}
                  {order.cancellation_reason && (
                    <div className="bg-gray-50 border-l-4 border-gray-400 p-4 mb-4">
                      <p className="text-sm font-semibold text-gray-700 mb-1">Cancellation Reason:</p>
                      <p className="text-gray-800">{order.cancellation_reason}</p>
                    </div>
                  )}

                  <div className="border-t border-gray-200 pt-4 mb-4">
                    <h3 className="font-semibold text-gray-900 mb-3">Products:</h3>
                    {order.order_items?.map((item) => (
                      <div key={item.id} className="flex justify-between items-center mb-2">
                        <div>
                          <Link
                            href={`/products/${item.product_id}`}
                            className="text-black hover:underline"
                          >
                            {item.products?.name || 'Product'}
                          </Link>
                          <p className="text-sm text-gray-600">Qty: {item.quantity} × €{item.price_at_purchase.toFixed(2)}</p>
                        </div>
                        <p className="font-medium text-gray-900">
                          €{(item.quantity * item.price_at_purchase).toFixed(2)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-gray-200 pt-4 mb-4">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <p className="text-lg font-semibold text-gray-900">Total Amount:</p>
                        <p className="text-2xl font-bold text-gray-900">€{order.total_amount.toFixed(2)}</p>
                      </div>
                      {order.store_credit_used && order.store_credit_used > 0 && (
                        <div className="flex justify-between items-center text-sm">
                          <p className="text-gray-600">Store Credit Used:</p>
                          <p className="text-black font-semibold">-€{order.store_credit_used.toFixed(2)}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center flex-wrap gap-4">
                    <div className="flex gap-3 flex-wrap">
                      {/* Order Status Badge */}
                      <div>
                        <p className="text-sm text-gray-600 mb-1">Order Status</p>
                        <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                          order.status === 'delivered' ? 'bg-gray-100 text-gray-800' :
                          order.status === 'shipped' ? 'bg-gray-100 text-gray-800' :
                          order.status === 'processing' ? 'bg-gray-100 text-gray-900' :
                          order.status === 'confirmed' ? 'bg-gray-100 text-gray-800' :
                          order.status === 'cancelled' ? 'bg-gray-100 text-gray-800' :
                          order.status === 'refunded' ? 'bg-gray-100 text-gray-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                        </span>
                      </div>

                      {/* Refund Status Badge */}
                      {getRefundStatusBadge(order) && (
                        <div>
                          <p className="text-sm text-gray-600 mb-1">Refund Status</p>
                          {getRefundStatusBadge(order)}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-3 flex-wrap">
                      {/* Refund Choice Button */}
                      {needsRefundChoice && daysRemaining > 0 && (
                        <Link
                          href={`/orders/${order.id}/refund-choice`}
                          className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-black transition-colors text-sm font-medium"
                        >
                          Choose Refund Method
                        </Link>
                      )}

                      {/* Request Refund Button */}
                      {canRefundOrder(order) && (
                        <button
                          onClick={() => handleRefund(order)}
                          className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-black transition-colors text-sm font-medium"
                        >
                          Request Refund
                        </button>
                      )}
                      
                      {/* Cancel Order Button */}
                      {canCancelOrder(order) && (
                        <button
                          onClick={() => handleCancel(order)}
                          className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-black transition-colors text-sm font-medium"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Refund Modal */}
      {selectedOrder && (
        <RefundRequestModal
          isOpen={refundModalOpen}
          onClose={() => {
            setRefundModalOpen(false);
            setSelectedOrder(null);
          }}
          order={selectedOrder}
          onSuccess={() => {
            window.location.reload();
          }}
          accessToken={accessToken || undefined}
        />
      )}

      {/* Cancel Modal */}
      {selectedCancelOrder && (
        <CancelOrderModal
          isOpen={cancelModalOpen}
          onClose={() => {
            setCancelModalOpen(false);
            setSelectedCancelOrder(null);
          }}
          order={selectedCancelOrder}
          onSuccess={() => {
            window.location.reload();
          }}
          accessToken={accessToken || undefined}
        />
      )}
    </div>
  );
}
