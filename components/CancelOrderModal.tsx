'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';

interface Order {
  id: number;
  total_amount: number;
  status: string;
  payment_status: string;
}

interface CancelOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onSuccess: () => void;
  accessToken: string | undefined;
}

export default function CancelOrderModal({
  isOpen,
  onClose,
  order,
  onSuccess,
  accessToken,
}: CancelOrderModalProps) {
  const [reason, setReason] = useState('');
  const [refundType, setRefundType] = useState<'original_payment' | 'store_credit'>('original_payment');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reason.trim()) {
      toast.error('Please provide a reason for cancellation');
      return;
    }

    if (!order || !accessToken) {
      toast.error('Missing order or authentication');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: reason.trim(),
          refund_type: order.payment_status === 'paid' ? refundType : undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || 'Failed to cancel order');
        return;
      }

      toast.success('Order cancelled successfully!');
      setReason('');
      setRefundType('original_payment');
      onSuccess();
      onClose();
    } catch (error) {
      console.error('[Cancel Modal] Error:', error);
      toast.error('Failed to cancel order');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">Cancel Order</h2>
          <p className="text-gray-600 text-sm mt-1">Order #{order?.id}</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Show refund options only if order was paid */}
          {order?.payment_status === 'paid' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Refund Method
              </label>
              <div className="space-y-2">
                <label className="flex items-center p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                  <input
                    type="radio"
                    name="refundType"
                    value="original_payment"
                    checked={refundType === 'original_payment'}
                    onChange={(e) => setRefundType(e.target.value as 'original_payment' | 'store_credit')}
                    className="w-4 h-4 text-black"
                  />
                  <div className="ml-3">
                    <span className="block text-gray-900 font-medium">Refund to Card</span>
                    <span className="block text-sm text-gray-500">Refund to your original payment method (3-5 business days)</span>
                  </div>
                </label>
                <label className="flex items-center p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                  <input
                    type="radio"
                    name="refundType"
                    value="store_credit"
                    checked={refundType === 'store_credit'}
                    onChange={(e) => setRefundType(e.target.value as 'original_payment' | 'store_credit')}
                    className="w-4 h-4 text-black"
                  />
                  <div className="ml-3">
                    <span className="block text-gray-900 font-medium">Store Credit</span>
                    <span className="block text-sm text-gray-500">Instant refund as store credit for future purchases</span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Reason */}
          <div>
            <label htmlFor="reason" className="block text-sm font-medium text-gray-700 mb-2">
              Reason for Cancellation *
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please tell us why you'd like to cancel this order..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black resize-none text-gray-700"
              rows={4}
              disabled={loading}
              required
            />
          </div>

          {/* Amount */}
          {order?.payment_status === 'paid' && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600">Refund Amount</p>
              <p className="text-2xl font-bold text-gray-900">€{order?.total_amount.toFixed(2)}</p>
            </div>
          )}

          {/* Warning */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <p className="text-sm text-gray-800">
              <strong>Note:</strong> This action cannot be undone. The order will be cancelled immediately.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              Keep Order
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-black text-white rounded-lg font-medium hover:bg-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {loading ? 'Cancelling...' : 'Cancel Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
