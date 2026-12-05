import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// SketchXFlow hosting injects a "form inbox" script that catches every submit on
// the document, posts the fields to its own inbox and replaces the form with
// "Thanks! We received your message." It skips forms marked as handled, so mark
// each one before it gets there (capture runs ahead of its bubbling listener).
document.addEventListener(
  'submit',
  (e) => {
    if (e.target instanceof HTMLFormElement) e.target.dataset.sxfHandled = '1'
  },
  true,
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
