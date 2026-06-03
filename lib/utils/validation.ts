import { ValidationError } from '../errors/AppError';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export function validateRefundRequest(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data.order_id || typeof data.order_id !== 'number') {
    errors.push('order_id is required and must be a number');
  }

  if (!data.reason || typeof data.reason !== 'string' || data.reason.trim().length === 0) {
    errors.push('reason is required and must be a non-empty string');
  }

  if (data.reason && data.reason.length > 500) {
    errors.push('reason must not exceed 500 characters');
  }

  if (!data.refund_type || !['original_payment', 'store_credit'].includes(data.refund_type)) {
    errors.push('refund_type must be either "original_payment" or "store_credit"');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function assertValid(validation: ValidationResult): void {
  if (!validation.isValid) {
    throw new ValidationError(validation.errors.join(', '));
  }
}

export function sanitizeInput(input: string): string {
  return input
    .trim()
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .slice(0, 1000);
}
