export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatContext {
  products?: Array<{
    id: number;
    name: string;
    price: number;
    description: string;
    category?: string;
  }>;
  orders?: Array<{
    id: number;
    created_at: string;
    status: string;
    total_amount: number;
  }>;
  userInfo?: {
    userId: string;
    email?: string;
  };
}

export interface ChatbotResponse {
  message: string;
  error?: string;
}

export interface ChatbotProvider {
  sendMessage(
    userMessage: string,
    context: ChatContext,
    conversationHistory?: ChatMessage[],
    imageUrl?: string
  ): Promise<ChatbotResponse>;
}
