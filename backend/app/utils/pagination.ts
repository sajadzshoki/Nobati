import vine from '@vinejs/vine'

export interface PaginationMeta {
  total: number
  page: number
  perPage: number
  lastPage: number
}

export interface PaginatedResult<T> {
  items: T[]
  meta: PaginationMeta
}

export interface PaginationInput {
  page?: unknown
  perPage?: unknown
}

export const DEFAULT_PER_PAGE = 25
export const MAX_PER_PAGE = 100

/**
 * Normalizes page & perPage from untrusted HTTP query strings:
 *   - page < 1 or non-integer -> 1
 *   - perPage clamped to [1, 100] (default 25)
 */
export function parsePagination(input: PaginationInput = {}): { page: number; perPage: number } {
  const rawPage = Number(input.page)
  const rawPerPage = Number(input.perPage)

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const perPage =
    Number.isFinite(rawPerPage) && rawPerPage >= 1
      ? Math.min(MAX_PER_PAGE, Math.floor(rawPerPage))
      : DEFAULT_PER_PAGE

  return { page, perPage }
}

export function buildPaginationMeta(total: number, page: number, perPage: number): PaginationMeta {
  const safeTotal = Math.max(0, Number(total) || 0)
  const lastPage = Math.max(1, Math.ceil(safeTotal / perPage))
  return {
    total: safeTotal,
    page,
    perPage,
    lastPage,
  }
}

export async function paginateQuery<Row, Out = Row>(
  query: {
    paginate: (
      page: number,
      perPage: number
    ) => Promise<{ all: () => Row[]; total: number; currentPage: number; perPage: number }>
  },
  input: PaginationInput = {},
  mapper?: (row: Row) => Out | Promise<Out>
): Promise<PaginatedResult<Out>> {
  const { page, perPage } = parsePagination(input)
  const result = await query.paginate(page, perPage)
  const raw = result.all()
  const items = mapper ? await Promise.all(raw.map(mapper)) : (raw as unknown as Out[])
  return {
    items,
    meta: buildPaginationMeta(result.total, result.currentPage, result.perPage),
  }
}

export const adminListQueryValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    sortBy: vine.string().trim().maxLength(64).optional(),
    sortOrder: vine.enum(['asc', 'desc'] as const).optional(),
  })
)
