"use client";

import Link from 'next/link';
import ProductImage from './ProductImage';
import AddToCartButton from './AddToCartButton';

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
}

interface ProductGridProps {
  products: Product[];
}

export default function ProductGrid({ products }: ProductGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
      {products.map((product) => (
        <div key={product.id} className="bg-white rounded-lg shadow-lg overflow-hidden transition-shadow duration-300 hover:shadow-xl">
          {/* Image Container */}
          <Link href={`/products/${product.id}`}>
            <div className="relative w-full h-64 overflow-hidden bg-gray-100 group">
              <ProductImage
                src={product.image_url}
                alt={product.name}
                fill
                className="transition-transform duration-300 group-hover:scale-105"
              />
            </div>
          </Link>
          
          <div className="p-4">
            {/* Product Name */}
            <Link href={`/products/${product.id}`}>
              <h2 className="text-xl font-semibold text-gray-900 truncate hover:text-black transition cursor-pointer">
                {product.name}
              </h2>
            </Link>
            
            {/* Price */}
            <p className="text-lg font-bold text-gray-700 mt-1">
              €{product.price.toFixed(2)}
            </p>
            
            {/* Description */}
            <p className="text-sm text-gray-500 mt-2 line-clamp-2">{product.description}</p>
            
            {/* Add to Cart */}
            <AddToCartButton product={product} />
            
            {/* View Details */}
            <Link href={`/products/${product.id}`}>
              <button className="w-full mt-2 bg-gray-100 text-gray-700 py-2 rounded-lg hover:bg-gray-200 transition text-sm font-medium">
                View Details
              </button>
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
