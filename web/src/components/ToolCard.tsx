import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Category } from '../lib/types'
import type { ToolDef } from '../tools/registry'
import { Icon, type IconName } from './Icons'

export const CAT_STYLE: Record<Category, string> = {
  organize: 'bg-cat-organize/10 text-cat-organize',
  optimize: 'bg-cat-optimize/10 text-cat-optimize',
  convert: 'bg-cat-convert/10 text-cat-convert',
  edit: 'bg-cat-edit/10 text-cat-edit',
  security: 'bg-cat-security/10 text-cat-security',
  media: 'bg-cat-media/10 text-cat-media',
}

export function ToolIcon({ icon, category, size = 'md' }: { icon: IconName; category: Category; size?: 'sm' | 'md' | 'lg' }) {
  const box = { sm: 'h-9 w-9 rounded-lg', md: 'h-12 w-12 rounded-xl', lg: 'h-16 w-16 rounded-2xl' }[size]
  const px = { sm: 18, md: 24, lg: 32 }[size]
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${CAT_STYLE[category]}`}>
      <Icon name={icon} size={px} />
    </span>
  )
}

export function ToolCard({ tool }: { tool: ToolDef }) {
  const { t } = useTranslation()
  return (
    <Link
      to={`/${tool.id}`}
      className="group relative flex h-full flex-col gap-4 rounded-card border border-line bg-surface-raised p-6 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
    >
      <div className="flex items-start justify-between">
        <ToolIcon icon={tool.icon} category={tool.category} />
        {tool.runsOn === 'server' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] font-medium text-ink-subtle" title={t('privacy.server')}>
            <Icon name="cloud" size={13} /> <span className="sr-only">{t('privacy.server')}</span>server
          </span>
        )}
      </div>
      <div>
        <h3 className="text-lg font-bold text-ink group-hover:text-brand-700">{t(`tools.${tool.id}.name`)}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{t(`tools.${tool.id}.desc`)}</p>
      </div>
    </Link>
  )
}
