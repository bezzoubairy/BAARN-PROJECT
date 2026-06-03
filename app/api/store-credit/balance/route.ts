import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, createAuthErrorResponse } from '@/lib/auth-middleware';
import { RefundCreditService } from '@/lib/services/refunds';

export async function GET(request: NextRequest) {
  try {
    const user = authenticateRequest(request);

    if (!user) {
      console.error('[Store Credit API] Unauthorized request');
      return createAuthErrorResponse('Unauthorized', 401);
    }

    console.log(`[Store Credit API] Fetching balance for user: ${user.id}`);

    const { credit: storeCredit, error } = await RefundCreditService.getStoreCreditBalance(user.id);

    if (error) {
      console.error('[Store Credit API] Database error:', error);
      return NextResponse.json({ error: 'Failed to fetch store credit' }, { status: 500 });
    }

    console.log('[Store Credit API] Store credit found:', {
      balance: storeCredit.balance,
      totalEarned: storeCredit.total_earned,
      totalUsed: storeCredit.total_used,
    });

    return NextResponse.json({ storeCredit });
  } catch (error) {
    console.error('[Store Credit API] Unexpected error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
