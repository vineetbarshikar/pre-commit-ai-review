import { GoogleGenerativeAI } from "@google/generative-ai";
import type { AIMessage, AIProvider, AIProviderOptions } from "./base.js";

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";

  async complete(messages: AIMessage[], options: AIProviderOptions): Promise<string> {
    const genAI = new GoogleGenerativeAI(options.apiKey);

    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const model = genAI.getGenerativeModel({
      model: options.model,
      generationConfig: {
        maxOutputTokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.2,
      },
      // systemInstruction must be a Content object, not a plain string
      ...(systemMessage && {
        systemInstruction: {
          role: "system",
          parts: [{ text: systemMessage.content }],
        },
      }),
    });

    // Use generateContent for single-turn code review (simpler and more reliable than startChat)
    const contents = userMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const result = await model.generateContent({ contents });
    const text = result.response.text();

    if (!text) {
      throw new Error("Gemini returned an empty response");
    }
    return text;
  }
}
