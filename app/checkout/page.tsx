'use client';

import { useState, useEffect } from 'react';
import { useCart } from '@/lib/CartContext';
import { useAuth, useAccessToken } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import toast from 'react-hot-toast';

export default function CheckoutPage() {
  const { items, totalPrice, clearCart } = useCart();
  const { user } = useAuth();
  const accessToken = useAccessToken();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Store credit state
  const [storeCredit, setStoreCredit] = useState(0);
  const [loadingCredit, setLoadingCredit] = useState(true);
  const [useStoreCredit, setUseStoreCredit] = useState(false);
  const [storeCreditAmount, setStoreCreditAmount] = useState(0);

  // Shipping form state
  const [shippingInfo, setShippingInfo] = useState({
    fullName: '',
    email: user?.email || '',
    address: '',
    city: '',
    postalCode: '',
    country: 'Hungary',
    phone: '',
  });

  // Fetch store credit balance
  useEffect(() => {
    if (!accessToken) return;

    const fetchStoreCredit = async () => {
      try {
        const response = await fetch('/api/store-credit/balance', {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          const credit = data.storeCredit?.balance || 0;
          setStoreCredit(credit);
          
          // Auto-select store credit if available
          if (credit > 0) {
            setUseStoreCredit(true);
            // Use all available credit up to total price
            setStoreCreditAmount(Math.min(credit, totalPrice));
          }
        }
      } catch (error) {
        console.error('Failed to fetch store credit:', error);
      } finally {
        setLoadingCredit(false);
      }
    };

    fetchStoreCredit();
  }, [accessToken, totalPrice]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setShippingInfo({
      ...shippingInfo,
      [e.target.name]: e.target.value,
    });
  };

  const handleStoreCreditToggle = (checked: boolean) => {
    setUseStoreCredit(checked);
    if (checked) {
      // Use all available credit up to total price
      setStoreCreditAmount(Math.min(storeCredit, totalPrice));
    } else {
      setStoreCreditAmount(0);
    }
  };

  const handleStoreCreditAmountChange = (amount: number) => {
   
    const maxAmount = Math.min(storeCredit, totalPrice);
    const clampedAmount = Math.max(0, Math.min(amount, maxAmount));
    setStoreCreditAmount(clampedAmount);
  };

  const remainingAmount = totalPrice - storeCreditAmount;
  const shippingCost = 10; // €10 shipping
  const finalTotal = remainingAmount + shippingCost;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!user) {
      setError('You must be logged in to checkout');
      setLoading(false);
      return;
    }

    console.log('Starting checkout process...');
    console.log('Items:', items);
    console.log('Store credit used:', storeCreditAmount);
    console.log('Remaining to pay:', remainingAmount);

    sessionStorage.setItem('shippingAddress', JSON.stringify(shippingInfo));
    sessionStorage.setItem('storeCreditUsed', storeCreditAmount.toString());

    try {
      // If fully paid with store credit (no Stripe needed)
      if (remainingAmount <= 0) {
        console.log('Fully paid with store credit, creating order directly...');
        
        const response = await fetch('/api/orders/create', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            items,
            shippingInfo,
            userId: user.id,
            storeCreditUsed: storeCreditAmount,
            paymentMethod: 'store_credit',
            totalAmount: totalPrice,
            shippingCost,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to create order');
        }

        // Clear cart and redirect to success
        clearCart();
        toast.success('Order placed successfully!');
        router.push(`/order/success?order_id=${data.order.id}`);
        return;
      }

      // Otherwise create Stripe checkout session
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items,
          shippingInfo,
          userId: user.id,
          storeCreditUsed: storeCreditAmount,
        }),
      });

      const data = await response.json();
      console.log('Checkout response:', data);

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create checkout session');
      }

      if (!data.url) {
        throw new Error('No checkout URL received');
      }

      // Redirect to Stripe Checkout
      console.log('Redirecting to Stripe:', data.url);
      window.location.href = data.url;
    } catch (err) {
      console.error('Checkout error:', err);
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl mb-4">Please sign in to checkout</h1>
          <button
            onClick={() => router.push('/')}
            className="bg-white text-black px-6 py-2 hover:bg-gray-200"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl mb-4">Your cart is empty</h1>
          <button
            onClick={() => router.push('/shop')}
            className="bg-white text-black px-6 py-2 hover:bg-gray-200"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto px-4">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Checkout</h1>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column - Shipping Form */}
          <div>
            <div className="bg-white rounded-lg shadow-md p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Shipping Information</h2>
              
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    value={shippingInfo.fullName}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={shippingInfo.email}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={shippingInfo.phone}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Address *
                  </label>
                  <input
                    type="text"
                    name="address"
                    value={shippingInfo.address}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      City *
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={shippingInfo.city}
                      onChange={handleInputChange}
                      required
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Postal Code *
                    </label>
                    <input
                      type="text"
                      name="postalCode"
                      value={shippingInfo.postalCode}
                      onChange={handleInputChange}
                      required
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Country *
                  </label>
                  <input
                    type="text"
                    name="country"
                    value={shippingInfo.country}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black text-gray-900"
                  />
                </div>

                {error && (
                  <div className="bg-gray-50 border border-gray-200 text-gray-800 px-4 py-3 rounded-lg">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-black text-white py-3 rounded-lg font-semibold hover:bg-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? 'Processing...' : (remainingAmount <= 0 ? 'Place Order' : 'Continue to Payment')}
                </button>
              </form>
            </div>
          </div>

          {/* Right Column - Order Summary */}
          <div>
            {/* Store Credit Section */}
            {!loadingCredit && storeCredit > 0 && (
              <div className="bg-gradient-to-r from-black to-gray-900 rounded-lg shadow-md p-6 mb-6 text-white">
                <h3 className="text-xl font-bold mb-4">💳 Store Credit Available</h3>
                
                <div className="bg-white bg-opacity-20 rounded-lg p-4 mb-4 text-gray-700">
                  <p className="text-sm opacity-90 text-gray-700mb-1">Available Balance</p>
                  <p className="text-3xl font-bold ">€{storeCredit.toFixed(2)}</p>
                </div>

                <div className="flex items-center mb-4">
                  <input
                    type="checkbox"
                    id="useStoreCredit"
                    checked={useStoreCredit}
                    onChange={(e) => handleStoreCreditToggle(e.target.checked)}
                    className="w-5 h-5 rounded text-gray-700"
                  />
                  <label htmlFor="useStoreCredit" className="ml-3 text-sm font-medium">
                    Use store credit for this order
                  </label>
                </div>

                {useStoreCredit && (
                  <div>
                    <label className="block text-sm font-medium mb-2 ">
                      Amount to use (max: €{Math.min(storeCredit, totalPrice).toFixed(2)})
                    </label>
                    <div className="flex gap-2 ">
                      <input
                        type="number"
                        min="0"
                        max={Math.min(storeCredit, totalPrice)}
                        step="0.01"
                        value={storeCreditAmount}
                        onChange={(e) => handleStoreCreditAmountChange(parseFloat(e.target.value) || 0)}
                        className="flex-1 px-4 py-2 border border-white border-opacity-30 rounded-lg bg-white bg-opacity-20 text-gray-700 placeholder-white placeholder-opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setStoreCreditAmount(Math.min(storeCredit, totalPrice))}
                        className="px-4 py-2 bg-white text-black rounded-lg font-medium hover:bg-opacity-90"
                      >
                        Use Max
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Order Summary */}
            <div className="bg-white rounded-lg shadow-md p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                {items.map((item) => (
                  <div key={item.id} className="flex gap-4">
                    <div className="relative w-20 h-20 flex-shrink-0">
                      <Image
                        src={item.image_url || '/placeholder.png'}
                        alt={item.name}
                        fill
                        className="object-cover rounded"
                      />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900">{item.name}</h3>
                      <p className="text-sm text-gray-600">Qty: {item.quantity}</p>
                      <p className="text-sm font-medium text-gray-900">
                        €{(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-200 pt-4 space-y-2">
                <div className="flex justify-between text-gray-700">
                  <span>Subtotal</span>
                  <span>€{totalPrice.toFixed(2)}</span>
                </div>
                
                {useStoreCredit && storeCreditAmount > 0 && (
                  <div className="flex justify-between text-black font-medium">
                    <span>Store Credit Applied</span>
                    <span>-€{storeCreditAmount.toFixed(2)}</span>
                  </div>
                )}

                <div className="flex justify-between text-gray-700">
                  <span>Shipping</span>
                  <span>€{shippingCost.toFixed(2)}</span>
                </div>

                <div className="flex justify-between text-xl font-bold text-gray-900 pt-2 border-t border-gray-200">
                  <span>Total to Pay</span>
                  <span>€{finalTotal.toFixed(2)}</span>
                </div>

                {remainingAmount <= 0 && (
                  <div className="bg-gray-50 border border-gray-200 text-gray-800 px-4 py-3 rounded-lg text-sm text-center">
                    ✅ Fully paid with store credit!
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
