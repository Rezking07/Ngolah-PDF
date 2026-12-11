import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { formatSize, ACCEPT_ATTR, KIND_LABEL } from '../lib/files'
import type { FileKind } from '../lib/types'
import { Icon } from './Icons'

interface Props {
  accepts: FileKind[]
  multiple: boolean
  maxSize: number
  onFiles: (files: File[]) => void
  compact?: boolean
}

export default function Dropzone({ accepts, multiple, maxSize, onFiles, compact }: Props) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const depth = useRef(0)
  const accept = accepts.map((k) => ACCEPT_ATTR[k]).join(',')
  const formats = accepts.map((k) => KIND_LABEL[k]).join(', ')

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    depth.current = 0
    setOver(false)
    const files = [...e.dataTransfer.files]
    if (files.length) onFiles(files)
  }
  const dragProps = {
    onDragEnter: (e: DragEvent) => { e.preventDefault(); depth.current++; setOver(true) },
    onDragLeave: () => { if (--depth.current <= 0) setOver(false) },
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop,
  }
  const picker = (
    <input
      ref={input}
      type="file"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      accept={accept}
      multiple={multiple}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])]
        e.target.value = ''
        if (files.length) onFiles(files)
      }}
    />
  )

  if (compact) {
    return (
      <div {...dragProps} className={`flex min-h-36 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed bg-surface-raised/60 p-4 text-center transition ${over ? 'border-brand-600 bg-brand-50' : 'border-line-strong'}`}>
        <button type="button" className="btn-secondary !rounded-full !p-3" onClick={() => input.current?.click()} aria-label={t('upload.chooseMore')}>
          <Icon name="plus" />
        </button>
        <span className="text-xs text-ink-subtle">{over ? t('upload.dragActive') : t('upload.chooseMore')}</span>
        {picker}
      </div>
    )
  }

  return (
    <div
      {...dragProps}
      className={`flex flex-col items-center rounded-card border-2 border-dashed px-6 py-12 text-center shadow-card transition-colors sm:py-16 ${
        over ? 'border-brand-600 bg-brand-50' : 'border-line-strong bg-surface-raised'
      }`}
    >
      <Icon name="upload" size={30} className="mb-5 text-brand-700" />
      <button type="button" className="btn-primary btn-xl" onClick={() => input.current?.click()}>
        {t('upload.choose')}
      </button>
      <p className="mt-4 text-ink-muted">
        {t('upload.or')} {over ? t('upload.dragActive') : t('upload.drop').toLowerCase()}
      </p>
      <p className="mt-4 text-xs leading-relaxed text-ink-subtle">
        {t('upload.accepts', { formats })}
        <br />
        {t('upload.maxSize', { size: formatSize(maxSize) })}
      </p>
      {picker}
    </div>
  )
}
