/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional: URL of a hospital token-display / PA controller that receives call events */
  readonly VITE_CALL_SYSTEM_URL?: string
}
