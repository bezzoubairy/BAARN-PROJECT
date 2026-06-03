import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function GET(request: NextRequest) {
  try {
    logger.info('[Chat Suggestions] Fetching suggested prompts');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Chat Suggestions] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    // Verify authentication (not admin-only)
    await SupabaseService.verifyAuth(authHeader);

    const { data: prompts, error } = await SupportService.listSuggestedPrompts();

    if (error) {
      logger.error('[Chat Suggestions] Error fetching prompts', { error });
      return NextResponse.json(
        { error: 'Failed to fetch suggestions' },
        { status: 500 }
      );
    }

    logger.info('[Chat Suggestions] Prompts fetched', { count: prompts?.length || 0 });

    return NextResponse.json({ prompts: prompts || [] });
  } catch (error: any) {
    logger.error('[Chat Suggestions] Error', {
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
