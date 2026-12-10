import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { distancesLabel } from '../data/site'
import type { AdminEventOption } from '../lib/registrations'
import { Button } from './ui'

const longDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const clock = (hhmm: string) => new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/**
 * The link for one run: its Registration page (?run=). Someone signed out is asked to sign in
 * with Google first and comes straight back to this run's form (/login?next=…).
 */
export const runShareLink = (id: string) => `${window.location.origin}/register?run=${id}`

/** The ready-to-send WhatsApp message; the admin can still edit it before sending. */
export function runShareMessage(e: AdminEventOption) {
  return [
    `🏃 ${e.title}`,
    `📅 ${longDay(e.date)} · ⏰ ${clock(e.startTime)}`,
    e.meetingPoint ? `📍 ${e.meetingPoint}` : null,
    `🎽 ${distancesLabel({ distances: e.distances, warmupKm: e.warmupKm })}`,
    `💰 ${e.feeInr === 0 ? 'Free' : `₹${e.feeInr}`}`,
    '',
    `Register here: ${runShareLink(e.id)}`,
  ]
    .filter((l) => l !== null)
    .join('\n')
}

/**
 * Admin → Event → All events → Share: the message (editable), then WhatsApp, the phone's own
 * share sheet where there is one, or Copy link.
 */
export function ShareRunDialog({ run, onClose }: { run: AdminEventOption; onClose: () => void }) {
  const [text, setText] = useState(() => runShareMessage(run))
  const [copied, setCopied] = useState<'' | 'link' | 'message'>('')
  const link = runShareLink(run.id)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function copy(what: 'link' | 'message') {
    const value = what === 'link' ? link : text
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Older browsers / no permission: select-and-copy fallback.
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(what)
    window.setTimeout(() => setCopied(''), 2500)
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-run-title"
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/70 p-4 md:items-center"
      onClick={onClose}
    >
      <div className="my-auto w-full max-w-[520px] animate-rise rounded-2xl bg-page p-6 md:p-8" onClick={(ev) => ev.stopPropagation()}>
        <p className="eyebrow text-faint">Share run</p>
        <h3 id="share-run-title" className="mt-2 text-[26px] font-light leading-tight">
          {run.title}
        </h3>
        <label htmlFor="share-text" className="mt-5 block text-sm">
          Message <span className="text-faint">(you can edit it)</span>
        </label>
        <textarea
          id="share-text"
          rows={8}
          value={text}
          onChange={(ev) => setText(ev.target.value)}
          className="mt-2 w-full resize-y rounded-lg bg-band px-4 py-3 text-[15px] leading-6 outline-none focus:ring-2 focus:ring-ink/60"
        />
        <p className="mt-2 break-all text-xs text-faint">{link}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#25D366] px-5 text-[15px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z" />
            </svg>
            WhatsApp
          </a>
          {canShare && (
            <Button
              variant="outline"
              onClick={() => navigator.share({ title: run.title, text }).catch(() => {})}
              className="h-12"
            >
              Share…
            </Button>
          )}
          <Button variant="outline" onClick={() => copy('link')} className="h-12">
            {copied === 'link' ? 'Link copied ✓' : 'Copy link'}
          </Button>
          <Button variant="outline" onClick={() => copy('message')} className="h-12">
            {copied === 'message' ? 'Message copied ✓' : 'Copy message'}
          </Button>
        </div>
        <button type="button" onClick={onClose} className="mt-5 text-sm text-muted underline underline-offset-4">
          Close
        </button>
      </div>
    </div>,
    document.body,
  )
}
