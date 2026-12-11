import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readBytes, uid } from '../lib/files'
import { closePdf, openPdf, renderPage } from '../lib/pdf/render'
import type { FileItem, PageState } from '../lib/types'
import type { ToolDef } from '../tools/registry'
import { Icon } from './Icons'

type Features = NonNullable<ToolDef['pageFeatures']>

export function initialPages(count: number): PageState[] {
  return Array.from({ length: count }, (_, i) => ({ key: uid('p'), src: i, rotate: 0, deleted: false }))
}

/** Render thumbnail semua halaman satu per satu supaya UI tetap responsif. */
function useThumbs(file: FileItem) {
  const [thumbs, setThumbs] = useState<Record<number, string>>({})
  useEffect(() => {
    let alive = true
    ;(async () => {
      const doc = await openPdf(await readBytes(file))
      for (let i = 1; i <= doc.numPages && alive; i++) {
        const { url } = await renderPage(doc, i, { width: 220 })
        if (alive) setThumbs((t) => ({ ...t, [i - 1]: url }))
      }
      await closePdf(doc)
    })().catch(() => {})
    return () => {
      alive = false
    }
  }, [file])
  return thumbs
}

function PageCard({ page, number, thumb, features, onChange, onDuplicate }: {
  page: PageState; number: number; thumb?: string; features: Features
  onChange: (p: PageState) => void; onDuplicate: () => void
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.key, disabled: !features.reorder })
  const label = page.src < 0 ? t('opt.blank') : t('opt.page', { n: page.src + 1 })
  const btn = 'rounded-full bg-surface-raised p-1.5 shadow-card hover:bg-surface-sunken'
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative rounded-card border bg-surface-raised p-2.5 shadow-card ${isDragging ? 'z-10 border-brand-600 shadow-lift' : 'border-line'}`}
    >
      <div
        {...(features.reorder ? { ...attributes, ...listeners } : {})}
        aria-label={features.reorder ? `${label}. ${t('work.dragHint')}` : undefined}
        className={`flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-surface-sunken ${features.reorder ? 'cursor-grab touch-none' : ''} ${page.deleted ? 'opacity-30' : ''}`}
      >
        <div className="flex h-[85%] w-[85%] items-center justify-center transition-transform duration-300" style={{ transform: `rotate(${page.rotate}deg)` }}>
          {page.src < 0 ? (
            <div className="aspect-[3/4] h-full border border-line bg-white" />
          ) : thumb ? (
            <img src={thumb} alt="" draggable={false} className="max-h-full max-w-full bg-white object-contain shadow-card" />
          ) : (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          )}
        </div>
        {page.deleted && <Icon name="trash" size={32} className="absolute text-danger" />}
      </div>
      <p className="mt-1.5 text-center text-xs font-semibold text-ink-muted">
        <span className="mr-1 text-ink">{number}</span>
        <span className="text-ink-subtle">({label})</span>
      </p>
      <div className="absolute inset-x-0 top-1 flex justify-center gap-1 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <button type="button" className={btn} onClick={() => onChange({ ...page, rotate: page.rotate - 90 })} aria-label={`${t('opt.rotateLeft')}: ${label}`}>
          <Icon name="rotLeft" size={15} />
        </button>
        <button type="button" className={btn} onClick={() => onChange({ ...page, rotate: page.rotate + 90 })} aria-label={t('opt.rotatePage', { n: number })}>
          <Icon name="rotRight" size={15} />
        </button>
        {features.duplicate && !page.deleted && (
          <button type="button" className={btn} onClick={onDuplicate} aria-label={t('opt.duplicatePage', { n: number })}>
            <Icon name="copy" size={15} />
          </button>
        )}
        {features.delete && (
          <button type="button" className={`${btn} ${page.deleted ? 'text-ok' : 'text-danger'}`} onClick={() => onChange({ ...page, deleted: !page.deleted })}
            aria-label={page.deleted ? t('opt.restorePage', { n: number }) : t('opt.deletePage', { n: number })} aria-pressed={page.deleted}>
            <Icon name={page.deleted ? 'plus' : 'trash'} size={15} />
          </button>
        )}
      </div>
    </li>
  )
}

export default function PageGrid({ file, pages, onChange, features }: {
  file: FileItem; pages: PageState[]; onChange: (p: PageState[]) => void; features: Features
}) {
  const { t } = useTranslation()
  const thumbs = useThumbs(file)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const update = (i: number, p: PageState) => onChange(pages.map((x, k) => (k === i ? p : x)))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    onChange(arrayMove(pages, pages.findIndex((p) => p.key === active.id), pages.findIndex((p) => p.key === over.id)))
  }
  const kept = pages.filter((p) => !p.deleted).length

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={() => onChange(pages.map((p) => ({ ...p, rotate: p.rotate - 90 })))}>
          <Icon name="rotLeft" size={18} /> {t('opt.rotateAllLeft')}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onChange(pages.map((p) => ({ ...p, rotate: p.rotate + 90 })))}>
          <Icon name="rotRight" size={18} /> {t('opt.rotateAllRight')}
        </button>
        {features.blank && (
          <button type="button" className="btn-secondary" onClick={() => onChange([...pages, { key: uid('p'), src: -1, rotate: 0, deleted: false }])}>
            <Icon name="plus" size={18} /> {t('opt.addBlank')}
          </button>
        )}
        {features.delete && (
          <span className="ml-auto text-sm text-ink-muted" role="status">{t('opt.pagesKept', { kept, total: pages.length })}</span>
        )}
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={pages.map((p) => p.key)} strategy={rectSortingStrategy}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {pages.map((p, i) => (
              <PageCard
                key={p.key}
                page={p}
                number={i + 1}
                thumb={p.src >= 0 ? thumbs[p.src] : undefined}
                features={features}
                onChange={(np) => update(i, np)}
                onDuplicate={() => onChange([...pages.slice(0, i + 1), { ...p, key: uid('p') }, ...pages.slice(i + 1)])}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  )
}
