import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-5 py-24 text-center">
      <h1 className="display text-[26px] font-semibold">Nothing here</h1>
      <p className="mt-2 text-[14.5px] text-ink-2">This page doesn’t exist, or it isn’t part of your business.</p>
      <Link className="btn btn-primary mt-5" href="/">Go to start</Link>
    </main>
  )
}
