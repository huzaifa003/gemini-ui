"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Send, Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Light as SyntaxHighlighter } from "react-syntax-highlighter";
import { atomOneDark } from "react-syntax-highlighter/dist/esm/styles/hljs";
import javascript from "react-syntax-highlighter/dist/esm/languages/hljs/javascript";
import python from "react-syntax-highlighter/dist/esm/languages/hljs/python";
import typescript from "react-syntax-highlighter/dist/esm/languages/hljs/typescript";
import cssLang from "react-syntax-highlighter/dist/esm/languages/hljs/css";
import xml from "react-syntax-highlighter/dist/esm/languages/hljs/xml";
import json from "react-syntax-highlighter/dist/esm/languages/hljs/json";

SyntaxHighlighter.registerLanguage("javascript", javascript);
SyntaxHighlighter.registerLanguage("python", python);
SyntaxHighlighter.registerLanguage("typescript", typescript);
SyntaxHighlighter.registerLanguage("css", cssLang);
SyntaxHighlighter.registerLanguage("html", xml);
SyntaxHighlighter.registerLanguage("xml", xml);
SyntaxHighlighter.registerLanguage("json", json);

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  isStreaming?: boolean;
  isNew?: boolean;
};

export default function GeminiEffects() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showReasoning, setShowReasoning] = useState<Record<number, boolean>>(
    {}
  );
  const [typingIndicator, setTypingIndicator] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // smooth scroll to bottom on new message
  useEffect(() => {
    if (messagesEndRef.current && messagesContainerRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: "smooth",
        block: "end",
        inline: "nearest",
      });
    }
  }, [messages]);

  // autoresize input
  useEffect(() => {
    if (textareaRef.current) {
      const el = textareaRef.current;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 200) + "px";
    }
  }, [inputValue]);

  // cleanup
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const API_URL =
    "https://api.compl-ai.co.uk/api/chats/2399/messages/add-stream/";
  const TOKEN =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0b2tlbl90eXBlIjoiYWNjZXNzIiwiZXhwIjoxNzYxNDkwMzM3LCJpYXQiOjE3NjE0Njg3MzcsImp0aSI6IjBiZDZiNWQ0ZDQ0ZjQxOGVhNmRlYWFjNTMwMTgyZWFjIiwidXNlcl9pZCI6IjcyIn0.nRlVcI0idkIUDvsbcLQHk64HRPqkNpgr4avvFNAsSiw";

  const sendMessage = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userText = inputValue.trim();
    setInputValue("");

    // user bubble
    const userMsgId = Date.now();
    const userMessage: ChatMessage = {
      id: userMsgId,
      role: "user",
      content: userText,
      isNew: true,
    };

    setMessages((prev) => [...prev, userMessage]);

    // settle intro animation
    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === userMsgId ? { ...m, isNew: false } : m
        )
      );
    }, 180);

    setTypingIndicator(true);

    // slight pause so it feels intentional
    await new Promise((r) => setTimeout(r, 250));

    // assistant placeholder bubble
    const assistantMsgId = userMsgId + 1;
    const assistantMessage: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      reasoning: "",
      isStreaming: true,
      isNew: true,
    };

    setTypingIndicator(false);
    setMessages((prev) => [...prev, assistantMessage]);

    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, isNew: false } : m
        )
      );
    }, 180);

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();

    try {
      const formData = new FormData();
      formData.append("content", userText);
      formData.append("stream", "true");

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
        },
        body: formData,
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok)
        throw new Error(`HTTP error. status: ${response.status}`);

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No reader from response body");

      const decoder = new TextDecoder();
      // ... inside sendMessage, after const decoder = new TextDecoder(); ...

      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // Use split('\n\n') for SSE messages, but \n is fine if you control the backend
        // Sticking with your original '\n' logic
        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // Keep the last partial line in the buffer

        for (const line of lines) {
          // 1. CHECK FOR THE SSE PREFIX
          if (!line.trim() || !line.startsWith("data: ")) {
            continue; // Skip empty lines, comments, or non-data lines
          }

          // 2. EXTRACT THE CLEAN JSON STRING
          // Get the text *after* "data: " (which is 6 characters)
          const jsonString = line.substring(6).trim();
          if (!jsonString) continue; // Skip if it was just "data: "

          try {
            const data = JSON.parse(jsonString); // Parse the clean JSON

            setMessages((prev) =>
              prev.map((msg) => {
                if (msg.id !== assistantMsgId) return msg;
                
                const updated: ChatMessage = { ...msg };

                if (data.reasoning !== undefined) {
                  updated.reasoning =
                    (msg.reasoning || "") + data.reasoning;
                }

                if (data.content !== undefined) {
                  updated.content =
                    (msg.content || "") + data.content;
                }

                // 3. (IMPROVEMENT) HANDLE ERROR CHUNKS FROM THE STREAM
                if (data.error) {
                  updated.content = msg.content.length > 0 
                    ? msg.content + `\n\n**Error:** ${data.error}`
                    : `**Error:** ${data.error}`;
                  updated.isStreaming = false;
                }

                if (data.done) {
                  updated.isStreaming = false;
                }

                return updated;
              })
            );

            // If we received a done or error, stop reading the stream
            if (data.done || data.error) {
              reader.cancel(); // Gracefully close the reader
              break; // Exit the for...of loop
            }

          } catch (err) {
            console.error("stream parse error:", err, jsonString);
          }
        }
        
        // Exit while(true) loop if reader was cancelled
        if (done) {
            break;
        }
      }
    } catch (err: any) {
      // ... (your existing catch block is fine) ...
      if (err.name === "AbortError") {
        console.log("Stream aborted");
      } else {
        console.error("Streaming error:", err);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content:
                    "Error: Failed to get response from model.",
                  isStreaming: false,
                }
              : msg
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const toggleReasoning = (msgId: number) => {
    setShowReasoning((prev) => ({
      ...prev,
      [msgId]: !prev[msgId],
    }));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden bg-[#0a0a10] text-white">
      {/* background: soft gradients + glass-style spotlight */}
      <div className="pointer-events-none absolute inset-0">
        {/* subtle radial light center */}
        <div
          className="absolute left-1/2 top-[30%] -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-[140px] opacity-[0.4]"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, rgba(120,136,255,0.18) 0%, rgba(0,0,0,0) 70%)",
          }}
        />
        {/* faint edge tint bottom-right */}
        <div
          className="absolute right-[-10%] bottom-[-10%] w-[600px] h-[600px] rounded-full blur-[160px] opacity-[0.25]"
          style={{
            background:
              "radial-gradient(circle at 30% 30%, rgba(64,220,255,0.12) 0%, rgba(0,0,0,0) 70%)",
          }}
        />
        {/* faint edge tint top-left */}
        <div
          className="absolute left-[-10%] top-[-10%] w-[600px] h-[600px] rounded-full blur-[160px] opacity-[0.2]"
          style={{
            background:
              "radial-gradient(circle at 70% 70%, rgba(255,255,255,0.07) 0%, rgba(0,0,0,0) 70%)",
          }}
        />

        {/* soft moving layer gives "alive glass" feel */}
        <div className="absolute inset-0 opacity-[0.07] mix-blend-screen animate-soft-noise pointer-events-none"
          style={{
            backgroundImage: `
              radial-gradient(circle at 50% 50%, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0) 70%)
            `,
          }}
        />
      </div>

      {/* chat area */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto p-4 relative z-10 scroll-smooth"
      >
        <div className="max-w-4xl mx-auto space-y-6 py-6">
          {/* header: clean, no sparkles */}
          <div className="text-center mb-8 fade-in-up">
            <h1 className="text-transparent bg-clip-text bg-gradient-to-br from-white via-white/80 to-white/60 text-4xl font-semibold tracking-[-0.03em] leading-tight drop-shadow-[0_20px_60px_rgba(0,0,0,0.8)]">
              AI Assistant
            </h1>
            <p className="text-slate-400 text-sm mt-2 animate-fade-in">
              Natural conversation. High reasoning.
            </p>
          </div>

          {/* messages */}
          {messages.map((msg, idx) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.role === "user"
                  ? "justify-end"
                  : "justify-start"
              }`}
              style={{
                animationDelay: `${idx * 20}ms`,
              }}
            >
              <div
                className={[
                  "relative max-w-[85%] rounded-2xl p-5 backdrop-blur-xl border shadow-xl transition-all duration-500 ease-glass will-change-transform group",
                  msg.isNew
                    ? "opacity-0 translate-y-3 scale-[0.99] blur-[2px]"
                    : "opacity-100 translate-y-0 scale-100 blur-0",
                  msg.role === "user"
                    ? // user bubble tint
                      "bg-[rgba(40,80,255,0.08)] border-white/10 text-white shadow-[0_30px_80px_rgba(0,0,0,0.8)] hover:shadow-[0_40px_120px_rgba(0,0,0,0.9)]"
                    : // assistant bubble neutral glass
                      "bg-[rgba(255,255,255,0.03)] border-white/10 text-white/90 shadow-[0_30px_80px_rgba(0,0,0,0.8)] hover:shadow-[0_40px_120px_rgba(0,0,0,0.9)]",
                  msg.isStreaming
                    ? "bubble-streaming"
                    : "",
                ].join(" ")}
              >
                {/* "breathing" ring for assistant active stream */}
                {msg.role === "assistant" && msg.isStreaming && (
                  <div className="pointer-events-none absolute inset-0 rounded-2xl border border-white/20 animate-breathe-border" />
                )}

                {/* reasoning accordion */}
                {msg.role === "assistant" &&
                  msg.reasoning &&
                  msg.reasoning.trim() !== "" && (
                    <div className="mb-4 rounded-xl border border-white/10 bg-[rgba(255,255,255,0.02)] backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.8)] transition-all duration-500 ease-glass">
                      <button
                        onClick={() => toggleReasoning(msg.id)}
                        className="w-full px-4 py-3 flex items-center gap-2 text-[13px] text-slate-200/80 hover:bg-white/[0.03] rounded-xl transition-all duration-300 ease-glass"
                      >
                        <div
                          className={`transition-transform duration-300 ease-glass ${
                            showReasoning[msg.id]
                              ? "rotate-180"
                              : "rotate-0"
                          }`}
                        >
                          <ChevronDown
                            size={16}
                            className="text-slate-300"
                          />
                        </div>
                        <span className="font-medium">
                          Thought Process
                        </span>
                        <div className="ml-auto flex items-center">
                          <div className="w-2 h-2 rounded-full bg-white/40 animate-pulse-soft" />
                        </div>
                      </button>

                      <div
                        className={`overflow-hidden transition-all duration-[500ms] ease-glass ${
                          showReasoning[msg.id]
                            ? "max-h-[1000px] opacity-100"
                            : "max-h-0 opacity-0"
                        }`}
                      >
                        <div className="px-4 pb-4 pt-2 border-t border-white/10">
                          <div className="text-slate-200/80 text-sm leading-relaxed animate-fade-in-delayed">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                code({
                                  inline,
                                  className,
                                  children,
                                  ...props
                                }) {
                                  const match = /language-(\w+)/.exec(
                                    className || ""
                                  );
                                  return !inline && match ? (
                                    <SyntaxHighlighter
                                      style={atomOneDark}
                                      language={match[1]}
                                      PreTag="div"
                                      customStyle={{
                                        background:
                                          "rgba(15, 23, 42, 0.6)",
                                        padding: "12px",
                                        borderRadius: "8px",
                                        border:
                                          "1px solid rgba(255,255,255,0.08)",
                                        margin: "8px 0",
                                        fontSize: "0.8rem",
                                        boxShadow:
                                          "0 20px 50px rgba(0,0,0,0.8)",
                                      }}
                                      {...props}
                                    >
                                      {String(children).replace(
                                        /\n$/,
                                        ""
                                      )}
                                    </SyntaxHighlighter>
                                  ) : (
                                    <code
                                      className="inline-code"
                                      {...props}
                                    >
                                      {children}
                                    </code>
                                  );
                                },
                                p({ children, ...props }) {
                                  return (
                                    <p
                                      className="mb-2"
                                      {...props}
                                    >
                                      {children}
                                    </p>
                                  );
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

                {/* message content */}
                <div
                  className={`prose-custom leading-relaxed transition-all duration-300 ease-glass relative`}
                >
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({
                        inline,
                        className,
                        children,
                        ...props
                      }) {
                        const match = /language-(\w+)/.exec(
                          className || ""
                        );
                        return !inline && match ? (
                          <SyntaxHighlighter
                            style={atomOneDark}
                            language={match[1]}
                            PreTag="div"
                            customStyle={{
                              background:
                                "rgba(15, 23, 42, 0.6)",
                              padding: "16px",
                              borderRadius: "10px",
                              border:
                                "1px solid rgba(255,255,255,0.08)",
                              margin: "12px 0",
                              boxShadow:
                                "0 30px 80px rgba(0,0,0,0.9)",
                              fontSize: "0.8rem",
                            }}
                            {...props}
                          >
                            {String(children).replace(
                              /\n$/,
                              ""
                            )}
                          </SyntaxHighlighter>
                        ) : (
                          <code
                            className="inline-code"
                            {...props}
                          >
                            {children}
                          </code>
                        );
                      },
                      a({ children, ...props }) {
                        return (
                          <a
                            className="link"
                            target="_blank"
                            rel="noopener noreferrer"
                            {...props}
                          >
                            {children}
                          </a>
                        );
                      },
                      strong({ children, ...props }) {
                        return (
                          <strong
                            className="font-semibold"
                            {...props}
                          >
                            {children}
                          </strong>
                        );
                      },
                      em({ children, ...props }) {
                        return (
                          <em
                            className="italic"
                            {...props}
                          >
                            {children}
                          </em>
                        );
                      },
                      p({ children, ...props }) {
                        return (
                          <p
                            className="mb-2 text-[15px] leading-[1.5]"
                            {...props}
                          >
                            {children}
                          </p>
                        );
                      },
                      ul({ children, ...props }) {
                        return (
                          <ul
                            className="list-disc ml-4 mb-2 space-y-1 text-[15px]"
                            {...props}
                          >
                            {children}
                          </ul>
                        );
                      },
                      ol({ children, ...props }) {
                        return (
                          <ol
                            className="list-decimal ml-4 mb-2 space-y-1 text-[15px]"
                            {...props}
                          >
                            {children}
                          </ol>
                        );
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>

                  {msg.isStreaming && (
                    <span className="cursor-blink text-white/70">
                      ▋
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* typing indicator bubble */}
          {typingIndicator && (
            <div className="flex justify-start animate-fade-in">
              <div className="relative rounded-2xl border border-white/10 bg-[rgba(255,255,255,0.03)] backdrop-blur-xl shadow-[0_30px_80px_rgba(0,0,0,0.85)] px-4 py-3 flex items-center gap-3 animate-float-soft">
                <div className="relative flex items-center gap-2 text-[13px] text-slate-200/80 leading-none">
                  <Loader2
                    className="animate-spin-slow text-slate-200/80"
                    size={16}
                  />
                  <span className="tracking-wide">
                    Thinking...
                  </span>
                </div>
                <div className="flex gap-1">
                  <div
                    className="w-2 h-2 bg-white/40 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "0ms" }}
                  />
                  <div
                    className="w-2 h-2 bg-white/40 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "140ms" }}
                  />
                  <div
                    className="w-2 h-2 bg-white/40 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "280ms" }}
                  />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* input bar with glass panel */}
      <div className="relative z-10 border-t border-white/10 bg-[rgba(10,10,20,0.4)] backdrop-blur-2xl shadow-[0_-40px_120px_rgba(0,0,0,1)]">
        {/* subtle light line */}
        <div className="absolute left-0 right-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-60" />

        <div className="max-w-4xl mx-auto p-4">
          <div className="flex gap-3 items-end">
            <div className="flex-1 relative">
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask me anything..."
                disabled={isStreaming}
                rows={1}
                className="w-full text-[15px] leading-[1.4] text-white/90 bg-[rgba(255,255,255,0.05)] rounded-xl px-5 py-4 focus:outline-none focus:ring-[2px] focus:ring-white/20 disabled:opacity-50 resize-none border border-white/10 transition-all duration-300 ease-glass focus:bg-[rgba(0,0,0,0.4)] focus:border-white/20 placeholder-white/30 scroll-smooth shadow-[0_20px_60px_rgba(0,0,0,0.9)]"
                style={{ minHeight: "56px", maxHeight: "200px" }}
              />

              {isStreaming && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-1">
                  <div
                    className="w-2 h-2 bg-white/50 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "0ms" }}
                  />
                  <div
                    className="w-2 h-2 bg-white/50 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "140ms" }}
                  />
                  <div
                    className="w-2 h-2 bg-white/50 rounded-full animate-bounce-soft"
                    style={{ animationDelay: "280ms" }}
                  />
                </div>
              )}
            </div>

            <button
              onClick={sendMessage}
              disabled={isStreaming || !inputValue.trim()}
              className="relative px-6 py-4 rounded-xl text-white/90 text-[15px] leading-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 ease-glass flex items-center gap-2 border border-white/10 bg-[rgba(255,255,255,0.07)] backdrop-blur-xl shadow-[0_30px_80px_rgba(0,0,0,0.9)] hover:shadow-[0_40px_120px_rgba(0,0,0,1)] hover:-translate-y-[1px] active:translate-y-0 active:shadow-[0_20px_40px_rgba(0,0,0,0.8)] focus:outline-none focus:ring-2 focus:ring-white/20"
            >
              <Send
                size={18}
                className="transition-transform duration-300 ease-glass group-hover:translate-x-[2px]"
              />
              <span className="font-medium">Send</span>
            </button>
          </div>
        </div>
      </div>

      <style>{`
        /* easing */
        .ease-glass {
          transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        }

        /* keyframes */

        /* gentle float for typing bubble */
        @keyframes floatSoft {
          0%,100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-2px) scale(1.01); }
        }
        .animate-float-soft {
          animation: floatSoft 3s cubic-bezier(0.16,1,0.3,1) infinite;
        }

        /* low-amplitude border breathing for streaming assistant bubble */
        @keyframes breatheBorder {
          0%,100% {
            box-shadow:
              0 0 20px rgba(255,255,255,0.08),
              0 30px 80px rgba(0,0,0,0.8);
            opacity: 1;
          }
          50% {
            box-shadow:
              0 0 30px rgba(255,255,255,0.18),
              0 40px 120px rgba(0,0,0,0.9);
            opacity: 1;
          }
        }
        .animate-breathe-border {
          animation: breatheBorder 3s cubic-bezier(0.16,1,0.3,1) infinite;
          border-radius: 1rem;
        }

        /* small pulse dot */
        @keyframes pulseSoft {
          0%,100% { opacity: .5; }
          50% { opacity: 1; }
        }
        .animate-pulse-soft {
          animation: pulseSoft 2s ease-in-out infinite;
        }

        /* bounce for dots */
        @keyframes bounceSoft {
          0%,100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        .animate-bounce-soft {
          animation: bounceSoft 1s cubic-bezier(0.16,1,0.3,1) infinite;
        }

        /* noise breathing behind bg spotlight */
        @keyframes softNoise {
          0%,100% { opacity: 0.07; transform: scale(1); }
          50% { opacity: 0.12; transform: scale(1.02); }
        }
        .animate-soft-noise {
          animation: softNoise 8s ease-in-out infinite;
        }

        /* appear transitions */
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fadeIn 0.45s cubic-bezier(0.16,1,0.3,1);
        }

        @keyframes fadeInDelayed {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fade-in-delayed {
          animation: fadeInDelayed 0.6s ease-out;
        }

        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(24px) scale(.98); filter: blur(4px); }
          to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
        }
        .fade-in-up {
          animation: fadeInUp 0.6s cubic-bezier(0.16,1,0.3,1) both;
        }

        /* spinner */
        @keyframes spinSlow {
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spinSlow 1.2s linear infinite;
        }

        /* cursor blink */
        @keyframes blink {
          0%,49% { opacity: 1; }
          50%,100% { opacity: 0; }
        }
        .cursor-blink {
          animation: blink 1.2s cubic-bezier(0.4,0,0.6,1) infinite;
        }

        /* prose skin */
        .prose-custom code.inline-code {
          background: rgba(255,255,255,0.07);
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.8rem;
          border: 1px solid rgba(255,255,255,0.1);
          color: #fff;
          font-family: "Courier New", monospace;
          transition: all 0.2s ease;
          box-shadow: 0 20px 50px rgba(0,0,0,0.8);
        }
        .prose-custom code.inline-code:hover {
          background: rgba(255,255,255,0.1);
          border-color: rgba(255,255,255,0.2);
        }

        .prose-custom strong {
          color: #fff !important;
          font-weight: 600;
        }
        .prose-custom em {
          color: rgba(255,255,255,0.7) !important;
        }
        .prose-custom a.link {
          color: rgba(255,255,255,0.9) !important;
          text-decoration: underline;
          text-underline-offset: 3px;
          transition: color 0.2s ease;
        }
        .prose-custom a.link:hover {
          color: #fff !important;
        }

        /* scrollbars */
        .scroll-smooth {
          scroll-behavior: smooth;
        }
        textarea::-webkit-scrollbar {
          width: 6px;
        }
        textarea::-webkit-scrollbar-track {
          background: rgba(255,255,255,0.05);
          border-radius: 3px;
        }
        textarea::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.15);
          border-radius: 3px;
          transition: background 0.2s ease;
        }
        textarea::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.3);
        }

        *::-webkit-scrollbar {
          width: 8px;
        }
        *::-webkit-scrollbar-track {
          background: rgba(0,0,0,0.6);
        }
        *::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.12);
          border-radius: 4px;
          transition: background 0.3s ease;
        }
        *::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.22);
        }
      `}</style>
    </div>
  );
}
