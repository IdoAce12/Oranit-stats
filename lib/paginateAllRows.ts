export type PageRun<T> = (
  from: number,
  to: number
) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * דפדוף range של Supabase: עמוד ראשון, ואז אצוות במקביל עד עמוד קצר.
 * מקצר טעינת טבלאות גדולות (אירועים) מול מגבלת 1000 שורות לעמוד.
 */
export async function paginateAllRows<T>(
  run: PageRun<T>,
  pageSize: number,
  concurrency: number
): Promise<T[]> {
  const all: T[] = [];
  const first = await run(0, pageSize - 1);
  if (first.error) throw new Error(first.error.message);
  const firstRows = first.data ?? [];
  all.push(...firstRows);
  if (firstRows.length < pageSize) return all;

  for (let from = pageSize; ; from += concurrency * pageSize) {
    const pages = await Promise.all(
      Array.from({ length: concurrency }, (_, i) => {
        const start = from + i * pageSize;
        return run(start, start + pageSize - 1);
      })
    );
    for (const page of pages) {
      if (page.error) throw new Error(page.error.message);
      const rows = page.data ?? [];
      all.push(...rows);
      if (rows.length < pageSize) return all;
    }
  }
}
