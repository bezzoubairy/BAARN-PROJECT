'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { format } from 'date-fns';
import { Refund } from '@/lib/types';

interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products?: {
    id: number;
    name: string;
    image_url?: string | null;
  } | null;
}

interface OrderProfile {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number?: string | null;
}

interface Order {
  id: number;
  user_id: string;
  created_at: string;
  updated_at?: string | null;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string | null;
  store_credit_used?: number | null;
  stripe_payment_intent_id?: string | null;
  tracking_number?: string | null;
  notes?: string | null;
  shipping_cost?: number | null;
  order_items?: OrderItem[] | null;
  profile?: OrderProfile | null;
}

interface OrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  refund?: Refund | null;
  onStatusChange: (orderId: number, newStatus: string, reason?: string) => Promise<void>;
  onRefresh: () => void;
}

const ORDER_STATUSES = [
  { value: 'pending', label: 'Pending', color: 'bg-yellow-100 text-yellow-800' },
  { value: 'confirmed', label: 'Confirmed', color: 'bg-blue-100 text-blue-800' },
  { value: 'processing', label: 'Processing', color: 'bg-indigo-100 text-indigo-800' },
  { value: 'shipped', label: 'Shipped', color: 'bg-purple-100 text-purple-800' },
  { value: 'delivered', label: 'Delivered', color: 'bg-green-100 text-green-800' },
  { value: 'cancelled', label: 'Cancelled', color: 'bg-red-100 text-red-800' },
  { value: 'refunded', label: 'Refunded', color: 'bg-gray-100 text-gray-800' }
];

