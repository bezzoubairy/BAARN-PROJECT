'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';

interface OptimizedImageProps {
  src?: string;
  productId?: number;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  fill?: boolean;
  objectFit?: 'cover' | 'contain' | 'fill' | 'scale-down';
}

export default function OptimizedImage({
  src,
  productId,
  alt,
  width = 400,
  height = 400,
  className = '',
  priority = false,
  fill = false,
  objectFit = 'cover',
}: OptimizedImageProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(src || null);

  // Fetch image from API if productId provided
  useEffect(() => {
    if (productId && !src) {
      const fetchImage = async () => {
        try {
          const response = await fetch(`/api/images/${productId}`);
          if (!response.ok) throw new Error('Failed to fetch image');
          
          const data = await response.json();
          setImageUrl(data.url);
        } catch (err) {
          console.error('Error fetching image:', err);
          setError(true);
        }
      };

      fetchImage();
    }
  }, [productId, src]);

  const finalUrl = imageUrl || '/placeholder.png';

  if (error || !imageUrl) {
    return (
      <div
        className={`bg-gray-200 flex items-center justify-center ${className}`}
        style={{ width: fill ? '100%' : width, height: fill ? '100%' : height }}
      >
        <span className="text-gray-500 text-sm">Image not available</span>
      </div>
    );
  }

  return (
    <div className={`relative ${fill ? 'w-full h-full' : ''}`}>
      <Image
        src={finalUrl}
        alt={alt}
        width={fill ? undefined : width}
        height={fill ? undefined : height}
        fill={fill}
        className={`${isLoading ? 'blur-sm' : 'blur-0'} transition-all duration-300 ${className}`}
        style={fill ? { objectFit } : undefined}
        onLoad={() => setIsLoading(false)}
        onError={() => setError(true)}
        priority={priority}
        sizes={fill ? '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw' : undefined}
        unoptimized={true}
      />
    </div>
  );
}
