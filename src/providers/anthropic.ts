import Anthropic from "@anthropic-ai/sdk";
import type { AIMessage, AIProvider, AIProviderOptions } from "./base.js";

export class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";

  async complete(messages: AIMessage[], options: AIProviderOptions): Promise<string> {
    const client = new Anthropic({ apiKey: options.apiKey });

    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const response = await client.messages.create({
      model: options.model,
      max_tokens: options.maxTokens ?? 4096,
      system: systemMessage?.content,
      messages: userMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

    const block = response.content[0];
    if (!block || block.type !== "text") {
      throw new Error("Anthropic returned an empty or non-text response");
    }
    return block.text;
  }
}
