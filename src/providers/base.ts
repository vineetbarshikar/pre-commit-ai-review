export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIProviderOptions {
  model: string;
  apiKey: string;
  maxTokens?: number;
  temperature?: number;
}

export interface AIProvider {
  readonly name: string;
  complete(messages: AIMessage[], options: AIProviderOptions): Promise<string>;
}
