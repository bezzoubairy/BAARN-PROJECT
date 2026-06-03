"use client";

import React from 'react';
import { useCart } from '@/lib/CartContext'; 

interface AddToCartButtonProps {
  
  product: {
    id: number;
    name: string;
    price: number;
    image_url: string;
  };
}

export default function AddToCartButton({ product }: AddToCartButtonProps) {
  const { addItem } = useCart(); // <--- USE THE HOOK

  const handleAddToCart = () => {
    addItem(product);
    console.log(`Added ${product.name} to cart!`);
    
  };

  return (
    <button
      className="mt-4 w-full bg-gray-900 text-white py-2 rounded-md hover:bg-gray-700 transition-colors duration-200"
      onClick={handleAddToCart} 
      Add to Cart
    </button>
  );
}
