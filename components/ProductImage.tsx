'use client';

import Image from 'next/image';
import { useState } from 'react';

interface ProductImageProps {
  src: string;
  alt: string;
  fill?: boolean;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  onImageClick?: () => void;
}

export default function ProductImage({
  src,
  alt,
  fill = false,
  width = 400,
  height = 400,
  className = '',
  priority = false,
  onImageClick,
}: ProductImageProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  if (error || !src) {
    return (
      <div
        className={`bg-gray-200 flex items-center justify-center ${className}`}
        style={!fill ? { width, height } : { width: '100%', height: '100%' }}
      >
        <span className="text-gray-500 text-sm">Image unavailable</span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full ${onImageClick ? 'cursor-pointer' : ''}`}
      onClick={onImageClick}
      style={
        !fill
          ? { width, height, position: 'relative' }
          : { position: 'relative', width: '100%', height: '100%' }
      }
    >
      <Image
        src={src}
        alt={alt}
        fill={fill}
        width={fill ? undefined : width}
        height={fill ? undefined : height}
        onLoad={() => setIsLoading(false)}
        onError={() => setError(true)}
        priority={priority}
        unoptimized={true}
        className={`${isLoading ? 'bg-gray-100' : ''} ${className}`}
        style={fill ? { objectFit: 'cover' } : undefined}
      />
    </div>
  );
}
