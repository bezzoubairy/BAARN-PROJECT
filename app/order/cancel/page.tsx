'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function OrderCancelPage() {
  const router = useRouter();

  useEffect(() => {
    // Clear any shipping info from session storage
    sessionStorage.removeItem('shippingAddress');

    const timeout = setTimeout(() => {
      router.push('/cart');
    }, 10000);
    return () => clearTimeout(timeout);
  }, [router]);

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        {/* Icon */}
        <div className="mb-6">
          <div className="mx-auto w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
            <svg
              className="w-8 h-8 text-gray-700"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
            
            <p className="text-sm text-gray-500 mt-4">
          Redirecting to cart in 10 seconds...
        </p>

          </div>
        </div>

        {/* Heading */}
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          Payment Cancelled
        </h1>

        {/* Message */}
        <p className="text-gray-600 mb-6">
          Your payment was cancelled and no charges were made. Your cart items are still saved.
        </p>

        {/* Info Box */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6 text-left">
          <h3 className="font-semibold text-gray-900 mb-2">What happened?</h3>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• You cancelled the payment process</li>
            <li>• Or the payment window was closed</li>
            <li>• No money has been charged</li>
            <li>• Your cart is still available</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3">
          <Link
            href="/cart"
            className="block w-full bg-black text-white py-3 px-6 rounded-lg hover:bg-gray-800 transition-colors font-medium"
          >
            Return to Cart
          </Link>
          <Link
            href="/checkout"
            className="block w-full bg-black text-white py-3 px-6 rounded-lg hover:bg-gray-900 transition-colors font-medium"
          >
            Try Again
          </Link>
          <Link
            href="/"
            className="block w-full border border-gray-300 text-gray-700 py-3 px-6 rounded-lg hover:bg-gray-50 transition-colors font-medium"
          >
            Continue Shopping
          </Link>
        </div>

        {/* Help Section */}
        <div className="mt-8 pt-6 border-t border-gray-200">
          <p className="text-sm text-gray-500">
            Need help?{' '}
            <Link href="/contact" className="text-black hover:text-gray-800 font-medium">
              Contact Support
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
