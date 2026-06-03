import { NextRequest, NextResponse } from 'next/server';
import { SupportService } from '@/lib/services/support';

export async function POST(request: NextRequest) {
  try {
    console.log('[Escalate API] Starting...');

    // Verify authentication
    const authHeader = request.headers.get('authorization');
    const { userId, email, name } = await SupportService.getAuthenticatedSupportUser(authHeader);

    console.log('[Escalate API] User:', { userId, email, name });

    if (!userId || !email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { conversationId, chatHistory, subject } = body;

    console.log('[Escalate API] Creating ticket for conversation:', conversationId);

    // Validation
    if (!conversationId || !chatHistory || !subject) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Create support ticket
    const { data: ticket, error: ticketError } = await SupportService.createSupportTicket({
      userId,
      email,
      name,
      conversationId,
      chatHistory,
      subject,
    });

    if (ticketError) {
      console.error('[Escalate API] Database error:', ticketError);
      return NextResponse.json(
        { error: 'Failed to create support ticket' },
        { status: 500 }
      );
    }

    console.log('[Escalate API] Ticket created:', ticket.id);

    return NextResponse.json({
      success: true,
      ticketId: ticket.id,
      message: 'Support ticket created successfully'
    });

  } catch (error) {
    console.error('[Escalate API] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
