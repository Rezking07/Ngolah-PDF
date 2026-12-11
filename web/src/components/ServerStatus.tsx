import { useTranslation } from 'react-i18next'
import type { ServerState } from '../lib/server'
import { Icon } from './Icons'

export default function ServerStatus({ state, onRetry }: { state: ServerState; onRetry: () => void }) {
  const { t } = useTranslation()
  if (state === 'off') return null
  const styles: Record<Exclude<ServerState, 'off'>, string> = {
    checking: 'bg-surface-sunken text-ink-muted',
    waking: 'bg-warn-soft text-ink',
    ready: 'bg-ok-soft text-ok',
    down: 'bg-danger-soft text-danger',
    unconfigured: 'bg-danger-soft text-danger',
  }
  const spinning = state === 'checking' || state === 'waking'
  return (
    <div role="status" aria-live="polite" className={`mb-4 flex items-start gap-3 rounded-control px-4 py-3 text-sm ${styles[state]}`}>
      {spinning ? (
        <span className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      ) : (
        <Icon name={state === 'ready' ? 'check' : 'alert'} size={18} className="mt-px shrink-0" />
      )}
      <span className="flex-1">{t(`server.${state}`)}</span>
      {state === 'down' && (
        <button type="button" className="font-semibold underline" onClick={onRetry}>{t('server.retry')}</button>
      )}
    </div>
  )
}
