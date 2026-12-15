import { useEffect, useState } from 'react'

export type Route =
  | { page: 'home' }
  | { page: 'mindmap'; id?: string }
  | { page: 'pdf'; tool?: string }
  | { page: 'settings' }
  | { page: 'files' }
  | { page: 'view'; code: string }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean)
  switch (parts[0]) {
    case 'mindmap': return { page: 'mindmap', id: parts[1] }
    case 'pdf': return { page: 'pdf', tool: parts[1] }
    case 'settings': return { page: 'settings' }
    case 'files': return { page: 'files' }
    case 'view': return { page: 'view', code: hash.replace(/^#\/?view\//, '') }
    default: return { page: 'home' }
  }
}

export function navigate(path: string) {
  window.location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
