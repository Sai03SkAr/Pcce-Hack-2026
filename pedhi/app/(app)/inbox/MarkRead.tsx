'use client'
import { useEffect } from 'react'
import { readNotifications } from '@/app/actions'

/** Opening the page counts as reading: the bell's number clears once the page has been shown. */
export function MarkRead() {
  useEffect(() => { const id = setTimeout(() => readNotifications(), 1500); return () => clearTimeout(id) }, [])
  return null
}
