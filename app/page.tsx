'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Menu, Send, Plus, X } from 'lucide-react'

interface Message {
  id: string
  role: 'user' | 'bot'
  content: string
  timestamp: string
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: string
}

const SUGGESTED_QUESTIONS = [
  'What is our company policy?',
  'How do I access company resources?',
  'What are the employee benefits?',
  'How do I submit a request?'
]

const AGENT_ID = '692f31162bb6b2ddb3634edf'

export default function KnowledgeChatbot() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [currentConversationId, setCurrentConversationId] = useState<string>('')
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const currentConversation = conversations.find(c => c.id === currentConversationId)

  // Auto-scroll to latest message
  useEffect(() => {
    if (scrollRef.current) {
      setTimeout(() => {
        scrollRef.current?.scrollIntoView({ behavior: 'smooth' })
      }, 0)
    }
  }, [messages])

  // Auto-expand textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      const newHeight = Math.min(textareaRef.current.scrollHeight, 120)
      textareaRef.current.style.height = newHeight + 'px'
    }
  }, [input])

  const generateMessageId = () => `msg-${Date.now()}-${Math.random()}`
  const generateConversationId = () => `conv-${Date.now()}-${Math.random()}`

  const formatTimestamp = (date: string) => {
    const messageDate = new Date(date)
    const now = new Date()
    const diffMs = now.getTime() - messageDate.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return messageDate.toLocaleDateString()
  }

  const getTruncatedTitle = (text: string, maxLength: number = 50) => {
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text
  }

  const startNewChat = () => {
    const newConvId = generateConversationId()
    setCurrentConversationId(newConvId)
    setMessages([])
    setInput('')
  }

  const loadConversation = (convId: string) => {
    const conv = conversations.find(c => c.id === convId)
    if (conv) {
      setCurrentConversationId(convId)
      setMessages(conv.messages)
    }
  }

  const deleteConversation = (convId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    const updatedConversations = conversations.filter(c => c.id !== convId)
    setConversations(updatedConversations)
    if (currentConversationId === convId) {
      startNewChat()
    }
  }

  const handleSuggestedQuestion = (question: string) => {
    setInput(question)
  }

  const sendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()

    const trimmedInput = input.trim()
    if (!trimmedInput || loading) return

    // Initialize conversation if needed
    let convId = currentConversationId
    if (!convId) {
      convId = generateConversationId()
      setCurrentConversationId(convId)
    }

    // Add user message
    const userMessage: Message = {
      id: generateMessageId(),
      role: 'user',
      content: trimmedInput,
      timestamp: new Date().toISOString()
    }

    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setInput('')
    setLoading(true)

    try {
      // Call AI Agent
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmedInput,
          agent_id: AGENT_ID,
          user_id: 'user-' + Date.now(),
          session_id: convId
        })
      })

      const data = await response.json()

      // Extract response with multiple fallback strategies
      let botResponseText = 'I apologize, but I could not generate a response. Please try again.'

      if (data.success) {
        // Try multiple paths to extract the response
        botResponseText =
          data.response?.result ??
          data.response?.answer ??
          data.response?.response ??
          (typeof data.response === 'string' ? data.response : null) ??
          data.raw_response ??
          botResponseText
      }

      // Add bot message
      const botMessage: Message = {
        id: generateMessageId(),
        role: 'bot',
        content: String(botResponseText),
        timestamp: new Date().toISOString()
      }

      const finalMessages = [...updatedMessages, botMessage]
      setMessages(finalMessages)

      // Save or update conversation
      const firstUserMessage = updatedMessages[0]?.content || trimmedInput
      const conversationTitle = getTruncatedTitle(firstUserMessage)

      setConversations(prevConvs => {
        const existingConv = prevConvs.find(c => c.id === convId)

        if (existingConv) {
          return prevConvs.map(c =>
            c.id === convId
              ? { ...c, messages: finalMessages }
              : c
          )
        } else {
          return [
            ...prevConvs,
            {
              id: convId,
              title: conversationTitle,
              messages: finalMessages,
              createdAt: new Date().toISOString()
            }
          ]
        }
      })
    } catch (error) {
      console.error('Error:', error)
      const errorMessage: Message = {
        id: generateMessageId(),
        role: 'bot',
        content: 'I encountered an error processing your request. Please try again.',
        timestamp: new Date().toISOString()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const isEmptyChat = messages.length === 0
  const isSendDisabled = !input.trim() || loading

  return (
    <div className="h-screen bg-white flex overflow-hidden">
      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? 'w-64' : 'w-0'
        } transition-all duration-300 bg-gray-50 border-r border-gray-200 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-gray-200">
          <Button
            onClick={startNewChat}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-2"
          >
            <Plus size={20} />
            New Chat
          </Button>
        </div>

        {/* Conversations List */}
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-2">
            {conversations.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">No conversations yet</p>
            ) : (
              conversations
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .map(conv => (
                  <button
                    key={conv.id}
                    onClick={() => loadConversation(conv.id)}
                    className={`w-full text-left p-3 rounded-lg transition-colors group relative ${
                      currentConversationId === conv.id
                        ? 'bg-blue-100 text-blue-900'
                        : 'hover:bg-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="flex-1">
                      <p className="text-sm font-medium truncate">{conv.title}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {formatTimestamp(conv.createdAt)}
                      </p>
                    </div>
                    <button
                      onClick={e => deleteConversation(conv.id, e)}
                      className="absolute right-2 top-3 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X size={16} className="text-gray-400 hover:text-red-500" />
                    </button>
                  </button>
                ))
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="border-b border-gray-200 bg-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Menu size={20} className="text-gray-600" />
            </button>
            <h1 className="text-xl font-semibold text-gray-900">Company Knowledge Assistant</h1>
          </div>
        </div>

        {/* Chat Messages */}
        <ScrollArea className="flex-1">
          <div className="p-6 max-w-4xl mx-auto w-full">
            {isEmptyChat ? (
              <div className="h-full flex flex-col items-center justify-center py-20">
                <h2 className="text-3xl font-bold text-gray-900 mb-4">Welcome to Company Knowledge</h2>
                <p className="text-gray-600 text-center mb-8 max-w-md">
                  Ask any question about our company policies, procedures, and resources. Get instant answers from our knowledge base.
                </p>

                {/* Suggested Questions */}
                <div className="space-y-2 w-full max-w-md">
                  <p className="text-sm font-medium text-gray-700 mb-3">Suggested questions:</p>
                  {SUGGESTED_QUESTIONS.map((question, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSuggestedQuestion(question)}
                      className="w-full text-left p-3 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-900 text-sm transition-colors"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map(message => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-2xl ${
                        message.role === 'user'
                          ? 'bg-blue-600 text-white rounded-2xl rounded-tr-none'
                          : 'bg-gray-100 text-gray-900 rounded-2xl rounded-tl-none'
                      } p-4 shadow-sm`}
                    >
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {message.content}
                      </p>
                      <p
                        className={`text-xs mt-2 ${
                          message.role === 'user' ? 'text-blue-100' : 'text-gray-500'
                        }`}
                      >
                        {formatTimestamp(message.timestamp)}
                      </p>
                    </div>
                  </div>
                ))}

                {/* Typing Indicator */}
                {loading && (
                  <div className="flex justify-start">
                    <div className="bg-gray-100 text-gray-900 rounded-2xl rounded-tl-none p-4">
                      <div className="flex gap-2">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-100"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-200"></div>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={scrollRef} />
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="border-t border-gray-200 bg-white p-4">
          <div className="max-w-4xl mx-auto">
            <form onSubmit={sendMessage} className="flex gap-3">
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage()
                    }
                  }}
                  placeholder="Ask a question..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none max-h-32 text-gray-900 placeholder-gray-400"
                  rows={1}
                />
              </div>
              <button
                type="submit"
                disabled={isSendDisabled}
                className={`px-4 py-3 rounded-lg font-medium transition-colors flex items-center gap-2 ${
                  isSendDisabled
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                <Send size={20} />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
