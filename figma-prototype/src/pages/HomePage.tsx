import { Layers } from 'lucide-react'
import { appConfig } from '../data'

export function HomePage() {
  return (
    <section className="flex min-h-[70vh] flex-col items-center justify-center text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
        <Layers className="h-6 w-6" />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
        {appConfig.name}
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        {appConfig.description}
      </p>
    </section>
  )
}
