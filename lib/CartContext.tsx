"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  CartService,
  type CartItem,
} from './services/cart';

// Define the type for the entire Cart Context
interface CartContextType {
  items: CartItem[];  
   cart: { id: string } | null;  
  addItem: (item: Omit<CartItem, 'quantity'>) => Promise<void>;
  removeItem: (id: number) => void;
  updateQuantity: (id: number, quantity: number) => void;
  clearCart: () => Promise<void>; 
  itemCount: number; 
  totalPrice: number;
  isLoading: boolean;
}

// Create the Context with a default value
const CartContext = createContext<CartContextType | undefined>(undefined);

// Create the Provider Component
interface CartProviderProps {
  children: ReactNode;
}

export const CartProvider: React.FC<CartProviderProps> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);  
  const [cartId, setCartId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();

  // Load cart from database when user logs in
  useEffect(() => {
    async function loadCart() {
      if (!user) {
        // User is not logged in clear the cart
        setItems([]);
        setCartId(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);

      // Get or create a cart for the user
      const id = await CartService.getOrCreateCart(user.id);
      if (id) {
        setCartId(id);
        // Fetch cart items from the database
        const cartItems = await CartService.fetchCartItems(id);
        setItems(cartItems);
      }

      setIsLoading(false);
    }

    loadCart();
  }, [user]);

  // Helper function to add an item to the cart
  const addItem = async (item: Omit<CartItem, 'quantity'>) => {
    let activeCartId = cartId;

    if (!activeCartId) {
      if (!user) {
        console.error('No cart ID available. User must be logged in.');
        return;
      }

      // If the user clicks "Add to Cart" before the initial cart-loading effect
      // has completed, create or fetch the cart on demand instead of dropping the click
      
      activeCartId = await CartService.getOrCreateCart(user.id);
      if (!activeCartId) {
        console.error('Unable to create or fetch a cart for the current user.');
        return;
      }
      setCartId(activeCartId);
    }

    // Optimistically update the UI
    setItems((prevItems) => {
      const existingItem = prevItems.find((i) => i.id === item.id);

      if (existingItem) {
        return prevItems.map((i) =>
          i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      } else {
        return [...prevItems, { ...item, quantity: 1 }];
      }
    });

    // Sync with the database
    await CartService.addItemToCart(activeCartId, item.id, 1);
  };

  // Helper function to remove an item completely
  const removeItem = async (id: number) => {
    if (!cartId) return;

    // Optimistically update the UI
    setItems((prevItems) => prevItems.filter((i) => i.id !== id));

    // Sync with the database
    await CartService.removeItemFromCart(cartId, id);
  };

  // Helper function to update quantity
  const updateQuantity = async (id: number, quantity: number) => {
    if (!cartId) return;

    if (quantity <= 0) {
      // Remove the item if quantity is 0 or less
      removeItem(id);
      return;
    }

    // Optimistically update the UI
    setItems((prevItems) =>
      prevItems.map((i) => (i.id === id ? { ...i, quantity } : i))
    );

    // Sync with the database
    await CartService.updateCartItemQuantity(cartId, id, quantity);
  };

  // Helper function to clear the entire cart
  const clearCart = async () => {
    if (!cartId) return;

    const cleared = await CartService.clearCart(cartId);

    if (cleared) {
      // Update local state
      setItems([]);
    }
  };

  // Calculate derived state (total items and total price)
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const value: CartContextType = {
    items,  
    cart: cartId ? { id: cartId } : null,  
    addItem,
    removeItem,
    updateQuantity,
    clearCart,  
    itemCount, 
    totalPrice,
    isLoading,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

// Custom hook to use the cart context
export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
