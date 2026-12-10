import { useState, type ReactNode } from 'react'
import { BookOpen, CircleAlert, Clipboard, Share2 } from 'lucide-react'
import { DISCLAIMER, languages, type Explanation } from './model'

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty-state"><BookOpen aria-hidden="true" /><h2>{title}</h2><p>{children}</p></div>
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page-title"><h1>{title}</h1>{children && <p>{children}</p>}</div>
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`notice ${error ? 'notice-error' : ''}`} role={error ? 'alert' : undefined}>
    <CircleAlert size={19} aria-hidden="true" /><div>{children}</div>
  </div>
}

export function ExplanationCard({ explanation }: { explanation: Explanation }) {
  const [showEnglish, setShowEnglish] = useState(false)
  const [status, setStatus] = useState('')
  const language = showEnglish ? 'en' : explanation.language
  const summary = showEnglish ? explanation.en : explanation.translated
  const text = `${summary}\n\n${DISCLAIMER}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Explanation copied.')
    } catch {
      setStatus('Copy is unavailable. Select the explanation and disclaimer to copy them.')
    }
  }

  async function share() {
    if (typeof navigator.share !== 'function') return
    try {
      await navigator.share({ text })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setStatus('Sharing is unavailable. You can copy the explanation instead.')
      }
    }
  }

  return <section className="explanation">
    <div className="flex items-start justify-between gap-3 flex-wrap">
      <h2>Plain-language explanation</h2>
      <span className="language-tag">{languages[language]}</span>
    </div>
    <p lang={language} className="explanation-text">{summary}</p>
    <p className="disclaimer">{DISCLAIMER}</p>
    <div className="flex flex-wrap gap-2">
      <button className="button secondary" type="button" onClick={copy}><Clipboard size={17} aria-hidden="true" /> Copy text</button>
      {typeof navigator.share === 'function'
        ? <button className="button secondary" type="button" onClick={share}><Share2 size={17} aria-hidden="true" /> Share</button>
        : <a className="button secondary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Share2 size={17} aria-hidden="true" /> WhatsApp</a>}
    </div>
    {explanation.language !== 'en' && <button type="button" className="text-button" onClick={() => setShowEnglish(!showEnglish)}>
      {showEnglish ? `Show ${languages[explanation.language]}` : 'Show English'}
    </button>}
    <div role="status" className="feedback">{status}</div>
  </section>
}
