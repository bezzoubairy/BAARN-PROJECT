'use client';

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Refund } from '@/lib/types';

interface RefundDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  refund: Refund | null;
  onRefresh: () => void;
  authToken: string;
}

const REFUND_STATUSES = [
  { value: 'pending', label: 'Pending', color: 'bg-yellow-100 text-yellow-800', description: 'Awaiting review' },
  { value: 'approved', label: 'Approved', color: 'bg-green-100 text-green-800', description: 'Ready for processing' },
  { value: 'rejected', label: 'Rejected', color: 'bg-red-100 text-red-800', description: 'Refund request denied' },
  { value: 'return_requested', label: 'Return Requested', color: 'bg-purple-100 text-purple-800', description: 'Waiting for item return' },
  { value: 'return_received', label: 'Return Received', color: 'bg-indigo-100 text-indigo-800', description: 'Item returned, ready to process' },
  { value: 'refunded', label: 'Refunded', color: 'bg-gray-100 text-gray-800', description: 'Refund completed' },
];

export default function RefundDetailModal({
  isOpen,
  onClose,
  refund: initialRefund,
  onRefresh,
  authToken
}: RefundDetailModalProps) {
  const [refund, setRefund] = useState<Refund | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'images' | 'actions'>('details');
  const [processing, setProcessing] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  
  // Action states
  const [showApprovalPrompt, setShowApprovalPrompt] = useState(false);
  const [requireReturn, setRequireReturn] = useState<boolean | null>(null);
  const [returnInstructions, setReturnInstructions] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [returnTrackingNumber, setReturnTrackingNumber] = useState('');
  
  // Partial refund
  const [isPartialRefund, setIsPartialRefund] = useState(false);
  const [partialAmount, setPartialAmount] = useState<number>(0);

  // Fetch full refund details when modal opens
  useEffect(() => {
    const fetchRefundDetails = async () => {
      if (!initialRefund?.id || !authToken) return;
      
      setLoading(true);
      try {
        const response = await fetch(`/api/refunds/${initialRefund.id}`, {
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
          const data = await response.json();
          setRefund(data);
          setPartialAmount(data.amount || 0);
        } else {
          setRefund(initialRefund);
          setPartialAmount(initialRefund.amount || 0);
        }
      } catch (error) {
        console.error('Failed to fetch refund details:', error);
        setRefund(initialRefund);
        setPartialAmount(initialRefund?.amount || 0);
      } finally {
        setLoading(false);
      }
    };

    if (isOpen && initialRefund) {
      fetchRefundDetails();
      // Reset states
      setActiveTab('details');
      setShowApprovalPrompt(false);
      setRequireReturn(null);
      setReturnInstructions('');
      setRejectionReason('');
      setAdminNotes('');
      setReturnTrackingNumber('');
      setIsPartialRefund(false);
    }
  }, [isOpen, initialRefund, authToken]);

  if (!isOpen) return null;

  const getStatusConfig = (status: string) => {
    return REFUND_STATUSES.find(s => s.value === status) || REFUND_STATUSES[0];
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    try {
      return format(new Date(dateString), 'MMM dd, yyyy HH:mm');
    } catch {
      return dateString;
    }
  };

  // Handle Approve button click - show prompt
  const handleApproveClick = () => {
    setShowApprovalPrompt(true);
  };

  // Handle approval decision
  const handleApprovalDecision = async (needsReturn: boolean) => {
    if (!refund) return;
    
    setProcessing(true);
    try {
      if (needsReturn) {
        // Request return first
        const response = await fetch(`/api/refunds/${refund.id}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${authToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            status: 'return_requested',
            return_requested: true,
            admin_notes: returnInstructions || 'Please return the item(s) to process your refund. Ship to our return address and provide tracking information.'
          })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to request return');
        
        toast.success('Return requested. Customer will receive instructions via email.');
      } else {
        // Process refund immediately
        const refundAmount = isPartialRefund ? partialAmount : refund.amount;
        
        // First approve
        const approveResponse = await fetch(`/api/refunds/${refund.id}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${authToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            status: 'approved',
            admin_notes: adminNotes || undefined,
            amount: refundAmount
          })
        });

        if (!approveResponse.ok) {
          const data = await approveResponse.json();
          throw new Error(data.error || 'Failed to approve refund');
        }

        // Then process
        const processResponse = await fetch(`/api/refunds/${refund.id}/process`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authToken}`,
            'Content-Type': 'application/json'
          }
        });

        const processData = await processResponse.json();
        if (!processResponse.ok) throw new Error(processData.error || 'Failed to process refund');
        
        toast.success(`Refund of €${refundAmount.toFixed(2)} processed successfully!`);
      }

      setShowApprovalPrompt(false);
      onRefresh();
      onClose();
    } catch (error) {
      console.error('Approval error:', error);
      toast.error(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setProcessing(false);
    }
  };

  // Handle reject
  const handleReject = async () => {
    if (!refund) return;
    if (!rejectionReason.trim()) {
      toast.error('Please provide a rejection reason');
      return;
    }

    setProcessing(true);
    try {
      const response = await fetch(`/api/refunds/${refund.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: 'rejected',
          admin_notes: `Rejection Reason: ${rejectionReason}${adminNotes ? `\n\nNotes: ${adminNotes}` : ''}`
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to reject refund');

      toast.success('Refund rejected. Customer has been notified.');
      onRefresh();
      onClose();
    } catch (error) {
      console.error('Reject error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to reject');
    } finally {
      setProcessing(false);
    }
  };

  // Handle mark return received
  const handleMarkReturnReceived = async () => {
    if (!refund) return;

    setProcessing(true);
    try {
      const response = await fetch(`/api/refunds/${refund.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: 'return_received',
          return_tracking_number: returnTrackingNumber || undefined,
          return_received_at: new Date().toISOString(),
          admin_notes: adminNotes || undefined
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update');

      toast.success('Return marked as received. Customer has been notified.');
      onRefresh();
    } catch (error) {
      console.error('Error:', error);
      toast.error(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setProcessing(false);
    }
  };

  // Handle process refund (for return_received status)
  const handleProcessRefund = async () => {
    if (!refund) return;

    setProcessing(true);
    try {
      const response = await fetch(`/api/refunds/${refund.id}/process`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to process refund');

      toast.success('Refund processed successfully!');
      onRefresh();
      onClose();
    } catch (error) {
      console.error('Process error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to process refund');
    } finally {
      setProcessing(false);
    }
  };

  if (loading || !refund) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-xl p-8">
          <p className="text-gray-600">Loading refund details...</p>
        </div>
      </div>
    );
  }

  const refundStatus = getStatusConfig(refund.status as string);

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-xl font-bold text-gray-900">Refund #{refund.id}</h2>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${refundStatus.color}`}>
                  {refundStatus.label}
                </span>
              </div>
              <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            {/* Tabs */}
            <div className="flex gap-4 mt-4">
              <button onClick={( ) => setActiveTab('details')} className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === 'details' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>Details</button>
              {refund.images && refund.images.length > 0 && (
                <button onClick={() => setActiveTab('images')} className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === 'images' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>Images ({refund.images.length})</button>
              )}
              <button onClick={() => setActiveTab('actions')} className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === 'actions' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>Actions</button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {/* Details Tab */}
            {activeTab === 'details' && (
              <div className="space-y-6">
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Customer Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div><p className="text-sm text-gray-500">Name</p><p className="font-medium text-gray-900">{refund.profile?.first_name} {refund.profile?.last_name}</p></div>
                    <div><p className="text-sm text-gray-500">Email</p><p className="font-medium text-gray-900">{refund.profile?.email}</p></div>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Refund Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div><p className="text-sm text-gray-500">Order ID</p><p className="font-medium text-gray-900">#{refund.order_id}</p></div>
                    <div><p className="text-sm text-gray-500">Refund Amount</p><p className="font-medium text-green-600 text-lg">€{refund.amount?.toFixed(2)}</p></div>
                    <div><p className="text-sm text-gray-500">Refund Method</p><p className="font-medium text-gray-900">{refund.refund_type === 'store_credit' ? 'Store Credit' : 'Original Payment'}</p></div>
                    <div><p className="text-sm text-gray-500">Requested At</p><p className="font-medium text-gray-900">{formatDate(refund.requested_at)}</p></div>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Reason for Refund</h3>
                  <p className="text-gray-700 whitespace-pre-wrap">{refund.reason}</p>
                </div>
                {refund.admin_notes && (
                  <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
                    <h3 className="font-semibold text-yellow-900 mb-2">Admin Notes</h3>
                    <p className="text-yellow-800 whitespace-pre-wrap">{refund.admin_notes}</p>
                  </div>
                )}
                {refund.return_tracking_number && (
                  <div className="bg-blue-50 border-l-4 border-blue-400 p-4">
                    <h3 className="font-semibold text-blue-900 mb-2">Return Tracking</h3>
                    <p className="text-blue-800">{refund.return_tracking_number}</p>
                  </div>
                )}
              </div>
            )}

            {/* Images Tab - FIXED */}
            {activeTab === 'images' && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {refund.images?.map((imageUrl, index) => (
                  <div 
                    key={index} 
                    className="aspect-square relative group cursor-pointer rounded-lg overflow-hidden border border-gray-200 bg-gray-100"
                    onClick={() => setSelectedImage(imageUrl)}
                  >
                    <img 
                      src={imageUrl} 
                      alt={`Evidence ${index + 1}`} 
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/placeholder-image.png';
                      }}
                    />
                    <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-40 flex items-center justify-center transition-all">
                      <span className="text-white opacity-0 group-hover:opacity-100 font-medium">Click to view</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Actions Tab */}
            {activeTab === 'actions' && (
              <div className="space-y-6">
                <div className="bg-gray-100 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900">Current Status: {refundStatus.label}</h3>
                  <p className="text-sm text-gray-600 mt-1">{refundStatus.description}</p>
                </div>

                {/* Pending Status Actions */}
                {refund.status === 'pending' && !showApprovalPrompt && (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-gray-900">Available Actions</h3>
                    
                    {/* Approve Button */}
                    <div className="border border-green-200 rounded-lg p-4 bg-green-50">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-medium text-green-900">Approve Refund</h4>
                          <p className="text-sm text-green-700">Review and approve this refund request</p>
                        </div>
                        <button 
                          onClick={handleApproveClick}
                          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium"
                        >
                          Approve
                        </button>
                      </div>
                    </div>

                    {/* Reject Section */}
                    <div className="border border-red-200 rounded-lg p-4 bg-red-50">
                      <h4 className="font-medium text-red-900 mb-3">Reject Refund</h4>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Rejection Reason *</label>
                          <textarea
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Explain why this refund is being rejected..."
                            rows={2}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 text-gray-700"
                          />
                        </div>
                        <button
                          onClick={handleReject}
                          disabled={processing || !rejectionReason.trim()}
                          className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {processing ? 'Processing...' : 'Reject Refund'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Approval Prompt */}
                {refund.status === 'pending' && showApprovalPrompt && (
                  <div className="border-2 border-blue-300 rounded-lg p-6 bg-blue-50">
                    <h3 className="font-semibold text-blue-900 text-lg mb-4">Approve Refund - Options</h3>
                    
                    {/* Partial Refund Option */}
                    <div className="mb-6 p-4 bg-white rounded-lg border border-gray-200">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPartialRefund}
                          onChange={(e) => setIsPartialRefund(e.target.checked)}
                          className="w-5 h-5 text-blue-600 rounded"
                        />
                        <span className="font-medium text-gray-900">Issue Partial Refund</span>
                      </label>
                      {isPartialRefund && (
                        <div className="mt-3 ml-8">
                          <label className="block text-sm text-gray-600 mb-1">Refund Amount (max €{refund.amount?.toFixed(2)})</label>
                          <input
                            type="number"
                            value={partialAmount}
                            onChange={(e) => setPartialAmount(Math.min(refund.amount || 0, Math.max(0, parseFloat(e.target.value) || 0)))}
                            max={refund.amount}
                            min={0}
                            step="0.01"
                            className="w-40 px-3 py-2 border border-gray-300 rounded-lg text-gray-700"
                          />
                        </div>
                      )}
                    </div>

                    <p className="text-blue-800 mb-4">Does the customer need to return the item(s) before the refund is processed?</p>
                    
                    <div className="space-y-4">
                      {/* Yes - Require Return */}
                      <div 
                        className={`p-4 rounded-lg border-2 cursor-pointer transition ${requireReturn === true ? 'border-purple-500 bg-purple-50' : 'border-gray-200 hover:border-purple-300'}`}
                        onClick={() => setRequireReturn(true)}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${requireReturn === true ? 'border-purple-500 bg-purple-500' : 'border-gray-300'}`}>
                            {requireReturn === true && <div className="w-2 h-2 bg-white rounded-full"></div>}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">Yes, require item return first</p>
                            <p className="text-sm text-gray-600">Customer will receive return instructions via email</p>
                          </div>
                        </div>
                        {requireReturn === true && (
                          <div className="mt-4 ml-8">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Return Instructions (optional)</label>
                            <textarea
                              value={returnInstructions}
                              onChange={(e) => setReturnInstructions(e.target.value)}
                              placeholder="Provide specific return instructions..."
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-700"
                            />
                          </div>
                        )}
                      </div>

                      {/* No - Process Immediately */}
                      <div 
                        className={`p-4 rounded-lg border-2 cursor-pointer transition ${requireReturn === false ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-green-300'}`}
                        onClick={() => setRequireReturn(false)}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${requireReturn === false ? 'border-green-500 bg-green-500' : 'border-gray-300'}`}>
                            {requireReturn === false && <div className="w-2 h-2 bg-white rounded-full"></div>}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">No, process refund immediately</p>
                            <p className="text-sm text-gray-600">
                              Refund of €{isPartialRefund ? partialAmount.toFixed(2) : refund.amount?.toFixed(2)} will be processed now
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3 mt-6">
                      <button
                        onClick={() => {
                          setShowApprovalPrompt(false);
                          setRequireReturn(null);
                        }}
                        className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => requireReturn !== null && handleApprovalDecision(requireReturn)}
                        disabled={processing || requireReturn === null}
                        className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {processing ? 'Processing...' : requireReturn ? 'Send Return Request' : 'Approve & Process Refund'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Return Requested Status */}
                {refund.status === 'return_requested' && (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-gray-900">Waiting for Return</h3>
                    <div className="border border-indigo-200 rounded-lg p-4 bg-indigo-50">
                      <h4 className="font-medium text-indigo-900 mb-3">Mark Return as Received</h4>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Tracking Number (optional)</label>
                          <input
                            type="text"
                            value={returnTrackingNumber}
                            onChange={(e) => setReturnTrackingNumber(e.target.value)}
                            placeholder="Enter return tracking number..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-700"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                          <textarea
                            value={adminNotes}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            placeholder="Notes about the returned item..."
                            rows={2}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-700"
                          />
                        </div>
                        <button
                          onClick={handleMarkReturnReceived}
                          disabled={processing}
                          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium disabled:opacity-50"
                        >
                          {processing ? 'Processing...' : 'Mark as Received'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Return Received - Ready to Process */}
                {refund.status === 'return_received' && (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-gray-900">Return Received - Ready to Process</h3>
                    <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h4 className="font-medium text-blue-900">Process Refund</h4>
                          <p className="text-sm text-blue-700">
                            {refund.refund_type === 'store_credit' 
                              ? `Add €${refund.amount?.toFixed(2)} to customer's store credit`
                              : `Refund €${refund.amount?.toFixed(2)} to original payment method`
                            }
                          </p>
                        </div>
                      </div>
                      <div className="p-3 bg-yellow-100 border border-yellow-300 rounded-lg mb-4">
                        <p className="text-sm text-yellow-800"><strong>Warning:</strong> This action will immediately process the refund and cannot be undone.</p>
                      </div>
                      <button
                        onClick={handleProcessRefund}
                        disabled={processing}
                        className="w-full px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50"
                      >
                        {processing ? 'Processing...' : 'Process Refund Now'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Completed States */}
                {(refund.status === 'refunded' || refund.status === 'rejected') && (
                  <div className="bg-gray-100 rounded-lg p-6 text-center">
                    <p className="text-gray-600">This refund has been {refund.status}. No further actions are available.</p>
                    {refund.processed_at && (
                      <p className="text-sm text-gray-500 mt-2">Processed on: {formatDate(refund.processed_at)}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
            <div className="flex justify-end">
              <button onClick={onClose} className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition">
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Image Lightbox */}
      {selectedImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[60] p-4"
          onClick={() => setSelectedImage(null)}
        >
          <button
            onClick={() => setSelectedImage(null)}
            className="absolute top-4 right-4 text-white hover:text-gray-300 transition"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
          <img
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
