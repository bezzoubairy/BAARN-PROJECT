'use client';

import { Suspense, useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import toast, { Toaster } from 'react-hot-toast';
import { format } from 'date-fns';
import RefundRequestModal from '@/components/RefundRequestModal';
import CancelOrderModal from '@/components/CancelOrderModal';

// ============ INTERFACES ============
interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products: {
    id: number;
    name: string;
    image_url: string;
  };
}

interface Order {
  id: number;
  created_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  total_amount: number;
  status: string;
  payment_status: string;
  shipping_address: string;
  store_credit_used: number;
  stripe_payment_intent_id: string | null;
  order_items: OrderItem[];
}

interface Refund {
  id: number;
  order_id: number;
  amount: number;
  status: string;
  refund_type: string;
  requested_at: string;
  reason: string;
}

interface RefundRequest {
  id: number;
  order_id: number;
  total_amount: number;
  stripe_amount: number;
  store_credit_amount: number;
  status: string;
  cancellation_reason: string | null;
  created_at: string;
  deadline: string | null;
}

interface StoreCredit {
  balance: number;
}

interface ProfileData {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  birth_date: string;
}

type TabType = 'overview' | 'orders' | 'refunds' | 'settings';
type OrderStatusFilter = 'all' | 'pending' | 'confirmed' | 'delivered' | 'cancelled' | 'refunded';
type DateFilter = 'all' | '7days' | '30days' | '3months';
type RefundStatusFilter = 'all' | 'pending' | 'approved' | 'processed' | 'rejected' | 'pending_choice';

const ITEMS_PER_PAGE = 5;

