import { useCallback, useEffect, useState } from 'react'

// Runs an async loader, tracks loading/error, and can reload on demand.
export function useAsync(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    try {
      setState({ data: await loader(), loading: false, error: '' })
    } catch (err) {
      setState({ data: null, loading: false, error: err?.message ?? 'Something went wrong.' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    run()
  }, [run])
  return { ...state, reload: run }
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
