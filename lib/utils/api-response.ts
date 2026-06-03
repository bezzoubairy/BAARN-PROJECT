import { NextResponse } from 'next/server';
import { AppError } from '../errors/AppError';
import { logger } from './logger';

export function successResponse<T>(data: T, message?: string, statusCode: number = 200): NextResponse {
  return NextResponse.json(
    {
      success: true,
      data,
      ...(message && { message }),
    },
    { status: statusCode }
  );
}

export function createdResponse<T>(data: T, message?: string): NextResponse {
  return successResponse(data, message, 201);
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    logger.error('Application error', error);
    
    return NextResponse.json(
      {
        success: false,
        error: error.message,
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof Error) {
    logger.error('Unexpected error occurred', error);
    
    return NextResponse.json(
      {
        success: false,
        error: process.env.NODE_ENV === 'production' 
          ? 'An unexpected error occurred' 
          : error.message,
      },
      { status: 500 }
    );
  }

  logger.error('Unknown error occurred', { error });
  
  return NextResponse.json(
    {
      success: false,
      error: 'An unexpected error occurred',
    },
    { status: 500 }
  );
}
