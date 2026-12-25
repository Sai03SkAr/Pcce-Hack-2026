'use client'
import { useEffect } from 'react'

/** Something broke on this screen. What they had saved is safe; say so, and offer the way back. */
export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <h1 className="display text-[26px] font-semibold">This screen had a problem</h1>
      <p className="mt-2 text-[14.5px] text-ink-2">Everything you saved is safe. Try again, and if it keeps happening tell us what you were doing{error.digest ? ` (code ${error.digest})` : ''}.</p>
      <div className="mt-5 flex justify-center gap-2"><button className="btn btn-primary" onClick={reset}>Try again</button><a className="btn" href="/">Go to start</a></div>
    </div>
  )
}
