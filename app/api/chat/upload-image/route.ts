import { NextRequest, NextResponse } from 'next/server';
import { SupabaseService } from '@/lib/services/supabase.service';
import { SupportService } from '@/lib/services/support';
import { logger } from '@/lib/utils/logger';

export async function POST(request: NextRequest) {
  try {
    logger.info('[Chat Upload] Image upload request');

    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      logger.warn('[Chat Upload] No authorization header');
      return NextResponse.json(
        { error: 'Authorization header required' },
        { status: 401 }
      );
    }

    const { userId } = await SupabaseService.verifyAuth(authHeader);

    const formData = await request.formData();
    const file = formData.get('image') as File;

    const { data, error } = await SupportService.uploadChatImage({ userId, file });

    if (error) {
      if (error.status === 400) {
        logger.warn('[Chat Upload] Validation error', { error: error.message });
      } else {
        logger.error('[Chat Upload] Upload error', { error });
      }

      return NextResponse.json(
        { error: error.message },
        { status: error.status || 500 }
      );
    }

    logger.info('[Chat Upload] Image uploaded successfully', {
      filename: data.filename,
      url: data.imageUrl
    });

    return NextResponse.json({
      success: true,
      imageUrl: data.imageUrl,
      filename: data.filename
    });
  } catch (error: any) {
    logger.error('[Chat Upload] Error', {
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
