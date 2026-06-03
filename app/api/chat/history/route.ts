import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      console.log('[History API] Authentication failed: No authorization token provided');
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { userId: authenticatedUserId } = await SupabaseService.verifyAuth(authHeader);

    const { searchParams } = new URL(request.url);
    const conversationIdStr = searchParams.get('conversationId');

    if (!conversationIdStr) {
      return NextResponse.json(
        { error: 'conversationId is required' },
        { status: 400 }
      );
    }

    const conversationId = parseInt(conversationIdStr, 10);

    if (isNaN(conversationId) || conversationId <= 0) {
      return NextResponse.json(
        { error: 'Invalid conversation ID' },
        { status: 400 }
      );
    }

    console.log('[History API] Fetching messages for conversation:', conversationId);

    const { data: messages, error } = await SupportService.getConversationHistory(authenticatedUserId, conversationId);

    if (error) {
      if ((error as any).message === 'Unauthorized access to conversation') {
        console.log('[History API] User does not own conversation:', conversationId);
        return NextResponse.json(
          { error: 'Unauthorized access to conversation' },
          { status: 403 }
        );
      }

      console.error('[History API] Error fetching messages:', error);
      return NextResponse.json(
        { error: 'Failed to fetch conversation history' },
        { status: 500 }
      );
    }

    console.log('[History API] Successfully fetched', messages?.length || 0, 'messages');

    return NextResponse.json({ messages: messages || [] });

  } catch (error) {
    console.error('[History API] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
