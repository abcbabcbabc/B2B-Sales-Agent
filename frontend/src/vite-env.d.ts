/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API 请求前缀；开发环境默认为 /api，由 Vite 代理转发到后端 */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
