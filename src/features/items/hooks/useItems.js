import { useCallback, useEffect, useRef, useState } from 'react'
import { itemsApi } from '../api/ItemsApi.js'

const PAGE = 12

// Loads a filtered, paginated list of items. "Load more" appends the next page.
export function useItems(filters) {
  const [state, setState] = useState({ items: [], total: 0, loading: true, loadingMore: false, error: '' })
  const latest = useRef(0)
  const key = JSON.stringify(filters)

  const load = useCallback(async (offset = 0) => {
    const request = ++latest.current
    setState((s) => ({ ...s, loading: offset === 0, loadingMore: offset > 0, error: '' }))
    try {
      const { items, total } = await itemsApi.list({ ...filters, limit: PAGE, offset })
      if (request !== latest.current) return
      setState((s) => ({ items: offset === 0 ? items : [...s.items, ...items], total, loading: false, loadingMore: false, error: '' }))
    } catch (err) {
      if (request !== latest.current) return
      setState((s) => ({ ...s, loading: false, loadingMore: false, error: err.message }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => { load(0) }, [load])

  return {
    ...state,
    reload: () => load(0),
    loadMore: () => load(state.items.length),
    hasMore: state.items.length < state.total,
  }
}
