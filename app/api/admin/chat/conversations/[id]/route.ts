import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const conversationId = parseInt(resolvedParams.id, 10);

    logger.info('[Admin Chat] Fetching conversation details', { id: conversationId });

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

    if (isNaN(conversationId)) {
      logger.warn('[Admin Chat] Invalid conversation ID', { id: resolvedParams.id });
      return NextResponse.json(
        { error: 'Invalid conversation ID' },
        { status: 400 }
      );
    }

    const { data, error } = await SupportService.getAdminConversationDetails(conversationId);

    if (error || !data) {
      if ((error as any)?.status === 404) {
        logger.warn('[Admin Chat] Conversation not found', { id: conversationId });
        return NextResponse.json(
          { error: 'Conversation not found' },
          { status: 404 }
        );
      }

      logger.error('[Admin Chat] Error fetching messages', { error });
      return NextResponse.json(
        { error: (error as any)?.message || 'Failed to fetch messages' },
        { status: (error as any)?.status || 500 }
      );
    }

    logger.info('[Admin Chat] Conversation details fetched', {
      id: conversationId,
      messagesCount: data.messages?.length || 0
    });

    return NextResponse.json(data);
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
