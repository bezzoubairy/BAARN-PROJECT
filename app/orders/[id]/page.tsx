'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/AuthContext';
import Image from 'next/image';
import Link from 'next/link';
import { format } from 'date-fns';

interface Product {
  id: number;
  name: string;
  price: number;
  image_url?: string;
}

interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products: Product;
}

interface Order {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string;
  shipping_cost: number;
  store_credit_used: number;
  order_items: OrderItem[];
}

export default function OrderDetailsPage() {
  const { user, session } = useAuth();
  const router = useRouter();
  const params = useParams();
  const orderId = params.id;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      router.push('/');
      return;
    }

    async function fetchOrder() {
      if (!session?.access_token) return;

      try {
        const response = await fetch(`/api/orders/${orderId}`, {
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          setError(response.status === 404 ? 'Order not found' : 'Failed to load order');
          setLoading(false);
          return;
        }

        const data = await response.json();
        setOrder(data.order || data.data || data);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching order:', err);
        setError('Failed to load order');
        setLoading(false);
      }
    }

    fetchOrder();
  }, [user, session, orderId, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-xl text-gray-600">Loading order details...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-gray-700 mb-4">{error || 'Order not found'}</p>
          <button onClick={() => router.push('/profile')} className="px-4 py-2 bg-black text-white rounded hover:bg-gray-900">
            Back to Profile
          </button>
        </div>
      </div>
    );
  }

  const subtotal = order.order_items?.reduce((sum, item) => sum + (item.price_at_purchase * item.quantity), 0) || 0;

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <button onClick={() => router.push('/profile')} className="text-black hover:text-gray-800 mb-4 flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Profile
          </button>
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Order #{order.id}</h1>
              <p className="text-gray-600 mt-2">{format(new Date(order.created_at), 'EEEE, MMMM dd, yyyy \'at\' HH:mm')}</p>
            </div>
            <span className={`px-4 py-2 rounded-full text-sm font-medium ${
              order.status === 'delivered' || order.status === 'confirmed' ? 'bg-gray-100 text-gray-800' :
              order.status === 'cancelled' || order.status === 'refunded' ? 'bg-gray-100 text-gray-800' :
              order.status === 'pending' ? 'bg-gray-100 text-gray-800' : 'bg-gray-100 text-gray-800'
            }`}>
              {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
            </span>
          </div>
        </div>

        {/* Order Items */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Order Items ({order.order_items?.length || 0})</h2>
          {order.order_items && order.order_items.length > 0 ? (
            <div className="space-y-4">
              {order.order_items.map((item) => (
                <div key={item.id} className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                  {item.products?.image_url && (
                    <div className="relative w-20 h-20 flex-shrink-0 bg-gray-100 rounded-lg overflow-hidden">
                      <Image src={item.products.image_url} alt={item.products?.name || 'Product'} fill className="object-cover" unoptimized />
                    </div>
                  )}
                  <div className="flex-1">
                    <Link href={`/products/${item.product_id}`} className="font-semibold text-gray-900 hover:text-black hover:underline">
                      {item.products?.name || `Product #${item.product_id}`}
                    </Link>
                    <p className="text-sm text-gray-600">Quantity: {item.quantity} × €{item.price_at_purchase.toFixed(2)}</p>
                  </div>
                  <p className="font-semibold text-gray-900">€{(item.price_at_purchase * item.quantity).toFixed(2)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">No items found for this order.</p>
          )}
        </div>

        {/* Payment Summary */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Payment Summary</h2>
          <div className="space-y-3">
            <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>€{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-gray-600"><span>Shipping</span><span>€{(order.shipping_cost || 10).toFixed(2)}</span></div>
            {order.store_credit_used > 0 && (
              <div className="flex justify-between text-black"><span>Store Credit Applied</span><span>-€{order.store_credit_used.toFixed(2)}</span></div>
            )}
            <div className="border-t border-gray-200 pt-3 mt-3">
              <div className="flex justify-between text-lg font-bold text-gray-900"><span>Total</span><span>€{order.total_amount.toFixed(2)}</span></div>
            </div>
          </div>
        </div>

        {/* Shipping Address */}
        {order.shipping_address && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Shipping Address</h2>
            <p className="text-gray-600 whitespace-pre-line">{order.shipping_address}</p>
          </div>
        )}
      </div>
    </main>
  );
}
