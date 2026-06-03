import { ChatbotProvider } from './types';
import { GroqProvider } from './providers/groq';
import { GeminiProvider } from './providers/gemini';

export function getChatbot( ): ChatbotProvider {
  const provider = process.env.CHATBOT_PROVIDER || 'gemini';

  console.log('🔑 Environment check:');
  console.log('CHATBOT_PROVIDER:', provider);
  console.log('GEMINI_API_KEY exists:', !!process.env.GEMINI_API_KEY);
  console.log('GEMINI_API_KEY length:', process.env.GEMINI_API_KEY?.length);
  console.log('GROQ_API_KEY exists:', !!process.env.GROQ_API_KEY);

  switch (provider.toLowerCase()) {
    case 'gemini':
      if (!process.env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY is not set');
      }
      console.log('✅ Creating Gemini provider');
      return new GeminiProvider(process.env.GEMINI_API_KEY);

    case 'groq':
      if (!process.env.GROQ_API_KEY) {
        throw new Error('GROQ_API_KEY is not set');
      }
      console.log('✅ Creating Groq provider');
      return new GroqProvider(process.env.GROQ_API_KEY);

    default:
      throw new Error(`Unknown chatbot provider: ${provider}`);
  }
}
