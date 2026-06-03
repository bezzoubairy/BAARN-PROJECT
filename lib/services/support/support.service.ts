import 'server-only';

import { SupabaseService } from '@/lib/services/supabase.service';
import { getChatbot } from '@/lib/chatbot/chatbot';
import { ChatContext, ChatMessage } from '@/lib/chatbot/types';
import { logger } from '@/lib/utils/logger';

const STORE_POLICIES = `
BAARN Clothing Store Policies:

SHIPPING:
- Standard Shipping: 5-7 business days, €10
- Express Shipping: 2-3 business days, €20
- FREE shipping on orders over €100
- Orders processed within 24 hours
- EU-wide delivery available
- Tracking information provided via email

RETURNS & REFUNDS:
- 30-day return policy
- Items must be unworn, unwashed, with original tags
- Free return shipping
- Refunds processed within 5-7 business days
- Exchange available for different size/color
- Final sale items cannot be returned

PAYMENT:
- Visa, Mastercard, American Express accepted
- Secure payment via Stripe
- No additional fees
- Instant payment confirmation

CUSTOMER SUPPORT:
- Email: support@baarn.com
- Chat support available
- Hours: Monday-Friday, 9 AM - 6 PM CET
- Response time: Within 24 hours

SIZING:
- Sizes: XS, S, M, L, XL, XXL
- Size charts available on product pages
- Fit guide provided
- Free exchanges for sizing issues

QUALITY GUARANTEE:
- High-quality materials
- Sustainable production
- 100% satisfaction guarantee
- Defective items replaced free of charge
`;

const MAX_MESSAGE_LENGTH = 2000;
const MAX_TITLE_LENGTH = 100;
const CHAT_IMAGE_BUCKET = 'chat-images';
const CHAT_IMAGE_ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const CHAT_IMAGE_MAX_SIZE_BYTES = 5 * 1024 * 1024;

export type SupportAuthenticatedUser = {
  userId: string | null;
  email: string | null;
  name: string | null;
};

export type ChatMessageInput = {
  userId: string;
  message: string;
  conversationId?: number | null;
  imageUrl?: string | null;
};

export type ChatMessageResult = {
  response: string | null;
  conversationId: number;
  isNewConversation: boolean;
  isAutomated: boolean;
  error?: string;
  status?: number;
};

export type ConversationFilters = {
  page: number;
  limit: number;
  userId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

export type SupportTicketUpdateInput = {
  ticketId: number | string;
  status?: string;
  adminNotes?: string;
  priority?: string;
};

export type ContactSubmissionInput = {
  name: string;
  email: string;
  subject: string;
  message: string;
};

function sanitizeInput(input: string, maxLength: number): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  let sanitized = input.trim().substring(0, maxLength);
  sanitized = sanitized.replace(/[<>]/g, '');

  return sanitized;
}

function generateConversationTitle(message: string): string {
  const sanitized = sanitizeInput(message, 50);

  if (sanitized.length < 5) {
    return 'New Conversation';
  }

  return sanitized.length < message.length ? sanitized + '...' : sanitized;
}

function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substring(7)}`;
}

function extractStorageExtension(filename: string): string {
  const extension = filename.split('.').pop();
  return extension || 'bin';
}

export async function getAuthenticatedSupportUser(authHeader: string | null): Promise<SupportAuthenticatedUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { userId: null, email: null, name: null };
  }

  const token = authHeader.substring(7);

  try {
    const authClient = SupabaseService.getAnonClient();
    const adminClient = SupabaseService.getAdminClient();

    const { data: { user }, error } = await authClient.auth.getUser(token);

    if (error || !user) {
      return { userId: null, email: null, name: null };
    }

    const { data: profile } = await adminClient
      .from('profiles')
      .select('name, full_name, first_name, last_name, email')
      .eq('id', user.id)
      .single();

    const profileName = profile?.name || profile?.full_name || `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || null;

    return {
      userId: user.id,
      email: user.email || profile?.email || null,
      name: profileName,
    };
  } catch (error) {
    logger.error('[Support Service] Auth lookup error', { error });
    return { userId: null, email: null, name: null };
  }
}

