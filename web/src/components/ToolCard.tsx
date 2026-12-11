import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Category } from '../lib/types'
import type { ToolDef } from '../tools/registry'
import { Icon, type IconName } from './Icons'

/** Warna stopmap per kategori: [teks/ikon, latar lembut, garis tab, titik] */
export const CAT_STYLE: Record<Category, string> = {
  organize: 'bg-cat-organize/10 text-cat-organize',
  optimize: 'bg-cat-optimize/10 text-cat-optimize',
  convert: 'bg-cat-convert/[.12] text-cat-convert',
  edit: 'bg-cat-edit/10 text-cat-edit',
  security: 'bg-cat-security/10 text-cat-security',
  media: 'bg-cat-media/10 text-cat-media',
}
export const CAT_TAB: Record<Category, string> = {
  organize: 'border-cat-organize', optimize: 'border-cat-optimize', convert: 'border-cat-convert',
  edit: 'border-cat-edit', security: 'border-cat-security', media: 'border-cat-media',
}
export const CAT_DOT: Record<Category, string> = {
  organize: 'bg-cat-organize', optimize: 'bg-cat-optimize', convert: 'bg-cat-convert',
  edit: 'bg-cat-edit', security: 'bg-cat-security', media: 'bg-cat-media',
}
const CAT_HOVER: Record<Category, string> = {
  organize: 'hover:bg-cat-organize/[.06]', optimize: 'hover:bg-cat-optimize/[.06]', convert: 'hover:bg-cat-convert/[.07]',
  edit: 'hover:bg-cat-edit/[.06]', security: 'hover:bg-cat-security/[.06]', media: 'hover:bg-cat-media/[.06]',
}

export function ToolIcon({ icon, category, size = 'md' }: { icon: IconName; category: Category; size?: 'sm' | 'md' | 'lg' }) {
  const box = { sm: 'h-9 w-9', md: 'h-11 w-11', lg: 'h-14 w-14' }[size]
  const px = { sm: 18, md: 22, lg: 28 }[size]
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-control ${box} ${CAT_STYLE[category]}`}>
      <Icon name={icon} size={px} />
    </span>
  )
}

/** Satu baris alat di dalam map kategori. */
export function ToolCard({ tool }: { tool: ToolDef }) {
  const { t } = useTranslation()
  return (
    <Link
      to={`/${tool.id}`}
      className={`group flex h-full items-start gap-3.5 rounded-control px-3 py-3.5 transition-colors ${CAT_HOVER[tool.category]}`}
    >
      <ToolIcon icon={tool.icon} category={tool.category} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="text-[16px] font-bold leading-snug text-ink underline-offset-4 group-hover:underline">{t(`tools.${tool.id}.name`)}</h3>
          {tool.runsOn === 'server' && (
            <span className="text-ink-subtle" title={t('privacy.server')}>
              <Icon name="cloud" size={15} />
              <span className="sr-only">{t('privacy.server')}</span>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[14px] leading-relaxed text-ink-muted">{t(`tools.${tool.id}.desc`)}</p>
      </div>
    </Link>
  )
}
