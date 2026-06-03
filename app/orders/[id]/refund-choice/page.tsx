'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAccessToken } from '@/lib/AuthContext';

interface RefundRequest {
  id: number;
  order_id: number;
  total_amount: number;
  stripe_amount: number;
  store_credit_amount: number;
  cancellation_reason: string;
  status: string;
  deadline: string;
}

export default function RefundChoicePage() {
  const params = useParams();
  const router = useRouter();
  const accessToken = useAccessToken();
  const orderId = params.id as string;

  const [refundRequest, setRefundRequest] = useState<RefundRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<'store_credit' | 'original_method' | null>(null);
  const [submitting, setSubmitting] = useState(false);



  useEffect(() => {
    const fetchRefundRequest = async () => {
      try {
        const response = await fetch(`/api/orders/${orderId}/refund-request`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          setRefundRequest(data.refundRequest);
        } else {
          const errorData = await response.json();
          setError(errorData.error || 'Failed to load refund request');
        }
      } catch (err) {
        setError('Failed to load refund request');
      } finally {
        setLoading(false);
      }
    };

    if (accessToken && orderId) {
      fetchRefundRequest();
    }
  }, [accessToken, orderId]);

  const handleSubmit = async () => {
    if (!selectedMethod) {
      alert('Please select a refund method');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/orders/${orderId}/process-refund`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chosenMethod: selectedMethod,
        }),
      });

      if (response.ok) {
        // Redirect to success page
        router.push(`/profile?tab=refunds&refund_success=true`);

      } else {
        const errorData = await response.json();
        alert(errorData.error || 'Failed to process refund choice');
        setSubmitting(false);
      }
    } catch (err) {
      alert('Failed to submit refund choice');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
          <p className="text-gray-600">Loading refund details...</p>
        </div>
      </div>
    );
  }

  if (error || !refundRequest) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-8 text-center">
          <div className="text-gray-700 text-6xl mb-4">!</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Error</h1>
          <p className="text-gray-600 mb-6">{error || 'Refund request not found'}</p>
          <button
            onClick={() => router.push('/orders')}
            className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-900"
          >
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  // Check if already processed
  if (refundRequest.status !== 'pending_choice') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-8 text-center">
          <div className="text-gray-700 text-6xl mb-4">✓</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Already Processed</h1>
          <p className="text-gray-600 mb-6">Your refund choice has already been submitted.</p>
          <button
            onClick={() => router.push('/orders')}
            className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-900"
          >
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  const deadline = new Date(refundRequest.deadline);
  const daysRemaining = Math.ceil((deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-3xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Order #{orderId} Cancelled</h1>
          <p className="text-gray-600 mb-6">Choose how you would like to receive your refund</p>

          {/* Cancellation Reason */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6 border-l-4 border-gray-400">
            <p className="text-sm font-semibold text-gray-700 mb-1">Cancellation Reason:</p>
            <p className="text-gray-800">{refundRequest.cancellation_reason}</p>
          </div>

          {/* Deadline Warning */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6 border-l-4 border-gray-400">
            <p className="text-sm font-semibold text-gray-800 mb-1">⏰ Time Remaining:</p>
            <p className="text-gray-900">
              You have <strong>{daysRemaining} day{daysRemaining !== 1 ? 's' : ''}</strong> to make your choice.
              {daysRemaining <= 2 && ' Please decide soon!'}
            </p>
          </div>

          {/* Refund Amount */}
          <div className="bg-gray-50 rounded-lg p-6 mb-8">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Refund Amount</h2>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-700">Order Total:</span>
                <span className="font-semibold text-gray-900">€{refundRequest.total_amount.toFixed(2)}</span>
              </div>
              {refundRequest.store_credit_amount > 0 && (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">• Card Payment:</span>
                    <span className="text-gray-800">€{refundRequest.stripe_amount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">• Store Credit:</span>
                    <span className="text-gray-800">€{refundRequest.store_credit_amount.toFixed(2)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Refund Method Options */}
          <h2 className="text-xl font-bold text-gray-900 mb-4">Choose Refund Method:</h2>

          <div className="space-y-4 mb-8">
            {/* Option 1: Store Credit */}
            <div
              onClick={() => setSelectedMethod('store_credit')}
              className={`border-2 rounded-lg p-6 cursor-pointer transition-all ${
                selectedMethod === 'store_credit'
                  ? 'border-black bg-gray-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="flex items-start">
                <input
                  type="radio"
                  name="refund_method"
                  checked={selectedMethod === 'store_credit'}
                  onChange={() => setSelectedMethod('store_credit')}
                  className="mt-1 mr-4"
                />
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    💳 Store Credit (Instant)
                  </h3>
                  <p className="text-gray-700 mb-2">
                    Receive <strong>€{refundRequest.total_amount.toFixed(2)}</strong> as store credit
                  </p>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>✓ Available immediately</li>
                    <li>✓ Use on your next purchase</li>
                    <li>✓ Never expires</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Option 2: Original Payment Method */}
            <div
              onClick={() => setSelectedMethod('original_method')}
              className={`border-2 rounded-lg p-6 cursor-pointer transition-all ${
                selectedMethod === 'original_method'
                  ? 'border-black bg-gray-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="flex items-start">
                <input
                  type="radio"
                  name="refund_method"
                  checked={selectedMethod === 'original_method'}
                  onChange={() => setSelectedMethod('original_method')}
                  className="mt-1 mr-4"
                />
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    🏦 Original Payment Method
                  </h3>
                  {refundRequest.store_credit_amount > 0 ? (
                    <>
                      <p className="text-gray-700 mb-2">Split refund based on how you paid:</p>
                      <ul className="text-sm text-gray-600 space-y-1">
                        <li>• €{refundRequest.stripe_amount.toFixed(2)} → Card (5-7 business days)</li>
                        <li>• €{refundRequest.store_credit_amount.toFixed(2)} → Store Credit (instant)</li>
                      </ul>
                    </>
                  ) : (
                    <>
                      <p className="text-gray-700 mb-2">
                        Receive <strong>€{refundRequest.total_amount.toFixed(2)}</strong> back to your card
                      </p>
                      <ul className="text-sm text-gray-600 space-y-1">
                        <li>• Refunded to original payment card</li>
                        <li>• Takes 5-7 business days to process</li>
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            onClick={handleSubmit}
            disabled={!selectedMethod || submitting}
            className={`w-full py-4 rounded-lg font-semibold text-white transition-all ${
              !selectedMethod || submitting
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-black hover:bg-gray-900'
            }`}
          >
            {submitting ? 'Processing...' : 'Submit Refund Choice'}
          </button>

          <p className="text-center text-sm text-gray-500 mt-4">
            If you don not choose within {daysRemaining} day{daysRemaining !== 1 ? 's' : ''}, 
            your refund will automatically be processed as store credit.
          </p>
        </div>
      </div>
    </div>
  );
}
