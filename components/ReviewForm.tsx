'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { CatalogService } from '@/lib/services/catalog';

import StarRating from './StarRating';
import toast from 'react-hot-toast';

interface ReviewFormProps {
  productId: number;
  onReviewSubmitted: () => void;
}

export default function ReviewForm({ productId, onReviewSubmitted }: ReviewFormProps) {
  const { user } = useAuth();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [isVerifiedPurchase, setIsVerifiedPurchase] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);

  useEffect(() => {
    async function checkReviewStatus() {
      if (!user) {
        setCheckingStatus(false);
        return;
      }

      try {
                const status = await CatalogService.getReviewSubmissionStatus(productId, user.id);

        setHasReviewed(status.hasReviewed);
        setIsVerifiedPurchase(status.isVerifiedPurchase);

      } catch (error) {
        console.error('Error checking review status:', error);
      } finally {
        setCheckingStatus(false);
      }
    }

    checkReviewStatus();
  }, [user, productId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error('Please sign in to leave a review');
      return;
    }

    if (hasReviewed) {
      toast.error('You have already reviewed this product');
      return;
    }

    if (rating === 0) {
      toast.error('Please select a rating');
      return;
    }

    setLoading(true);

    try {
            try {
        await CatalogService.submitReview({
          productId,
          userId: user.id,
          rating,
          comment,
          isVerifiedPurchase,
        });

        toast.success('Review submitted successfully!');
        setRating(0);
        setComment('');
        setHasReviewed(true);
        onReviewSubmitted();
      } catch (error: unknown) {
        // Handle duplicate review error
        if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
          toast.error('You have already reviewed this product');
          setHasReviewed(true);
        } else {
          throw error;
        }
      }

    } catch (error) {
      console.error('Error submitting review:', error);
      toast.error('Failed to submit review');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-gray-50 p-6 rounded-lg text-center border-2 border-dashed border-gray-300">
        <p className="text-gray-600 mb-2">Please sign in to leave a review</p>
        <p className="text-sm text-gray-500">Share your experience with other customers</p>
      </div>
    );
  }

  if (checkingStatus) {
    return (
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-center text-gray-600">Checking review status...</div>
      </div>
    );
  }

  if (hasReviewed) {
    return (
      <div className="bg-gray-50 p-6 rounded-lg border-2 border-gray-200">
        <div className="flex items-center gap-2 text-gray-800 mb-2">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="font-semibold">Thank you for your review!</span>
        </div>
        <p className="text-sm text-gray-700">You have already reviewed this product.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow">
      <h3 className="text-xl font-bold mb-4 text-gray-800">Write a Review</h3>

      {isVerifiedPurchase && (
        <div className="mb-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
          <div className="flex items-center gap-2 text-gray-800 text-sm">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span className="font-semibold">Verified Purchase</span>
          </div>
        </div>
      )}

      <div className="mb-4 ">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Your Rating
        </label>
        <StarRating rating={rating} onRatingChange={setRating} size="lg" />
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2 ">
          Your Review (Optional)
        </label>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder="Share your experience with this product..."
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black resize-none text-gray-900"
          />

        <div className="text-right text-xs text-gray-500 mt-1">
          {comment.length}/1000 characters
        </div>
      </div>

      <button
        type="submit"
        disabled={loading || rating === 0}
        className="w-full bg-black text-white py-3 rounded-lg hover:bg-gray-900 transition font-semibold disabled:bg-gray-400 disabled:cursor-not-allowed"
      >
        {loading ? 'Submitting...' : 'Submit Review'}
      </button>
    </form>
  );
}
