import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fileToPng, type PngResult, textToPng } from '../lib/canvas'
import { readBytes, uid } from '../lib/files'
import { closePdf, openPdf, renderPage } from '../lib/pdf/render'
import type { FileItem, Placement } from '../lib/types'
import { ColorPicker } from '../tools/options'
import { Icon } from './Icons'
import SignatureModal from './SignatureModal'

interface PageView {
  url: string
  /** ukuran tampilan dalam point (sudah termasuk rotasi halaman) */
  w: number
  h: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const TEXT_FONT = 'Helvetica, Arial, sans-serif'

function usePages(file: FileItem) {
  const [pages, setPages] = useState<(PageView | null)[]>([])
  useEffect(() => {
    let alive = true
    ;(async () => {
      const doc = await openPdf(await readBytes(file))
      if (!alive) return
      setPages(Array(doc.numPages).fill(null))
      for (let i = 1; i <= doc.numPages && alive; i++) {
        const r = await renderPage(doc, i, { width: 1000, quality: 0.85 })
        if (alive) setPages((p) => p.map((x, k) => (k === i - 1 ? { url: r.url, w: r.width, h: r.height } : x)))
      }
      await closePdf(doc)
    })().catch(() => {})
    return () => {
      alive = false
    }
  }, [file])
  return pages
}

function TextModal({ open, initial, onClose, onSave }: {
  open: boolean; initial?: { text: string; color: string }
  onClose: () => void; onSave: (text: string, color: string) => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [color, setColor] = useState('#111827')
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) {
      setText(initial?.text ?? '')
      setColor(initial?.color ?? '#111827')
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open, initial])
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-labelledby={`${id}-t`}
      className="w-[min(30rem,calc(100vw-2rem))] rounded-[1.25rem] border border-line bg-surface-raised p-5 text-ink shadow-lift backdrop:bg-black/50">
      <h2 id={`${id}-t`} className="mb-4 text-lg font-bold">{t('editor.addText')}</h2>
      <label className="label" htmlFor={id}>{t('editor.textValue')}</label>
      <textarea id={id} rows={3} className="field mb-4" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} autoFocus />
      <ColorPicker label={t('opt.color')} value={color} onChange={setColor} colors={['#111827', '#1d3fa8', '#c81e1e', '#0f766e']} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>{t('signature.cancel')}</button>
        <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => onSave(text.trim(), color)}>{t('signature.use')}</button>
      </div>
    </dialog>
  )
}