export default function OrderDetailModal({
  isOpen,
  onClose,
  order,
  refund,
  onStatusChange,
  onRefresh
}: OrderDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'details' | 'items' | 'refund'>('details');
  const [newStatus, setNewStatus] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');

  useEffect(() => {
    if (order) {
      setNewStatus(order.status);
    }
  }, [order]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('details');
      setShowCancelForm(false);
      setCancellationReason('');
    }
  }, [isOpen]);

  if (!isOpen || !order) return null;

  const getStatusBadge = (status: string) => {
    const statusConfig = ORDER_STATUSES.find(s => s.value === status);
    return statusConfig || { label: status, color: 'bg-gray-100 text-gray-800' };
  };

  const handleStatusUpdate = async () => {
    if (newStatus === order.status) return;
    
    if (newStatus === 'cancelled' && !cancellationReason.trim()) {
      setShowCancelForm(true);
      return;
    }

    setUpdating(true);
    try {
      await onStatusChange(order.id, newStatus, newStatus === 'cancelled' ? cancellationReason : undefined);
      setShowCancelForm(false);
      setCancellationReason('');
      onRefresh();
    } catch (error) {
      console.error('Failed to update status:', error);
    } finally {
      setUpdating(false);
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy HH:mm');
    } catch {
      return dateString;
    }
  };

  const parseShippingAddress = (address: string | null) => {
    if (!address) return { raw: 'No address provided' };
    try {
      return JSON.parse(address);
    } catch {
      return { raw: address };
    }
  };

  const shippingAddress = parseShippingAddress(order.shipping_address);

  const getPaymentMethod = () => {
    if (order.stripe_payment_intent_id && (order.store_credit_used || 0) > 0) {
      return 'Card + Store Credit';
    } else if (order.stripe_payment_intent_id) {
      return 'Card';
    } else if ((order.store_credit_used || 0) > 0) {
      return 'Store Credit';
    }
    return 'Unknown';
  };

  const openImageModal = (imageUrl: string) => {
    setSelectedImage(imageUrl);
    setShowImageModal(true);
  };

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-xl font-bold text-gray-900">Order #{order.id}</h2>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge(order.status).color}`}>
                  {getStatusBadge(order.status).label}
                </span>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-4 mt-4">
              <button
                onClick={( ) => setActiveTab('details')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                  activeTab === 'details'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Order Details
              </button>
              <button
                onClick={() => setActiveTab('items')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                  activeTab === 'items'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Items ({order.order_items?.length || 0})
              </button>
              {refund && (
                <button
                  onClick={() => setActiveTab('refund')}
                  className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                    activeTab === 'refund'
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Refund Request
                </button>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'details' && (
              <div className="space-y-6">
                {/* Customer Information */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                      <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    Customer Information
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500">Name</p>
                      <p className="font-medium text-gray-900">
                        {order.profile?.first_name} {order.profile?.last_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Email</p>
                      <p className="font-medium text-gray-900">{order.profile?.email}</p>
                    </div>
                    {order.profile?.phone_number && (
                      <div>
                        <p className="text-sm text-gray-500">Phone</p>
                        <p className="font-medium text-gray-900">{order.profile.phone_number}</p>
                      </div>
                     )}
                  </div>
                </div>

                {/* Shipping Address */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                      <circle cx="12" cy="10" r="3"></circle>
                    </svg>
                    Shipping Address
                  </h3>
                  {shippingAddress.raw ? (
                    <p className="text-gray-900">{shippingAddress.raw}</p>
                   ) : (
                    <div className="space-y-1">
                      <p className="font-medium text-gray-900">{shippingAddress.name}</p>
                      <p className="text-gray-700">{shippingAddress.line1}</p>
                      {shippingAddress.line2 && <p className="text-gray-700">{shippingAddress.line2}</p>}
                      <p className="text-gray-700">
                        {shippingAddress.city}, {shippingAddress.state} {shippingAddress.postal_code}
                      </p>
                      <p className="text-gray-700">{shippingAddress.country}</p>
                    </div>
                  )}
                </div>

                {/* Order Information */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="1" y="3" width="15" height="13"></rect>
                      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
                      <circle cx="5.5" cy="18.5" r="2.5"></circle>
                      <circle cx="18.5" cy="18.5" r="2.5"></circle>
                    </svg>
                    Order Information
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500">Order Date</p>
                      <p className="font-medium text-gray-900">{formatDate(order.created_at )}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Payment Method</p>
                      <p className="font-medium text-gray-900">{getPaymentMethod()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Payment Status</p>
                      <p className="font-medium text-gray-900 capitalize">{order.payment_status}</p>
                    </div>
                    {order.tracking_number && (
                      <div>
                        <p className="text-sm text-gray-500">Tracking Number</p>
                        <p className="font-medium text-gray-900">{order.tracking_number}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Payment Summary */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect>
                      <line x1="1" y1="10" x2="23" y2="10"></line>
                    </svg>
                    Payment Summary
                  </h3>
                  <div className="space-y-2">
                    {(order.store_credit_used || 0 ) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Store Credit Used</span>
                        <span className="text-green-600">-€{(order.store_credit_used || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {order.stripe_payment_intent_id && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Card Payment</span>
                        <span className="text-gray-900">€{(order.total_amount - (order.store_credit_used || 0)).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-gray-200">
                      <span className="font-semibold text-gray-900">Total</span>
                      <span className="font-semibold text-gray-900">€{order.total_amount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Status Update */}
                <div className="bg-blue-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Update Order Status</h3>
                  <div className="flex gap-3">
                    <select
                      value={newStatus}
                      onChange={(e) => {
                        setNewStatus(e.target.value);
                        if (e.target.value === 'cancelled') {
                          setShowCancelForm(true);
                        } else {
                          setShowCancelForm(false);
                        }
                      }}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-gray-700"
                    >
                      {ORDER_STATUSES.map((status) => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleStatusUpdate}
                      disabled={updating || newStatus === order.status}
                      className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {updating ? 'Updating...' : 'Update'}
                    </button>
                  </div>

                  {showCancelForm && (
                    <div className="mt-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Cancellation Reason <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        value={cancellationReason}
                        onChange={(e) => setCancellationReason(e.target.value)}
                        placeholder="Please provide a reason for cancellation..."
                        rows={3}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-gray-700"
                      />
                      <button
                        onClick={handleStatusUpdate}
                        disabled={updating || !cancellationReason.trim()}
                        className="mt-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                      >
                        {updating ? 'Cancelling...' : 'Confirm Cancellation'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'items' && (
              <div className="space-y-4">
                {order.order_items && order.order_items.length > 0 ? (
                  order.order_items.map((item) => (
                    <div key={item.id} className="flex items-center gap-4 bg-gray-50 p-4 rounded-lg">
                      <div className="w-20 h-20 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                        {item.products?.image_url ? (
                          <Image
                            src={item.products.image_url}
                            alt={item.products.name || 'Product'}
                            width={80}
                            height={80}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                              <circle cx="8.5" cy="8.5" r="1.5"></circle>
                              <polyline points="21 15 16 10 5 21"></polyline>
                            </svg>
                          </div>
                         )}
                      </div>
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">{item.products?.name || 'Unknown Product'}</h4>
                        <p className="text-sm text-gray-500">Product ID: {item.product_id}</p>
                        <p className="text-sm text-gray-500">Quantity: {item.quantity}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-gray-900">€{item.price_at_purchase.toFixed(2)}</p>
                        <p className="text-sm text-gray-500">each</p>
                        <p className="text-sm font-medium text-gray-700">
                          Total: €{(item.price_at_purchase * item.quantity).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12 text-gray-500">
                    <p>No items found for this order</p>
                  </div>
                )}

                {/* Order Total */}
                <div className="border-t border-gray-200 pt-4 mt-4">
                  <div className="flex justify-between text-lg font-semibold">
                    <span>Order Total</span>
                    <span>€{order.total_amount.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'refund' && refund && (
              <div className="space-y-6">
                {/* Refund Status */}
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-yellow-900">Refund Request #{refund.id}</h3>
                      <p className="text-sm text-yellow-700">Requested on {formatDate(refund.requested_at)}</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                      refund.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                      refund.status === 'approved' ? 'bg-green-100 text-green-800' :
                      refund.status === 'rejected' ? 'bg-red-100 text-red-800' :
                      refund.status === 'return_requested' ? 'bg-purple-100 text-purple-800' :
                      refund.status === 'return_received' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {String(refund.status).replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </span>
                  </div>
                </div>

                {/* Refund Details */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Refund Details</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Refund Amount</span>
                      <span className="font-medium text-green-600">€{refund.amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Refund Method</span>
                      <span className="font-medium text-gray-900">
                        {refund.refund_type === 'store_credit' ? 'Store Credit' : 'Original Payment'}
                      </span>
                    </div>
                    {refund.return_requested && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Return Requested</span>
                          <span className="font-medium text-purple-600">Yes</span>
                        </div>
                        {refund.return_tracking_number && (
                          <div className="flex justify-between">
                            <span className="text-gray-600">Return Tracking</span>
                            <span className="font-medium text-gray-900">{refund.return_tracking_number}</span>
                          </div>
                        )}
                        {refund.return_received_at && (
                          <div className="flex justify-between">
                            <span className="text-gray-600">Return Received</span>
                            <span className="font-medium text-green-600">{formatDate(refund.return_received_at)}</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Refund Reason */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Reason for Refund</h3>
                  <p className="text-gray-700 whitespace-pre-wrap">{refund.reason}</p>
                </div>

                {/* Attached Images */}
                {refund.images && refund.images.length > 0 && (
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h3 className="font-semibold text-gray-900 mb-3">
                      Attached Images ({refund.images.length})
                    </h3>
                    <div className="grid grid-cols-3 gap-4">
                      {refund.images.map((imageUrl, index) => (
                        <div
                          key={index}
                          className="aspect-square bg-gray-200 rounded-lg overflow-hidden cursor-pointer hover:opacity-80 transition"
                          onClick={() => openImageModal(imageUrl)}
                        >
                          <img
                            src={imageUrl}
                            alt={`Refund image ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                    <p className="text-sm text-gray-500 mt-2">Click on an image to view full size</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
            <div className="flex justify-end">
              <button
                onClick={onClose}
                className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {showImageModal && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[60] p-4"
          onClick={() => setShowImageModal(false)}
        >
          <button
            onClick={() => setShowImageModal(false)}
            className="absolute top-4 right-4 text-white hover:text-gray-300 transition"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
          <Image
            src={selectedImage}
            alt="Full size"
            className="max-w-full max-h-[90vh] object-contain"
            onClick={(e ) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
