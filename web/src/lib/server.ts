import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_SERVER_FILE, SERVER_URL } from '../config'

export type ServerState = 'off' | 'unconfigured' | 'checking' | 'waking' | 'ready' | 'down'

export class ServerError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function ping(timeoutMs: number): Promise<boolean> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${SERVER_URL}/health`, { signal: ctrl.signal, cache: 'no-store' })
    if (!res.ok) return false
    const body = await res.json().catch(() => null)
    return !!body?.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Status server konversi. Server gratis bisa tidur; kita ping berulang
 * sampai siap (maks. ~2 menit) supaya pengguna melihat status yang jujur.
 */
export function useServerStatus(active: boolean) {
  const [state, setState] = useState<ServerState>(active ? (SERVER_URL ? 'checking' : 'unconfigured') : 'off')
  const run = useRef(0)

  const check = useCallback(async () => {
    if (!active) return setState('off')
    if (!SERVER_URL) return setState('unconfigured')
    const id = ++run.current
    setState('checking')
    const started = Date.now()
    let first = true
    while (run.current === id) {
      if (await ping(first ? 6000 : 15000)) {
        if (run.current === id) setState('ready')
        return
      }
      if (run.current !== id) return
      first = false
      if (Date.now() - started > 120_000) return setState('down')
      setState('waking')
      await new Promise((r) => setTimeout(r, 4000))
    }
  }, [active])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memulai polling status
    void check()
    return () => {
      run.current++
    }
  }, [check])

  return { state, retry: check }
}

function filenameFrom(res: Response, fallback: string) {
  const cd = res.headers.get('Content-Disposition') ?? ''
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i)
  if (star) return decodeURIComponent(star[1])
  const plain = cd.match(/filename="?([^";]+)"?/i)
  return plain ? plain[1] : fallback
}

export async function postFile(
  path: string,
  file: File,
  fields: Record<string, string> = {},
  fallbackName = 'result',
): Promise<{ blob: Blob; name: string; headers: Headers }> {
  if (!SERVER_URL) throw new ServerError('unconfigured', 0)
  if (file.size > MAX_SERVER_FILE) throw new ServerError('too-big', 413)
  const form = new FormData()
  form.append('file', file, file.name)
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 5 * 60_000)
  let res: Response
  try {
    res = await fetch(`${SERVER_URL}${path}`, { method: 'POST', body: form, signal: ctrl.signal })
  } catch {
    throw new ServerError('network', 0)
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ServerError(body?.detail ?? `HTTP ${res.status}`, res.status)
  }
  return { blob: await res.blob(), name: filenameFrom(res, fallbackName), headers: res.headers }
}
