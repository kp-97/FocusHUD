export interface TreeNode3D {
  id: string;
  title: string;
  completed?: boolean;
  children?: TreeNode3D[];
}

export interface SpatialNode {
  id: string;
  title: string;
  completed: boolean;
  x: number;
  y: number;
  z: number;
  parentId: string | null;
  depth: number;
}

export interface ProjectedNode {
  node: SpatialNode;
  px: number;
  py: number;
  scale: number;
  radius: number;
  zOrder: number;
}

export interface Tree3DRendererOptions {
  canvas: HTMLCanvasElement;
  accentColor?: string;
  onActiveNodeChange?: (node: SpatialNode | null) => void;
  onSelectNode?: (nodeId: string) => void;
  onHoverNodeChange?: (node: SpatialNode | null) => void;
  onVerticalLockChange?: (locked: boolean) => void;
  onZoomChange?: (zoom: number) => void;
  onPitchChange?: (pitch: number) => void;
}

export type ProjectFn = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number
) => { px: number; py: number; scale: number; zOrder: number } | null;
