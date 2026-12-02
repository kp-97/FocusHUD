import { describe, it, expect } from "vitest";
import { computeOverlapLayout } from "./overlapLayout";
import type { CalendarItemDisplay } from "./types";

const makeItem = (
  id: string,
  startTime?: string,
  endTime?: string,
  isTask = false
): CalendarItemDisplay => ({
  id,
  title: `Item ${id}`,
  date: "2026-12-02",
  startTime,
  endTime,
  isTask,
});

describe("computeOverlapLayout", () => {
  it("returns empty array for no items", () => {
    expect(computeOverlapLayout([])).toEqual([]);
  });

  it("gives non-overlapping items full 100% width in column 0", () => {
    const items = [
      makeItem("a", "09:00", "10:00"),
      makeItem("b", "10:00", "11:00"),
      makeItem("c", "13:00", "14:30"),
    ];

    const positioned = computeOverlapLayout(items);
    expect(positioned).toHaveLength(3);
    for (const p of positioned) {
      expect(p.layout.columnIndex).toBe(0);
      expect(p.layout.totalColumns).toBe(1);
      expect(p.layout.leftPct).toBe(0);
      expect(p.layout.widthPct).toBe(100);
    }
  });

  it("splits two identical-time overlapping items side-by-side (50% each)", () => {
    const items = [
      makeItem("event-a", "10:00", "11:00"),
      makeItem("event-b", "10:00", "11:00"),
    ];

    const positioned = computeOverlapLayout(items);
    expect(positioned).toHaveLength(2);
    expect(positioned[0].item.id).toBe("event-a");
    expect(positioned[0].layout).toMatchObject({
      columnIndex: 0,
      totalColumns: 2,
      leftPct: 0,
      widthPct: 50,
    });
    expect(positioned[1].item.id).toBe("event-b");
    expect(positioned[1].layout).toMatchObject({
      columnIndex: 1,
      totalColumns: 2,
      leftPct: 50,
      widthPct: 50,
    });
  });

  it("splits three mutually overlapping items into 3 equal columns", () => {
    const items = [
      makeItem("a", "09:00", "10:00", true),
      makeItem("b", "09:00", "10:00", true),
      makeItem("c", "09:30", "10:30", false),
    ];

    const positioned = computeOverlapLayout(items);
    expect(positioned).toHaveLength(3);
    expect(positioned.map((p) => p.layout.columnIndex)).toEqual([0, 1, 2]);
    for (const p of positioned) {
      expect(p.layout.totalColumns).toBe(3);
      expect(p.layout.widthPct).toBeCloseTo(33.333, 2);
    }
  });

  it("reuses freed columns for chained partial overlaps (2 columns instead of 3)", () => {
    const items = [
      makeItem("a", "10:00", "11:00"),
      makeItem("b", "10:30", "11:30"),
      makeItem("c", "11:00", "12:00"),
    ];

    const positioned = computeOverlapLayout(items);
    const byId = Object.fromEntries(positioned.map((p) => [p.item.id, p.layout]));

    expect(byId["a"]).toMatchObject({ columnIndex: 0, totalColumns: 2, leftPct: 0, widthPct: 50 });
    expect(byId["b"]).toMatchObject({ columnIndex: 1, totalColumns: 2, leftPct: 50, widthPct: 50 });
    expect(byId["c"]).toMatchObject({ columnIndex: 0, totalColumns: 2, leftPct: 0, widthPct: 50 });
  });

  it("keeps separate clusters on the same day independent", () => {
    const items = [
      makeItem("m1", "09:00", "10:00"),
      makeItem("m2", "09:00", "10:00"),
      makeItem("afternoon", "14:00", "15:00"),
    ];

    const positioned = computeOverlapLayout(items);
    const byId = Object.fromEntries(positioned.map((p) => [p.item.id, p.layout]));

    expect(byId["m1"].totalColumns).toBe(2);
    expect(byId["m2"].totalColumns).toBe(2);
    expect(byId["afternoon"]).toMatchObject({
      columnIndex: 0,
      totalColumns: 1,
      leftPct: 0,
      widthPct: 100,
    });
  });
});