export async function getConversationOwner(conversationId: number): Promise<string | null> {
  const adminClient = SupabaseService.getAdminClient();
  const { data, error } = await adminClient
    .from('chat_conversations')
    .select('user_id')
    .eq('id', conversationId)
    .single();

  if (error || !data) {
    return null;
  }

  return data.user_id;
}

export async function verifyConversationOwnership(conversationId: number, userId: string): Promise<boolean> {
  const ownerId = await getConversationOwner(conversationId);
  return ownerId === userId;
}

export async function getConversationAccess(conversationId: number, userId: string): Promise<{ exists: boolean; isOwner: boolean; ownerId: string | null }> {
  const ownerId = await getConversationOwner(conversationId);

  return {
    exists: !!ownerId,
    isOwner: ownerId === userId,
    ownerId,
  };
}

export async function findAutomatedResponseMatch(message: string, minimumScore = 1) {
  const messageLower = message.toLowerCase();
  const adminClient = SupabaseService.getAdminClient();

  const { data: questions, error } = await adminClient
    .from('common_questions')
    .select('*');

  if (error || !questions) {
    logger.warn('[Support Service] Error fetching common questions', { error });
    return null;
  }

  let bestMatch: any = null;
  let bestScore = 0;

  for (const question of questions) {
    let score = 0;

    for (const keyword of question.keywords || []) {
      if (messageLower.includes(String(keyword).toLowerCase())) {
        score += 1;
      }
    }

    if (messageLower.includes(String(question.question || '').toLowerCase().substring(0, 10))) {
      score += 2;
    }

    if (score > bestScore && score >= minimumScore) {
      bestScore = score;
      bestMatch = question;
    }
  }

  if (bestMatch) {
    await adminClient.rpc('increment_question_usage', { question_id: bestMatch.id });
  }

  return bestMatch;
}

export async function checkAutomatedResponse(message: string, minimumScore = 2): Promise<string | null> {
  const messageLower = message.toLowerCase();
  const adminClient = SupabaseService.getAdminClient();

  const { data: questions } = await adminClient
    .from('common_questions')
    .select('*');

  if (!questions) return null;

  let bestMatch: any = null;
  let bestScore = 0;

  for (const question of questions) {
    let score = 0;

    for (const keyword of question.keywords || []) {
      if (messageLower.includes(String(keyword).toLowerCase())) {
        score += 1;
      }
    }

    if (score > bestScore && score >= minimumScore) {
      bestScore = score;
      bestMatch = question;
    }
  }

  if (bestMatch) {
    await adminClient.rpc('increment_question_usage', { question_id: bestMatch.id });
    return bestMatch.answer;
  }

  return null;
}

