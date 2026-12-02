import { timeToMinutes } from "../../../utils/calendarFormatters";
import type { CalendarItemDisplay } from "./types";

export interface OverlapLayoutMetrics {
  columnIndex: number;
  totalColumns: number;
  leftPct: number;
  widthPct: number;
  zIndex: number;
}

export interface PositionedCalendarItem {
  item: CalendarItemDisplay;
  layout: OverlapLayoutMetrics;
}

interface TimedItem {
  item: CalendarItemDisplay;
  startMin: number;
  endMin: number;
}

/**
 * Computes Google Calendar-style side-by-side column positioning for overlapping
 * events and tasks within a single day column.
 *
 * - Non-overlapping items occupy 100% width (columnIndex: 0, totalColumns: 1).
 * - Overlapping items are grouped into connected clusters and packed greedily
 *   into the minimum number of horizontal columns so every item remains visible
 *   and individually clickable.
 */
export function computeOverlapLayout(
  items: CalendarItemDisplay[]
): PositionedCalendarItem[] {
  if (items.length === 0) return [];

  const timed: TimedItem[] = items.map((item) => {
    const startMin = timeToMinutes(item.startTime, 540);
    let endMin = timeToMinutes(item.endTime, startMin + 60);
    if (endMin <= startMin) {
      endMin = Math.min(1440, startMin + 60);
    }
    return { item, startMin, endMin };
  });

  // Sort by start time ascending, then longer duration first, then id for determinism
  timed.sort((a, b) => {
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    const durA = a.endMin - a.startMin;
    const durB = b.endMin - b.startMin;
    if (durA !== durB) return durB - durA;
    return a.item.id.localeCompare(b.item.id);
  });

  // Group into connected overlap clusters
  const clusters: TimedItem[][] = [];
  let currentCluster: TimedItem[] = [];
  let clusterMaxEnd = -1;

  for (const entry of timed) {
    if (currentCluster.length === 0) {
      currentCluster.push(entry);
      clusterMaxEnd = entry.endMin;
    } else if (entry.startMin < clusterMaxEnd) {
      currentCluster.push(entry);
      clusterMaxEnd = Math.max(clusterMaxEnd, entry.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [entry];
      clusterMaxEnd = entry.endMin;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // Greedy column packing within each cluster
  const result: PositionedCalendarItem[] = [];

  for (const cluster of clusters) {
    const columnEndTimes: number[] = [];
    const assigned: Array<{ entry: TimedItem; columnIndex: number }> = [];

    for (const entry of cluster) {
      let colIndex = columnEndTimes.findIndex((endTime) => endTime <= entry.startMin);
      if (colIndex === -1) {
        colIndex = columnEndTimes.length;
        columnEndTimes.push(entry.endMin);
      } else {
        columnEndTimes[colIndex] = entry.endMin;
      }
      assigned.push({ entry, columnIndex: colIndex });
    }

    const totalColumns = Math.max(1, columnEndTimes.length);
    const widthPct = 100 / totalColumns;

    for (const { entry, columnIndex } of assigned) {
      result.push({
        item: entry.item,
        layout: {
          columnIndex,
          totalColumns,
          leftPct: columnIndex * widthPct,
          widthPct,
          zIndex: 10 + columnIndex,
        },
      });
    }
  }

  return result;
}
