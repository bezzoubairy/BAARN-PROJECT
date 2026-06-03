"use client";

import React from 'react';
import { useCart } from '@/lib/CartContext';
import { useAuth } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';




export default function CartPage() {
  const { items , updateQuantity, removeItem, totalPrice, isLoading } = useCart();
  const { user } = useAuth();
  const router = useRouter();

  if (isLoading) {
    return (
      <div className="min-h-screen p-8 pt-24 max-w-7xl mx-auto">
        <p className="text-center text-xl text-gray-600">Loading your cart...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen p-8 pt-24 max-w-7xl mx-auto text-center">
        <h1 className="text-4xl font-bold mb-6">Shopping Cart</h1>
        <p className="text-lg text-gray-600 mb-6">
          You must be logged in to view your cart.
        </p>
        <Link
          href="/profile"
          className="inline-block px-6 py-3 bg-gray-900 text-white rounded-md hover:bg-gray-700 transition-colors"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen p-8 pt-24 max-w-7xl mx-auto text-center">
        <h1 className="text-4xl font-bold mb-6">Shopping Cart</h1>
        <p className="text-lg text-gray-600 mb-6">Your cart is empty.</p>
        <Link
          href="/shop"
          className="inline-block px-6 py-3 bg-gray-900 text-white rounded-md hover:bg-gray-700 transition-colors"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8 pt-24 max-w-7xl mx-auto">
      <h1 className="text-4xl font-bold mb-10">Shopping Cart</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Cart Items */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-4 p-4 bg-white rounded-lg shadow-md"
            >
              {/* Product Image */}
              <div className="relative w-24 h-24 flex-shrink-0">
                <Image
                  src={item.image_url}
                  alt={item.name}
                  fill
                  style={{ objectFit: 'cover' }}
                  className="rounded-md"
                />
              </div>

              {/* Product Details */}
              <div className="flex-grow">
                <h3 className="text-lg font-semibold text-gray-900">{item.name}</h3>
                <p className="text-gray-600">€{item.price.toFixed(2)}</p>
              </div>

              {/* Quantity Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateQuantity(item.id, item.quantity - 1)}
                  className="px-3 py-1 bg-gray-200 rounded-md hover:bg-gray-300 transition-colors text-gray-900"
                >
                  -
                </button>
                <span className="px-4 py-1 bg-gray-100 rounded-md font-semibold text-gray-900">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQuantity(item.id, item.quantity + 1)}
                  className="px-3 py-1 bg-gray-200 rounded-md hover:bg-gray-300 transition-colors text-gray-900"
                >
                  +
                </button>
              </div>

              {/* Remove Button */}
              <button
                onClick={() => removeItem(item.id)}
                className="px-4 py-2 bg-black text-white rounded-md hover:bg-gray-900 transition-colors"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <div className="lg:col-span-1">
          <div className="p-6 bg-white rounded-lg shadow-md sticky top-24 text-gray-900">
            <h2 className="text-2xl font-bold mb-4">Order Summary</h2>
            
            <div className="space-y-2 mb-4">
              <div className="flex justify-between">
                <span className="text-gray-600">Subtotal:</span>
                <span className="font-semibold">€{totalPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Shipping:</span>
                <span className="font-semibold">Free</span>
              </div>
              <div className="border-t pt-2 flex justify-between text-lg font-bold">
                <span>Total:</span>
                <span>€{totalPrice.toFixed(2)}</span>
              </div>
            </div>

            <button 
            onClick={() => router.push('/checkout')}
            className="w-full bg-black text-white py-3 rounded hover:bg-gray-900"
            >
            Proceed to Checkout
            </button>


            <Link
              href="/"
              className="block mt-4 text-center text-sm text-gray-600 hover:text-gray-900"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
