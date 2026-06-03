import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest, createAuthErrorResponse } from '@/lib/auth-middleware';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(request: NextRequest) {
  try {
    const user = authenticateRequest(request);
    
    if (!user) {
      return createAuthErrorResponse('Unauthorized', 401);
    }
    
    const { data: refunds, error } = await supabase
      .from('refunds')
      .select('*')
      .eq('user_id', user.id)
      .order('requested_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching refunds:', error);
      return NextResponse.json({ error: 'Failed to fetch refunds' }, { status: 500 });
    }
    
    return NextResponse.json({ refunds: refunds || [] });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}