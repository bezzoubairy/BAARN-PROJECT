import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth-middleware';
import { OrderService } from '@/lib/services/orders';

export async function GET(request: NextRequest) {
  try {
    const user = authenticateRequest(request);
    
    if (!user) {
      console.warn('Unauthorized request to /api/orders');
      return createAuthErrorResponse('Unauthorized', 401);
    }
    
    console.log(`[Orders API] Fetching orders for user: ${user.id}`);
    
    const transformedOrders = await OrderService.listUserOrders(user.id);
    
    console.log(`[Orders API] Fetched ${transformedOrders.length} orders`);
    
    return createSuccessResponse({
      success: true,
      data: transformedOrders,
      count: transformedOrders.length,
    });
    
  } catch (error) {
    console.error('[Orders API] Error:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}
