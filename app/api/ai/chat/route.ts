import { runAgent, ChatHistory } from "@/lib/ai/agent";

export async function POST(request: Request) {
  const { message, history = [] } = (await request.json()) as {
    message: string;
    history?: ChatHistory[];
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(data: object) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      }

      try {
        sendEvent({ type: "start" });

        const response = await runAgent(
          message,
          history,
          // onToolCall callback
          (toolName, toolInput) => {
            sendEvent({
              type: "tool_call",
              tool: toolName,
              input: toolInput,
            });
          },
          // onToolResult callback
          (toolName, result) => {
            sendEvent({
              type: "tool_result",
              tool: toolName,
              result: result.substring(0, 500), // Truncate long results
            });
          },
        );

        sendEvent({
          type: "complete",
          content: response,
        });
      } catch (error) {
        sendEvent({
          type: "error",
          message: error instanceof Error ? error.message : "Bir hata oluştu",
        });
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
