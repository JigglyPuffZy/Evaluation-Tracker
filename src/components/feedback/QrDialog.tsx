import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Button } from '../ui/Button'

type QrDialogProps = {
  title: string
  url: string
  onClose: () => void
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** QR code of a form link, to scan with a phone, download, or print for the venue. */
export function QrDialog({ title, url, onClose }: QrDialogProps) {
  const [image, setImage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: 'M' })
      .then((dataUrl) => {
        if (!cancelled) {
          setImage(dataUrl)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not create the QR code.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [url])

  function download() {
    const link = document.createElement('a')
    link.href = image
    link.download = `${title.replace(/[^\w-]+/g, '-').slice(0, 60) || 'qr'}-qr.png`
    link.click()
  }

  function print() {
    const win = window.open('', '_blank')
    if (!win) {
      return
    }
    win.document.write(
      `<!doctype html><title>${escapeHtml(title)}</title>
       <body style="font-family:sans-serif;text-align:center;margin:40px">
       <h1 style="font-size:28px;margin-bottom:8px">${escapeHtml(title)}</h1>
       <p style="font-size:18px;margin:0 0 20px">Scan to answer the feedback form</p>
       <img src="${image}" style="width:420px;height:420px" alt="QR code">
       <p style="font-size:13px;color:#555;word-break:break-all;margin-top:16px">${escapeHtml(url)}</p>
       <p style="font-size:14px;margin-top:24px">DOST Regional Office No. 02</p>
       </body>`,
    )
    win.document.close()
    win.focus()
    win.onload = () => win.print()
    window.setTimeout(() => win.print(), 400)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR code"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-card p-5 text-center shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div>
          <h2 className="text-lg font-semibold text-ink">QR code</h2>
          <p className="mt-1 text-sm text-muted">{title}</p>
        </div>
        {error ? (
          <p className="text-sm text-warn" role="alert">
            {error}
          </p>
        ) : image ? (
          <img src={image} alt={`QR code for ${title}`} className="mx-auto h-64 w-64" />
        ) : (
          <p className="text-sm text-muted">Creating…</p>
        )}
        <p className="break-all font-mono text-[11px] text-muted">{url}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={download} disabled={!image}>
            Download PNG
          </Button>
          <Button variant="secondary" size="sm" onClick={print} disabled={!image}>
            Print
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
