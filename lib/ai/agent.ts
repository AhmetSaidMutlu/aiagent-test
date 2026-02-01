import { ChatOllama } from "@langchain/ollama";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { HumanMessage, AIMessage, BaseMessage } from "@langchain/core/messages";
import { allTools } from "./tools";

// Default model - use smaller model for low RAM systems
// You can override with OLLAMA_MODEL environment variable
const DEFAULT_MODEL = "qwen2.5:3b"; // ~2GB RAM, good for tool calling

// Ollama model instance
function createModel() {
  return new ChatOllama({
    model: process.env.OLLAMA_MODEL || DEFAULT_MODEL,
    baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
    temperature: 0.3, // Lower temperature for more consistent tool calling
    numCtx: 2048, // Reduced context window to save memory
  });
}

// System prompt for the agent
const SYSTEM_PROMPT = `Sen bir iş yönetim asistanısın. Kullanıcılara müşteri ve fatura yönetimi konusunda yardımcı oluyorsun.

Yeteneklerin:
- Müşterileri listeleme, arama, oluşturma, güncelleme ve silme
- Faturaları listeleme, oluşturma, güncelleme ve silme
- İş istatistiklerini görüntüleme

Kurallar:
1. Her zaman önce mevcut verileri kontrol et (örn. silmeden önce müşteriyi ara)
2. Silme işlemlerinde kullanıcıya onay iste
3. Türkçe yanıt ver
4. Kısa ve öz cevaplar ver
5. Hata durumlarında açıklayıcı mesajlar ver

Mevcut tool'ların:
- list_customers: Tüm müşterileri listeler
- search_customer: Müşteri arar (isim, email veya şirket)
- get_customer_details: Müşteri detaylarını getirir
- create_customer: Yeni müşteri oluşturur
- update_customer: Müşteri bilgilerini günceller
- delete_customer: Müşteri siler
- list_billings: Faturaları listeler
- create_billing: Yeni fatura oluşturur
- update_billing: Fatura günceller
- delete_billing: Fatura siler
- get_summary_stats: İş özeti istatistiklerini getirir`;

// Create the ReAct agent
export function createAgent() {
  const model = createModel();

  const agent = createReactAgent({
    llm: model,
    tools: allTools,
    messageModifier: SYSTEM_PROMPT,
  });

  return agent;
}

// Message history type
export interface ChatHistory {
  role: "user" | "assistant";
  content: string;
}

// Convert chat history to LangChain messages
export function convertToLangChainMessages(
  history: ChatHistory[],
): BaseMessage[] {
  return history.map((msg) => {
    if (msg.role === "user") {
      return new HumanMessage(msg.content);
    }
    return new AIMessage(msg.content);
  });
}

// Run the agent with a message
export async function runAgent(
  message: string,
  history: ChatHistory[] = [],
  onToolCall?: (toolName: string, toolInput: Record<string, unknown>) => void,
  onToolResult?: (toolName: string, result: string) => void,
): Promise<string> {
  const agent = createAgent();

  // Convert history to LangChain messages
  const messages = convertToLangChainMessages(history);
  messages.push(new HumanMessage(message));

  try {
    // Stream the agent execution
    const stream = await agent.stream({ messages }, { streamMode: "values" });

    let finalResponse = "";
    const processedToolCalls = new Set<string>();

    for await (const chunk of stream) {
      const lastMessage = chunk.messages[chunk.messages.length - 1];

      // Check for tool calls
      if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
        for (const toolCall of lastMessage.tool_calls) {
          const callId = `${toolCall.name}-${JSON.stringify(toolCall.args)}`;
          if (!processedToolCalls.has(callId)) {
            processedToolCalls.add(callId);
            if (onToolCall) {
              onToolCall(
                toolCall.name,
                toolCall.args as Record<string, unknown>,
              );
            }
          }
        }
      }

      // Check for tool results
      if (lastMessage._getType() === "tool") {
        const toolMessage = lastMessage as unknown as {
          name: string;
          content: string;
        };
        if (onToolResult) {
          onToolResult(toolMessage.name, toolMessage.content);
        }
      }

      // Get final AI response
      if (
        lastMessage._getType() === "ai" &&
        typeof lastMessage.content === "string"
      ) {
        finalResponse = lastMessage.content;
      }
    }

    return finalResponse || "İşlem tamamlandı.";
  } catch (error) {
    if (error instanceof Error) {
      const errorMsg = error.message.toLowerCase();

      const modelName = process.env.OLLAMA_MODEL || DEFAULT_MODEL;

      // Check if Ollama is not running
      if (
        errorMsg.includes("econnrefused") ||
        errorMsg.includes("fetch failed") ||
        errorMsg.includes("connection refused")
      ) {
        throw new Error(
          "Ollama'ya bağlanılamıyor. Lütfen Ollama'nın çalıştığından emin olun:\n\n" +
            "1. Yeni terminal aç ve çalıştır: ollama serve\n" +
            `2. Başka terminal aç ve modeli indir: ollama pull ${modelName}`,
        );
      }

      // Check if model is not found
      if (
        errorMsg.includes("not found") ||
        errorMsg.includes("404") ||
        (errorMsg.includes("model") && errorMsg.includes("pull"))
      ) {
        throw new Error(
          `Model bulunamadı. Lütfen modeli indirin:\n\n` +
            `Terminal'de çalıştır: ollama pull ${modelName}\n\n` +
            "İndirme tamamlandıktan sonra tekrar deneyin.",
        );
      }

      // Check for OOM / killed process
      if (
        errorMsg.includes("killed") ||
        errorMsg.includes("oom") ||
        errorMsg.includes("memory")
      ) {
        throw new Error(
          "Model bellek yetersizliği nedeniyle sonlandırıldı.\n\n" +
            "Daha küçük bir model deneyin:\n" +
            "ollama pull qwen2.5:1.5b\n\n" +
            "Veya diğer uygulamaları kapatarak RAM boşaltın.",
        );
      }

      throw error;
    }
    throw new Error("Bilinmeyen bir hata oluştu.");
  }
}
