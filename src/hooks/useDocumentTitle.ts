import { useEffect } from 'react'

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Cura` : 'Cura — Less time documenting. More time caring.'
  }, [title])
}
