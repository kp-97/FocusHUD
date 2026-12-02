import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { WeekView } from "./WeekView";
import { CalendarItemDisplay } from "../types";

describe("WeekView Component", () => {
  const dummyDate = new Date(2026, 10, 1);
  const dummyItems: CalendarItemDisplay[] = [
    {
      id: "ev1",
      title: "Sprint Retrospective",
      date: "2026-11-01",
      startTime: "14:00",
      endTime: "15:00",
      color: "#00e5ff",
      isTask: false,
      originalEvent: {
        id: "ev1",
        title: "Sprint Retrospective",
        date: "2026-11-01",
        startTime: "14:00",
        endTime: "15:00",
      },
    },
  ];

  it("renders 7-day header and triggers day selection", () => {
    const scrollRef = React.createRef<HTMLDivElement>();
    const onSelectDay = vi.fn();
    const onSlotClick = vi.fn();
    const onEventClick = vi.fn();

    render(
      <WeekView
        date={dummyDate}
        items={dummyItems}
        hourHeight={52}
        scrollRef={scrollRef}
        timeIndicatorTop={200}
        todayISO="2026-11-01"
        onSelectDay={onSelectDay}
        onSlotClick={onSlotClick}
        onEventClick={onEventClick}
      />
    );

    expect(screen.getByTestId("week-days-header")).toBeDefined();
    expect(screen.getByText("Sprint Retrospective")).toBeDefined();

    // Click event
    fireEvent.click(screen.getByTestId("event-item-ev1"));
    expect(onEventClick).toHaveBeenCalledWith(dummyItems[0]);
  });

  it("stacks overlapping events side-by-side within a week column and keeps each clickable (Issue #140)", () => {
    const scrollRef = React.createRef<HTMLDivElement>();
    const onSelectDay = vi.fn();
    const onSlotClick = vi.fn();
    const onEventClick = vi.fn();

    const overlappingItems: CalendarItemDisplay[] = [
      {
        id: "w-ev1",
        title: "Event A",
        date: "2026-11-01",
        startTime: "10:00",
        endTime: "11:00",
        color: "#00e5ff",
        isTask: false,
      },
      {
        id: "w-ev2",
        title: "Event B",
        date: "2026-11-01",
        startTime: "10:00",
        endTime: "11:00",
        color: "#ff9100",
        isTask: true,
      },
    ];

    render(
      <WeekView
        date={dummyDate}
        items={overlappingItems}
        hourHeight={52}
        scrollRef={scrollRef}
        timeIndicatorTop={200}
        todayISO="2026-11-01"
        onSelectDay={onSelectDay}
        onSlotClick={onSlotClick}
        onEventClick={onEventClick}
      />
    );

    const elA = screen.getByTestId("event-item-w-ev1");
    const elB = screen.getByTestId("event-item-w-ev2");

    expect(elA.style.left).toBe("calc(0% + 1px)");
    expect(elA.style.width).toBe("calc(50% - 2px)");
    expect(elB.style.left).toBe("calc(50% + 1px)");
    expect(elB.style.width).toBe("calc(50% - 2px)");

    fireEvent.click(elA);
    expect(onEventClick).toHaveBeenCalledWith(overlappingItems[0]);

    fireEvent.click(elB);
    expect(onEventClick).toHaveBeenCalledWith(overlappingItems[1]);
  });
});

