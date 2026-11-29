import { useEffect } from 'react'
import { SLOGAN_LINE } from '@/data/brand'

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Cura` : `Cura — ${SLOGAN_LINE}`
  }, [title])
}
