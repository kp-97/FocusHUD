import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FullLayoutApp } from "./FullLayoutApp";
import type { UseDockLayoutReturn } from "../../../hooks/useDockLayout";
import * as tauriBridge from "../../../services/tauriBridge";

vi.mock("../../../services/tauriBridge", () => ({
  startDraggingWindow: vi.fn().mockResolvedValue(true),
  moveWindowByDelta: vi.fn().mockResolvedValue(true),
  startResizeWindow: vi.fn().mockResolvedValue(true),
  resizeWindowByDelta: vi.fn().mockResolvedValue(true),
}));

vi.mock("../LeftSidebar/LeftSidebar", () => ({
  LeftSidebar: ({
    width,
    activeNav,
    isCompact,
    isJoinedMode,
    isDualView,
    onToggleDualView,
    onSelectNav,
    onOpenSettings,
    onClickJoin,
    onClickSplit,
  }: {
    width: number;
    activeNav: string;
    isCompact: boolean;
    isJoinedMode: boolean;
    isDualView?: boolean;
    onToggleDualView?: (dual: boolean) => void;
    onSelectNav: (nav: string) => void;
    onOpenSettings: (tab?: string) => void;
    onClickJoin: () => void;
    onClickSplit: () => void;
  }) => (
    <aside
      data-testid="mock-left-sidebar"
      data-width={width}
      data-active-nav={activeNav}
      data-compact={String(isCompact)}
      data-joined={String(isJoinedMode)}
      data-dual-view={String(Boolean(isDualView))}
    >
      <button onClick={() => onSelectNav("tasks")}>Select Tasks</button>
      <button onClick={() => onOpenSettings("appearance")}>Open Settings</button>
      <button onClick={onClickJoin}>Join Mode</button>
      <button onClick={onClickSplit}>Split Mode</button>
      {onToggleDualView && (
        <button onClick={() => onToggleDualView(!isDualView)}>Toggle Dual View Rail</button>
      )}
    </aside>
  ),
}));

vi.mock("../RightSidebar/RightSidebar", () => ({
  AVAILABLE_RIGHT_VIEWS: [
    { id: "chat", label: "AI Chat", icon: () => <span /> },
    { id: "notes", label: "Notes", icon: () => <span /> },
    { id: "tasks", label: "Tasks", icon: () => <span /> },
  ],
  RightSidebar: ({
    width,
    activeNav,
    isCompact,
    isJoinedMode,
    onSelectNav,
    onToggleRightPane,
  }: {
    width: number;
    activeNav: string;
    isCompact: boolean;
    isJoinedMode: boolean;
    onSelectNav: (nav: string) => void;
    onToggleRightPane: () => void;
  }) => (
    <aside
      data-testid="mock-right-sidebar"
      data-width={width}
      data-active-nav={activeNav}
      data-compact={String(isCompact)}
      data-joined={String(isJoinedMode)}
    >
      <button onClick={() => onSelectNav("notes")}>Right Select Notes</button>
      <button onClick={onToggleRightPane}>Toggle Right Pane</button>
    </aside>
  ),
}));

vi.mock("../ResizeHandle", () => ({
  ResizeHandle: ({
    side,
    currentWidth,
    onDoubleClick,
  }: {
    side: "left" | "right";
    currentWidth: number;
    onDoubleClick: () => void;
  }) => (
    <div
      data-testid={`mock-resize-handle-${side}`}
      data-width={currentWidth}
      onDoubleClick={onDoubleClick}
    />
  ),
}));

vi.mock("../../ui/UpdateNotificationToast", () => ({
  UpdateNotificationToast: ({
    updateInfo,
    onOpenSettings,
    onDismiss,
  }: {
    updateInfo: { version?: string };
    onOpenSettings: (tab?: string) => void;
    onDismiss: () => void;
  }) => (
    <div data-testid="mock-update-toast">
      <span>Update {updateInfo.version}</span>
      <button onClick={() => onOpenSettings("updates")}>View Update</button>
      <button onClick={onDismiss}>Dismiss Update</button>
    </div>
  ),
}));

vi.mock("../../../features/settings", () => ({
  SettingsModal: ({
    isOpen,
    initialTab,
    onClose,
    onResetWidths,
  }: {
    isOpen: boolean;
    initialTab?: string;
    onClose: () => void;
    onResetWidths?: () => void;
  }) =>
    isOpen ? (
      <div data-testid="mock-settings-modal" data-tab={initialTab}>
        <button onClick={onClose}>Close Settings</button>
        <button onClick={onResetWidths}>Reset Widths</button>
      </div>
    ) : null,
}));

