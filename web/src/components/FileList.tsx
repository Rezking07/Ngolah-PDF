import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTranslation } from 'react-i18next'
import { formatDuration, formatSize } from '../lib/files'
import type { FileItem } from '../lib/types'
import { Icon, type IconName } from './Icons'

const KIND_ICON: Record<FileItem['kind'], IconName> = { pdf: 'file', image: 'image', word: 'word', excel: 'excel', ppt: 'ppt', video: 'video' }

function FileCard({ item, index, count, sortable, onRemove, onMove, renderThumb, onEdit }: {
  item: FileItem; index: number; count: number; sortable: boolean
  onRemove: () => void; onMove: (dir: -1 | 1) => void
  renderThumb?: (item: FileItem) => React.ReactNode
  onEdit?: (item: FileItem) => void
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !sortable })
  const style = { transform: CSS.Transform.toString(transform), transition }
  const problem = item.encrypted ? 'locked' : item.broken ? 'broken' : null

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`group relative flex flex-col rounded-card border bg-surface-raised p-3 shadow-card ${isDragging ? 'z-10 border-brand-600 shadow-lift' : 'border-line'} ${problem ? '!border-danger' : ''}`}
    >
      <div
        {...(sortable ? { ...attributes, ...listeners } : {})}
        aria-label={sortable ? `${item.name}. ${t('work.dragHint')}` : item.name}
        className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-surface-sunken ${sortable ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
      >
        {item.thumb && renderThumb ? (
          <div className="flex h-full w-full items-center justify-center p-2">{renderThumb(item)}</div>
        ) : item.thumb ? (
          <img src={item.thumb} alt="" className="max-h-full max-w-full object-contain shadow-card" draggable={false} />
        ) : problem ? (
          <Icon name={problem === 'locked' ? 'lock' : 'alert'} size={36} className="text-danger" />
        ) : item.kind === 'pdf' || item.kind === 'image' ? (
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" role="status" aria-label={t('work.loading')} />
        ) : (
          <Icon name={KIND_ICON[item.kind]} size={44} className={item.kind === 'video' ? 'text-cat-media' : 'text-cat-convert'} />
        )}
        {sortable && count > 1 && (
          <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-[11px] font-bold text-surface">{index + 1}</span>
        )}
      </div>
      <p className="mt-2 truncate text-sm font-semibold" title={item.name}>{item.name}</p>
      <p className="text-xs text-ink-subtle">
        {formatSize(item.size)}
        {item.pageCount && item.kind === 'pdf' ? ` · ${t('work.pages', { count: item.pageCount })}` : ''}
        {item.duration ? ` · ${formatDuration(item.duration)}` : ''}
      </p>
      {onEdit && item.kind === 'image' && item.imgW && !problem && (
        <button type="button" className="btn-secondary mt-2 !px-3 !py-1.5 text-xs" onClick={() => onEdit(item)}>
          <Icon name="pen" size={14} /> {t('layout.edit')}
        </button>
      )}
      {problem && (
        <p className="mt-1 text-xs font-medium text-danger">
          {problem === 'locked' ? `${t('work.locked')}. ${t('work.lockedHint')}` : t('work.broken')}
        </p>
      )}
      <div className="absolute right-2 top-2 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        {sortable && count > 1 && (
          <>
            <button type="button" className="rounded-full bg-surface-raised p-1.5 shadow-card hover:bg-surface-sunken disabled:opacity-30" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`${t('work.moveUp')}: ${item.name}`}>
              <Icon name="left" size={14} />
            </button>
            <button type="button" className="rounded-full bg-surface-raised p-1.5 shadow-card hover:bg-surface-sunken disabled:opacity-30" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`${t('work.moveDown')}: ${item.name}`}>
              <Icon name="left" size={14} className="rotate-180" />
            </button>
          </>
        )}
        <button type="button" className="rounded-full bg-surface-raised p-1.5 text-danger shadow-card hover:bg-danger-soft" onClick={onRemove} aria-label={t('work.remove', { name: item.name })}>
          <Icon name="x" size={14} />
        </button>
      </div>
    </li>
  )
}

export default function FileList({ files, onChange, sortable, children, renderThumb, onEdit }: {
  files: FileItem[]; onChange: (f: FileItem[]) => void; sortable: boolean; children?: React.ReactNode
  renderThumb?: (item: FileItem) => React.ReactNode
  onEdit?: (item: FileItem) => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = files.findIndex((f) => f.id === active.id)
    const to = files.findIndex((f) => f.id === over.id)
    onChange(arrayMove(files, from, to))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={files.map((f) => f.id)} strategy={rectSortingStrategy}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {files.map((f, i) => (
            <FileCard
              key={f.id}
              item={f}
              index={i}
              count={files.length}
              sortable={sortable}
              onRemove={() => onChange(files.filter((x) => x.id !== f.id))}
              onMove={(d) => onChange(arrayMove(files, i, i + d))}
              renderThumb={f.kind === 'image' ? renderThumb : undefined}
              onEdit={onEdit}
            />
          ))}
          {children && <li>{children}</li>}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
