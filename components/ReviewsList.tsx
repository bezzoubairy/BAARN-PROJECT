'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { CatalogService, type CatalogReview } from '@/lib/services/catalog';

import StarRating from './StarRating';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

type Review = CatalogReview;

interface ReviewsListProps {
  productId: number;
  refreshTrigger?: number;
  onReviewDeleted?: () => void;
}

export default function ReviewsList({ productId, refreshTrigger, onReviewDeleted }: ReviewsListProps) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [averageRating, setAverageRating] = useState(0);
  const [ratingDistribution, setRatingDistribution] = useState<Record<number, number>>({
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  });
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRating, setEditRating] = useState(0);
  const [editComment, setEditComment] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    async function checkAdminStatus() {
      if (!user) {
        setIsAdmin(false);
        return;
      }

      try {
                const userIsAdmin = await CatalogService.isUserAdmin(user.id);
        setIsAdmin(userIsAdmin);

      } catch (error) {
        console.error('Error checking admin status:', error);
      }
    }

    checkAdminStatus();
  }, [user]);

 useEffect(() => {
  loadReviews();
}, [productId, refreshTrigger, user]);


  async function loadReviews() {
    

    try {
            const reviewResult = await CatalogService.getApprovedProductReviews(productId, user?.id);

      setReviews(reviewResult.reviews);
      setAverageRating(reviewResult.averageRating);
      setRatingDistribution(reviewResult.ratingDistribution);

    } catch (error) {
      console.error('Error loading reviews:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleVoteHelpful = async (reviewId: number, isHelpful: boolean) => {
    if (!user) {
      toast.error('Please sign in to vote');
      return;
    }

    try {
      const review = reviews.find((r) => r.id === reviewId);
      if (!review) return;

      await CatalogService.voteReviewHelpful(review, isHelpful);

      toast.success('Thank you for your feedback!');
      loadReviews();
    } catch (error) {
      console.error('Error voting:', error);
      toast.error('Failed to submit vote');
    }
  };

  const handleEditReview = (review: Review) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment || '');
  };

  const handleSaveEdit = async (reviewId: number) => {
    if (editRating === 0) {
      toast.error('Please select a rating');
      return;
    }

    try {
      await CatalogService.updateReview(reviewId, editRating, editComment);

      toast.success('Review updated successfully!');
      setEditingReviewId(null);
      loadReviews();
    } catch (error) {
      console.error('Error updating review:', error);
      toast.error('Failed to update review');
    }
  };

  const handleCancelEdit = () => {
    setEditingReviewId(null);
    setEditRating(0);
    setEditComment('');
  };

  const handleDeleteReview = async (reviewId: number, isAdminDelete: boolean = false) => {
    const confirmMessage = isAdminDelete
      ? 'Are you sure you want to delete this review as an admin?'
      : 'Are you sure you want to delete your review?';

    if (!confirm(confirmMessage)) return;

    try {
      await CatalogService.softDeleteReview(reviewId);

      toast.success('Review deleted successfully!');
      loadReviews();
      if (onReviewDeleted) onReviewDeleted();
    } catch (error) {
      console.error('Error deleting review:', error);
      toast.error('Failed to delete review');
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-gray-600">Loading reviews...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Average Rating Summary */}
      {reviews.length > 0 && (
        <div className="bg-gray-50 p-6 rounded-lg">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Overall Rating */}
            <div className="text-center">
              <div className="text-5xl font-bold text-gray-900 mb-2">
                {averageRating.toFixed(1)}
              </div>
              <StarRating rating={Math.round(averageRating)} readonly size="lg" />
              <div className="text-sm text-gray-600 mt-2">
                Based on {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              </div>
            </div>

            {/* Rating Distribution */}
            <div className="space-y-2">
              {[5, 4, 3, 2, 1].map((stars) => {
                const count = ratingDistribution[stars] || 0;
                const percentage = reviews.length > 0 ? (count / reviews.length) * 100 : 0;
                
                return (
                  <div key={stars} className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-700 w-12">
                      {stars} star{stars !== 1 ? 's' : ''}
                    </span>
                    <div className="flex-1 bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-gray-300 h-2 rounded-full transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-sm text-gray-600 w-8 text-right">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Reviews List */}
      {reviews.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <svg className="w-16 h-16 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
          </svg>
          <p className="text-gray-500 text-lg">No reviews yet</p>
          <p className="text-gray-400 text-sm mt-1">Be the first to review this product!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => {
            const isOwnReview = user?.id === review.user_id;
            const isEditing = editingReviewId === review.id;

            return (
              <div key={review.id} className="bg-white p-6 rounded-lg shadow border border-gray-200">
                {isEditing ? (
                  // Edit Mode
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Rating</label>
                      <StarRating rating={editRating} onRatingChange={setEditRating} size="md" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Review</label>
                      <textarea
                        value={editComment}
                        onChange={(e) => setEditComment(e.target.value)}
                        rows={4}
                        maxLength={1000}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black resize-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleSaveEdit(review.id)}
                        className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-900 transition"
                      >
                        Save
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  // View Mode
                  <>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <div className="font-semibold text-gray-900">
                            {review.profiles?.first_name && review.profiles?.last_name
                              ? `${review.profiles.first_name} ${review.profiles.last_name}`
                              : review.profiles?.email?.split('@')[0] || 'Anonymous'}
                          </div>
                          {review.is_verified_purchase && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-800 text-xs font-semibold rounded">
                              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                              </svg>
                              Verified Purchase
                            </span>
                          )}
                          {review.profiles?.is_admin && (
                            <span className="inline-flex items-center px-2 py-1 bg-gray-100 text-gray-800 text-xs font-semibold rounded">
                              Admin
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-gray-500">
                          {format(new Date(review.created_at), 'MMMM dd, yyyy')}
                          {review.updated_at !== review.created_at && (
                            <span className="ml-2 text-gray-400">(edited)</span>
                          )}
                        </div>
                      </div>
                      <StarRating rating={review.rating} readonly size="sm" />
                    </div>
                    
                    {review.comment && (
                      <p className="text-gray-700 leading-relaxed mb-4">{review.comment}</p>
                    )}

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between border-t pt-4 mt-4">
                      {/* Helpful votes */}
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-gray-600">Was this helpful?</span>
                        <button
                          onClick={() => handleVoteHelpful(review.id, true)}
                          disabled={!user}
                          className="flex items-center gap-1 px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition disabled:opacity-50 disabled:cursor-not-allowed text-gray-900"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
                          </svg>
                          <span>Yes ({review.helpful_count})</span>
                        </button>
                        <button
                          onClick={() => handleVoteHelpful(review.id, false)}
                          disabled={!user}
                          className="flex items-center gap-1 px-3 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition disabled:opacity-50 disabled:cursor-not-allowed text-gray-900"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                          </svg>
                          <span>No ({review.not_helpful_count})</span>
                        </button>
                      </div>

                      {/* Edit/Delete buttons */}
                      {(isOwnReview || isAdmin) && (
                        <div className="flex gap-2">
                          {isOwnReview && (
                            <button
                              onClick={() => handleEditReview(review)}
                              className="text-sm text-black hover:text-gray-800 font-medium"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteReview(review.id, isAdmin && !isOwnReview)}
                            className="text-sm text-gray-700 hover:text-gray-800 font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
