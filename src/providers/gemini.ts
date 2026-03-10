import { GoogleGenerativeAI } from "@google/generative-ai";
import type { AIMessage, AIProvider, AIProviderOptions } from "./base.js";

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";

  async complete(messages: AIMessage[], options: AIProviderOptions): Promise<string> {
    const genAI = new GoogleGenerativeAI(options.apiKey);
    const model = genAI.getGenerativeModel({
      model: options.model,
      generationConfig: {
        maxOutputTokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.2,
      },
    });

    const systemMessage = messages.find((m) => m.role === "system");
    const conversationMessages = messages.filter((m) => m.role !== "system");

    // Build history from all messages except the last user message
    const lastMessage = conversationMessages[conversationMessages.length - 1];
    const historyMessages = conversationMessages.slice(0, -1);

    const history = historyMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const chat = model.startChat({
      history,
      systemInstruction: systemMessage?.content,
    });

    const result = await chat.sendMessage(lastMessage?.content ?? "");
    const text = result.response.text();

    if (!text) {
      throw new Error("Gemini returned an empty response");
    }
    return text;
  }
}
