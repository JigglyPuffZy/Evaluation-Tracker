import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function ResponsePrintButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold text-accent hover:bg-accent/5" onClick={() => setOpen(true)}>
        {title}
      </button>
      {open ? createPortal(<PrintPreview title={title} onClose={() => setOpen(false)}>{children}</PrintPreview>, document.body) : null}
    </>
  )
}

function PrintPreview({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <div className="response-print-layer">
      <dialog ref={dialog} className="response-print-dialog" aria-label={title} onClose={onClose}>
        <div className="response-print-toolbar">
          <div><h2>{title}</h2><p>Print this completed response or choose Save as PDF.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white" onClick={async () => { await document.fonts.ready; window.print() }}>Print / Save as PDF</button>
            <button type="button" className="rounded-lg border border-line px-4 py-2 text-sm" onClick={() => dialog.current?.close()}>Close preview</button>
          </div>
        </div>
        <div className="response-print-content">{children}</div>
      </dialog>
    </div>
  )
}
