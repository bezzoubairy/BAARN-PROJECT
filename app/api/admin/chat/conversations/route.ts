import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function GET(request: NextRequest) {
  try {
    logger.info('[Admin Chat] Fetching all conversations');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Admin Chat] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    // Require admin authentication
    await SupabaseService.requireAdmin(authHeader);
    logger.debug('[Admin Chat] Admin authentication successful');

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const { data: conversationsWithDetails, error, count } = await SupportService.listAdminConversations({
      page,
      limit,
      userId,
      startDate,
      endDate,
    });

    if (error) {
      logger.error('[Admin Chat] Error fetching conversations', { error });
      return NextResponse.json(
        { error: 'Failed to fetch conversations' },
        { status: 500 }
      );
    }

    logger.info('[Admin Chat] Conversations fetched successfully', {
      count: conversationsWithDetails?.length || 0,
      total: count
    });

    return NextResponse.json({
      conversations: conversationsWithDetails || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit)
      }
    });
  } catch (error: any) {
    logger.error('[Admin Chat] Error', {
      message: error.message,
      stack: error.stack
    });

    const statusCode = error.statusCode || 500;
    const errorMessage = error.message || 'Internal server error';

    return NextResponse.json(
      { error: errorMessage },
      { status: statusCode }
    );
  }
}
