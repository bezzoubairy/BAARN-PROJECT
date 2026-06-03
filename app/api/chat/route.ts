import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

// Rate limiting
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = 20;
const RATE_LIMIT_WINDOW = 60 * 1000;

// Security constants
const MAX_MESSAGE_LENGTH = 2000;

function sanitizeInput(input: string, maxLength: number): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  let sanitized = input.trim().substring(0, maxLength);
  sanitized = sanitized.replace(/[<>]/g, '');

  return sanitized;
}

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const userLimit = rateLimitMap.get(userId);

  if (!userLimit || now > userLimit.resetTime) {
    rateLimitMap.set(userId, {
      count: 1,
      resetTime: now + RATE_LIMIT_WINDOW
    });
    return true;
  }

  if (userLimit.count >= RATE_LIMIT) {
    return false;
  }

  userLimit.count++;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    logger.info('[Chat API] New message request');

    // VERIFY AUTHENTICATION
    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Chat API] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);
    logger.debug('[Chat API] User authenticated', { userId });

    // PARSE REQUEST BODY
    const body = await request.json();
    const { message, conversationId, imageUrl } = body;

    // INPUT VALIDATION
    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message too long. Maximum ${MAX_MESSAGE_LENGTH} characters.` },
        { status: 400 }
      );
    }

    const sanitizedMessage = sanitizeInput(message, MAX_MESSAGE_LENGTH);

    if (!sanitizedMessage || sanitizedMessage.length < 1) {
      return NextResponse.json(
        { error: 'Message cannot be empty' },
        { status: 400 }
      );
    }

    // CHECK RATE LIMIT
    if (!checkRateLimit(userId)) {
      logger.warn('[Chat API] Rate limit exceeded', { userId });
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before sending more messages.' },
        { status: 429 }
      );
    }

    // DELEGATE SUPPORT/CHAT EXECUTION
    const result = await SupportService.processChatMessage({
      userId,
      message: sanitizedMessage,
      conversationId,
      imageUrl,
    });

    if (result.error) {
      if (result.status === 403) {
        logger.warn('[Chat API] Unauthorized conversation access', { conversationId, userId });
      }

      return NextResponse.json(
        { error: result.error },
        { status: result.status || 500 }
      );
    }

    logger.info('[Chat API] Request completed successfully', {
      convId: result.conversationId,
      isNewConversation: result.isNewConversation,
      isAutomated: result.isAutomated
    });

    // RETURN RESPONSE
    return NextResponse.json({
      response: result.response,
      conversationId: result.conversationId,
      isNewConversation: result.isNewConversation,
      isAutomated: result.isAutomated
    });

  } catch (error: any) {
    logger.error('[Chat API] Error', {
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
