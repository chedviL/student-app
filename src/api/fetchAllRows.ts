const PAGE_SIZE = 1000;

/**
 * The API returns at most 1000 rows per request and drops the rest without an
 * error, so anything that can grow past that is read page by page.
 * `page` must sort by a unique key, otherwise rows can repeat or go missing.
 */
export async function fetchAllRows(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data ?? []).length < PAGE_SIZE) return all;
  }
}
