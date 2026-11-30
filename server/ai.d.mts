import type { IncomingMessage, ServerResponse } from 'node:http'

export interface AIConfig {
  sarvamKey?: string
  sarvamSttModel: string
  sarvamSttMode: string
  sarvamTtsModel: string
  sarvamTtsSpeaker: string
  geminiKey?: string
  geminiModel: string
  geminiFallbacks: string[]
  sarvamUrl: string
  geminiUrl: string
}

export function readConfig(env: Record<string, string | undefined>): AIConfig
export function createAIHandler(
  env: Record<string, string | undefined>,
): (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>
