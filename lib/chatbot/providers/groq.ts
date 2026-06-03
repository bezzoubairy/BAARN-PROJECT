import OpenAI from 'openai';
import { ChatbotProvider, ChatMessage, ChatContext, ChatbotResponse } from '../types';

export class GroqProvider implements ChatbotProvider {
  private client: OpenAI;

  constructor(apiKey: string) {
    console.log('🔧 Initializing Groq (via OpenAI SDK) with key length:', apiKey?.length);
    
    if (!apiKey) {
      throw new Error('API key is required for Groq provider');
    }
    
    // Use OpenAI SDK with Groq's base URL
    this.client = new OpenAI({
      apiKey: apiKey,
      baseURL: 'https://api.groq.com/openai/v1',
    } );
    
    console.log('✅ Groq client initialized via OpenAI SDK');
  }

  async sendMessage(
    userMessage: string,
    context: ChatContext,
    conversationHistory: ChatMessage[] = []
  ): Promise<ChatbotResponse> {
    try {
      const systemPrompt = this.buildSystemPrompt(context);

      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory.map(msg => ({
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
        })),
        { role: 'user', content: userMessage },
      ];

      console.log('🤖 Calling Groq API via OpenAI SDK...');

      const modelName = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

const completion = await this.client.chat.completions.create({
  model: modelName,
  messages: messages,
  temperature: 0.7,
  max_tokens: 500,
});


      console.log('✅ Groq response received');

      const response = completion.choices[0]?.message?.content || 
        'Sorry, I could not generate a response.';

      return { message: response };
    } catch (error) {
      console.error('❌ Groq API error:', error);
        console.error('❌ Groq API error:');
      console.error('Error type:', typeof error);
  console.error('Error message:', error instanceof Error ? error.message : 'Unknown');
  console.error('Full error:', error);
  
  // Check if it's an API error with more details
  if (error && typeof error === 'object' && 'response' in error) {
    console.error('API Response:', (error as any).response);
  }
      return {
        message: 'Sorry, I encountered an error. Please try again.',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private buildSystemPrompt(context: ChatContext): string {
    const { products, orders } = context;

    let prompt = `You are a helpful customer support assistant for BAARN Clothing, an online clothing store.

Your role:
- Help customers with product inquiries
- Provide information about orders and shipping
- Answer questions about returns and refunds
- Recommend products based on customer needs
- Be friendly, professional, and concise

Store Policies:
- Standard shipping: 5-7 business days (€10)
- Free returns within 30 days
- Customer support: support@baarn.com
- Payment methods: Credit/Debit cards via Stripe
`;

    if (products && products.length > 0) {
      prompt += `\n\nAvailable Products:\n`;
      prompt += products
        .map(p => `- ${p.name} (€${p.price}) - ${p.description || 'No description'}`)
        .join('\n');
    }

    if (orders && orders.length > 0) {
      prompt += `\n\nCustomer's Recent Orders:\n`;
      prompt += orders
        .map(o => `- Order #${o.id}: €${o.total_amount} - Status: ${o.status} (${new Date(o.created_at).toLocaleDateString()})`)
        .join('\n');
    } else {
      prompt += `\n\nCustomer has no orders yet.`;
    }

    prompt += `\n\nAlways be helpful and provide accurate information based on the context above.`;

    return prompt;
  }
}
