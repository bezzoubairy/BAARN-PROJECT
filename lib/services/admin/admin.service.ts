import 'server-only';

import { SupabaseService } from '@/lib/services/supabase.service';
import { DashboardStatsDTO, RecentOrderDTO } from '@/lib/types';
import { DatabaseError } from '@/lib/errors/AppError';
import { logger } from '@/lib/utils/logger';

type AdminDashboardOrderRow = {
  id: number;
  total_amount: number | null;
  created_at: string;
  status: string | null;
  user_id?: string | null;
};

type AdminDashboardRefundRow = {
  id: number;
  status: string | null;
};

type AdminDashboardProfileRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
};

export interface AdminDashboardOverviewDTO {
  stats: DashboardStatsDTO;
  recentOrders: RecentOrderDTO[];
}

export class AdminService {
  private supabase = SupabaseService.getAdminClient();

  async getDashboardOverview(recentOrdersLimit: number = 5): Promise<AdminDashboardOverviewDTO> {
    const [stats, recentOrders] = await Promise.all([
      this.getDashboardStats(),
      this.getRecentOrders(recentOrdersLimit),
    ]);

    return {
      stats,
      recentOrders,
    };
  }

  async getDashboardStats(): Promise<DashboardStatsDTO> {
    try {
      logger.debug('Fetching dashboard stats...');

      const [orders, products, users, refunds] = await Promise.all([
        this.getAllOrders(),
        this.getProductCount(),
        this.getUserCount(),
        this.getAllRefunds(),
      ]);

      const now = new Date();
      const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      const totalRevenue = orders.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
      const monthlyRevenue = orders
        .filter((order) => new Date(order.created_at) >= firstDayOfMonth)
        .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

      const monthlyOrders = orders.filter(
        (order) => new Date(order.created_at) >= firstDayOfMonth
      ).length;

      const ordersByStatus = {
        pending: orders.filter((order) => order.status === 'pending').length,
        processing: orders.filter((order) => order.status === 'processing').length,
        shipped: orders.filter((order) => order.status === 'shipped').length,
        delivered: orders.filter((order) => order.status === 'delivered').length,
        cancelled: orders.filter((order) => order.status === 'cancelled').length,
        refunded: orders.filter((order) => order.status === 'refunded').length,
      };

      const refundsByStatus = {
        pending: refunds.filter((refund) => refund.status === 'pending').length,
        approved: refunds.filter((refund) => refund.status === 'approved').length,
        rejected: refunds.filter((refund) => refund.status === 'rejected').length,
        processed: refunds.filter((refund) => refund.status === 'processed').length,
      };

      const stats: DashboardStatsDTO = {
        totalRevenue,
        monthlyRevenue,
        totalOrders: orders.length,
        monthlyOrders,
        totalProducts: products,
        totalUsers: users,
        ordersByStatus,
        refundsByStatus,
      };

      logger.debug('Dashboard stats calculated', { stats });
      return stats;
    } catch (error) {
      logger.error('Failed to fetch dashboard stats', error);
      throw new DatabaseError('Failed to fetch dashboard statistics');
    }
  }

  async getRecentOrders(limit: number = 10): Promise<RecentOrderDTO[]> {
    try {
      logger.debug(`Fetching ${limit} recent orders...`);

      const { data: orders, error: ordersError } = await this.supabase
        .from('orders')
        .select('id, created_at, total_amount, status, user_id')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (ordersError) {
        logger.error('Failed to fetch recent orders', ordersError);
        throw new DatabaseError('Failed to fetch recent orders');
      }

      const typedOrders = (orders || []) as AdminDashboardOrderRow[];

      if (typedOrders.length === 0) {
        logger.debug('No recent orders found');
        return [];
      }

      const userIds = [...new Set(typedOrders.map((order) => order.user_id).filter(Boolean))] as string[];
      logger.debug(`Fetching profiles for ${userIds.length} users`);

      const { data: profiles, error: profilesError } = await this.supabase
        .from('profiles')
        .select('id, first_name, last_name, email')
        .in('id', userIds);

      if (profilesError) {
        logger.error('Failed to fetch profiles', profilesError);
        return typedOrders.map((order) => ({
          id: order.id,
          created_at: order.created_at,
          total_amount: order.total_amount || 0,
          status: order.status || 'unknown',
          customer_name: 'Unknown',
          customer_email: 'Unknown',
        }));
      }

      const typedProfiles = (profiles || []) as AdminDashboardProfileRow[];
      const profileMap = new Map(
        typedProfiles.map((profile) => [profile.id, profile])
      );

      const recentOrders: RecentOrderDTO[] = typedOrders.map((order) => {
        const profile = order.user_id ? profileMap.get(order.user_id) : undefined;

        let customerName = 'Unknown';
        let customerEmail = 'Unknown';

        if (profile) {
          const nameParts = [profile.first_name, profile.last_name].filter(Boolean);
          customerName = nameParts.length > 0 ? nameParts.join(' ') : (profile.email || 'Unknown');
          customerEmail = profile.email || 'Unknown';
        }

        return {
          id: order.id,
          created_at: order.created_at,
          total_amount: order.total_amount || 0,
          status: order.status || 'unknown',
          customer_name: customerName,
          customer_email: customerEmail,
        };
      });

      logger.debug(`Fetched ${recentOrders.length} recent orders with customer details`);
      return recentOrders;
    } catch (error) {
      logger.error('Failed to get recent orders', error);
      throw new DatabaseError('Failed to fetch recent orders');
    }
  }

  private async getAllOrders(): Promise<AdminDashboardOrderRow[]> {
    const { data, error } = await this.supabase
      .from('orders')
      .select('id, total_amount, created_at, status');

    if (error) {
      logger.error('Failed to fetch orders', error);
      throw new DatabaseError('Failed to fetch orders');
    }

    logger.debug(`Fetched ${data?.length || 0} orders`);
    return (data || []) as AdminDashboardOrderRow[];
  }

  private async getAllRefunds(): Promise<AdminDashboardRefundRow[]> {
    const { data, error } = await this.supabase
      .from('refunds')
      .select('id, status');

    if (error) {
      logger.warn('Failed to fetch refunds (table might not exist)', error);
      return [];
    }

    logger.debug(`Fetched ${data?.length || 0} refunds`);
    return (data || []) as AdminDashboardRefundRow[];
  }

  private async getProductCount(): Promise<number> {
    const { count, error } = await this.supabase
      .from('products')
      .select('id', { count: 'exact', head: true });

    if (error) {
      logger.error('Failed to fetch product count', error);
      throw new DatabaseError('Failed to fetch product count');
    }

    logger.debug(`Product count: ${count || 0}`);
    return count || 0;
  }

  private async getUserCount(): Promise<number> {
    const { count, error } = await this.supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    if (error) {
      logger.error('Failed to fetch user count', error);
      throw new DatabaseError('Failed to fetch user count');
    }

    logger.debug(`User count: ${count || 0}`);
    return count || 0;
  }
}
