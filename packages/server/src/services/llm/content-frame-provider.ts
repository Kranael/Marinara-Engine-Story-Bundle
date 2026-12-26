// Every text request made for a rated chat starts with that world's content frame: replies, agents, summaries,
// memory, scenes and setup alike. The frame is known because the chat's key was handed out in the same scope.
import { withRememberedContentFrame } from "../generation/content-rating-context.js";
import { BaseLLMProvider, type ChatMessage, type ChatOptions } from "./base-provider.js";

export function withContentFrameProvider(provider: BaseLLMProvider): BaseLLMProvider {
  return new Proxy(provider, {
    get(target, property) {
      if (property === "chat") {
        return (messages: ChatMessage[], options: ChatOptions) =>
          target.chat(withRememberedContentFrame(messages), options);
      }
      if (property === "chatComplete") {
        return (messages: ChatMessage[], options: ChatOptions) =>
          target.chatComplete(withRememberedContentFrame(messages), options);
      }
      const value = Reflect.get(target, property, target) as unknown;
      // The class itself stays as it is: callers tell providers apart by it.
      if (property === "constructor") return value;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}
