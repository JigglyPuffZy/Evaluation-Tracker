export type SortOrder = 'az' | 'za'

type SearchSortBarProps = {
  search: string
  onSearchChange: (value: string) => void
  order: SortOrder
  onOrderChange: (value: SortOrder) => void
  placeholder?: string
}

/** Search box + A–Z / Z–A switch shared by the Trainings and Satisfaction pages. */
export function SearchSortBar({
  search,
  onSearchChange,
  order,
  onOrderChange,
  placeholder = 'Search by title…',
}: SearchSortBarProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        type="search"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder={placeholder}
        aria-label="Search"
        className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
      />
      <select
        value={order}
        onChange={(event) => onOrderChange(event.target.value as SortOrder)}
        aria-label="Sort"
        className="h-11 rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
      >
        <option value="az">A → Z</option>
        <option value="za">Z → A</option>
      </select>
    </div>
  )
}

export function matchesSearch(title: string, search: string): boolean {
  const query = search.trim().toLowerCase()
  return query === '' || title.toLowerCase().includes(query)
}

export function compareTitles(a: string, b: string, order: SortOrder): number {
  const result = a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
  return order === 'az' ? result : -result
}
