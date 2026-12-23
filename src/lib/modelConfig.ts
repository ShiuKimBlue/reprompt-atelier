import type { ModelConfig } from '@/types'

export function hasCompleteModelConfig(config?: ModelConfig | null): config is ModelConfig {
  return Boolean(config?.baseUrl.trim() && config.apiKey.trim() && config.model.trim())
}
