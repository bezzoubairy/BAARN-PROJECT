import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function GET(request: NextRequest) {
  try {
    logger.info('[Conversations] Fetching user conversations');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Conversations] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);
    logger.debug('[Conversations] User authenticated', { userId });

    const { data: conversations, error } = await SupportService.listUserConversations(userId);

    if (error) {
      logger.error('[Conversations] Error fetching conversations', { error });
      return NextResponse.json(
        { error: 'Failed to fetch conversations' },
        { status: 500 }
      );
    }

    logger.info('[Conversations] Fetched successfully', {
      count: conversations?.length || 0
    });

    return NextResponse.json({
      conversations: conversations || []
    });
  } catch (error: any) {
    logger.error('[Conversations] Error', {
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

export async function DELETE(request: NextRequest) {
  try {
    logger.info('[Conversations] Delete conversation request');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Conversations] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);

    const { searchParams } = new URL(request.url);
    const conversationIdStr = searchParams.get('conversationId');

    if (!conversationIdStr) {
      return NextResponse.json(
        { error: 'conversationId is required' },
        { status: 400 }
      );
    }

    const conversationId = parseInt(conversationIdStr, 10);

    if (isNaN(conversationId)) {
      return NextResponse.json(
        { error: 'Invalid conversation ID' },
        { status: 400 }
      );
    }

    const { error } = await SupportService.deleteUserConversation(userId, conversationId);

    if (error) {
      const status = (error as any).status || 500;
      const message = (error as any).message || 'Failed to delete conversation';

      if (status === 404) {
        logger.warn('[Conversations] Conversation not found', { conversationId });
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
      }

      if (status === 403) {
        logger.warn('[Conversations] Unauthorized delete attempt', { conversationId, userId });
        return NextResponse.json({ error: 'Unauthorized to delete this conversation' }, { status: 403 });
      }

      logger.error('[Conversations] Error deleting conversation', { error });
      return NextResponse.json(
        { error: message === 'Conversation not found' ? 'Conversation not found' : 'Failed to delete conversation' },
        { status }
      );
    }

    logger.info('[Conversations] Deleted successfully', { conversationId });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    logger.error('[Conversations] Delete error', {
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

export async function PATCH(request: NextRequest) {
  try {
    logger.info('[Conversations] Update conversation request');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Conversations] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);

    const body = await request.json();
    const { conversationId, title } = body;

    if (!conversationId || !title) {
      return NextResponse.json(
        { error: 'conversationId and title are required' },
        { status: 400 }
      );
    }

    if (typeof conversationId !== 'number' || conversationId <= 0) {
      return NextResponse.json(
        { error: 'Invalid conversation ID' },
        { status: 400 }
      );
    }

    if (typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json(
        { error: 'Title cannot be empty' },
        { status: 400 }
      );
    }

    const ownerId = await SupportService.getConversationOwner(conversationId);

    if (!ownerId) {
      logger.warn('[Conversations] Conversation not found', { conversationId });
      return NextResponse.json(
        { error: 'Conversation not found' },
        { status: 404 }
      );
    }

    if (ownerId !== userId) {
      logger.warn('[Conversations] Unauthorized update attempt', {
        conversationId,
        userId,
        ownerId
      });
      return NextResponse.json(
        { error: 'Unauthorized to update this conversation' },
        { status: 403 }
      );
    }

    const { data: updated, error: updateError } = await SupportService.updateUserConversationTitle(userId, conversationId, title);

    if (updateError) {
      logger.error('[Conversations] Error updating', { error: updateError });
      return NextResponse.json(
        { error: 'Failed to update conversation' },
        { status: 500 }
      );
    }

    logger.info('[Conversations] Updated successfully', {
      conversationId,
      newTitle: updated.title
    });

    return NextResponse.json({
      success: true,
      title: updated.title
    });
  } catch (error: any) {
    logger.error('[Conversations] Update error', {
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
