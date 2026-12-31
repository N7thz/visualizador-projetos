import { useState } from 'react'

function read(key: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** Lista guardada neste computador; a função põe ou tira um item. */
export function useSavedList(key: string) {
  const [list, setList] = useState(() => read(key))
  const toggle = (item: string) => {
    const next = list.includes(item) ? list.filter((i) => i !== item) : [...list, item]
    setList(next)
    localStorage.setItem(key, JSON.stringify(next))
  }
  return [list, toggle] as const
}
