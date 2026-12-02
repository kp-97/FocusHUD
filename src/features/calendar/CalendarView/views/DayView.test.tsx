import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { DayView } from "./DayView";
import { CalendarItemDisplay } from "../types";

describe("DayView Component", () => {
  const dummyDate = new Date(2026, 10, 1); // Nov 1, 2026 (Sunday)
  const dummyItems: CalendarItemDisplay[] = [
    {
      id: "ev1",
      title: "Team Standup",
      date: "2026-11-01",
      startTime: "10:00",
      endTime: "11:00",
      color: "#00e5ff",
      isTask: false,
      originalEvent: {
        id: "ev1",
        title: "Team Standup",
        date: "2026-11-01",
        startTime: "10:00",
        endTime: "11:00",
      },
    },
  ];

  it("renders 24 hour slots and event items", () => {
    const scrollRef = React.createRef<HTMLDivElement>();
    const onSlotClick = vi.fn();
    const onEventClick = vi.fn();

    render(
      <DayView
        date={dummyDate}
        items={dummyItems}
        hourHeight={52}
        scrollRef={scrollRef}
        timeIndicatorTop={200}
        todayISO="2026-11-01"
        onSlotClick={onSlotClick}
        onEventClick={onEventClick}
      />
    );

    expect(screen.getByText("Team Standup")).toBeDefined();
    expect(screen.getByTestId("day-slot-10")).toBeDefined();

    // Click slot quarter
    fireEvent.click(screen.getByTestId("day-quarter-10-0"));
    expect(onSlotClick).toHaveBeenCalledWith("2026-11-01", 10, 0);

    // Click event item
    fireEvent.click(screen.getByTestId("event-item-ev1"));
    expect(onEventClick).toHaveBeenCalledWith(dummyItems[0]);
  });

  it("stacks overlapping events and tasks side-by-side and keeps each clickable (Issue #140)", () => {
    const scrollRef = React.createRef<HTMLDivElement>();
    const onSlotClick = vi.fn();
    const onEventClick = vi.fn();

    const overlappingItems: CalendarItemDisplay[] = [
      {
        id: "evA",
        title: "Event A",
        date: "2026-11-01",
        startTime: "10:00",
        endTime: "11:00",
        color: "#00e5ff",
        isTask: false,
      },
      {
        id: "evB",
        title: "Event B",
        date: "2026-11-01",
        startTime: "10:00",
        endTime: "11:00",
        color: "#ff9100",
        isTask: true,
      },
    ];

    render(
      <DayView
        date={dummyDate}
        items={overlappingItems}
        hourHeight={52}
        scrollRef={scrollRef}
        timeIndicatorTop={200}
        todayISO="2026-11-01"
        onSlotClick={onSlotClick}
        onEventClick={onEventClick}
      />
    );

    const elA = screen.getByTestId("event-item-evA");
    const elB = screen.getByTestId("event-item-evB");

    expect(elA.style.left).toBe("calc(0% + 2px)");
    expect(elA.style.width).toBe("calc(50% - 4px)");
    expect(elB.style.left).toBe("calc(50% + 2px)");
    expect(elB.style.width).toBe("calc(50% - 4px)");

    fireEvent.click(elA);
    expect(onEventClick).toHaveBeenCalledWith(overlappingItems[0]);

    fireEvent.click(elB);
    expect(onEventClick).toHaveBeenCalledWith(overlappingItems[1]);
  });
});

