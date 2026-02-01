"use client";

import React from "react";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Send,
  Bot,
  User,
  Loader2,
  Wrench,
  Database,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolCalls?: ToolCall[];
}

interface ToolCall {
  name: string;
  input?: Record<string, unknown>;
  result?: string;
  status: "calling" | "completed";
}

const TOOL_ICONS: Record<string, React.ReactNode> = {
  list_customers: <Database className="h-3 w-3" />,
  search_customer: <Database className="h-3 w-3" />,
  get_customer_details: <Database className="h-3 w-3" />,
  create_customer: <Database className="h-3 w-3" />,
  update_customer: <Database className="h-3 w-3" />,
  delete_customer: <Trash2 className="h-3 w-3" />,
  list_billings: <Database className="h-3 w-3" />,
  create_billing: <Database className="h-3 w-3" />,
  update_billing: <Database className="h-3 w-3" />,
  delete_billing: <Trash2 className="h-3 w-3" />,
  get_summary_stats: <Database className="h-3 w-3" />,
};

const TOOL_NAMES: Record<string, string> = {
  list_customers: "Müşterileri Listele",
  search_customer: "Müşteri Ara",
  get_customer_details: "Müşteri Detayları",
  create_customer: "Müşteri Oluştur",
  update_customer: "Müşteri Güncelle",
  delete_customer: "Müşteri Sil",
  list_billings: "Faturaları Listele",
  create_billing: "Fatura Oluştur",
  update_billing: "Fatura Güncelle",
  delete_billing: "Fatura Sil",
  get_summary_stats: "İstatistikler",
};

export function AIChatPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "1",
      role: "assistant",
      content:
        'Merhaba! Ben veritabanına erişimi olan bir AI asistanıyım. Müşteri ve fatura yönetimi konusunda size yardımcı olabilirim.\n\nÖrnek komutlar:\n- "Tüm müşterileri listele"\n- "Alice adında bir müşteri ara"\n- "Yeni müşteri oluştur: Ahmet, ahmet@test.com, ABC Şirketi"\n- "Bekleyen faturaları göster"\n- "İş istatistiklerini göster"',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentToolCalls, setCurrentToolCalls] = useState<ToolCall[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, currentToolCalls]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    setCurrentToolCalls([]);

    // Prepare history for the API (last 10 messages)
    const history = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: input,
          history,
        }),
      });

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      const toolCallsForMessage: ToolCall[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk
          .split("\n")
          .filter((line) => line.startsWith("data: "));

        for (const line of lines) {
          try {
            const data = JSON.parse(line.slice(6));

            if (data.type === "tool_call") {
              const newToolCall: ToolCall = {
                name: data.tool,
                input: data.input,
                status: "calling",
              };
              toolCallsForMessage.push(newToolCall);
              setCurrentToolCalls([...toolCallsForMessage]);
            } else if (data.type === "tool_result") {
              const toolCall = toolCallsForMessage.find(
                (tc) => tc.name === data.tool && tc.status === "calling",
              );
              if (toolCall) {
                toolCall.status = "completed";
                toolCall.result = data.result;
                setCurrentToolCalls([...toolCallsForMessage]);
              }
            } else if (data.type === "complete") {
              const assistantMessage: ChatMessage = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: data.content,
                timestamp: new Date().toISOString(),
                toolCalls:
                  toolCallsForMessage.length > 0
                    ? [...toolCallsForMessage]
                    : undefined,
              };
              setMessages((prev) => [...prev, assistantMessage]);
              setCurrentToolCalls([]);
            } else if (data.type === "error") {
              const errorMessage: ChatMessage = {
                id: (Date.now() + 1).toString(),
                role: "assistant",
                content: `Hata: ${data.message}`,
                timestamp: new Date().toISOString(),
              };
              setMessages((prev) => [...prev, errorMessage]);
              setCurrentToolCalls([]);
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
    } catch (error) {
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content:
          "Bağlantı hatası. Lütfen Ollama'nın çalıştığından emin olun:\n\n1. `ollama serve` komutu ile başlatın\n2. `ollama pull mistral` ile modeli indirin",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setCurrentToolCalls([]);
    }
  }

  function clearChat() {
    setMessages([
      {
        id: "1",
        role: "assistant",
        content:
          "Merhaba! Ben veritabanına erişimi olan bir AI asistanıyım. Müşteri ve fatura yönetimi konusunda size yardımcı olabilirim.",
        timestamp: new Date().toISOString(),
      },
    ]);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Bot className="h-5 w-5 text-primary" />
        <span className="font-semibold text-foreground">AI Agent</span>
        <span className="ml-2 rounded-full bg-green-500/20 px-2 py-0.5 text-xs text-green-600">
          LangGraph + Mistral
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearChat}
          className="ml-auto text-xs text-muted-foreground"
        >
          Temizle
        </Button>
      </div>

      <ScrollArea className="flex-1 p-4" ref={scrollRef}>
        <div className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} className="space-y-2">
              <div
                className={cn(
                  "flex gap-3",
                  message.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                {message.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap">{message.content}</p>
                </div>
                {message.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>

              {/* Tool calls for this message */}
              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="ml-11 space-y-1">
                  {message.toolCalls.map((tc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-md bg-secondary/50 px-2 py-1 text-xs text-muted-foreground"
                    >
                      {TOOL_ICONS[tc.name] || <Wrench className="h-3 w-3" />}
                      <span>{TOOL_NAMES[tc.name] || tc.name}</span>
                      <span className="ml-auto text-green-600">Tamamlandı</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Current tool calls while processing */}
          {isLoading && currentToolCalls.length > 0 && (
            <div className="ml-11 space-y-1">
              {currentToolCalls.map((tc, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-md bg-secondary/50 px-2 py-1 text-xs text-muted-foreground"
                >
                  {tc.status === "calling" ? (
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  ) : (
                    TOOL_ICONS[tc.name] || <Wrench className="h-3 w-3" />
                  )}
                  <span>{TOOL_NAMES[tc.name] || tc.name}</span>
                  <span className="ml-auto">
                    {tc.status === "calling" ? (
                      <span className="text-primary">Çalışıyor...</span>
                    ) : (
                      <span className="text-green-600">Tamamlandı</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Loading indicator */}
          {isLoading && currentToolCalls.length === 0 && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Düşünüyor...</span>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      <form onSubmit={handleSubmit} className="border-t border-border p-4">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Bir şey sorun veya komut verin..."
            disabled={isLoading}
            className="flex-1"
          />
          <Button
            type="submit"
            size="icon"
            disabled={isLoading || !input.trim()}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Ollama + Mistral kullanılıyor. Lokal olarak çalışır.
        </p>
      </form>
    </div>
  );
}
