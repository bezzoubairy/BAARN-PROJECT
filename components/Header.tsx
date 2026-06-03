'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/CartContext';
import { useAuth } from '@/lib/AuthContext';
import { supabaseClient } from '@/lib/supabase-client';
import { CatalogService } from '@/lib/services/catalog';
import AuthForm from './AuthForm';

const ShoppingCartIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
 );

const UserIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
 );

export default function Header() {
  const { items, itemCount, totalPrice } = useCart();
  const { user, isLoading } = useAuth();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    async function checkAdminStatus() {
      if (!user) {
        setIsAdmin(false);
        return;
      }

            try {
        const isUserAdmin = await CatalogService.isUserAdmin(user.id);
        setIsAdmin(isUserAdmin);
      } catch (err) {

        console.error('Error checking admin status:', err);
      }
    }

    checkAdminStatus();
  }, [user]);

  const handleProfileClick = (e: React.MouseEvent) => {
    if (!user && !isLoading) {
      e.preventDefault();
      setIsAuthModalOpen(true);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    
    setSigningOut(true);
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) {
        console.error('Sign out error:', error);
      }
      
      window.location.href = '/';
    } catch (error) {
      console.error('Sign out error:', error);
      window.location.href = '/';
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex-shrink-0">
              <Link href="/" className="text-2xl font-extrabold tracking-tight text-gray-900">
                BAARN
              </Link>
            </div>

            <nav className="hidden md:flex md:space-x-8">
              <Link href="/shop" className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors">
                Shop
              </Link>
              <Link href="/about" className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors">
                About
              </Link>
              <Link href="/contact" className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors">
                Contact
              </Link>
              {isAdmin && (
                <Link href="/admin" className="text-sm font-bold text-gray-800 hover:text-gray-800 transition-colors">
                  Admin Dashboard
                </Link>
              )}
            </nav>

            <div className="flex items-center space-x-4">
              <div className="relative" 
                onMouseEnter={() => setIsCartOpen(true)}
                onMouseLeave={() => setIsCartOpen(false)}
              >
                <Link href="/cart" className="text-gray-500 hover:text-gray-900">
                  <ShoppingCartIcon />
                </Link>
                {itemCount > 0 && (
                  <span className="absolute -top-2 -right-2 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white bg-black rounded-full">
                    {itemCount}
                  </span>
                )}
                {isCartOpen && (
                  <div className="absolute right-0 mt-3 w-64 p-4 bg-white shadow-2xl rounded-lg border border-gray-100 z-50 text-gray-900">
                    <h3 className="text-base font-bold border-b pb-2 mb-2">Shopping Cart ({itemCount})</h3>
                    
                    {items.length === 0 ? (
                      <p className="text-sm text-gray-500">Your cart is empty.</p>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {items.map((item) => (
                          <div key={item.id} className="flex justify-between text-sm">
                            <span className="truncate pr-2">{item.name}</span>
                            <span className="font-semibold">
                              {item.quantity} x €{item.price.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="border-t pt-2 mt-2 flex justify-between font-bold">
                      <span>Total:</span>
                      <span>€{totalPrice.toFixed(2)}</span>
                    </div>
                    
                    {items.length > 0 && (
                      <Link href="/cart" className="mt-3 w-full block text-center bg-black text-white py-1 rounded-md hover:bg-gray-900 transition-colors text-sm">
                        Proceed to Checkout
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {user ? (
                <div className="flex items-center space-x-4">
                  <Link href="/profile" className="text-gray-500 hover:text-gray-900">
                    <UserIcon />
                  </Link>
                  <button
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors disabled:opacity-50"
                  >
                    {signingOut ? 'Signing out...' : 'Sign Out'}
                  </button>
                </div>
              ) : (
                <button 
                  onClick={handleProfileClick}
                  className="text-gray-500 hover:text-gray-900 flex items-center gap-1"
                >
                  <UserIcon />
                  <span className="hidden sm:inline text-sm font-medium">Sign In</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {isAuthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <button
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 z-10"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
            <AuthForm onSuccess={( ) => setIsAuthModalOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
