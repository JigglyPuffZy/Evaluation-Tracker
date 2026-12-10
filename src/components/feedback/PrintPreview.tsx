import { useEffect, useRef, type ReactNode } from 'react'

export function PrintPreview({ title, children, onClose, canPrint = true }: { title: string; children: ReactNode; onClose: () => void; canPrint?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <div className="response-print-layer">
      <dialog ref={dialog} className="response-print-dialog" aria-label={title} onClose={onClose}>
        <div className="response-print-toolbar">
          <div><h2>{title}</h2><p>Choose a form, review the preview, then print or save as PDF.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!canPrint} className="disabled:opacity-40 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white" onClick={async () => { await document.fonts.ready; window.print() }}>Print / Save as PDF</button>
            <button type="button" className="rounded-lg border border-line px-4 py-2 text-sm" onClick={() => dialog.current?.close()}>Close preview</button>
          </div>
        </div>
        <div className="response-print-content">{children}</div>
      </dialog>
    </div>
  )
}