export default function PageEditor({ file, placements, onChange, mode }: {
  file: FileItem; placements: Placement[]; onChange: (p: Placement[]) => void; mode: 'sign' | 'edit'
}) {
  const { t } = useTranslation()
  const pages = usePages(file)
  const [active, setActive] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [sigOpen, setSigOpen] = useState(false)
  const [textEdit, setTextEdit] = useState<{ id?: string; text: string; color: string } | null>(null)
  const pageRefs = useRef<(HTMLDivElement | null)[]>([])
  const imgInput = useRef<HTMLInputElement>(null)
  const latest = useRef(placements)
  useLayoutEffect(() => {
    latest.current = placements
  }, [placements])

  // halaman yang paling terlihat menjadi tujuan objek baru
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const best = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (best) setActive(Number((best.target as HTMLElement).dataset.page))
      },
      { threshold: [0.25, 0.5, 0.75] },
    )
    pageRefs.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [pages.length])

  const add = (png: PngResult, kind: Placement['kind'], extra: Partial<Placement> = {}) => {
    const view = pages[active] ?? pages.find(Boolean)
    if (!view) return
    const ratio = png.height / png.width
    let wPt: number
    if (kind === 'text') {
      const lines = (extra.text ?? '').split('\n').length
      wPt = (lines * 16) / ratio
    } else if (kind === 'signature') wPt = Math.min(180, view.w * 0.35)
    else wPt = view.w * 0.4
    wPt = Math.min(wPt, view.w * 0.9)
    const w = wPt / view.w
    const h = (wPt * ratio) / view.h
    const p: Placement = {
      id: uid('o'), page: active, kind, src: png.url, x: 0.5 - w / 2, y: clamp(kind === 'signature' ? 0.72 : 0.45, 0, 1 - h), w, h, ...extra,
    }
    commit([...latest.current, p])
    setSelected(p.id)
  }

  const commit = (next: Placement[]) => {
    latest.current = next
    onChange(next)
  }
  const update = (id: string, patch: Partial<Placement>) =>
    commit(latest.current.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const remove = (id: string) => {
    commit(latest.current.filter((p) => p.id !== id))
    setSelected(null)
  }
  const copyToAll = (p: Placement) => {
    const copies = pages.map((_, i) => i).filter((i) => i !== p.page).map((i) => ({ ...p, id: uid('o'), page: i }))
    commit([...latest.current, ...copies])
  }

  const saveText = async (text: string, color: string) => {
    const png = await textToPng(text, color, TEXT_FONT)
    const editing = textEdit?.id
    setTextEdit(null)
    if (!png) return
    if (editing) {
      const old = latest.current.find((p) => p.id === editing)
      if (old) {
        const view = pages[old.page]!
        const h = old.h
        const w = (h * view.h * (png.width / png.height)) / view.w
        update(editing, { src: png.url, text, color, w: Math.min(w, 1 - old.x) })
      }
    } else add(png, 'text', { text, color })
  }

  /* ---- seret & ubah ukuran ---- */
  const startDrag = (e: React.PointerEvent, p: Placement, resize: boolean) => {
    e.preventDefault()
    e.stopPropagation()
    setSelected(p.id)
    const box = pageRefs.current[p.page]!.getBoundingClientRect()
    const sx = e.clientX
    const sy = e.clientY
    const start = { ...p }
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / box.width
      const dy = (ev.clientY - sy) / box.height
      if (resize) {
        const w = clamp(start.w + dx, 0.03, 1 - start.x)
        const s = w / start.w
        const h = start.h * s
        if (start.y + h <= 1) update(p.id, { w, h })
      } else {
        update(p.id, { x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) })
      }
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  const onKey = (e: React.KeyboardEvent, p: Placement) => {
    const step = e.shiftKey ? 0.05 : 0.005
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (moves[e.key]) {
      e.preventDefault()
      const [dx, dy] = moves[e.key]
      update(p.id, { x: clamp(p.x + dx, 0, 1 - p.w), y: clamp(p.y + dy, 0, 1 - p.h) })
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      remove(p.id)
    } else if ((e.key === '+' || e.key === '-') && p.kind !== 'text') {
      const s = e.key === '+' ? 1.1 : 0.9
      const w = clamp(p.w * s, 0.03, 1 - p.x)
      const h = p.h * (w / p.w)
      if (p.y + h <= 1) update(p.id, { w, h })
    }
  }

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-1 mb-4 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface-raised/95 p-2 shadow-card backdrop-blur">
        <button type="button" className={mode === 'sign' ? 'btn-primary' : 'btn-secondary'} onClick={() => setSigOpen(true)}>
          <Icon name="sign" size={18} /> {t('editor.addSignature')}
        </button>
        <button type="button" className={mode === 'edit' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTextEdit({ text: '', color: '#111827' })}>
          <Icon name="text" size={18} /> {t('editor.addText')}
        </button>
        <button type="button" className="btn-secondary" onClick={() => imgInput.current?.click()}>
          <Icon name="image" size={18} /> {t('editor.addImage')}
        </button>
        <input ref={imgInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) add(await fileToPng(f), 'image')
          }} />
        <span className="ml-auto px-2 text-xs text-ink-subtle" aria-live="polite">
          {t('editor.targetPage')}: <strong className="text-ink">{active + 1}</strong> / {pages.length || '…'} · {t('editor.objects', { count: placements.length })}
        </span>
      </div>
      <p className="mb-4 text-sm text-ink-muted">{t('editor.hint')}</p>

      <div className="mx-auto flex max-w-3xl flex-col gap-6" onPointerDown={() => setSelected(null)}>
        {pages.map((view, i) => (
          <div key={i}>
            <div
              ref={(el) => { pageRefs.current[i] = el }}
              data-page={i}
              onPointerDown={() => setActive(i)}
              className={`relative bg-white shadow-lift ring-2 ${active === i ? 'ring-brand-500' : 'ring-transparent'}`}
              style={{ aspectRatio: view ? `${view.w} / ${view.h}` : '1 / 1.414' }}
            >
              {view ? (
                <img src={view.url} alt={t('opt.page', { n: i + 1 })} className="absolute inset-0 h-full w-full select-none" draggable={false} />
              ) : (
                <div className="absolute inset-0 animate-pulse bg-surface-sunken" />
              )}
              {placements.filter((p) => p.page === i).map((p) => {
                const isSel = selected === p.id
                return (
                  <div
                    key={p.id}
                    tabIndex={0}
                    role="group"
                    aria-label={t('editor.object', { n: i + 1 })}
                    onPointerDown={(e) => startDrag(e, p, false)}
                    onFocus={() => setSelected(p.id)}
                    onKeyDown={(e) => onKey(e, p)}
                    onDoubleClick={() => p.kind === 'text' && setTextEdit({ id: p.id, text: p.text ?? '', color: p.color ?? '#111827' })}
                    className={`absolute cursor-move touch-none outline-none ${isSel ? 'ring-2 ring-brand-600' : 'hover:ring-1 hover:ring-brand-500'}`}
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.w * 100}%`, height: `${p.h * 100}%` }}
                  >
                    <img src={p.src} alt="" className="pointer-events-none h-full w-full select-none" draggable={false} />
                    {isSel && (
                      <>
                        <span
                          onPointerDown={(e) => startDrag(e, p, true)}
                          className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-brand-600 shadow"
                          aria-hidden="true"
                        />
                        <div className="absolute -top-11 left-1/2 flex -translate-x-1/2 gap-1 whitespace-nowrap rounded-control bg-ink p-1 shadow-lift" onPointerDown={(e) => e.stopPropagation()}>
                          {p.kind === 'text' && (
                            <button type="button" className="rounded px-2 py-1 text-xs font-semibold text-surface hover:bg-white/10"
                              onClick={() => setTextEdit({ id: p.id, text: p.text ?? '', color: p.color ?? '#111827' })}>
                              {t('editor.edit')}
                            </button>
                          )}
                          {pages.length > 1 && (
                            <button type="button" className="rounded px-2 py-1 text-xs font-semibold text-surface hover:bg-white/10" onClick={() => copyToAll(p)}>
                              {t('editor.duplicateAll')}
                            </button>
                          )}
                          <button type="button" className="rounded px-2 py-1 text-xs font-semibold text-red-300 hover:bg-white/10" onClick={() => remove(p.id)}>
                            {t('editor.delete')}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="mt-2 text-center text-xs text-ink-subtle">{i + 1} / {pages.length}</p>
          </div>
        ))}
      </div>

      <SignatureModal open={sigOpen} onClose={() => setSigOpen(false)} onUse={(png) => { setSigOpen(false); add(png, 'signature') }} />
      <TextModal open={!!textEdit} initial={textEdit ?? undefined} onClose={() => setTextEdit(null)} onSave={saveText} />
    </div>
  )
}
