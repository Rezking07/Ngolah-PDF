import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icons'
import { ToolIcon } from '../components/ToolCard'
import { VISIBLE_TOOLS } from '../tools/registry'

export default function About() {
  const { t } = useTranslation()
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t('about.title')}</h1>
      <p className="mt-4 text-lg text-ink-muted">{t('about.intro')}</p>

      <h2 className="mt-10 text-xl font-bold">{t('about.whereTitle')}</h2>
      <p className="mt-3 leading-relaxed text-ink-muted">{t('about.whereBody')}</p>

      <div className="card mt-6 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-sunken text-xs uppercase tracking-wide text-ink-subtle">
            <tr>
              <th scope="col" className="px-4 py-3">{t('about.tool')}</th>
              <th scope="col" className="px-4 py-3">{t('about.where')}</th>
            </tr>
          </thead>
          <tbody>
            {VISIBLE_TOOLS.map((tool) => (
              <tr key={tool.id} className="border-t border-line">
                <td className="px-4 py-2.5">
                  <Link to={`/${tool.id}`} className="flex items-center gap-3 font-semibold hover:text-brand-700">
                    <ToolIcon icon={tool.icon} category={tool.category} size="sm" />
                    {t(`tools.${tool.id}.name`)}
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name={tool.runsOn === 'browser' ? 'device' : 'cloud'} size={16} />
                    {t(tool.runsOn === 'browser' ? 'privacy.browser' : 'privacy.server')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-xl font-bold">{t('about.notTitle')}</h2>
      <p className="mt-3 leading-relaxed text-ink-muted">{t('about.notBody')}</p>
      <p className="mt-10 text-sm text-ink-subtle">{t('about.credits')}</p>
    </article>
  )
}