vi.mock("../../../features/viewRegistry", () => ({
  ViewSlot: ({ viewId, isCompact }: { viewId: string; isCompact?: boolean }) => (
    <div data-testid={`mock-view-slot-${viewId}`} data-compact={String(Boolean(isCompact))}>
      VIEW:{viewId}
    </div>
  ),
}));

function createMockLayout(overrides: Partial<UseDockLayoutReturn> = {}): UseDockLayoutReturn {
  const defaultSnapPoints = [
    { value: 68, label: "SQUARE ICONS" },
    { value: 220, label: "COMPACT" },
    { value: 280, label: "DEFAULT" },
    { value: 360, label: "EXPANDED" },
  ];

  return {
    dockWindowType: "full",
    leftWidth: 280,
    setLeftWidth: vi.fn(),
    rightWidth: 280,
    setRightWidth: vi.fn(),
    maxLeftWidth: 600,
    maxRightWidth: 600,
    leftMaxWidth: 600,
    leftSnapPoints: defaultSnapPoints,
    rightMaxWidth: 600,
    rightSnapPoints: defaultSnapPoints,
    splitModeEnabled: false,
    isDualView: false,
    setIsDualView: vi.fn(),
    jointLeftWidth: 500,
    currentRightNav: "chat",
    setCurrentRightNav: vi.fn(),
    handleToggleJointDualView: vi.fn(),
    handleJointDividerChange: vi.fn(),
    handleJointDividerEnd: vi.fn(),
    containerRef: { current: null },
    containerWidth: 1400,
    middleWidth: 840,
    centerLineWidth: 700,
    magneticSnap: true,
    setMagneticSnap: vi.fn(),
    desktopDockActive: false,
    setDesktopDockActive: vi.fn(),
    handleToggleDesktopDock: vi.fn(),
    snapMode: "fluid",
    setSnapMode: vi.fn(),
    activeNav: "home",
    setActiveNav: vi.fn(),
    isSettingsOpen: false,
    setIsSettingsOpen: vi.fn(),
    settingsTab: "all",
    setSettingsTab: vi.fn(),
    updateInfo: null,
    setUpdateInfo: vi.fn(),
    handleOpenSettings: vi.fn(),
    handleLeftDragChange: vi.fn(),
    handleLeftDragEnd: vi.fn(),
    handleLeftDoubleClick: vi.fn(),
    handleLeftToggleCollapse: vi.fn(),
    handleToggleLeftPane: vi.fn(),
    handleRightDragChange: vi.fn(),
    handleRightDragEnd: vi.fn(),
    handleRightDoubleClick: vi.fn(),
    handleRightToggleCollapse: vi.fn(),
    handleToggleRightPane: vi.fn(),
    handleToggleBothPanes: vi.fn(),
    handleMaximizePanes: vi.fn(),
    windowState: "split",
    setWindowState: vi.fn(),
    priorFullscreenState: "maximised",
    isJoinedMode: false,
    isAppMaximized: false,
    isFullscreen: false,
    isMinimised: false,
    handleClickMaximise: vi.fn(),
    handleClickRestoreDown: vi.fn(),
    handleClickFullscreen: vi.fn(),
    handleClickExitFullscreen: vi.fn(),
    handleToggleFullscreen: vi.fn(),
    handleClickSplit: vi.fn(),
    handleClickJoin: vi.fn(),
    handleClickMinimise: vi.fn(),
    handleTrayOpenWindowed: vi.fn(),
    handleTrayOpenMaximised: vi.fn(),
    handleTrayOpenFullscreen: vi.fn(),
    handleToggleMaximizeApp: vi.fn(),
    handleResetWidths: vi.fn(),
    handleApplyPreset: vi.fn(),
    handleReset: vi.fn(),
    SNAP_POINTS: defaultSnapPoints,
    snapPoints: defaultSnapPoints,
    MIN_LEFT_WIDTH: 68,
    MIN_MIDDLE_WIDTH: 340,
    ...overrides,
  };
}

