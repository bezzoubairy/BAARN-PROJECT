'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import AdminLayout from '@/components/AdminLayout';
import { format } from 'date-fns';
import toast, { Toaster } from 'react-hot-toast';
import RefundDetailModal from '@/components/admin/RefundDetailModal';
import { Refund } from '@/lib/types';



const REFUNDS_PER_PAGE = 10;

export default function AdminRefundsPage() {
  const { user, session, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [processingRefundId, setProcessingRefundId] = useState<number | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  // Modal state
  const [selectedRefund, setSelectedRefund] = useState<Refund | null>(null);
  const [showRefundModal, setShowRefundModal] = useState(false);

  // Define loadRefunds with useCallback BEFORE useEffect
  const loadRefunds = useCallback(async () => {
    if (!session?.access_token) return;
    
    try {
      setLoading(true);
      console.log('[Admin Refunds] Fetching refunds with status:', statusFilter);
      
      const url = `/api/admin/refunds?status=${statusFilter}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const error = await response.json();
        console.error('[Admin Refunds] API error:', error);
        
        if (response.status === 403) {
          toast.error('You do not have admin access');
          router.push('/');
          return;
        }
        
        toast.error(error.error || 'Failed to load refunds');
        return;
      }

      const data = await response.json();
      console.log('[Admin Refunds] Refunds loaded:', data);
      
      setRefunds(data.data || data.refunds || []);
    } catch (error) {
      console.error('[Admin Refunds] Error loading refunds:', error);
      toast.error('Failed to load refunds');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, statusFilter, router]);

  // Check authentication and load refunds
  useEffect(() => {
    if (authLoading) return;
    
    if (!user || !session?.access_token) {
      router.push('/');
      return;
    }

    loadRefunds();
  }, [user, session?.access_token, authLoading, router, loadRefunds]);

  // Reset to page 1 when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter]);

  // Open refund detail modal
  function handleViewRefund(refund: Refund) {
    setSelectedRefund(refund);
    setShowRefundModal(true);
  }

  
  // Quick approve/reject from table
async function handleQuickAction(refundId: number, action: 'approve' | 'reject') {
  if (!session?.access_token) {
    toast.error('Not authenticated');
    return;
  }

  setProcessingRefundId(refundId);

  try {
    console.log(`[Admin Refunds] ${action}ing refund ${refundId}`);
    
    
    const response = await fetch(`/api/refunds/${refundId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        status: action === 'approve' ? 'approved' : 'rejected',
        admin_notes: action === 'reject' ? 'Rejected via quick action' : undefined
      })
    });

   
    if (!response.ok) {
      const contentType = response.headers.get('content-type');
      let errorMessage = `Failed to ${action} refund`;
      
      if (contentType && contentType.includes('application/json')) {
        const data = await response.json();
        errorMessage = data.error || errorMessage;
        console.error('[Admin Refunds] Action failed:', data);
      } else {
        const text = await response.text();
        console.error('[Admin Refunds] Non-JSON response:', text);
        errorMessage = `Server error: ${response.status} ${response.statusText}`;
      }
      
      toast.error(errorMessage);
      return;
    }

    const data = await response.json();
    console.log('[Admin Refunds] Refund action successful:', data);
    toast.success(`Refund ${action}ed successfully`);
    
    // Reload refunds
    loadRefunds();
  } catch (error) {
    console.error('[Admin Refunds] Error processing refund:', error);
    toast.error(error instanceof Error ? error.message : 'Failed to process refund');
  } finally {
    setProcessingRefundId(null);
  }
}


  function getStatusColor(status: string): string {
    switch (status) {
      case 'pending':
      case 'pending_choice':
        return 'bg-yellow-100 text-yellow-800';
      case 'approved':
        return 'bg-green-100 text-green-800';
      case 'processing':
        return 'bg-blue-100 text-blue-800';
      case 'return_requested':
        return 'bg-purple-100 text-purple-800';
      case 'return_received':
        return 'bg-indigo-100 text-indigo-800';
      case 'refunded':
      case 'processed':
      case 'completed':
        return 'bg-gray-100 text-gray-800';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  }

  // Filter refunds based on status
  const filteredRefunds = statusFilter === 'all' 
    ? refunds 
    : refunds.filter(refund => refund.status === statusFilter);

  // Pagination calculations
  const totalRefunds = filteredRefunds.length;
  const totalPages = Math.ceil(totalRefunds / REFUNDS_PER_PAGE);
  const startIndex = (currentPage - 1) * REFUNDS_PER_PAGE;
  const endIndex = startIndex + REFUNDS_PER_PAGE;
  const paginatedRefunds = filteredRefunds.slice(startIndex, endIndex);

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;
    
    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      
      if (currentPage > 3) {
        pages.push('...');
      }
      
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      
      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) {
          pages.push(i);
        }
      }
      
      if (currentPage < totalPages - 2) {
        pages.push('...');
      }
      
      if (!pages.includes(totalPages)) {
        pages.push(totalPages);
      }
    }
    
    return pages;
  };

  if (authLoading || loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-xl text-gray-600">Loading refunds...</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Toaster position="top-right" />
      
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Refunds Management</h1>
        <p className="text-gray-600">Review and process customer refund requests</p>
      </div>

      {/* Filter Section */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Filter by Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full md:w-64 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700"
            >
              <option value="all">All Refunds</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="return_requested">Return Requested</option>
              <option value="return_received">Return Received</option>
              <option value="refunded">Refunded</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          
          {/* Stats */}
          <div className="flex gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-yellow-600">
                {refunds.filter(r => r.status === 'pending').length}
              </p>
              <p className="text-sm text-gray-500">Pending</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-purple-600">
                {refunds.filter(r => r.status === 'return_requested').length}
              </p>
              <p className="text-sm text-gray-500">Awaiting Return</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">
                {refunds.filter(r => r.status === 'approved' || r.status === 'return_received').length}
              </p>
              <p className="text-sm text-gray-500">Ready to Process</p>
            </div>
          </div>
        </div>
      </div>

      {/* Refunds Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {/* Pagination Info Header */}
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <p className="text-sm text-gray-600">
            Showing {totalRefunds === 0 ? 0 : startIndex + 1}-{Math.min(endIndex, totalRefunds)} of {totalRefunds} refunds
          </p>
        </div>

        {paginatedRefunds.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-gray-500 text-lg">No refunds found</p>
            {statusFilter !== 'all' && (
              <button
                onClick={() => setStatusFilter('all')}
                className="mt-4 text-blue-600 hover:text-blue-800 font-medium"
              >
                View all refunds
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">REFUND ID</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">ORDER ID</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">CUSTOMER</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">AMOUNT</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">TYPE</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">IMAGES</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">STATUS</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">DATE</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {paginatedRefunds.map((refund) => (
                    <tr 
                      key={refund.id} 
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleViewRefund(refund)}
                    >
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">#{refund.id}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">#{refund.order_id}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        <div>
                          <p className="font-medium">
                            {refund.profile?.first_name} {refund.profile?.last_name}
                          </p>
                          <p className="text-xs text-gray-500">{refund.profile?.email}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">
                        €{refund.amount.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        <span className={`px-2 py-1 rounded text-xs ${
                          refund.refund_type === 'store_credit' 
                            ? 'bg-blue-50 text-blue-700' 
                            : 'bg-green-50 text-green-700'
                        }`}>
                          {refund.refund_type === 'store_credit' ? 'Store Credit' : 'Original'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {refund.images && refund.images.length > 0 ? (
                          <span className="flex items-center gap-1 text-blue-600">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                              <circle cx="8.5" cy="8.5" r="1.5"></circle>
                              <polyline points="21 15 16 10 5 21"></polyline>
                            </svg>
                            {refund.images.length}
                          </span>
                         ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(refund.status)}`}>
                          {refund.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {format(new Date(refund.requested_at), 'MMM dd, yyyy')}
                      </td>
                      <td className="px-6 py-4 text-sm" onClick={(e) => e.stopPropagation()}>
                        {refund.status === 'pending' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleQuickAction(refund.id, 'approve')}
                              disabled={processingRefundId === refund.id}
                              className="px-3 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleQuickAction(refund.id, 'reject')}
                              disabled={processingRefundId === refund.id}
                              className="px-3 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                        {(refund.status === 'approved' || refund.status === 'return_received') && (
                          <button
                            onClick={() => handleViewRefund(refund)}
                            className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 transition"
                          >
                            Process
                          </button>
                        )}
                        {refund.status !== 'pending' && refund.status !== 'approved' && refund.status !== 'return_received' && (
                          <button
                            onClick={() => handleViewRefund(refund)}
                            className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 transition"
                          >
                            View
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">
                    Page {currentPage} of {totalPages}
                  </p>
                  
                  <div className="flex items-center gap-1">
                    {/* Previous Button */}
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-l-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    
                    {/* Page Numbers */}
                    {getPageNumbers().map((page, index) => (
                      <button
                        key={index}
                        onClick={() => typeof page === 'number' && setCurrentPage(page)}
                        disabled={page === '...'}
                        className={`px-3 py-2 text-sm font-medium border-t border-b border-gray-300 ${
                          page === currentPage
                            ? 'bg-blue-600 text-white border-blue-600'
                            : page === '...'
                            ? 'bg-white text-gray-400 cursor-default'
                            : 'bg-white text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    
                    {/* Next Button */}
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-r-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Refund Detail Modal */}
      <RefundDetailModal
        isOpen={showRefundModal}
        onClose={() => {
          setShowRefundModal(false);
          setSelectedRefund(null);
        }}
        refund={selectedRefund}
        onRefresh={loadRefunds}
        authToken={session?.access_token || ''}
      />
    </AdminLayout>
  );
}