export async function processChatMessage(input: ChatMessageInput): Promise<ChatMessageResult> {
  const sanitizedMessage = sanitizeInput(input.message, MAX_MESSAGE_LENGTH);
  const adminClient = SupabaseService.getAdminClient();

  const autoResponse = await checkAutomatedResponse(sanitizedMessage);

  let convId = typeof input.conversationId === 'number' ? input.conversationId : 0;
  let isNewConversation = false;

  if (convId) {
    if (typeof convId !== 'number' || convId <= 0) {
      return { response: null, conversationId: convId, isNewConversation: false, isAutomated: false, error: 'Invalid conversation ID', status: 400 };
    }

    const isOwner = await verifyConversationOwnership(convId, input.userId);
    if (!isOwner) {
      return { response: null, conversationId: convId, isNewConversation: false, isAutomated: false, error: 'Unauthorized access to conversation', status: 403 };
    }
  } else {
    isNewConversation = true;
    const title = generateConversationTitle(sanitizedMessage);
    const sessionId = generateSessionId();

    const { data: newConv, error: convError } = await adminClient
      .from('chat_conversations')
      .insert({
        user_id: input.userId,
        title,
        session_id: sessionId,
      })
      .select('id')
      .single();

    if (convError || !newConv) {
      logger.error('[Support Service] Failed to create conversation', { error: convError });
      return { response: null, conversationId: 0, isNewConversation: false, isAutomated: false, error: 'Failed to create conversation', status: 500 };
    }

    convId = newConv.id;
  }

  const { error: msgError } = await adminClient
    .from('chat_messages')
    .insert({
      conversation_id: convId,
      role: 'user',
      content: sanitizedMessage,
      image_url: input.imageUrl || null,
    })
    .select()
    .single();

  if (msgError) {
    logger.error('[Support Service] Failed to save user message', { error: msgError });
    return { response: null, conversationId: convId, isNewConversation, isAutomated: false, error: 'Failed to save message', status: 500 };
  }

  let aiResponseText = autoResponse;

  if (!autoResponse) {
    const { data: history } = await adminClient
      .from('chat_messages')
      .select('role, content')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })
      .limit(10);

    const { data: orders } = await adminClient
      .from('orders')
      .select('id, created_at, status, total_amount')
      .eq('user_id', input.userId)
      .order('created_at', { ascending: false })
      .limit(5);

    const { data: products } = await adminClient
      .from('products')
      .select('id, name, price, description, category')
      .limit(20);

    const context: ChatContext = {
      products: products || [],
      orders: orders || [],
      userInfo: { userId: input.userId },
    };

    const conversationHistory: ChatMessage[] = (history || [])
      .filter((msg: any) => msg.role !== 'system')
      .map((msg: any) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }));

    const chatbot = getChatbot();
    const enhancedMessage = `${STORE_POLICIES}\n\nUser Question: ${sanitizedMessage}`;

    try {
      const aiResponse = await chatbot.sendMessage(
        enhancedMessage,
        context,
        conversationHistory,
        input.imageUrl || undefined
      );

      if (aiResponse.error) {
        logger.error('[Support Service] AI error', { error: aiResponse.error });
      }

      aiResponseText = aiResponse.message;
    } catch (error) {
      logger.error('[Support Service] AI provider error', { error });
      return { response: null, conversationId: convId, isNewConversation, isAutomated: false, error: 'Failed to get AI response', status: 500 };
    }
  }

  const { error: aiMsgError } = await adminClient
    .from('chat_messages')
    .insert({
      conversation_id: convId,
      role: 'assistant',
      content: aiResponseText,
    });

  if (aiMsgError) {
    logger.error('[Support Service] Failed to save AI message', { error: aiMsgError });
  }

  return {
    response: aiResponseText,
    conversationId: convId,
    isNewConversation,
    isAutomated: !!autoResponse,
  };
}

export async function listUserConversations(userId: string) {
  const adminClient = SupabaseService.getAdminClient();
  const { data: conversations, error } = await adminClient
    .from('chat_conversations')
    .select('id, title, created_at, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    return { data: null, error };
  }

  const conversationsWithCount = await Promise.all(
    (conversations || []).map(async (conv: any) => {
      const { count } = await adminClient
        .from('chat_messages')
        .select('*', { count: 'exact', head: true })
        .eq('conversation_id', conv.id);

      return {
        ...conv,
        messageCount: count || 0,
      };
    })
  );

  return { data: conversationsWithCount, error: null };
}

