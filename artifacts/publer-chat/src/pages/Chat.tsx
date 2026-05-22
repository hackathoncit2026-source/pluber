import { useState, useRef, useEffect, useCallback } from "react";
import { useSendChatMessage } from "@workspace/api-client-react";

interface Message {
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
  timestamp: string;
}

function formatTime(date: Date): string {
  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: `Hi! I'm your Publer AI Assistant.

I can help you with:
• View your connected social accounts and follower counts
• Schedule posts to any of your accounts
• Browse your published or scheduled posts
• Check detailed analytics for any post
• View your profile and workspace info

What would you like to do today?`,
  timestamp: formatTime(new Date()),
};

const QUICK_ACTIONS = [
  { label: "My Accounts", text: "Show me all my connected social media accounts" },
  { label: "Scheduled Posts", text: "List all my scheduled posts" },
  { label: "Published Posts", text: "Show my published posts" },
  { label: "My Profile", text: "Who am I logged in as and what workspace am I in?" },
  { label: "Schedule Post", text: "Schedule a post saying 'Hello from Publer AI!' for tomorrow at 10 AM" },
];

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [conversationHistory, setConversationHistory] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const sendChatMessage = useSendChatMessage();

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const autoResize = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 130) + "px";
  }, []);

  const handleSend = useCallback(async () => {
    if (isLoading) return;
    const text = input.trim();
    if (!text) return;

    const now = formatTime(new Date());
    const userMsg: Message = { role: "user", content: text, timestamp: now };
    setMessages((prev) => [...prev, userMsg]);
    const newHistory = [...conversationHistory, { role: "user", content: text }];
    setConversationHistory(newHistory);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setIsLoading(true);

    try {
      const result = await sendChatMessage.mutateAsync({ data: { messages: newHistory } });
      const reply = (result as { reply: string }).reply;
      const assistantMsg: Message = {
        role: "assistant",
        content: reply,
        timestamp: formatTime(new Date()),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setConversationHistory((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      const errorMsg: Message = {
        role: "assistant",
        content: "Network error. Please check the server and try again.",
        isError: true,
        timestamp: formatTime(new Date()),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  }, [isLoading, input, conversationHistory, sendChatMessage]);

  const handleQuickAction = (text: string) => {
    setInput(text);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="publer-bg flex items-center justify-center" style={{ height: "100vh", overflow: "hidden" }}>
      <div
        className="chat-container flex flex-col w-full"
        style={{
          maxWidth: 820,
          height: "calc(100vh - 32px)",
          margin: "16px auto",
          borderRadius: 20,
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "22px 28px 18px",
            borderBottom: "1px solid rgba(167,139,250,0.15)",
            flexShrink: 0,
            background: "rgba(0,0,0,0.15)",
          }}
        >
          <div className="header-title-gradient" style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.3px" }}>
            ✨ Publer AI Assistant
          </div>
          <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 3 }}>
            <span
              className="status-dot inline-block rounded-full"
              style={{ width: 7, height: 7, background: "#4ade80", marginRight: 6 }}
            />
            Your AI-powered social media manager
          </div>
        </div>

        {/* Messages */}
        <div
          className="messages-area flex flex-col gap-3.5"
          style={{ flex: 1, overflowY: "auto", padding: "24px 28px", scrollBehavior: "smooth" }}
        >
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`message-fade-up flex flex-col ${msg.role === "user" ? "items-end self-end" : "items-start self-start"}`}
              style={{ maxWidth: "78%" }}
              data-testid={`message-${msg.role}-${idx}`}
            >
              {msg.role === "user" ? (
                <div
                  className="user-bubble"
                  style={{ padding: "13px 17px", fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "white" }}
                >
                  {msg.content}
                </div>
              ) : (
                <div
                  className={msg.isError ? "error-bubble" : "assistant-bubble"}
                  style={{ padding: "13px 17px", fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", color: msg.isError ? "#f87171" : "#f1f5f9" }}
                >
                  {msg.content}
                </div>
              )}
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", marginTop: 4, padding: "0 4px" }}>
                {msg.timestamp}
              </div>
            </div>
          ))}

          {/* Typing indicator */}
          {isLoading && (
            <div
              className="assistant-bubble message-fade-up flex items-center self-start"
              style={{ padding: "14px 18px", gap: 5 }}
              data-testid="typing-indicator"
            >
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick actions */}
        <div style={{ padding: "10px 28px 0", display: "flex", gap: 8, flexWrap: "wrap", flexShrink: 0 }}>
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              className="quick-btn"
              onClick={() => handleQuickAction(action.text)}
              data-testid={`quick-action-${action.label.toLowerCase().replace(/\s+/g, "-")}`}
            >
              {action.label}
            </button>
          ))}
        </div>

        {/* Input area */}
        <div
          style={{
            padding: "14px 28px 20px",
            borderTop: "1px solid rgba(167,139,250,0.15)",
            display: "flex",
            gap: 10,
            alignItems: "flex-end",
            flexShrink: 0,
            background: "rgba(0,0,0,0.1)",
          }}
        >
          <textarea
            ref={textareaRef}
            className="chat-input"
            rows={1}
            placeholder="Ask me to schedule a post, check analytics, list accounts..."
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              autoResize();
            }}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            style={{ flex: 1, padding: "13px 16px", fontSize: 14, minHeight: 48, maxHeight: 130, overflowY: "auto" }}
            data-testid="input-message"
          />
          <button
            className="send-btn"
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            style={{ padding: "13px 22px", fontSize: 14 }}
            data-testid="button-send"
          >
            {isLoading ? "..." : "Send ↑"}
          </button>
        </div>
      </div>
    </div>
  );
}
