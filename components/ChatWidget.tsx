'use client';

import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/AuthContext';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  imageUrl?: string;
}

interface Conversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  messageCount: number;
}

interface SuggestedPrompt {
  id: number;
  prompt: string;
  category: string;
  icon: string;
}

export default function ChatWidget() {
  const { user, session } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [editingConvId, setEditingConvId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [suggestedPrompts, setSuggestedPrompts] = useState<SuggestedPrompt[]>([]);
  const [showRating, setShowRating] = useState(false);
  const [currentRating, setCurrentRating] = useState(0);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  
  // Escalation states
  const [showEscalateButton, setShowEscalateButton] = useState(false);
  const [isEscalating, setIsEscalating] = useState(false);
  const [escalated, setEscalated] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (showHistory && user) {
      loadConversations();
    }
  }, [showHistory, user]);

  useEffect(() => {
    if (isOpen && user && suggestedPrompts.length === 0) {
      loadSuggestedPrompts();
    }
  }, [isOpen, user]);

  const getAuthHeaders = async () => {
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`
    };
  };

  const loadSuggestedPrompts = async () => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/chat/suggestions', { headers });
      const data = await response.json();
      
      if (response.ok) {
        setSuggestedPrompts(data.prompts || []);
      }
    } catch (error) {
      console.error('Failed to load suggested prompts:', error);
    }
  };

  /// Detect when user needs human support
const detectEscalationNeed = (userMessage: string, aiResponse: string) => {
  console.log('[Escalation Check] User message:', userMessage);
  console.log('[Escalation Check] AI response:', aiResponse);
  console.log('[Escalation Check] Message count:', messages.length);

  const escalationKeywords = [
    'talk to human', 'speak to agent', 'human support', 
    'real person', 'customer service', 'representative',
    'not helpful', 'doesn\'t work', 'still have problem',
    'need more help', 'escalate', 'manager', 'supervisor',
    'speak to a human', 'talk to a human', 'need a human',
    'contact support', 'human help'
  ];

  const userMessageLower = userMessage.toLowerCase();
  const aiResponseLower = aiResponse.toLowerCase();

  const userWantsHuman = escalationKeywords.some(keyword => {
    const found = userMessageLower.includes(keyword);
    if (found) {
      console.log('[Escalation Check] Keyword found:', keyword);
    }
    return found;
  });

  const aiCantHelp = aiResponseLower.includes('i cannot') ||
                     aiResponseLower.includes('i\'m unable') ||
                     aiResponseLower.includes('i don\'t have') ||
                     aiResponseLower.includes('while i am an ai');

  const tooManyMessages = messages.length > 6;

  console.log('[Escalation Check] User wants human:', userWantsHuman);
  console.log('[Escalation Check] AI cant help:', aiCantHelp);
  console.log('[Escalation Check] Too many messages:', tooManyMessages);

  if (userWantsHuman || aiCantHelp || tooManyMessages) {
    console.log('[Escalation Check] ✅ SHOWING ESCALATION BUTTON');
    setShowEscalateButton(true);
  } else {
    console.log('[Escalation Check] ❌ Not showing button');
  }
};


  //Handle escalation to human support
  const handleEscalate = async () => {
    if (!user || !conversationId) {
      alert('Please log in to escalate to human support');
      return;
    }

    setIsEscalating(true);

    try {
      const headers = await getAuthHeaders();
      
      // Prepare chat history
      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp,
        imageUrl: msg.imageUrl
      }));

      const response = await fetch('/api/chat/escalate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          conversationId,
          chatHistory,
          subject: messages[0]?.content.substring(0, 100) || 'Support Request'
        })
      });

      const data = await response.json();

      if (response.ok) {
        setEscalated(true);
        setShowEscalateButton(false);
        
        // Add system message
        const systemMessage: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: `✅ **Support ticket created!**\n\nYour conversation has been escalated to our support team. Ticket ID: #${data.ticketId}\n\nOur team will review your request and respond within 24 hours. You can check the status in your account dashboard.`,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, systemMessage]);
      } else {
        alert(data.error || 'Failed to escalate. Please try again.');
      }
    } catch (error) {
      console.error('Escalation error:', error);
      alert('Failed to escalate to human support');
    } finally {
      setIsEscalating(false);
    }
  };

  const loadConversations = async () => {
    if (!user) return;

    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/chat/conversations', { headers });
      const data = await response.json();
      
      if (response.ok) {
        setConversations(data.conversations || []);
      } else {
        console.error('Failed to load conversations:', data.error);
      }
    } catch (error) {
      console.error('Failed to load conversations:', error);
    }
  };

  const loadConversation = async (convId: number) => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`/api/chat/history?conversationId=${convId}`, { headers });
      const data = await response.json();
      
      if (response.ok) {
        const loadedMessages: Message[] = data.messages.map((msg: any) => ({
          id: msg.id.toString(),
          role: msg.role,
          content: msg.content,
          timestamp: new Date(msg.created_at),
          imageUrl: msg.image_url
        }));
        
        setMessages(loadedMessages);
        setConversationId(convId);
        setShowHistory(false);
        setShowRating(false);
        setEscalated(false); // Reset escalation state
        setShowEscalateButton(false);
      } else {
        console.error('Failed to load conversation:', data.error);
      }
    } catch (error) {
      console.error('Failed to load conversation:', error);
    }
  };

  const deleteConversation = async (convId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this conversation?')) {
      return;
    }

    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/chat/conversations?conversationId=${convId}`,
        { 
          method: 'DELETE',
          headers 
        }
      );

      if (response.ok) {
        setConversations(prev => prev.filter(c => c.id !== convId));
        
        if (conversationId === convId) {
          setMessages([]);
          setConversationId(null);
        }
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to delete conversation');
      }
    } catch (error) {
      console.error('Failed to delete conversation:', error);
      alert('Failed to delete conversation');
    }
  };

  const startEditTitle = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingConvId(conv.id);
    setEditingTitle(conv.title);
  };

  const saveTitle = async (convId: number) => {
    if (!editingTitle.trim()) return;

    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/chat/conversations', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          conversationId: convId,
          title: editingTitle,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setConversations(prev =>
          prev.map(c => (c.id === convId ? { ...c, title: data.title } : c))
        );
        setEditingConvId(null);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to update title');
      }
    } catch (error) {
      console.error('Failed to update title:', error);
      alert('Failed to update title');
    }
  };

  const startNewConversation = () => {
    setMessages([]);
    setConversationId(null);
    setShowHistory(false);
    setShowRating(false);
    setSelectedImage(null);
    setEscalated(false); // Reset escalation state
    setShowEscalateButton(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Image must be less than 5MB');
      return;
    }

    setUploadingImage(true);

    try {
      const headers = {
        'Authorization': `Bearer ${session?.access_token}`
      };

      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/chat/upload-image', {
        method: 'POST',
        headers,
        body: formData
      });

      const data = await response.json();

      if (response.ok) {
        setSelectedImage(data.imageUrl);
      } else {
        alert(data.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Failed to upload image:', error);
      alert('Failed to upload image');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const sendMessage = async () => {
    if ((!inputMessage.trim() && !selectedImage) || !user) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: inputMessage || '[Image]',
      timestamp: new Date(),
      imageUrl: selectedImage || undefined
    };

    setMessages(prev => [...prev, userMessage]);
    const messageToSend = inputMessage; // Store for escalation detection
    setInputMessage('');
    const imageToSend = selectedImage;
    setSelectedImage(null);
    setIsLoading(true);
    setIsTyping(true);

    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: messageToSend || 'I sent an image',
          conversationId: conversationId,
          imageUrl: imageToSend
        }),
      });

      const data = await response.json();

      if (response.ok) {
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.response,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, aiMessage]);
        setConversationId(data.conversationId);
        
        // Detect if user needs human support
        detectEscalationNeed(messageToSend, data.response);
        
        // Show rating after a few messages
        if (messages.length > 4 && !showRating) {
          setTimeout(() => setShowRating(true), 2000);
        }
      } else {
        throw new Error(data.error || 'Failed to send message');
      }
    } catch (error: any) {
      console.error('Chat error:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: error.message || 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleSuggestedPrompt = (prompt: string) => {
    setInputMessage(prompt);
  };

  const submitRating = async (rating: number) => {
    if (!conversationId) return;

    try {
      const headers = await getAuthHeaders();
      await fetch('/api/chat/rate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          conversationId,
          rating
        })
      });

      setCurrentRating(rating);
      setTimeout(() => setShowRating(false), 2000);
    } catch (error) {
      console.error('Failed to submit rating:', error);
    }
  };

  if (!user) return null;

  return (
    <>
      {/* Chat Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 bg-black text-white rounded-full w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center shadow-lg hover:bg-gray-800 transition-all z-50"
          aria-label="Open chat"
        >
          <svg
            className="w-6 h-6 sm:w-8 sm:h-8"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
            />
          </svg>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="fixed bottom-0 right-0 sm:bottom-6 sm:right-6 w-full h-full sm:w-96 sm:h-[600px] bg-white sm:rounded-lg shadow-2xl flex flex-col z-50 border-0 sm:border border-gray-200">
          {/* Header */}
          <div className="bg-black text-white p-4 sm:rounded-t-lg flex justify-between items-center">
            <div className="flex items-center space-x-3">
              <div>
                <h3 className="font-semibold text-lg">BAARN Support</h3>
                <p className="text-xs text-gray-300">
                  {isTyping ? 'Typing...' : 'Ask me anything!'}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="text-white hover:text-gray-300 p-2"
                aria-label="Conversation history"
                title="Conversation history"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
              <button
                onClick={startNewConversation}
                className="text-white hover:text-gray-300 p-2"
                aria-label="New conversation"
                title="New conversation"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white hover:text-gray-300 p-2"
                aria-label="Close chat"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Conversation History Panel */}
          {showHistory ? (
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <h4 className="font-semibold text-gray-800 mb-3">Your Conversations</h4>
              {conversations.length === 0 ? (
                <p className="text-sm text-gray-500 text-center mt-8">
                  No conversations yet. Start chatting!
                </p>
              ) : (
                <div className="space-y-2">
                  {conversations.map(conv => (
                    <div
                      key={conv.id}
                      onClick={() => loadConversation(conv.id)}
                      className="bg-white p-3 rounded-lg border border-gray-200 hover:border-black cursor-pointer transition-colors"
                    >
                      {editingConvId === conv.id ? (
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => saveTitle(conv.id)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') saveTitle(conv.id);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          autoFocus
                        />
                      ) : (
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-800 truncate">{conv.title}</p>
                            <p className="text-xs text-gray-500 mt-1">
                              {conv.messageCount} messages • {new Date(conv.updated_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex space-x-1 ml-2">
                            <button
                              onClick={(e) => startEditTitle(conv, e)}
                              className="text-gray-400 hover:text-black p-1"
                              title="Rename"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                              </svg>
                            </button>
                            <button
                              onClick={(e) => deleteConversation(conv.id, e)}
                              className="text-gray-400 hover:text-gray-700 p-1"
                              title="Delete"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                {messages.length === 0 && (
                  <div className="text-center text-gray-500 mt-8">
                    <p className="text-sm">👋 Hi! How can I help you today?</p>
                    <p className="text-xs mt-2">Ask about products, orders, or shipping!</p>
                    
                    {/* Suggested Prompts */}
                    {suggestedPrompts.length > 0 && (
                      <div className="mt-6 space-y-2">
                        <p className="text-xs font-semibold text-gray-600">Quick questions:</p>
                        {suggestedPrompts.map(prompt => (
                          <button
                            key={prompt.id}
                            onClick={() => handleSuggestedPrompt(prompt.prompt)}
                            className="block w-full text-left px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:border-black transition-colors"
                          >
                            <span className="mr-2">{prompt.icon}</span>
                            {prompt.prompt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[80%] rounded-lg p-3 ${
                        msg.role === 'user'
                          ? 'bg-black text-white'
                          : 'bg-white text-gray-800 border border-gray-200'
                      }`}
                    >
                      {msg.imageUrl && (
                        <img 
                          src={msg.imageUrl} 
                          alt="Uploaded" 
                          className="rounded mb-2 max-w-full h-auto"
                        />
                      )}
                      <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                      <p className={`text-xs mt-1 ${msg.role === 'user' ? 'text-gray-300' : 'text-gray-500'}`}>
                        {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-gray-200 rounded-lg p-3">
                      <div className="flex space-x-2">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Rating Prompt */}
                {showRating && conversationId && currentRating === 0 && (
                  <div className="flex justify-center">
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 max-w-sm">
                      <p className="text-sm text-gray-700 mb-3 text-center">How was this conversation?</p>
                      <div className="flex justify-center space-x-2">
                        {[1, 2, 3, 4, 5].map(rating => (
                          <button
                            key={rating}
                            onClick={() => submitRating(rating)}
                            className="text-2xl hover:scale-110 transition-transform"
                          >
                            ⭐
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {currentRating > 0 && (
                  <div className="flex justify-center">
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-800 text-center">
                        ✓ Thank you for your feedback!
                      </p>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* NEW: Escalate to Human Button */}
              {showEscalateButton && !escalated && (
                <div className="px-4 py-3 bg-gray-50 border-t border-gray-200">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      <svg className="w-6 h-6 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900 mb-1">
                        Need more help?
                      </p>
                      <p className="text-xs text-gray-600 mb-3">
                        Connect with our support team for personalized assistance
                      </p>
                      <button
                        onClick={handleEscalate}
                        disabled={isEscalating}
                        className="px-4 py-2 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-900 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                      >
                        {isEscalating ? 'Creating Ticket...' : 'Talk to Human Support'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Input Area */}
              <div className="border-t border-gray-200 p-4 bg-white sm:rounded-b-lg">
                {selectedImage && (
                  <div className="mb-2 relative inline-block">
                    <img 
                      src={selectedImage} 
                      alt="Selected" 
                      className="h-20 rounded border border-gray-300"
                    />
                    <button
                      onClick={() => setSelectedImage(null)}
                      className="absolute -top-2 -right-2 bg-gray-800 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-black"
                    >
                      ×
                    </button>
                  </div>
                )}
                
                <div className="flex items-end space-x-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingImage || isLoading}
                    className="flex-shrink-0 p-2 text-gray-500 hover:text-gray-700 disabled:text-gray-300"
                    title="Upload image"
                  >
                    {uploadingImage ? (
                      <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin"></div>
                    ) : (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    )}
                  </button>

                  <textarea
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Type your message..."
                    rows={1}
                    className="flex-1 resize-none border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-black text-gray-900 text-sm"
                    disabled={isLoading}
                  />
                  <button
                    onClick={sendMessage}
                    disabled={isLoading || (!inputMessage.trim() && !selectedImage)}
                    className="flex-shrink-0 bg-black text-white rounded-lg px-4 py-2 hover:bg-gray-800 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
