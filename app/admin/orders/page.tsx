'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import AdminLayout from '@/components/AdminLayout';
import { format } from 'date-fns';
import toast, { Toaster } from 'react-hot-toast';
import OrderDetailModal from '@/components/admin/OrderDetailModal';
import { Refund } from '@/lib/types';

interface OrderProfile {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number?: string | null;
}

interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products: {
    id: number;
    name: string;
    image_url?: string;
  };
}

interface Order {
  id: number;
  created_at: string;
  updated_at?: string;
  total_amount: number;
  shipping_cost: number;
  status: string;
  payment_status: string;
  user_id: string;
  shipping_address: string | null;
  is_cancelled: boolean;
  cancelled_at: string | null;
  stripe_payment_intent_id?: string | null;
  store_credit_used?: number;
  tracking_number?: string;
  notes?: string;
  profile: OrderProfile | null;
  order_items?: OrderItem[];
}

const ORDERS_PER_PAGE = 10;

export default function AdminOrdersPage() {
  const { user, session, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  
  // Cancellation modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelOrderId, setCancelOrderId] = useState<number | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');

  // Order detail modal state
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Load refunds to match with orders
  const loadRefunds = useCallback(async () => {
    if (!session?.access_token) return;
    
    try {
      const response = await fetch('/api/admin/refunds?status=all', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setRefunds(data.data || data.refunds || []);
      }
    } catch (error) {
      console.error('[Admin Orders] Error loading refunds:', error);
    }
  }, [session?.access_token]);

  // Define loadOrders with useCallback BEFORE useEffect
  const loadOrders = useCallback(async () => {
    if (!session?.access_token) return;
    
    try {
      setLoading(true);
      console.log('[Admin Orders] Fetching orders from /api/admin/orders');
      
      const response = await fetch('/api/admin/orders', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const error = await response.json();
        console.error('[Admin Orders] API error:', error);
        
        if (response.status === 403) {
          toast.error('You do not have admin access');
          router.push('/');
          return;
        }
        
        toast.error(error.error || 'Failed to load orders');
        return;
      }

      const data = await response.json();
      console.log('[Admin Orders] Orders loaded:', data);
      
      setOrders(data.data || data.orders || []);
    } catch (error) {
      console.error('[Admin Orders] Error loading orders:', error);
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, router]);

  // Check authentication and load orders
  useEffect(() => {
    if (authLoading) return;
    
    if (!user || !session?.access_token) {
      router.push('/');
      return;
    }

    loadOrders();
    loadRefunds();
  }, [user, session?.access_token, authLoading, router, loadOrders, loadRefunds]);

  // Reset to page 1 when search or filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  // Get refund for a specific order
  function getRefundForOrder(orderId: number): Refund | null {
    return refunds.find(r => r.order_id === orderId) || null;
  }

  // Open order detail modal
  function handleViewOrder(order: Order) {
    setSelectedOrder(order);
    setShowOrderModal(true);
  }

  // Handle status change - intercept cancellation
  function handleStatusChange(orderId: number, newStatus: string) {
    // If changing to cancelled, show modal for reason
    if (newStatus === 'cancelled') {
      setCancelOrderId(orderId);
      setShowCancelModal(true);
      return;
    }
    
    // For other status changes, proceed normally
    updateOrderStatus(orderId, newStatus);
  }

  // Handle cancellation with reason
  async function handleCancelOrder() {
    if (!cancellationReason.trim()) {
      toast.error('Please provide a cancellation reason');
      return;
    }

    if (!cancelOrderId) return;

    await updateOrderStatus(cancelOrderId, 'cancelled', cancellationReason);
    
    // Reset modal state
    setShowCancelModal(false);
    setCancelOrderId(null);
    setCancellationReason('');
  }

  async function updateOrderStatus(orderId: number, newStatus: string, reason?: string) {
    if (!session?.access_token) {
      toast.error('Not authenticated');
      return;
    }

    setUpdatingOrderId(orderId);

    try {
      console.log(`[Admin Orders] Updating order ${orderId} to status: ${newStatus}`);
      
      const body: { orderId: number; status: string; cancellationReason?: string } = {
        orderId,
        status: newStatus
      };

      // Add cancellation reason if provided
      if (reason) {
        body.cancellationReason = reason;
      }

      const response = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Admin Orders] Update failed:', data);
        toast.error(data.error || 'Failed to update order');
        return;
      }

      console.log('[Admin Orders] Order updated successfully');
      toast.success(`Order status updated to ${newStatus}`);
      
      // Reload orders to get updated data
      await loadOrders();
      await loadRefunds();
    } catch (error) {
      console.error('[Admin Orders] Error updating order:', error);
      toast.error('Failed to update order');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  // Handler for modal status change
  async function handleModalStatusChange(orderId: number, newStatus: string, reason?: string) {
    await updateOrderStatus(orderId, newStatus, reason);
  }

  // Filter and search orders
  const filteredOrders = orders.filter(order => {
    const matchesSearch = 
      order.id.toString().includes(searchTerm) ||
      order.profile?.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.profile?.first_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.profile?.last_name?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  // Pagination calculations
  const totalOrders = filteredOrders.length;
  const totalPages = Math.ceil(totalOrders / ORDERS_PER_PAGE);
  const startIndex = (currentPage - 1) * ORDERS_PER_PAGE;
  const endIndex = startIndex + ORDERS_PER_PAGE;
  const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;
    
    if (totalPages <= maxVisiblePages) {
      // Show all pages if total is small
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);
      
      if (currentPage > 3) {
        pages.push('...');
      }
      
      // Show pages around current page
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
      
      // Always show last page
      if (!pages.includes(totalPages)) {
        pages.push(totalPages);
      }
    }
    
    return pages;
  };

  function getStatusColor(status: string): string {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'confirmed':
        return 'bg-blue-100 text-blue-800';
      case 'processing':
        return 'bg-indigo-100 text-indigo-800';
      case 'shipped':
        return 'bg-purple-100 text-purple-800';
      case 'delivered':
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'cancelled':
      case 'cancelled_pending_refund':
        return 'bg-red-100 text-red-800';
      case 'refunded':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  }

  function getPaymentStatusColor(status: string): string {
    switch (status) {
      case 'paid':
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'refunded':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  }

  if (authLoading || loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-xl text-gray-600">Loading orders...</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Toaster position="top-right" />
      
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Orders Management</h1>
        <p className="text-gray-600">View and manage all customer orders</p>
      </div>

      {/* Search and Filter Section */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Search Orders
            </label>
            <input
              type="text"
              placeholder="Search by order ID, customer name, or e-mail"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700"
            />
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Filter by Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700"
            >
              <option value="all">All Orders</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {/* Pagination Info Header */}
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <p className="text-sm text-gray-600">
            Showing {totalOrders === 0 ? 0 : startIndex + 1}-{Math.min(endIndex, totalOrders)} of {totalOrders} orders
          </p>
        </div>

        {paginatedOrders.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">No orders found</p>
            {(searchTerm || statusFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                }}
                className="mt-4 text-blue-600 hover:text-blue-800 font-medium"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">ORDER ID</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">CUSTOMER</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">DATE</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">TOTAL</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">REFUND</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">STATUS</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">PAYMENT</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {paginatedOrders.map((order) => {
                    const refund = getRefundForOrder(order.id);
                    return (
                      <tr 
                        key={order.id} 
                        className="hover:bg-gray-50 cursor-pointer"
                        onClick={() => handleViewOrder(order)}
                      >
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">#{order.id}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          <div>
                            <p className="font-medium">
                              {order.profile?.first_name} {order.profile?.last_name}
                            </p>
                            <p className="text-xs text-gray-500">{order.profile?.email}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          {format(new Date(order.created_at), 'MMM dd, yyyy')}
                        </td>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">
                          €{order.total_amount.toFixed(2)}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          {refund ? (
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              refund.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                              refund.status === 'approved' ? 'bg-green-100 text-green-800' :
                              refund.status === 'rejected' ? 'bg-red-100 text-red-800' :
                              refund.status === 'refunded' ? 'bg-gray-100 text-gray-800' :
                              'bg-purple-100 text-purple-800'
                            }`}>
                              {refund.status.replace(/_/g, ' ')}
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(order.status)}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getPaymentStatusColor(order.payment_status)}`}>
                            {order.payment_status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={order.status}
                            onChange={(e) => handleStatusChange(order.id, e.target.value)}
                            disabled={updatingOrderId === order.id || order.status === 'refunded'}
                            className="px-3 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed text-gray-700"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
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

      {/* Cancellation Reason Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Cancel Order #{cancelOrderId}</h2>
            <p className="text-gray-600 mb-4">
              Please provide a reason for cancelling this order. This will be sent to the customer.
            </p>
            
            <textarea
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              placeholder="e.g., Out of stock, will restock in 2 weeks"
              rows={4}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none text-gray-700"
            />
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowCancelModal(false);
                  setCancelOrderId(null);
                  setCancellationReason('');
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleCancelOrder}
                disabled={!cancellationReason.trim()}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      <OrderDetailModal
        isOpen={showOrderModal}
        onClose={() => {
          setShowOrderModal(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
        refund={selectedOrder ? getRefundForOrder(selectedOrder.id) : null}
        onStatusChange={handleModalStatusChange}
        onRefresh={() => {
          loadOrders();
          loadRefunds();
        }}
      />
    </AdminLayout>
  );
}
