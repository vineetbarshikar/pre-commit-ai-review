import OpenAI from "openai";
import type { AIMessage, AIProvider, AIProviderOptions } from "./base.js";

export class OpenAIProvider implements AIProvider {
  readonly name = "openai";

  async complete(messages: AIMessage[], options: AIProviderOptions): Promise<string> {
    const client = new OpenAI({ apiKey: options.apiKey });

    const response = await client.chat.completions.create({
      model: options.model,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      max_tokens: options.maxTokens ?? 4096,
      temperature: options.temperature ?? 0.2,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("OpenAI returned an empty response");
    }
    return content;
  }
}
