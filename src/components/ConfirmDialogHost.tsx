import { useEffect, useState } from 'react'
import { resolveConfirm, subscribeConfirm, type ConfirmRequest } from '../lib/confirm'
import { PixelButton } from './PixelButton'
import '../styles/confirm-dialog.css'

export function ConfirmDialogHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)

  useEffect(() => subscribeConfirm(setRequest), [])

  if (!request) return null

  return (
    <div className="confirm-backdrop" role="alertdialog" aria-modal="true">
      <div className="pixel-panel confirm-panel">
        <p className="confirm-message">{request.message}</p>
        <div className="confirm-actions">
          <PixelButton variant="ghost" onClick={() => resolveConfirm(false)}>
            {request.cancelLabel}
          </PixelButton>
          <PixelButton variant={request.danger ? 'red' : 'green'} onClick={() => resolveConfirm(true)}>
            {request.confirmLabel}
          </PixelButton>
        </div>
      </div>
    </div>
  )
}
