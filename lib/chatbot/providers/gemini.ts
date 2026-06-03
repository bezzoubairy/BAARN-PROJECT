import { GoogleGenerativeAI } from '@google/generative-ai';
import { ChatbotProvider, ChatMessage, ChatContext, ChatbotResponse } from '../types';

export class GeminiProvider implements ChatbotProvider {
  private client: GoogleGenerativeAI;

  constructor(apiKey: string) {
    console.log('🔧 Initializing Gemini with key length:', apiKey?.length);
    
    if (!apiKey) {
      throw new Error('API key is required for Gemini provider');
    }
    
    this.client = new GoogleGenerativeAI(apiKey);
    console.log('✅ Gemini client initialized');
  }

  /*** Fetch image from URL and convert to base64*/
  private async fetchImageAsBase64(imageUrl: string): Promise<{ mimeType: string; data: string } | null> {
    try {
      console.log('📥 Fetching image from URL:', imageUrl);
      
      const response = await fetch(imageUrl);
      if (!response.ok) {
        console.error('Failed to fetch image:', response.statusText);
        return null;
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64 = buffer.toString('base64');
      
      
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      
      console.log('✅ Image fetched successfully, type:', contentType);
      
      return {
        mimeType: contentType,
        data: base64
      };
    } catch (error) {
      console.error('Error fetching image:', error);
      return null;
    }
  }

  async sendMessage(
    userMessage: string,
    context: ChatContext,
    conversationHistory: ChatMessage[] = [],
    imageUrl?: string
  ): Promise<ChatbotResponse> {
    try {
      
const modelName = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const model = this.client.getGenerativeModel({ model: modelName });


      const systemPrompt = this.buildSystemPrompt(context);

      // Build conversation history
      let fullPrompt = systemPrompt + '\n\n';
      
      conversationHistory.forEach(msg => {
        if (msg.role === 'user') {
          fullPrompt += `User: ${msg.content}\n`;
        } else if (msg.role === 'assistant') {
          fullPrompt += `Assistant: ${msg.content}\n`;
        }
      });
      
      fullPrompt += `User: ${userMessage}\nAssistant:`;
      
      console.log('🤖 Calling Gemini API...', imageUrl ? 'with image' : 'text only');

      let result;

      if (imageUrl) {
        // Fetch and convert image to base64
        const imageData = await this.fetchImageAsBase64(imageUrl);
        
        if (!imageData) {
          console.warn('⚠️ Failed to fetch image, proceeding with text only');
          result = await model.generateContent(fullPrompt);
        } else {
          // Send with image
          const imagePart = {
            inlineData: {
              mimeType: imageData.mimeType,
              data: imageData.data
            }
          };

         
          const imagePrompt = fullPrompt.replace(
            `User: ${userMessage}`,
            `User: ${userMessage}\n[User has attached an image. Please analyze it and respond accordingly.]`
          );

          result = await model.generateContent([imagePrompt, imagePart]);
        }
      } else {
        // Text only
        result = await model.generateContent(fullPrompt);
      }

      const response = result.response.text();
      console.log('✅ Gemini response received');
      
      return { message: response };
    } catch (error) {
      console.error('❌ Gemini API error:');
      console.error('Error type:', typeof error);
      console.error('Error message:', error instanceof Error ? error.message : 'Unknown');
      console.error('Full error:', JSON.stringify(error, null, 2));
      
      if (error && typeof error === 'object') {
        console.error('Error details:', error);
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
- Analyze product images when provided
- Be friendly, professional, and concise

Store Policies:
- Standard shipping: 5-7 business days (€10)
- Free returns within 30 days
- Customer support: support@baarn.com
- Payment methods: Credit/Debit cards via Stripe

When analyzing images:
- Describe what you see in the image
- If it's a product, identify colors, style, and features
- Match it with available products if possible
- Provide helpful recommendations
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
