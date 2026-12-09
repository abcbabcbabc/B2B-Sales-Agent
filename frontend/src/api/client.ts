/**
 * axios 实例与统一错误处理。
 * 响应拦截器负责把后端 400 / 422 响应中的 detail 提取成 ApiError，
 * 供页面直接展示业务提示（如引用校验失败、非法状态迁移）。
 */

import axios, { AxiosError, type AxiosResponse } from 'axios'

/** 统一的接口错误：status 为 HTTP 状态码，detail 为可直接展示的提示文案 */
export class ApiError extends Error {
  readonly status: number
  readonly detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

/**
 * 从 FastAPI 错误响应中提取可读的 detail。
 * - 业务异常（HTTPException）detail 为字符串；
 * - 参数校验异常（422）detail 为数组，拼接成可读文本。
 */
function extractDetail(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') {
    return fallback
  }

  const detail = (data as { detail?: unknown }).detail
  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    const messages = detail.map((item) => {
      if (item && typeof item === 'object') {
        const record = item as { loc?: unknown; msg?: unknown }
        const loc = Array.isArray(record.loc) ? record.loc.join('.') : ''
        const msg = typeof record.msg === 'string' ? record.msg : ''
        return loc ? `${loc}: ${msg}` : msg
      }
      return String(item)
    })
    const merged = messages.filter(Boolean).join('；')
    return merged || fallback
  }

  return fallback
}

/** 各状态码的兜底文案 */
function fallbackMessage(status: number): string {
  if (status === 400) {
    return '请求被拒绝，请检查状态迁移是否合法'
  }
  if (status === 422) {
    return '草稿引用校验失败，已阻断'
  }
  if (status === 404) {
    return '线索不存在或已被移除'
  }
  return `请求失败（HTTP ${status}）`
}

const client = axios.create({
  // 开发环境走 Vite 代理 /api，生产环境可通过 VITE_API_BASE_URL 指定完整地址
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

client.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => {
    // 后端有响应：提取 400 / 422 等状态码中的 detail
    if (error.response) {
      const { status, data } = error.response
      return Promise.reject(
        new ApiError(status, extractDetail(data, fallbackMessage(status))),
      )
    }

    // 请求超时
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new ApiError(0, '请求超时，请稍后重试'))
    }

    // 网络异常（后端未启动、代理不可达等）
    return Promise.reject(
      new ApiError(0, '网络异常，请确认后端服务已启动（默认 http://localhost:8000）'),
    )
  },
)

export default client
