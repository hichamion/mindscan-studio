import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { Navbar } from '@/components/layout/Navbar'
import { Toasts } from '@/components/ui/Toasts'
import { useRoute } from '@/store/route'
import Home from '@/pages/Home'

const MindMapStudio = lazy(() => import('@/components/mindmap/MindMapStudio'))
const PdfHub = lazy(() => import('@/components/pdf/PdfHub'))
const Settings = lazy(() => import('@/pages/Settings'))
const Files = lazy(() => import('@/pages/Files'))
const SharedView = lazy(() => import('@/components/mindmap/SharedView'))

function Fallback() {
  return <div className="flex h-[60vh] items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>
}

export default function App() {
  const route = useRoute()
  return (
    <div className="bg-aurora flex min-h-screen flex-col">
      <Navbar route={route} />
      <main className="flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<Fallback />}>
          {route.page === 'home' && <Home />}
          {route.page === 'mindmap' && <MindMapStudio mapId={route.id} />}
          {route.page === 'pdf' && <PdfHub tool={route.tool} />}
          {route.page === 'settings' && <Settings />}
          {route.page === 'files' && <Files />}
          {route.page === 'view' && <SharedView code={route.code} />}
        </Suspense>
      </main>
      <Toasts />
    </div>
  )
}
