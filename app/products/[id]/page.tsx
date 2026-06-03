'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useCart } from '@/lib/CartContext';
import { CatalogService, type CatalogProductImage } from '@/lib/services/catalog';
import Image from 'next/image';
import Link from 'next/link';
import ReviewForm from '@/components/ReviewForm';
import ReviewsList from '@/components/ReviewsList';
import StarRating from '@/components/StarRating';
import ImageModal from '@/components/ImageModal';
import toast, { Toaster } from 'react-hot-toast';

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  stock_quantity: number;
  category_id: number;
  category: string;
}


export default function ProductDetailPage() {
  const params = useParams();
  const productId = parseInt(params.id as string);
  const { addItem } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [productImages, setProductImages] = useState<CatalogProductImage[]>([]);
  const [mainImage, setMainImage] = useState<CatalogProductImage | null>(null);
  const [loading, setLoading] = useState(true);
  const [averageRating, setAverageRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [refreshReviews, setRefreshReviews] = useState(0);
  const [selectedImage, setSelectedImage] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    async function loadProduct() {
      try {
        const productDetail = await CatalogService.getProductById(productId);

        setProduct(productDetail.product as unknown as Product);
        setProductImages(productDetail.images);
        setMainImage(productDetail.mainImage);
        setAverageRating(productDetail.reviewSummary.averageRating);
        setReviewCount(productDetail.reviewSummary.reviewCount);
      } catch (error) {
        console.error('Error loading product:', error);
        toast.error('Failed to load product');
      } finally {
        setLoading(false);
      }
    }

    loadProduct();
  }, [productId, refreshReviews]);

  const handleAddToCart = () => {
    if (product && mainImage) {
      addItem({
        id: product.id,
        name: product.name,
        price: product.price,
        image_url: mainImage.image_url,
      });
      toast.success('Added to cart!');
    }
  };

  const handleReviewSubmitted = () => {
    setRefreshReviews((prev) => prev + 1);
  };

  const handleImageClick = () => {
    if (mainImage) {
      setSelectedImage({
        src: mainImage.image_url,
        alt: mainImage.alt_text || product?.name || 'Product image',
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
          <div className="text-xl text-gray-600">Loading product...</div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <svg className="w-24 h-24 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Product Not Found</h1>
          <p className="text-gray-600 mb-6">The product you are looking for does not exist.</p>
          <Link href="/" className="inline-block bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-900 transition font-semibold">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <Link href="/shop" className="inline-flex items-center text-black hover:text-gray-800 font-medium transition">
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Products
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Product Details */}
        <div className="grid md:grid-cols-2 gap-8 mb-12">
          {/* Product Image with Zoom */}
<div className="bg-white rounded-lg shadow-lg overflow-hidden">
  <div 
    className="relative w-full cursor-pointer group" 
    style={{ paddingBottom: '100%' }} 
    onClick={handleImageClick}
  >
    {mainImage ? (
      <Image
        src={mainImage.image_url}
        alt={mainImage.alt_text || product.name}
        fill
        className="object-cover transition-transform duration-300 group-hover:scale-110 absolute inset-0"
        priority={true}
        unoptimized={true}
        sizes="(max-width: 768px) 100vw, 50vw"
      />
    ) : (
      <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-gray-300">
        <span className="text-gray-600 font-medium">No image available</span>
      </div>
    )}
  </div>



            {/* Image Gallery Thumbnails */}
            {productImages.length > 1 && (
              <div className="grid grid-cols-4 gap-2 p-4 bg-gray-50">
                {productImages.map((image) => (
                  <button
                    key={image.id}
                    onClick={() => setMainImage(image)}
                    className={`relative w-full h-20 rounded-lg overflow-hidden border-2 transition ${
                      mainImage?.id === image.id ? 'border-black' : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    <Image
                      src={image.image_url}
                      alt={image.alt_text || product.name || 'Product image'}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="bg-white rounded-lg shadow-lg p-8">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">{product.name}</h1>

            {/* Rating */}
            {reviewCount > 0 && (
              <div className="flex items-center gap-3 mb-4">
                <StarRating rating={Math.round(averageRating)} readonly size="md" />
                <span className="text-gray-600 font-medium">
                  {averageRating.toFixed(1)} ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            )}

            <p className="text-4xl md:text-5xl font-bold text-black mb-6">€{product.price.toFixed(2)}</p>

            <div className="prose max-w-none mb-6">
              <p className="text-gray-700 leading-relaxed text-lg">{product.description}</p>
            </div>

            <div className="space-y-2 mb-8 bg-gray-50 p-4 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Category:</span>
                <span className="font-semibold text-gray-900">{product.category || 'General'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Availability:</span>
                <span className={`font-semibold ${product.stock_quantity > 0 ? 'text-gray-700' : 'text-gray-700'}`}>
                  {product.stock_quantity > 0 ? `${product.stock_quantity} in stock` : 'Out of stock'}
                </span>
              </div>
            </div>

            <button
              onClick={handleAddToCart}
              disabled={product.stock_quantity === 0 || !mainImage}
              className="w-full bg-black text-white py-4 rounded-lg hover:bg-gray-900 transition font-semibold text-lg shadow-lg hover:shadow-xl disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none"
            >
              {product.stock_quantity === 0 ? 'Out of Stock' : !mainImage ? 'No Image Available' : 'Add to Cart'}
            </button>
          </div>
        </div>

        {/* Reviews Section */}
        <div className="grid md:grid-cols-2 gap-8">
          {/* Review Form */}
          <div>
            <ReviewForm productId={productId} onReviewSubmitted={handleReviewSubmitted} />
          </div>

          {/* Reviews List */}
          <div>
            <ReviewsList productId={productId} refreshTrigger={refreshReviews} />
          </div>
        </div>
      </div>

      {/* Image Zoom Modal */}
      <ImageModal
        src={selectedImage?.src || ''}
        alt={selectedImage?.alt || ''}
        isOpen={!!selectedImage}
        onClose={() => setSelectedImage(null)}
      />
    </main>
  );
}
