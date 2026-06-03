import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function POST(request: NextRequest) {
  try {
    logger.info('[Chat Rating] Submit rating request');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Chat Rating] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);

    const body = await request.json();
    const { conversationId, rating, feedback } = body;

    if (!conversationId || typeof conversationId !== 'number') {
      return NextResponse.json(
        { error: 'Valid conversationId is required' },
        { status: 400 }
      );
    }

    if (!rating || typeof rating !== 'number' || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: 'Rating must be between 1 and 5' },
        { status: 400 }
      );
    }

    const access = await SupportService.getConversationAccess(conversationId, userId);

    if (!access.exists) {
      logger.warn('[Chat Rating] Conversation not found', { conversationId });
      return NextResponse.json(
        { error: 'Conversation not found' },
        { status: 404 }
      );
    }

    if (!access.isOwner) {
      logger.warn('[Chat Rating] Unauthorized rating attempt', {
        conversationId,
        userId
      });
      return NextResponse.json(
        { error: 'Unauthorized to rate this conversation' },
        { status: 403 }
      );
    }

    const { data: ratingData, error: ratingError } = await SupportService.submitConversationRating(
      userId,
      conversationId,
      rating,
      feedback
    );

    if (ratingError) {
      logger.error('[Chat Rating] Error saving rating', { error: ratingError });
      return NextResponse.json(
        { error: 'Failed to save rating' },
        { status: 500 }
      );
    }

    logger.info('[Chat Rating] Rating saved successfully', {
      conversationId,
      rating
    });

    return NextResponse.json({
      success: true,
      rating: ratingData
    });
  } catch (error: any) {
    logger.error('[Chat Rating] Error', {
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

export async function GET(request: NextRequest) {
  try {
    logger.info('[Chat Rating] Get rating request');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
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

    const { data: rating, error } = await SupportService.getUserConversationRating(userId, conversationId);

    if (error && error.code !== 'PGRST116') {
      logger.error('[Chat Rating] Error fetching rating', { error });
      return NextResponse.json(
        { error: 'Failed to fetch rating' },
        { status: 500 }
      );
    }

    return NextResponse.json({ rating: rating || null });
  } catch (error: any) {
    logger.error('[Chat Rating] Error', {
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