export async function updateUserConversationTitle(userId: string, conversationId: number, title: string) {
  const sanitizedTitle = sanitizeInput(title, MAX_TITLE_LENGTH);
  const adminClient = SupabaseService.getAdminClient();

  return adminClient
    .from('chat_conversations')
    .update({ title: sanitizedTitle, updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('user_id', userId)
    .select()
    .single();
}

export async function deleteUserConversation(userId: string, conversationId: number) {
  const adminClient = SupabaseService.getAdminClient();
  const ownerId = await getConversationOwner(conversationId);

  if (!ownerId) {
    return { error: { message: 'Conversation not found', status: 404 } };
  }

  if (ownerId !== userId) {
    return { error: { message: 'Unauthorized to delete this conversation', status: 403 } };
  }

  const { error: messagesError } = await adminClient
    .from('chat_messages')
    .delete()
    .eq('conversation_id', conversationId);

  if (messagesError) {
    logger.error('[Support Service] Error deleting conversation messages', { error: messagesError });
  }

  return adminClient
    .from('chat_conversations')
    .delete()
    .eq('id', conversationId);
}

export async function getConversationHistory(userId: string, conversationId: number) {
  const adminClient = SupabaseService.getAdminClient();

  const isOwner = await verifyConversationOwnership(conversationId, userId);
  if (!isOwner) {
    return { data: null, error: { message: 'Unauthorized access to conversation' } };
  }

  return adminClient
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
}

export async function submitConversationRating(userId: string, conversationId: number, rating: number, feedback?: string | null) {
  const isOwner = await verifyConversationOwnership(conversationId, userId);
  if (!isOwner) {
    return { data: null, error: { message: 'Unauthorized access to conversation' } };
  }

  const adminClient = SupabaseService.getAdminClient();
  return adminClient
    .from('conversation_ratings')
    .upsert({
      conversation_id: conversationId,
      user_id: userId,
      rating,
      feedback: feedback || null,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'conversation_id,user_id',
    })
    .select()
    .single();
}

export async function getConversationRating(userId: string, conversationId: number) {
  const isOwner = await verifyConversationOwnership(conversationId, userId);
  if (!isOwner) {
    return { data: null, error: { message: 'Unauthorized access to conversation' } };
  }

  const adminClient = SupabaseService.getAdminClient();
  return adminClient
    .from('conversation_ratings')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .single();
}

export async function getUserConversationRating(userId: string, conversationId: number) {
  const adminClient = SupabaseService.getAdminClient();
  return adminClient
    .from('conversation_ratings')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .single();
}

export async function listSuggestedPrompts() {
  const adminClient = SupabaseService.getAdminClient();
  return adminClient
    .from('suggested_prompts')
    .select('*')
    .eq('is_active', true)
    .order('order_index', { ascending: true });
}

export async function createSupportTicket(input: {
  userId: string;
  email: string;
  name: string | null;
  conversationId: number | string;
  chatHistory: any;
  subject: string;
}) {
  const adminClient = SupabaseService.getAdminClient();

  return adminClient
    .from('support_tickets')
    .insert({
      user_id: input.userId,
      user_email: input.email,
      user_name: input.name,
      conversation_id: input.conversationId,
      subject: input.subject,
      status: 'open',
      priority: 'normal',
      chat_history: input.chatHistory,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
}

export async function uploadChatImage(input: { userId: string; file: File }) {
  if (!input.file) {
    return { data: null, error: { message: 'No image file provided', status: 400 } };
  }

  if (!CHAT_IMAGE_ALLOWED_TYPES.includes(input.file.type)) {
    return { data: null, error: { message: 'Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed.', status: 400 } };
  }

  if (input.file.size > CHAT_IMAGE_MAX_SIZE_BYTES) {
    return { data: null, error: { message: 'File too large. Maximum size is 5MB.', status: 400 } };
  }

  const timestamp = Date.now();
  const randomString = Math.random().toString(36).substring(7);
  const extension = extractStorageExtension(input.file.name);
  const filename = `chat-${input.userId}-${timestamp}-${randomString}.${extension}`;
  const bytes = await input.file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const adminClient = SupabaseService.getAdminClient();

  const { error: uploadError } = await adminClient.storage
    .from(CHAT_IMAGE_BUCKET)
    .upload(filename, buffer, {
      contentType: input.file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    return { data: null, error: { message: 'Failed to upload image', status: 500, cause: uploadError } };
  }

  const { data: urlData } = adminClient.storage
    .from(CHAT_IMAGE_BUCKET)
    .getPublicUrl(filename);

  return {
    data: {
      imageUrl: urlData.publicUrl,
      filename,
    },
    error: null,
  };
}

export async function listAdminConversations(filters: ConversationFilters) {
  const adminClient = SupabaseService.getAdminClient();
  const offset = (filters.page - 1) * filters.limit;

  let query = adminClient
    .from('chat_conversations')
    .select(`
      id,
      user_id,
      title,
      session_id,
      created_at,
      updated_at
    `, { count: 'exact' });

  if (filters.userId) {
    query = query.eq('user_id', filters.userId);
  }

  if (filters.startDate) {
    query = query.gte('created_at', filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte('created_at', filters.endDate);
  }

  query = query
    .order('created_at', { ascending: false })
    .range(offset, offset + filters.limit - 1);

  const { data: conversations, error, count } = await query;

  if (error) {
    return { data: null, error, count: 0 };
  }

  const conversationsWithDetails = await Promise.all(
    (conversations || []).map(async (conv: any) => {
      const { count: messageCount } = await adminClient
        .from('chat_messages')
        .select('*', { count: 'exact', head: true })
        .eq('conversation_id', conv.id);

      const { data: rating } = await adminClient
        .from('conversation_ratings')
        .select('rating, feedback')
        .eq('conversation_id', conv.id)
        .single();

      const { data: profile } = await adminClient
        .from('profiles')
        .select('email')
        .eq('id', conv.user_id)
        .single();

      return {
        ...conv,
        messageCount: messageCount || 0,
        rating: rating?.rating || null,
        feedback: rating?.feedback || null,
        userEmail: profile?.email || 'Unknown',
      };
    })
  );

  return { data: conversationsWithDetails, error: null, count: count || 0 };
}

export async function getAdminConversationDetails(conversationId: number) {
  const adminClient = SupabaseService.getAdminClient();

  const { data: conversation, error: convError } = await adminClient
    .from('chat_conversations')
    .select('*')
    .eq('id', conversationId)
    .single();

  if (convError || !conversation) {
    return { data: null, error: { message: 'Conversation not found', status: 404, cause: convError } };
  }

  const { data: messages, error: messagesError } = await adminClient
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (messagesError) {
    return { data: null, error: { message: 'Failed to fetch messages', status: 500, cause: messagesError } };
  }

  const { data: rating } = await adminClient
    .from('conversation_ratings')
    .select('*')
    .eq('conversation_id', conversationId)
    .single();

  const { data: profile } = await adminClient
    .from('profiles')
    .select('email, first_name, last_name')
    .eq('id', conversation.user_id)
    .single();

  return {
    data: {
      conversation: {
        ...conversation,
        userEmail: profile?.email || 'Unknown',
        userName: profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() : 'Unknown',
      },
      messages: messages || [],
      rating: rating || null,
    },
    error: null,
  };
}

export async function listSupportTickets(status?: string | null) {
  const adminClient = SupabaseService.getAdminClient();

  let query = adminClient
    .from('support_tickets')
    .select('*')
    .order('created_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  return query;
}

export async function updateSupportTicket(input: SupportTicketUpdateInput) {
  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.status) updateData.status = input.status;
  if (input.adminNotes !== undefined) updateData.admin_notes = input.adminNotes;
  if (input.priority) updateData.priority = input.priority;
  if (input.status === 'resolved') updateData.resolved_at = new Date().toISOString();

  const adminClient = SupabaseService.getAdminClient();
  return adminClient
    .from('support_tickets')
    .update(updateData)
    .eq('id', input.ticketId)
    .select()
    .single();
}

export async function createContactSubmission(input: ContactSubmissionInput) {
  const adminClient = SupabaseService.getAdminClient();

  return adminClient
    .from('contact_submissions')
    .insert({
      name: input.name,
      email: input.email,
      subject: input.subject,
      message: input.message,
      status: 'new',
      submitted_at: new Date().toISOString(),
    })
    .select()
    .single();
}

export const SupportService = {
  getAuthenticatedSupportUser,
  getConversationOwner,
  verifyConversationOwnership,
  getConversationAccess,
  findAutomatedResponseMatch,
  checkAutomatedResponse,
  processChatMessage,
  listUserConversations,
  updateUserConversationTitle,
  deleteUserConversation,
  getConversationHistory,
  submitConversationRating,
  getConversationRating,
  getUserConversationRating,
  listSuggestedPrompts,
  createSupportTicket,
  uploadChatImage,
  listAdminConversations,
  getAdminConversationDetails,
  listSupportTickets,
  updateSupportTicket,
  createContactSubmission,
};