function ProfilePageContent() {
  const { user, session, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // Tab state - default to 'overview'
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  
  // Data state
  const [orders, setOrders] = useState<Order[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [storeCredit, setStoreCredit] = useState<StoreCredit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Profile state
  const [profile, setProfile] = useState<ProfileData>({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    birth_date: '',
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  
  // Password state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  
  // Modal state
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [selectedCancelOrder, setSelectedCancelOrder] = useState<Order | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  
  // Orders pagination & filter state
  const [ordersPage, setOrdersPage] = useState(1);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('all');
  const [orderDateFilter, setOrderDateFilter] = useState<DateFilter>('all');
  
  // Refunds pagination & filter state
  const [refundsPage, setRefundsPage] = useState(1);
  const [refundSearch, setRefundSearch] = useState('');
  const [refundStatusFilter, setRefundStatusFilter] = useState<RefundStatusFilter>('all');
  
  // Prevent duplicate calls
  const hasLoadedRef = useRef(false);
  

  // Handle URL params for tab switching
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['overview', 'orders', 'refunds', 'settings'].includes(tab)) {
      setActiveTab(tab as TabType);
    }
    
    // Show success toast if redirected from refund choice
    const refundSuccess = searchParams.get('refund_success');
    if (refundSuccess === 'true') {
      toast.success('Refund method selected successfully!');
      router.replace('/profile?tab=refunds');
    }
  }, [searchParams, router]);

  // Handle password change URL params
  useEffect(() => {
    const passwordSuccess = searchParams.get('password_success');
    const passwordError = searchParams.get('password_error');
    
    if (passwordSuccess === 'true') {
      toast.success('Password changed successfully!');
      router.replace('/profile?tab=settings');
    }
    
    if (passwordError) {
      const errorMessages: Record<string, string> = {
        'invalid_token': 'Invalid confirmation link',
        'invalid_or_expired': 'This link is invalid or has already been used',
        'expired': 'This link has expired. Please request a new password change.',
        'update_failed': 'Failed to update password. Please try again.',
        'server_error': 'An error occurred. Please try again.'
      };
      toast.error(errorMessages[passwordError] || 'Password change failed');
      router.replace('/profile?tab=settings');
    }
  }, [searchParams, router]);

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/');
    }
  }, [user, authLoading, router]);

  // Fetch all data
  const fetchProfileData = useCallback(async () => {
    if (!session?.access_token || !user) return;

    try {
      setLoading(true);
      setError(null);

      const [ordersRes, refundsRes, refundRequestsRes, creditRes, profileRes] = await Promise.all([
        fetch('/api/orders', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        }),
        fetch('/api/refunds', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        }),
        fetch('/api/refund-requests', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        }),
        fetch('/api/store-credit/balance', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        }),
        fetch('/api/profile', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        })
      ]);

      if (ordersRes.ok) {
        const data = await ordersRes.json();
        setOrders(data.data || data.orders || []);
      }

      if (refundsRes.ok) {
        const data = await refundsRes.json();
        setRefunds(data.data || data.refunds || []);
      }

      if (refundRequestsRes.ok) {
        const data = await refundRequestsRes.json();
        setRefundRequests(data.refund_requests || []);
      }

      if (creditRes.ok) {
        const data = await creditRes.json();
        const creditInfo = data.storeCredit || data.data || data;
        setStoreCredit({ balance: creditInfo?.balance || 0 });
      }

      if (profileRes.ok) {
        const data = await profileRes.json();
        setProfile({
          first_name: data.first_name || user.user_metadata?.first_name || '',
          last_name: data.last_name || user.user_metadata?.last_name || '',
          email: data.email || user.email || '',
          phone_number: data.phone_number || '',
          birth_date: data.birth_date || '',
        });
      } else {
        setProfile({
          first_name: user.user_metadata?.first_name || '',
          last_name: user.user_metadata?.last_name || '',
          email: user.email || '',
          phone_number: '',
          birth_date: '',
        });
      }

    } catch (err) {
      console.error('[Profile] Error:', err);
      setError('Failed to load profile data');
      toast.error('Failed to load profile data');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, user]);

  useEffect(() => {
    if (authLoading || !user || !session?.access_token) return;
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;
    fetchProfileData();
  }, [authLoading, user, session?.access_token, fetchProfileData]);

  // ============ HELPER FUNCTIONS ============
  
  // Check if order can be cancelled (48 hours from confirmation)
  const canCancelOrder = (order: Order): boolean => {
    // Can only cancel pending or confirmed orders
    if (order.status !== 'pending' && order.status !== 'confirmed') return false;
    
    // Use confirmed_at if available, otherwise fall back to created_at
    const referenceDate = order.confirmed_at ? new Date(order.confirmed_at) : new Date(order.created_at);
    const now = new Date();
    const hoursSinceReference = (now.getTime() - referenceDate.getTime()) / (1000 * 60 * 60);
    
    return hoursSinceReference <= 48;
  };

  // Check if order is eligible for refund (5 days from delivery for delivered orders)
  const canRequestRefund = (order: Order): boolean => {
    // Confirmed orders can always request refund
    if (order.status === 'confirmed') return true;
    
    // Delivered orders: check 5-day window
    if (order.status === 'delivered') {
      if (!order.delivered_at) {
        // If no delivered_at timestamp, fall back to allowing refund 
        return true;
      }
      const deliveryDate = new Date(order.delivered_at);
      const now = new Date();
      const daysSinceDelivery = (now.getTime() - deliveryDate.getTime()) / (1000 * 60 * 60 * 24);
      return daysSinceDelivery <= 5;
    }
    
    return false;
  };

  // Check if order has refund
  const getOrderRefundStatus = (orderId: number) => {
    const refund = refunds.find(r => r.order_id === orderId);
    const refundRequest = refundRequests.find(r => r.order_id === orderId);
    
    if (refund) return { hasRefund: true, status: refund.status, type: 'refund', id: refund.id, orderId };
    if (refundRequest) return { hasRefund: true, status: refundRequest.status, type: 'request', id: refundRequest.id, orderId: refundRequest.order_id };
    return { hasRefund: false, status: null, type: null, id: null, orderId };
  };

  // Get payment method label
  const getPaymentMethod = (order: Order) => {
    const hasStripe = order.stripe_payment_intent_id;
    const hasCredit = order.store_credit_used > 0;
    
    if (hasStripe && hasCredit) return { label: 'Card + Store Credit', icon: '💳🎁' };
    if (hasCredit) return { label: 'Store Credit', icon: '🎁' };
    return { label: 'Card', icon: '💳' };
  };

  // Combine refunds and refund requests for display
  const allRefunds = useMemo(() => {
    const combined: Array<{
      id: number;
      order_id: number;
      amount: number;
      status: string;
      created_at: string;
      type: 'refund' | 'request';
      reason?: string;
    }> = [];
    
    refunds.forEach(r => {
      combined.push({
        id: r.id,
        order_id: r.order_id,
        amount: r.amount,
        status: r.status,
        created_at: r.requested_at,
        type: 'refund',
        reason: r.reason,
      });
    });
    
    refundRequests.forEach(r => {
      combined.push({
        id: r.id,
        order_id: r.order_id,
        amount: r.total_amount,
        status: r.status,
        created_at: r.created_at,
        type: 'request',
        reason: r.cancellation_reason || 'Admin cancelled',
      });
    });
    
    return combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [refunds, refundRequests]);

  // Filter orders - using useMemo to prevent re-render loops
  const filteredOrdersData = useMemo(() => {
    let filtered = [...orders];
    
    // Search by Order ID
    if (orderSearch.trim()) {
      const searchId = parseInt(orderSearch.trim().replace('#', ''));
      if (isNaN(searchId)) {
        return { orders: [], error: 'Please enter a valid order number' };
      }
      filtered = filtered.filter(o => o.id === searchId);
      if (filtered.length === 0) {
        return { orders: [], error: `Order #${searchId} not found` };
      }
    }
    
    // Status filter
    if (orderStatusFilter !== 'all') {
      filtered = filtered.filter(o => o.status === orderStatusFilter);
    }
    
    // Date filter
    if (orderDateFilter !== 'all') {
      const now = new Date();
      let cutoffDate: Date;
      
      switch (orderDateFilter) {
        case '7days':
          cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case '30days':
          cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case '3months':
          cutoffDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          cutoffDate = new Date(0);
      }
      
      filtered = filtered.filter(o => new Date(o.created_at) >= cutoffDate);
    }
    
    return { orders: filtered, error: null };
  }, [orders, orderSearch, orderStatusFilter, orderDateFilter]);

  // Filter refunds - using useMemo
  const filteredRefundsData = useMemo(() => {
    let filtered = [...allRefunds];
    
    // Search by Refund ID or Order ID
    if (refundSearch.trim()) {
      const searchId = parseInt(refundSearch.trim().replace('#', ''));
      if (isNaN(searchId)) {
        return { refunds: [], error: 'Please enter a valid number' };
      }
      filtered = filtered.filter(r => r.id === searchId || r.order_id === searchId);
      if (filtered.length === 0) {
        return { refunds: [], error: `No refund found for #${searchId}` };
      }
    }
    
    // Status filter
    if (refundStatusFilter !== 'all') {
      filtered = filtered.filter(r => r.status === refundStatusFilter);
    }
    
    return { refunds: filtered, error: null };
  }, [allRefunds, refundSearch, refundStatusFilter]);

  // Pagination calculations
  const totalOrderPages = Math.ceil(filteredOrdersData.orders.length / ITEMS_PER_PAGE) || 1;
  const totalRefundPages = Math.ceil(filteredRefundsData.refunds.length / ITEMS_PER_PAGE) || 1;

  const paginatedOrders = useMemo(() => {
    const startIndex = (ordersPage - 1) * ITEMS_PER_PAGE;
    return filteredOrdersData.orders.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredOrdersData.orders, ordersPage]);

  const paginatedRefunds = useMemo(() => {
    const startIndex = (refundsPage - 1) * ITEMS_PER_PAGE;
    return filteredRefundsData.refunds.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredRefundsData.refunds, refundsPage]);

  // Reset pagination when filters change
  useEffect(() => {
    setOrdersPage(1);
  }, [orderSearch, orderStatusFilter, orderDateFilter]);

  useEffect(() => {
    setRefundsPage(1);
  }, [refundSearch, refundStatusFilter]);

  // Save profile
  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          first_name: profile.first_name,
          last_name: profile.last_name,
          phone_number: profile.phone_number,
          birth_date: profile.birth_date,
        })
      });

      if (response.ok) {
        toast.success('Profile updated successfully!');
        setEditingProfile(false);
      } else {
        throw new Error('Failed to update profile');
      }
    } catch (err) {
      toast.error('Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  // Change password - sends confirmation email
  const handleChangePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setSavingPassword(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ newPassword })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error);

      toast.success('Confirmation email sent! Check your inbox to complete the password change.');
      setShowPasswordForm(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to send confirmation email');
    } finally {
      setSavingPassword(false);
    }
  };

  // Refresh data
  const handleRefresh = () => {
    hasLoadedRef.current = false;
    fetchProfileData();
    toast.success('Data refreshed!');
  };

  // ============ COMPONENTS ============
  
  // Status badge component
  const StatusBadge = ({ status }: { status: string }) => {
    const config: Record<string, { bg: string; text: string }> = {
      pending: { bg: 'bg-gray-100', text: 'text-gray-800' },
      confirmed: { bg: 'bg-gray-100', text: 'text-gray-800' },
      processing: { bg: 'bg-gray-100', text: 'text-gray-800' },
      shipped: { bg: 'bg-gray-100', text: 'text-gray-900' },
      delivered: { bg: 'bg-gray-100', text: 'text-gray-800' },
      cancelled: { bg: 'bg-gray-100', text: 'text-gray-800' },
      refunded: { bg: 'bg-gray-100', text: 'text-gray-800' },
      approved: { bg: 'bg-gray-100', text: 'text-gray-800' },
      processed: { bg: 'bg-gray-100', text: 'text-gray-800' },
      rejected: { bg: 'bg-gray-100', text: 'text-gray-800' },
      pending_choice: { bg: 'bg-gray-100', text: 'text-gray-900' },
    };
    const { bg, text } = config[status] || { bg: 'bg-gray-100', text: 'text-gray-800' };
    const label = status === 'pending_choice' ? 'Action Required' : status.charAt(0).toUpperCase() + status.slice(1);
    
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${bg} ${text}`}>
        {label}
      </span>
    );
  };

  // Pagination component
  const Pagination = ({ 
    currentPage, 
    totalPages, 
    onPageChange 
  }: { 
    currentPage: number; 
    totalPages: number; 
    onPageChange: (page: number) => void;
  }) => (
    <div className="flex items-center justify-center gap-4 mt-6">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        ← Previous
      </button>
      <span className="text-sm text-gray-600">
        Page {currentPage} of {totalPages}
      </span>
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Next →
      </button>
    </div>
  );

  // ============ LOADING & ERROR STATES ============
  
  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your profile...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white rounded-lg shadow p-8 max-w-md text-center">
          <p className="text-gray-700 mb-4">{error}</p>
          <button
            onClick={handleRefresh}
            className="px-4 py-2 bg-black text-white rounded hover:bg-gray-900"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // Get last order and last refund for overview
  const lastOrder = orders.length > 0 ? orders[0] : null;
  const lastRefund = allRefunds.length > 0 ? allRefunds[0] : null;

  // ============ MAIN RENDER ============
  
  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster position="top-right" />
      
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-gradient-to-br from-black to-gray-900 rounded-full flex items-center justify-center text-white text-2xl font-bold">
              {profile.first_name?.charAt(0) || 'U'}
            </div>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-gray-900">
                {profile.first_name} {profile.last_name}
              </h1>
              <p className="text-gray-600">{profile.email}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content with Sidebar */}
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex gap-8">
          
          {/* Sidebar */}
          <div className="w-64 flex-shrink-0">
            <div className="bg-white rounded-lg shadow p-4">
              <nav className="space-y-2">
                <button
                  onClick={() => setActiveTab('overview')}
                  className={`w-full text-left px-4 py-3 rounded-lg font-medium transition ${
                    activeTab === 'overview'
                      ? 'bg-gray-50 text-gray-800 border-l-4 border-black'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  🏠 Overview
                </button>
                <button
                  onClick={() => setActiveTab('orders')}
                  className={`w-full text-left px-4 py-3 rounded-lg font-medium transition ${
                    activeTab === 'orders'
                      ? 'bg-gray-50 text-gray-800 border-l-4 border-black'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  📦 Orders
                  <span className="float-right text-sm text-gray-500">{orders.length}</span>
                </button>
                <button
                  onClick={() => setActiveTab('refunds')}
                  className={`w-full text-left px-4 py-3 rounded-lg font-medium transition ${
                    activeTab === 'refunds'
                      ? 'bg-gray-50 text-gray-800 border-l-4 border-black'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  💰 Refunds
                  <span className="float-right text-sm text-gray-500">{allRefunds.length}</span>
                </button>
                <button
                  onClick={() => setActiveTab('settings')}
                  className={`w-full text-left px-4 py-3 rounded-lg font-medium transition ${
                    activeTab === 'settings'
                      ? 'bg-gray-50 text-gray-800 border-l-4 border-black'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  ⚙️ Settings
                </button>
              </nav>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1">
            
            {/* ============ OVERVIEW TAB ============ */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-bold text-gray-900">Welcome Back!</h2>
                  <button
                    onClick={handleRefresh}
                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 flex items-center gap-1"
                  >
                    🔄 Refresh All
                  </button>
                </div>

                {/* Store Credit Card */}
                <div className="bg-black rounded-xl p-6 text-white shadow-lg">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-sm opacity-90 mb-1">Store Credit Balance</p>
                      <p className="text-4xl font-bold">€{storeCredit?.balance?.toFixed(2) || '0.00'}</p>
                    </div>
                    <div className="text-5xl">💳</div>
                  </div>
                  <p className="text-sm opacity-75 mt-4">Use your credit on your next purchase</p>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-white rounded-lg shadow p-4 text-center">
                    <p className="text-3xl font-bold text-black">{orders.length}</p>
                    <p className="text-sm text-gray-600">Total Orders</p>
                  </div>
                  <div className="bg-white rounded-lg shadow p-4 text-center">
                    <p className="text-3xl font-bold text-gray-700">
                      {orders.filter(o => o.status === 'delivered').length}
                    </p>
                    <p className="text-sm text-gray-600">Delivered</p>
                  </div>
                  <div className="bg-white rounded-lg shadow p-4 text-center">
                    <p className="text-3xl font-bold text-gray-800">
                      {allRefunds.filter(r => r.status === 'pending' || r.status === 'pending_choice').length}
                    </p>
                    <p className="text-sm text-gray-600">Pending Refunds</p>
                  </div>
                </div>

                {/* Last Order */}
                <div className="bg-white rounded-lg shadow p-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">Last Order</h3>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-sm text-black hover:text-gray-800"
                    >
                      View All Orders →
                    </button>
                  </div>
                  
                  {lastOrder ? (
                    <div className="border border-gray-200 rounded-lg p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-900">Order #{lastOrder.id}</span>
                            <StatusBadge status={lastOrder.status} />
                          </div>
                          <p className="text-sm text-gray-500 mt-1">
                            {format(new Date(lastOrder.created_at), 'MMM dd, yyyy \'at\' HH:mm')}
                          </p>
                        </div>
                        <p className="text-xl font-bold text-gray-900">€{lastOrder.total_amount.toFixed(2)}</p>
                      </div>
                      
                      {lastOrder.order_items && lastOrder.order_items.length > 0 && (
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                          {lastOrder.order_items.slice(0, 3).map((item) => (
                            item.products?.image_url && (
                              <Image
                                key={item.id}
                                src={item.products.image_url}
                                alt={item.products?.name || 'Product'}
                                width={40}
                                height={40}
                                className="rounded object-cover"
                                unoptimized
                              />
                            )
                          ))}
                          {lastOrder.order_items.length > 3 && (
                            <span className="text-sm text-gray-500">+{lastOrder.order_items.length - 3} more</span>
                          )}
                        </div>
                      )}
                      
                      <Link
                        href={`/orders/${lastOrder.id}`}
                        className="mt-4 inline-block px-4 py-2 bg-black text-white text-sm rounded-lg hover:bg-gray-900"
                      >
                        View Details
                      </Link>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <p>No orders yet</p>
                      <Link href="/shop" className="text-black hover:underline mt-2 inline-block">
                        Start Shopping →
                      </Link>
                    </div>
                  )}
                </div>

                {/* Last Refund */}
                <div className="bg-white rounded-lg shadow p-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">Last Refund</h3>
                    <button
                      onClick={() => setActiveTab('refunds')}
                      className="text-sm text-black hover:text-gray-800"
                    >
                      View All Refunds →
                    </button>
                  </div>
                  
                  {lastRefund ? (
                    <div className={`border rounded-lg p-4 ${
                      lastRefund.status === 'pending_choice' ? 'border-gray-300 bg-gray-50' : 'border-gray-200'
                    }`}>
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-900">
                              {lastRefund.type === 'refund' ? `Refund #${lastRefund.id}` : `Order #${lastRefund.order_id}`}
                            </span>
                            <StatusBadge status={lastRefund.status} />
                          </div>
                          <p className="text-sm text-gray-500 mt-1">
                            {format(new Date(lastRefund.created_at), 'MMM dd, yyyy')}
                          </p>
                          {lastRefund.reason && (
                            <p className="text-sm text-gray-600 mt-2">{lastRefund.reason}</p>
                          )}
                        </div>
                        <p className="text-xl font-bold text-gray-900">€{lastRefund.amount.toFixed(2)}</p>
                      </div>
                      
                      {lastRefund.status === 'pending_choice' && (
                        <Link
                          href={`/orders/${lastRefund.order_id}/refund-choice`}
                          className="mt-4 inline-block px-4 py-2 bg-black text-white text-sm rounded-lg hover:bg-gray-900"
                        >
                          Choose Refund Method
                        </Link>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <p>No refunds</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============ ORDERS TAB ============ */}
            {activeTab === 'orders' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-bold text-gray-900">My Orders</h2>
                  <button
                    onClick={handleRefresh}
                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                  >
                    🔄 Refresh
                  </button>
                </div>

                {/* Filters */}
                <div className="bg-white rounded-lg shadow p-4">
                  <div className="flex flex-wrap gap-4">
                    {/* Search */}
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Search by Order ID</label>
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Enter order number (e.g., 82)"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                      />
                      {filteredOrdersData.error && (
                        <p className="text-sm text-gray-700 mt-1">{filteredOrdersData.error}</p>
                      )}
                    </div>
                    
                    {/* Status Filter */}
                    <div className="w-48">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatusFilter)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                      >
                        <option value="all">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </div>
                    
                    {/* Date Filter */}
                    <div className="w-48">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Date Range</label>
                      <select
                        value={orderDateFilter}
                        onChange={(e) => setOrderDateFilter(e.target.value as DateFilter)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                      >
                        <option value="all">All Time</option>
                        <option value="7days">Last 7 Days</option>
                        <option value="30days">Last 30 Days</option>
                        <option value="3months">Last 3 Months</option>
                      </select>
                    </div>
                  </div>
                  
                  {/* Clear Filters */}
                  {(orderSearch || orderStatusFilter !== 'all' || orderDateFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setOrderSearch('');
                        setOrderStatusFilter('all');
                        setOrderDateFilter('all');
                      }}
                      className="mt-3 text-sm text-black hover:text-gray-800"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>

                {/* Orders List */}
                {orders.length === 0 ? (
                  <div className="bg-white rounded-lg shadow p-12 text-center">
                    <div className="text-6xl mb-4">🛍️</div>
                    <p className="text-gray-600 text-lg mb-4">No orders yet</p>
                    <Link href="/shop" className="inline-block px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-900">
                      Browse Products
                    </Link>
                  </div>
                ) : filteredOrdersData.orders.length === 0 ? (
                  <div className="bg-white rounded-lg shadow p-12 text-center">
                    <div className="text-6xl mb-4">🔍</div>
                    <p className="text-gray-600 text-lg">No orders match your filters</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-4">
                      {paginatedOrders.map((order) => {
                        const refundStatus = getOrderRefundStatus(order.id);
                        const paymentMethod = getPaymentMethod(order);
                        
                        return (
                          <div 
                            key={order.id} 
                            className={`bg-white rounded-lg shadow p-6 ${
                              refundStatus.status === 'pending_choice' ? 'border-2 border-gray-300' : ''
                            }`}
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="flex items-center gap-3 mb-1">
                                  <h3 className="text-lg font-bold text-gray-900">Order #{order.id}</h3>
                                  <StatusBadge status={order.status} />
                                </div>
                                <p className="text-sm text-gray-600">
                                  {format(new Date(order.created_at), 'MMM dd, yyyy')} • {paymentMethod.icon} {paymentMethod.label}
                                </p>
                                {order.order_items && order.order_items.length > 0 && (
                                  <p className="text-sm text-gray-500 mt-1">
                                    {order.order_items.length} item{order.order_items.length > 1 ? 's' : ''}
                                  </p>
                                )}
                              </div>
                              <p className="text-xl font-bold text-gray-900">€{order.total_amount.toFixed(2)}</p>
                            </div>
                            
                            {/* Refund Status Alert */}
                            {refundStatus.hasRefund && refundStatus.status === 'pending_choice' && (
                              <div className="mt-4 pt-4 border-t border-gray-100">
                                <p className="text-sm text-gray-900 mb-3">
                                  <strong>Action Required:</strong> Please choose how you would like to receive your refund.
                                </p>
                                <Link
                                  href={`/orders/${refundStatus.orderId}/refund-choice`}
                                  className="inline-block px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-900 text-sm font-medium"
                                >
                                  Choose Refund Method
                                </Link>
                              </div>
                            )}
                            
                            {/* Action Buttons */}
                            <div className="mt-4 pt-4 border-t border-gray-100 flex gap-3 flex-wrap">
                              <Link
                                href={`/orders/${order.id}`}
                                className="text-sm text-black hover:text-gray-800 font-medium"
                              >
                                View Details →
                              </Link>
                              
                              {!refundStatus.hasRefund && canRequestRefund(order) && (
                                <button
                                  onClick={() => { setSelectedOrder(order); setShowRefundModal(true); }}
                                  className="text-sm text-black hover:text-gray-900 font-medium"
                                >
                                  Request Refund
                                </button>
                              )}
                              
                              {!refundStatus.hasRefund && canCancelOrder(order) && (
                                <button
                                  onClick={() => { setSelectedCancelOrder(order); setShowCancelModal(true); }}
                                  className="text-sm text-gray-700 hover:text-gray-800 font-medium"
                                >
                                  Cancel Order
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Pagination */}
                    {totalOrderPages > 1 && (
                      <Pagination
                        currentPage={ordersPage}
                        totalPages={totalOrderPages}
                        onPageChange={setOrdersPage}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            {/* ============ REFUNDS TAB ============ */}
            {activeTab === 'refunds' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-bold text-gray-900">My Refunds</h2>
                  <button
                    onClick={handleRefresh}
                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                  >
                    🔄 Refresh
                  </button>
                </div>

                {/* Filters */}
                <div className="bg-white rounded-lg shadow p-4">
                  <div className="flex flex-wrap gap-4">
                    {/* Search */}
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Search by Refund ID or Order ID</label>
                      <input
                        type="text"
                        value={refundSearch}
                        onChange={(e) => setRefundSearch(e.target.value)}
                        placeholder="Enter ID number"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                      />
                      {filteredRefundsData.error && (
                        <p className="text-sm text-gray-700 mt-1">{filteredRefundsData.error}</p>
                      )}
                    </div>
                    
                    {/* Status Filter */}
                    <div className="w-48">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                      <select
                        value={refundStatusFilter}
                        onChange={(e) => setRefundStatusFilter(e.target.value as RefundStatusFilter)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                      >
                        <option value="all">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="pending_choice">Action Required</option>
                        <option value="approved">Approved</option>
                        <option value="processed">Processed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                  </div>
                  
                  {/* Clear Filters */}
                  {(refundSearch || refundStatusFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setRefundSearch('');
                        setRefundStatusFilter('all');
                      }}
                      className="mt-3 text-sm text-black hover:text-gray-800"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>

                {/* Refunds List */}
                {allRefunds.length === 0 ? (
                  <div className="bg-white rounded-lg shadow p-12 text-center">
                    <div className="text-6xl mb-4">💰</div>
                    <p className="text-gray-600">No refund requests yet</p>
                  </div>
                ) : filteredRefundsData.refunds.length === 0 ? (
                  <div className="bg-white rounded-lg shadow p-12 text-center">
                    <div className="text-6xl mb-4">🔍</div>
                    <p className="text-gray-600 text-lg">No refunds match your filters</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-4">
                      {paginatedRefunds.map((refund) => (
                        <div 
                          key={`${refund.type}-${refund.id}`} 
                          className={`bg-white rounded-lg shadow p-6 ${
                            refund.status === 'pending_choice' ? 'border-2 border-gray-300' : ''
                          }`}
                        >
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="flex items-center gap-3 mb-1">
                                <h3 className="text-lg font-bold text-gray-900">
                                  {refund.type === 'refund' ? `Refund #${refund.id}` : `Order #${refund.order_id}`}
                                </h3>
                                <StatusBadge status={refund.status} />
                              </div>
                              <p className="text-sm text-gray-600">
                                {refund.type === 'refund' && `Order #${refund.order_id} • `}
                                {format(new Date(refund.created_at), 'MMM dd, yyyy')}
                              </p>
                              {refund.reason && (
                                <p className="text-sm text-gray-500 mt-2">{refund.reason}</p>
                              )}
                            </div>
                            <p className="text-xl font-bold text-gray-900">€{refund.amount.toFixed(2)}</p>
                          </div>
                          
                          {refund.status === 'pending_choice' && (
                            <div className="mt-4 pt-4 border-t border-gray-100">
                              <p className="text-sm text-gray-900 mb-3">
                                <strong>Action Required:</strong> Please choose how you would like to receive your refund.
                              </p>
                              <Link
                                href={`/orders/${refund.order_id}/refund-choice`}
                                className="inline-block px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-900 text-sm font-medium"
                              >
                                Choose Refund Method
                              </Link>
                            </div>
                          )}
                          
                          {refund.type === 'refund' && refund.status !== 'pending_choice' && (
                            <div className="mt-4 pt-4 border-t border-gray-100">
                              <Link
                                href={`/refunds/${refund.id}`}
                                className="text-sm text-black hover:text-gray-800"
                              >
                                View Details →
                              </Link>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Pagination */}
                    {totalRefundPages > 1 && (
                      <Pagination
                        currentPage={refundsPage}
                        totalPages={totalRefundPages}
                        onPageChange={setRefundsPage}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            {/* ============ SETTINGS TAB ============ */}
            {activeTab === 'settings' && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-gray-900">Account Settings</h2>

                {/* Profile Information */}
                <div className="bg-white rounded-lg shadow p-6">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-semibold text-gray-900">Profile Information</h3>
                    {!editingProfile ? (
                      <button
                        onClick={() => setEditingProfile(true)}
                        className="px-4 py-2 text-black hover:bg-gray-50 rounded-lg text-sm font-medium"
                      >
                        Edit
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveProfile}
                          disabled={savingProfile}
                          className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-900 text-sm font-medium disabled:opacity-50"
                        >
                          {savingProfile ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          onClick={() => setEditingProfile(false)}
                          className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
                      {editingProfile ? (
                        <input
                          type="text"
                          value={profile.first_name}
                          onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                        />
                      ) : (
                        <p className="text-gray-900">{profile.first_name || '-'}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
                      {editingProfile ? (
                        <input
                          type="text"
                          value={profile.last_name}
                          onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                        />
                      ) : (
                        <p className="text-gray-900">{profile.last_name || '-'}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                      <p className="text-gray-900">{profile.email}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                      {editingProfile ? (
                        <input
                          type="tel"
                          value={profile.phone_number}
                          onChange={(e) => setProfile({ ...profile, phone_number: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                          placeholder="+1 234 567 8900"
                        />
                      ) : (
                        <p className="text-gray-900">{profile.phone_number || '-'}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Birth Date</label>
                      {editingProfile ? (
                        <input
                          type="date"
                          value={profile.birth_date}
                          onChange={(e) => setProfile({ ...profile, birth_date: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black"
                        />
                      ) : (
                        <p className="text-gray-900">{profile.birth_date || '-'}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Security */}
                <div className="bg-white rounded-lg shadow p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-6">Security</h3>
                  
                  {!showPasswordForm ? (
                    <button
                      onClick={() => setShowPasswordForm(true)}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium"
                    >
                      Change Password
                    </button>
                  ) : (
                    <div className="max-w-md space-y-4">
                      <p className="text-sm text-gray-600">
                        Enter your new password. You will receive a confirmation email to complete the change.
                      </p>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black text-gray-700"
                          placeholder="Min 6 characters"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black text-gray-700"
                          placeholder="Confirm new password"
                        />
                      </div>
                      {newPassword && confirmPassword && newPassword !== confirmPassword && (
                        <p className="text-sm text-gray-700">Passwords do not match</p>
                      )}
                      <div className="flex gap-3">
                        <button
                          onClick={handleChangePassword}
                          disabled={savingPassword || !newPassword || newPassword.length < 6 || newPassword !== confirmPassword}
                          className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-900 font-medium disabled:opacity-50"
                        >
                          {savingPassword ? 'Sending...' : 'Update Password'}
                        </button>
                        <button
                          onClick={() => { setShowPasswordForm(false); setNewPassword(''); setConfirmPassword(''); }}
                          className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                      <p className="text-xs text-gray-500">
                        After clicking "Update Password", check your email and click the confirmation link to complete the change.
                      </p>
                    </div>
                  )}
                </div>

                {/* Store Credit Display */}
                {storeCredit && (
                  <div className="bg-white rounded-lg shadow p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Store Credit</h3>
                    <div className="bg-black rounded-lg p-6 text-white">
                      <p className="text-sm opacity-90">Available Balance</p>
                      <p className="text-4xl font-bold">€{storeCredit.balance.toFixed(2)}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      <RefundRequestModal
        isOpen={showRefundModal}
        onClose={() => setShowRefundModal(false)}
        order={selectedOrder}
        onSuccess={() => { hasLoadedRef.current = false; fetchProfileData(); }}
        accessToken={session?.access_token}
      />
      
      <CancelOrderModal
        isOpen={showCancelModal}
        onClose={() => { setShowCancelModal(false); setSelectedCancelOrder(null); }}
        order={selectedCancelOrder}
        onSuccess={() => { hasLoadedRef.current = false; fetchProfileData(); }}
        accessToken={session?.access_token}
      />
    </div>
  );
}

function ProfilePageFallback() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4" />
        <p className="text-gray-600">Loading profile...</p>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfilePageFallback />}>
      <ProfilePageContent />
    </Suspense>
  );
}
