import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icons'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <span className="mb-6 inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-50 text-brand-700">
        <Icon name="file" size={40} />
      </span>
      <h1 className="text-3xl font-extrabold">{t('notFound.title')}</h1>
      <p className="mt-3 text-ink-muted">{t('notFound.body')}</p>
      <Link to="/" className="btn-primary mt-8">{t('notFound.home')}</Link>
    </div>
  )
}
