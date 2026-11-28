import { describe, expect, it, vi } from "vitest";
import { paginateAllRows } from "./paginateAllRows";

describe("paginateAllRows", () => {
  it("מחזיר עמוד יחיד קצר בלי קריאות נוספות", async () => {
    const run = vi.fn(async () => ({ data: [1, 2, 3], error: null }));
    const rows = await paginateAllRows(run, 10, 4);
    expect(rows).toEqual([1, 2, 3]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(0, 9);
  });

  it("מושך אצווה במקביל אחרי עמוד מלא", async () => {
    const pageSize = 2;
    const run = vi.fn(async (from: number, to: number) => {
      const end = Math.min(to + 1, 5); // סה״כ 5 פריטים: 0..4
      const data = from >= 5 ? [] : Array.from({ length: end - from }, (_, i) => from + i);
      return { data, error: null };
    });
    const rows = await paginateAllRows(run, pageSize, 3);
    expect(rows).toEqual([0, 1, 2, 3, 4]);
    // עמוד ראשון + אצווה אחת של 3
    expect(run).toHaveBeenCalledTimes(4);
    expect(run.mock.calls[0]).toEqual([0, 1]);
    expect(run.mock.calls[1]).toEqual([2, 3]);
    expect(run.mock.calls[2]).toEqual([4, 5]);
    expect(run.mock.calls[3]).toEqual([6, 7]);
  });

  it("זורק כשעמוד מחזיר שגיאה", async () => {
    const run = vi.fn(async () => ({ data: null, error: { message: "boom" } }));
    await expect(paginateAllRows(run, 10, 2)).rejects.toThrow("boom");
  });
});