describe("FullLayoutApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders initial 3-column split layout with left/right sidebars, resize handles, and center work area", () => {
    const layout = createMockLayout({
      windowState: "split",
      isJoinedMode: false,
      leftWidth: 280,
      rightWidth: 200,
      middleWidth: 920,
    });

    render(<FullLayoutApp layout={layout} />);

    const root = screen.getByTestId("full-layout-app");
    expect(root).toHaveAttribute("data-window-state", "split");

    const leftSidebar = screen.getByTestId("mock-left-sidebar");
    expect(leftSidebar).toHaveAttribute("data-width", "280");
    expect(leftSidebar).toHaveAttribute("data-compact", "false");
    expect(leftSidebar).toHaveAttribute("data-joined", "false");

    const rightSidebar = screen.getByTestId("mock-right-sidebar");
    expect(rightSidebar).toHaveAttribute("data-width", "200");
    expect(rightSidebar).toHaveAttribute("data-compact", "true"); // < 220

    expect(screen.getByTestId("mock-resize-handle-left")).toBeInTheDocument();
    expect(screen.getByTestId("mock-resize-handle-right")).toBeInTheDocument();
    expect(screen.getByTestId("center-preview-container")).toHaveTextContent(
      "Desktop Work Area (920px)"
    );

    expect(screen.queryByTestId("full-screen-view-container")).not.toBeInTheDocument();
    expect(screen.queryByTestId("windowed-top-drag-bar")).not.toBeInTheDocument();
  });

  it("renders joined full-screen layout with compact 68px side rails and JointDualViewContainer", () => {
    const layout = createMockLayout({
      windowState: "maximised",
      isJoinedMode: true,
      isAppMaximized: true,
      activeNav: "tasks",
      isDualView: false,
    });

    render(<FullLayoutApp layout={layout} />);

    expect(screen.getByTestId("mock-left-sidebar")).toHaveAttribute("data-width", "68");
    expect(screen.getByTestId("mock-left-sidebar")).toHaveAttribute("data-compact", "true");
    expect(screen.getByTestId("mock-right-sidebar")).toHaveAttribute("data-width", "68");
    expect(screen.getByTestId("mock-right-sidebar")).toHaveAttribute("data-compact", "true");

    expect(screen.getByTestId("full-screen-view-container")).toHaveAttribute(
      "data-window-state",
      "maximised"
    );
    expect(screen.getByTestId("mock-view-slot-tasks")).toBeInTheDocument();
    expect(screen.queryByTestId("center-preview-container")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mock-resize-handle-left")).not.toBeInTheDocument();

    // Toggling dual view from JointDualViewContainer calls handleToggleJointDualView(true)
    fireEvent.click(screen.getByTestId("toggle-dual-view-button"));
    expect(layout.handleToggleJointDualView).toHaveBeenCalledWith(true);
  });

  it("renders dual views side-by-side in joined mode and switches right pane view", () => {
    const layout = createMockLayout({
      windowState: "maximised",
      isJoinedMode: true,
      activeNav: "home",
      currentRightNav: "chat",
      isDualView: true,
    });

    render(<FullLayoutApp layout={layout} />);

    expect(screen.getByTestId("dual-view-container")).toBeInTheDocument();
    expect(screen.getByTestId("mock-view-slot-home")).toBeInTheDocument();
    expect(screen.getByTestId("mock-view-slot-chat")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("dual-view-right-selector-button"));
    fireEvent.click(screen.getByRole("menuitem", { name: /notes/i }));
    expect(layout.setCurrentRightNav).toHaveBeenCalledWith("notes");
  });

  it("wires sidebar navigation, pane toggles, and resize handle double-clicks to layout callbacks", () => {
    const layout = createMockLayout();

    render(<FullLayoutApp layout={layout} />);

    fireEvent.click(screen.getByText("Select Tasks"));
    expect(layout.setActiveNav).toHaveBeenCalledWith("tasks");

    fireEvent.click(screen.getByText("Right Select Notes"));
    expect(layout.setActiveNav).toHaveBeenCalledWith("notes");

    fireEvent.click(screen.getByText("Toggle Right Pane"));
    expect(layout.handleToggleRightPane).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Join Mode"));
    expect(layout.handleClickJoin).toHaveBeenCalledTimes(1);

    fireEvent.doubleClick(screen.getByTestId("mock-resize-handle-left"));
    expect(layout.handleLeftDoubleClick).toHaveBeenCalledTimes(1);

    fireEvent.doubleClick(screen.getByTestId("mock-resize-handle-right"));
    expect(layout.handleRightDoubleClick).toHaveBeenCalledTimes(1);
  });

  it("renders windowed top drag bar and 8 border resize handles in windowed mode and handles pointer drag/resize", () => {
    const layout = createMockLayout({
      windowState: "windowed",
      isJoinedMode: true,
    });

    render(<FullLayoutApp layout={layout} />);

    const dragBar = screen.getByTestId("windowed-top-drag-bar");
    expect(dragBar).toBeInTheDocument();

    // Right-click (button 2) should be ignored
    fireEvent.pointerDown(dragBar, { button: 2, screenX: 100, screenY: 50, pointerId: 1 });
    expect(tauriBridge.startDraggingWindow).not.toHaveBeenCalled();

    // Primary button drag starts dragging and forwards delta moves
    fireEvent.pointerDown(dragBar, { button: 0, screenX: 100, screenY: 50, pointerId: 1 });
    expect(tauriBridge.startDraggingWindow).toHaveBeenCalledTimes(1);

    fireEvent.pointerMove(dragBar, { screenX: 120, screenY: 65, pointerId: 1 });
    expect(tauriBridge.moveWindowByDelta).toHaveBeenCalledWith(20, 15);

    fireEvent.pointerUp(dragBar, { pointerId: 1 });
    fireEvent.pointerMove(dragBar, { screenX: 140, screenY: 80, pointerId: 1 });
    expect(tauriBridge.moveWindowByDelta).toHaveBeenCalledTimes(1);

    // All 8 resize handles exist
    const edges = [
      "top",
      "bottom",
      "left",
      "right",
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
    ];
    for (const edge of edges) {
      expect(screen.getByTestId(`window-resize-${edge}`)).toBeInTheDocument();
    }

    // Dragging a corner resize handle triggers startResizeWindow + resizeWindowByDelta
    const bottomRight = screen.getByTestId("window-resize-bottom-right");
    fireEvent.pointerDown(bottomRight, { button: 0, screenX: 500, screenY: 400, pointerId: 2 });
    expect(tauriBridge.startResizeWindow).toHaveBeenCalledWith("bottom_right");

    fireEvent.pointerMove(bottomRight, { screenX: 530, screenY: 420, pointerId: 2 });
    expect(tauriBridge.resizeWindowByDelta).toHaveBeenCalledWith("bottom_right", 30, 20);

    fireEvent.pointerUp(bottomRight, { pointerId: 2 });
  });

  it("renders SettingsModal and UpdateNotificationToast when active and wires close/dismiss/reset callbacks", () => {
    const layout = createMockLayout({
      isSettingsOpen: true,
      settingsTab: "appearance",
      updateInfo: {
        available: true,
        currentVersion: "0.3.13",
        version: "0.4.0",
        body: "New features",
      },
    });

    render(<FullLayoutApp layout={layout} />);

    const modal = screen.getByTestId("mock-settings-modal");
    expect(modal).toHaveAttribute("data-tab", "appearance");

    fireEvent.click(screen.getByText("Reset Widths"));
    expect(layout.handleResetWidths).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Close Settings"));
    expect(layout.setIsSettingsOpen).toHaveBeenCalledWith(false);

    expect(screen.getByTestId("mock-update-toast")).toHaveTextContent("Update 0.4.0");
    fireEvent.click(screen.getByText("View Update"));
    expect(layout.handleOpenSettings).toHaveBeenCalledWith("updates");

    fireEvent.click(screen.getByText("Dismiss Update"));
    expect(layout.setUpdateInfo).toHaveBeenCalledWith(null);
  });

  it("hides UpdateNotificationToast when updateInfo is unavailable", () => {
    const layout = createMockLayout({
      updateInfo: {
        available: false,
        currentVersion: "0.3.13",
        version: "0.3.13",
      },
    });

    render(<FullLayoutApp layout={layout} />);
    expect(screen.queryByTestId("mock-update-toast")).not.toBeInTheDocument();
  });

  it("toggles between 1 view and 2 views via rail control and Ctrl+\\ shortcut in fullscreen mode (Issue #164)", () => {
    const layout = createMockLayout({
      isJoinedMode: true,
      windowState: "fullscreen",
      isDualView: false,
    });

    const { rerender } = render(<FullLayoutApp layout={layout} />);

    expect(screen.getByTestId("mock-left-sidebar")).toHaveAttribute("data-dual-view", "false");

    // Clicking the rail toggle switches to 2 views
    fireEvent.click(screen.getByText("Toggle Dual View Rail"));
    expect(layout.handleToggleJointDualView).toHaveBeenCalledWith(true);

    // Pressing Ctrl+\ switches back to 1 view when isDualView is true
    const dualLayout = createMockLayout({
      isJoinedMode: true,
      windowState: "fullscreen",
      isDualView: true,
    });
    rerender(<FullLayoutApp layout={dualLayout} />);

    fireEvent.keyDown(window, { key: "\\", ctrlKey: true });
    expect(dualLayout.handleToggleJointDualView).toHaveBeenCalledWith(false);
  });
});
