export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PROCESSING = 'processing',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export enum RefundStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  RETURN_REQUESTED = 'return_requested',
  RETURN_RECEIVED = 'return_received',
  REFUNDED = 'refunded',
  PROCESSED = 'processed',
  CANCELLED = 'cancelled',
}

export enum RefundType {
  ORIGINAL_PAYMENT = 'original_payment',
  STORE_CREDIT = 'store_credit',
}

export interface Order {
  id: number;
  created_at: string;
  user_id: string;
  total_amount: number;
  status: OrderStatus | string;
  stripe_payment_id: string | null;
  payment_method: string;
  payment_status: PaymentStatus | string;
  shipping_address: string | null;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  store_credit_used?: number | null;
  shipping_cost?: number | null;
  is_cancelled?: boolean | null;
  cancelled_at?: string | null;
}

export interface RefundProfile {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number?: string | null;
}

export interface RefundOrder {
  id: number;
  total_amount: number;
  status: string;
  stripe_payment_intent_id?: string | null;
  store_credit_used?: number | null;
}

export interface Refund {
  id: number;
  created_at?: string;
  order_id: number;
  user_id: string;
  reason: string;
  refund_type: RefundType | string;
  status: RefundStatus | string;
  amount: number;
  admin_notes?: string | null;
  approved_at?: string | null;
  processed_at?: string | null;
  requested_at: string;
  stripe_refund_id?: string | null;
  
  images?: string[] | null;
  return_requested?: boolean | null;
  return_tracking_number?: string | null;
  return_received_at?: string | null;
  store_credit_amount?: number | null;
  store_credit_refunded?: number | null;
  
  profile?: RefundProfile | null;
  order?: RefundOrder | null;
}

export interface Profile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  is_admin: boolean;
  created_at: string;
  phone_number?: string | null;
  store_credit?: number | null;
}

export interface Product {
  id: number;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  category: string | null;
  created_at: string;
  image_url?: string | null;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  products?: Product;
}

export interface OrderWithDetails extends Order {
  order_items?: OrderItem[];
  profile?: RefundProfile | null;
}

export interface CreateRefundRequestDTO {
  order_id: number;
  reason: string;
  refund_type: RefundType | string;
  images?: string[];
}

export interface UpdateRefundDTO {
  status?: RefundStatus | string;
  admin_notes?: string;
  return_requested?: boolean;
  return_tracking_number?: string;
  return_received_at?: string;
}

export interface DashboardStatsDTO {
  totalRevenue: number;
  monthlyRevenue: number;
  totalOrders: number;
  monthlyOrders: number;
  totalProducts: number;
  totalUsers: number;
  ordersByStatus: {
    pending: number;
    processing: number;
    shipped: number;
    delivered: number;
    cancelled: number;
    refunded: number;
  };
  refundsByStatus: {
    pending: number;
    approved: number;
    rejected: number;
    processed: number;
  };
}

export interface RecentOrderDTO {
  id: number;
  created_at: string;
  total_amount: number;
  status: string;
  customer_name: string;
  customer_email: string;
}

export interface ApiSuccessResponse<T = any> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
  details?: any;
}

export type ApiResponse<T = any> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface AuthenticatedUser {
  id: string;
  email?: string;
}

export interface DecodedToken {
  sub: string;
  aud: string;
  iat: number;
  exp: number;
  email?: string;
  role?: string;
  is_admin?: boolean;
  [key: string]: any;
}
