"use client";

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, ChevronRight, Send, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
import { atomOneDark } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript';
import css from 'react-syntax-highlighter/dist/esm/languages/hljs/css';
import xml from 'react-syntax-highlighter/dist/esm/languages/hljs/xml';
import json from 'react-syntax-highlighter/dist/esm/languages/hljs/json';

// Register languages
SyntaxHighlighter.registerLanguage('javascript', javascript);
SyntaxHighlighter.registerLanguage('python', python);
SyntaxHighlighter.registerLanguage('typescript', typescript);
SyntaxHighlighter.registerLanguage('css', css);
SyntaxHighlighter.registerLanguage('html', xml);
SyntaxHighlighter.registerLanguage('xml', xml);
SyntaxHighlighter.registerLanguage('json', json);

export default function GeminiEffects() {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [showReasoning, setShowReasoning] = useState({});
  const abortControllerRef = useRef(null);
  const messagesEndRef = useRef(null);

  const API_URL = 'http://localhost:8000/api/chats/2398/messages/add-stream/';
  const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0b2tlbl90eXBlIjoiYWNjZXNzIiwiZXhwIjoxNzYxNDkwMzM3LCJpYXQiOjE3NjE0Njg3MzcsImp0aSI6IjBiZDZiNWQ0ZDQ0ZjQxOGVhNmRlYWFjNTMwMTgyZWFjIiwidXNlcl9pZCI6IjcyIn0.nRlVcI0idkIUDvsbcLQHk64HRPqkNpgr4avvFNAsSiw';

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    
    // Add user message with fade-in animation
    const userMsgId = Date.now();
    setMessages(prev => [...prev, {
      id: userMsgId,
      role: 'user',
      content: userMessage,
      isNew: true
    }]);

    // Remove isNew flag after animation
    setTimeout(() => {
      setMessages(prev => prev.map(msg => 
        msg.id === userMsgId ? { ...msg, isNew: false } : msg
      ));
    }, 300);

    // Prepare assistant message
    const assistantMsgId = userMsgId + 1;
    setMessages(prev => [...prev, {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      reasoning: '',
      isStreaming: true,
      isNew: true
    }]);

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();

    try {
      const formData = new FormData();
      formData.append('content', userMessage);
      formData.append('stream', 'true');

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${TOKEN}`,
        },
        body: formData,
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim()) {
            try {
              const data = JSON.parse(line);
              
              setMessages(prev => prev.map(msg => {
                if (msg.id === assistantMsgId) {
                  const updated = { ...msg };
                  
                  if (data.reasoning !== undefined) {
                    updated.reasoning = (msg.reasoning || '') + data.reasoning;
                  }
                  
                  if (data.content !== undefined) {
                    updated.content = (msg.content || '') + data.content;
                  }
                  
                  if (data.done) {
                    updated.isStreaming = false;
                  }
                  
                  return updated;
                }
                return msg;
              }));
            } catch (e) {
              console.error('Error parsing JSON:', e, line);
            }
          }
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        console.log('Stream aborted');
      } else {
        console.error('Error:', error);
        setMessages(prev => prev.map(msg => 
          msg.id === assistantMsgId 
            ? { ...msg, content: 'Error: Failed to get response', isStreaming: false }
            : msg
        ));
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const toggleReasoning = (msgId) => {
    setShowReasoning(prev => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-purple-950 to-slate-950 flex flex-col relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse-slow"></div>
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse-slow-delayed"></div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 relative z-10">
        <div className="max-w-4xl mx-auto space-y-6 py-4">
          <div className="text-center mb-8 fade-in">
            <div className="inline-flex items-center gap-2 mb-2">
              <Sparkles className="text-purple-400 animate-pulse-glow" size={28} />
              <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-400 via-pink-400 to-blue-400 bg-clip-text text-transparent">
                AI Assistant
              </h1>
              <Sparkles className="text-blue-400 animate-pulse-glow-delayed" size={28} />
            </div>
            <p className="text-slate-400 text-sm">Powered by advanced reasoning</p>
          </div>
          
          {messages.map((msg, idx) => (
            <div 
              key={msg.id} 
              className={`message-appear ${msg.isNew ? 'message-new' : ''} flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <div className={`max-w-[85%] ${
                msg.role === 'user' 
                  ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-lg shadow-blue-500/20' 
                  : 'bg-slate-800/80 text-white shadow-xl shadow-purple-500/10 backdrop-blur-xl border border-slate-700/50'
              } rounded-2xl p-5 transition-all duration-300 hover:scale-[1.01] hover:shadow-2xl`}>
                
                {msg.role === 'assistant' && msg.reasoning && (
                  <div className="mb-4 bg-gradient-to-br from-slate-900/80 to-purple-900/20 rounded-xl border border-purple-500/20 overflow-hidden backdrop-blur-sm transition-all duration-300">
                    <button
                      onClick={() => toggleReasoning(msg.id)}
                      className="w-full px-4 py-3 flex items-center gap-2 text-purple-300 hover:bg-purple-500/10 transition-all duration-200 group"
                    >
                      <div className={`transition-transform duration-300 ${showReasoning[msg.id] ? 'rotate-0' : '-rotate-90'}`}>
                        <ChevronDown size={18} className="group-hover:scale-110 transition-transform" />
                      </div>
                      <Sparkles size={14} className="animate-pulse-glow" />
                      <span className="font-medium text-sm">Thought Process</span>
                      <div className="ml-auto w-2 h-2 bg-purple-400 rounded-full animate-pulse"></div>
                    </button>
                    
                    <div className={`reasoning-container ${showReasoning[msg.id] ? 'reasoning-open' : 'reasoning-closed'}`}>
                      <div className="px-4 pb-4 pt-2 border-t border-purple-500/10">
                        <div className="reasoning-content text-slate-300 text-sm leading-relaxed">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              code({node, inline, className, children, ...props}) {
                                const match = /language-(\w+)/.exec(className || '');
                                return !inline && match ? (
                                  <SyntaxHighlighter
                                    style={atomOneDark}
                                    language={match[1]}
                                    PreTag="div"
                                    customStyle={{
                                      background: 'rgba(15, 23, 42, 0.8)',
                                      padding: '12px',
                                      borderRadius: '6px',
                                      border: '1px solid rgba(139, 92, 246, 0.2)',
                                      margin: '8px 0',
                                      fontSize: '0.85em'
                                    }}
                                    {...props}
                                  >
                                    {String(children).replace(/\n$/, '')}
                                  </SyntaxHighlighter>
                                ) : (
                                  <code className="inline-code" {...props}>
                                    {children}
                                  </code>
                                );
                              },
                              p({node, children, ...props}) {
                                return <p className="mb-2" {...props}>{children}</p>;
                              },
                            }}
                          >
                            {msg.reasoning}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                
                <div className={`prose-custom leading-relaxed ${msg.isStreaming ? 'streaming-wrapper' : ''}`}>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({node, inline, className, children, ...props}) {
                        const match = /language-(\w+)/.exec(className || '');
                        return !inline && match ? (
                          <SyntaxHighlighter
                            style={atomOneDark}
                            language={match[1]}
                            PreTag="div"
                            customStyle={{
                              background: 'rgba(15, 23, 42, 0.8)',
                              padding: '16px',
                              borderRadius: '8px',
                              border: '1px solid rgba(139, 92, 246, 0.2)',
                              margin: '12px 0'
                            }}
                            {...props}
                          >
                            {String(children).replace(/\n$/, '')}
                          </SyntaxHighlighter>
                        ) : (
                          <code className="inline-code" {...props}>
                            {children}
                          </code>
                        );
                      },
                      a({node, children, ...props}) {
                        return (
                          <a className="link" target="_blank" rel="noopener noreferrer" {...props}>
                            {children}
                          </a>
                        );
                      },
                      strong({node, children, ...props}) {
                        return <strong className="font-bold" {...props}>{children}</strong>;
                      },
                      em({node, children, ...props}) {
                        return <em className="italic" {...props}>{children}</em>;
                      },
                      p({node, children, ...props}) {
                        return <p className="mb-2" {...props}>{children}</p>;
                      },
                      ul({node, children, ...props}) {
                        return <ul className="list-disc ml-4 mb-2" {...props}>{children}</ul>;
                      },
                      ol({node, children, ...props}) {
                        return <ol className="list-decimal ml-4 mb-2" {...props}>{children}</ol>;
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                  {msg.isStreaming && <span className="cursor-blink">|</span>}
                </div>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="border-t border-slate-700/50 bg-slate-900/80 backdrop-blur-xl p-4 relative z-10 shadow-2xl">
        <div className="max-w-4xl mx-auto">
          <div className="flex gap-3 items-end">
            <div className="flex-1 relative">
              <textarea
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask me anything..."
                disabled={isStreaming}
                rows={1}
                className="w-full bg-slate-800/80 text-white rounded-xl px-5 py-4 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50 resize-none border border-slate-700/50 transition-all duration-200 focus:bg-slate-800 placeholder-slate-500"
                style={{ minHeight: '56px', maxHeight: '200px' }}
              />
              {isStreaming && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={sendMessage}
              disabled={isStreaming || !inputValue.trim()}
              className="px-6 py-4 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 text-white rounded-xl hover:from-blue-500 hover:via-purple-500 hover:to-pink-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 flex items-center gap-2 shadow-lg shadow-purple-500/30 hover:shadow-purple-500/50 hover:scale-105 active:scale-95"
            >
              <Send size={20} />
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% center; }
          100% { background-position: -200% center; }
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            max-height: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            max-height: 500px;
            transform: translateY(0);
          }
        }

        @keyframes slideUp {
          from {
            opacity: 1;
            max-height: 500px;
          }
          to {
            opacity: 0;
            max-height: 0;
          }
        }

        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }

        @keyframes pulseGlow {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.1); }
        }

        @keyframes pulseSlow {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.05); }
        }

        .streaming-wrapper {
          background: linear-gradient(
            90deg,
            #ffffff 0%,
            #c084fc 20%,
            #ffffff 40%,
            #60a5fa 60%,
            #ffffff 80%,
            #c084fc 100%
          );
          background-size: 200% auto;
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: shimmer 3s linear infinite;
        }

        .streaming-wrapper * {
          -webkit-text-fill-color: transparent !important;
          color: transparent !important;
        }

        .streaming-wrapper code.inline-code {
          background: rgba(139, 92, 246, 0.3) !important;
          border-color: rgba(139, 92, 246, 0.5) !important;
        }

        .streaming-wrapper .code-block {
          background: rgba(15, 23, 42, 0.9) !important;
          border-color: rgba(139, 92, 246, 0.4) !important;
        }

        .streaming-wrapper a.link {
          text-decoration: underline !important;
        }

        .cursor-blink {
          animation: blink 1s step-end infinite;
          -webkit-text-fill-color: white;
          color: white;
          margin-left: 2px;
          font-weight: bold;
        }

        .reasoning-container {
          overflow: hidden;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .reasoning-open {
          animation: slideDown 0.3s ease-out forwards;
        }

        .reasoning-closed {
          max-height: 0;
          opacity: 0;
        }

        .reasoning-content {
          animation: fadeIn 0.4s ease-out 0.1s backwards;
        }

        .message-appear {
          animation: fadeIn 0.4s ease-out backwards;
        }

        .message-new {
          animation: fadeIn 0.4s ease-out;
        }

        .fade-in {
          animation: fadeIn 0.6s ease-out;
        }

        .animate-pulse-glow {
          animation: pulseGlow 2s ease-in-out infinite;
        }

        .animate-pulse-glow-delayed {
          animation: pulseGlow 2s ease-in-out infinite 1s;
        }

        .animate-pulse-slow {
          animation: pulseSlow 8s ease-in-out infinite;
        }

        .animate-pulse-slow-delayed {
          animation: pulseSlow 8s ease-in-out infinite 4s;
        }

        .prose-custom code.inline-code {
          background: rgba(139, 92, 246, 0.15);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 0.9em;
          border: 1px solid rgba(139, 92, 246, 0.3);
          color: #c4b5fd;
          font-family: 'Courier New', monospace;
        }

        .prose-custom .code-block {
          background: rgba(15, 23, 42, 0.8) !important;
          padding: 16px !important;
          border-radius: 8px !important;
          overflow-x: auto !important;
          margin: 12px 0 !important;
          border: 1px solid rgba(139, 92, 246, 0.2) !important;
          font-size: 0.9em !important;
        }

        .prose-custom strong {
          color: #fbbf24 !important;
          font-weight: 600;
        }

        .prose-custom em {
          color: #c4b5fd !important;
        }

        .prose-custom a.link {
          color: #60a5fa !important;
          text-decoration: underline;
          transition: color 0.2s;
        }

        .prose-custom a.link:hover {
          color: #93c5fd !important;
        }

        textarea::-webkit-scrollbar {
          width: 6px;
        }

        textarea::-webkit-scrollbar-track {
          background: rgba(51, 65, 85, 0.3);
          border-radius: 3px;
        }

        textarea::-webkit-scrollbar-thumb {
          background: rgba(139, 92, 246, 0.5);
          border-radius: 3px;
        }

        textarea::-webkit-scrollbar-thumb:hover {
          background: rgba(139, 92, 246, 0.7);
        }
      `}</style>
    </div>
  );
}