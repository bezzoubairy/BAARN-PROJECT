import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function POST(request: NextRequest) {
  try {
    logger.info('[Auto Response] Checking for automated response');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Auto Response] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    await SupabaseService.verifyAuth(authHeader);

    const body = await request.json();
    const { message } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const matchedQuestion = await SupportService.findAutomatedResponseMatch(message, 1);

    if (matchedQuestion) {
      logger.info('[Auto Response] Match found', {
        questionId: matchedQuestion.id,
        category: matchedQuestion.category
      });

      return NextResponse.json({
        hasAutoResponse: true,
        response: matchedQuestion.answer,
        category: matchedQuestion.category,
        questionId: matchedQuestion.id
      });
    }

    logger.debug('[Auto Response] No match found');
    return NextResponse.json({ hasAutoResponse: false });
  } catch (error: any) {
    logger.error('[Auto Response] Error', {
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
