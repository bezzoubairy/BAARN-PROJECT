import { SupabaseService } from './supabase.service';
import { CreateRefundRequestDTO, Refund } from '../types';
import { ValidationError, NotFoundError } from '../errors/AppError';
import { logger } from '../utils/logger';

export class RefundService {
  private supabase = SupabaseService.getAdminClient();

  async createRefundRequest(
    userId: string,
    dto: CreateRefundRequestDTO
  ): Promise<Refund> {
    // Verify order exists and belongs to user
    const { data: order, error: orderError } = await this.supabase
      .from('orders')
      .select('id, total_amount, status, user_id')
      .eq('id', dto.order_id)
      .single();

    if (orderError || !order) {
      throw new NotFoundError('Order');
    }

    if (order.user_id !== userId) {
      throw new ValidationError('You can only request refunds for your own orders');
    }

    if (order.status !== 'delivered') {
      throw new ValidationError('Only delivered orders can be refunded');
    }

    // Create refund request
    const { data: refund, error: refundError } = await this.supabase
      .from('refunds')
      .insert({
        order_id: dto.order_id,
        user_id: userId,
        reason: dto.reason,
        refund_type: dto.refund_type,
        amount: order.total_amount,
        status: 'pending',
      })
      .select()
      .single();

    if (refundError) {
      logger.error('Failed to create refund request', refundError);
      throw new ValidationError('Failed to create refund request');
    }

    logger.info('Refund request created', { refundId: refund.id, userId });
    return refund;
  }
}
