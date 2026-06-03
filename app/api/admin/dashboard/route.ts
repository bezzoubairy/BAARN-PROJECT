import { NextRequest, NextResponse } from 'next/server';
import { AdminService } from '@/lib/services/admin';
import { SupabaseService } from '@/lib/services/supabase.service';
import { logger } from '@/lib/utils/logger';

export async function GET(request: NextRequest) {
  try {
    logger.info('Dashboard API called');

    const authHeader = request.headers.get('authorization');
    
    if (!authHeader) {
      logger.warn('No authorization header provided');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    await SupabaseService.requireAdmin(authHeader);
    logger.debug('Admin authentication successful');

    const adminService = new AdminService();
    const response = await adminService.getDashboardOverview(5);

    logger.debug('Dashboard stats fetched successfully');

    logger.debug('Sending response', { 
      hasStats: !!response.stats, 
      ordersCount: response.recentOrders.length 
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error: any) {
    logger.error('Dashboard API error', {
      message: error.message,
      name: error.name,
      stack: error.stack,
    });
    
    const statusCode = error.statusCode || 500;
    const errorMessage = error.message || 'Failed to fetch dashboard data';

    return NextResponse.json(
      { error: errorMessage },
      { status: statusCode }
    );
  }
}
