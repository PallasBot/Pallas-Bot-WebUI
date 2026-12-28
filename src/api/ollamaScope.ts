// Scoped requests must never silently accept a legacy global response.
export function requireOllamaScope<T extends { provider_id?: string | null }>(
  value: T,
  providerId?: string,
): T {
  if (providerId !== undefined && value?.provider_id !== providerId) {
    throw new Error("当前 Bot 未确认所选 Ollama 实例；更新 Bot 后重试");
  }
  return value;
}

export function ollamaScopeParams(providerId?: string) {
  return providerId === undefined ? {} : { params: { provider_id: providerId } };
}
