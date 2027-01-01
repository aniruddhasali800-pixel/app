export interface Point2D {
  x: number;
  y: number;
}

export type EntityType = 'LINE' | 'POLYLINE' | 'CIRCLE' | 'ARC' | 'RECTANGLE' | 'TEXT' | 'DIMENSION' | 'HATCH' | 'SPLINE' | 'INSERT';

export interface BaseEntity {
  id: string;
  type: EntityType;
  layer: string;
  color?: string;
  lineWeight?: number;
  lineType?: 'CONTINUOUS' | 'DASHED' | 'DOTTED' | 'CENTER';
  selected?: boolean;
}

export interface LineEntity extends BaseEntity {
  type: 'LINE';
  start: Point2D;
  end: Point2D;
}

export interface PolylineEntity extends BaseEntity {
  type: 'POLYLINE';
  points: Point2D[];
  closed: boolean;
}

export interface CircleEntity extends BaseEntity {
  type: 'CIRCLE';
  center: Point2D;
  radius: number;
}

export interface ArcEntity extends BaseEntity {
  type: 'ARC';
  center: Point2D;
  radius: number;
  startAngle: number;
  endAngle: number;
}

export interface RectangleEntity extends BaseEntity {
  type: 'RECTANGLE';
  corner1: Point2D;
  corner2: Point2D;
}

export interface TextEntity extends BaseEntity {
  type: 'TEXT';
  position: Point2D;
  text: string;
  height: number;
  rotation?: number;
}

export interface DimensionEntity extends BaseEntity {
  type: 'DIMENSION';
  p1: Point2D;
  p2: Point2D;
  dimPoint: Point2D;
  textOverride?: string;
}

export interface HatchEntity extends BaseEntity {
  type: 'HATCH';
  boundary: Point2D[];
  pattern: 'SOLID' | 'ANSI31' | 'ANSI32' | 'CROSS' | 'DOTS' | 'LINE';
  angle: number;
  scale: number;
  fillColor?: string;
}

export interface SplineEntity extends BaseEntity {
  type: 'SPLINE';
  controlPoints: Point2D[];
  degree: number;
}

export interface InsertEntity extends BaseEntity {
  type: 'INSERT';
  blockName: string;
  position: Point2D;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export interface BlockDefinition {
  name: string;
  entities: CADEntity[];
  basePoint: Point2D;
}

export type CADEntity = LineEntity | PolylineEntity | CircleEntity | ArcEntity | RectangleEntity | TextEntity | DimensionEntity | HatchEntity | SplineEntity | InsertEntity;

export interface Layer {
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  lineWeight: number;
  lineType: 'CONTINUOUS' | 'DASHED' | 'DOTTED';
}

export type SnapType = 'ENDPOINT' | 'MIDPOINT' | 'CENTER' | 'QUADRANT' | 'INTERSECTION' | 'PERPENDICULAR' | 'NEAREST';

export interface SnapResult {
  point: Point2D;
  type: SnapType;
  entityId: string;
  markerType: string;
}

export type ToolMode =
  | 'SELECT'
  | 'LINE'
  | 'POLYLINE'
  | 'CIRCLE'
  | 'ARC'
  | 'RECTANGLE'
  | 'TEXT'
  | 'DIMENSION'
  | 'HATCH'
  | 'SPLINE'
  | 'MOVE'
  | 'COPY'
  | 'ROTATE'
  | 'SCALE'
  | 'MIRROR'
  | 'TRIM'
  | 'EXTEND'
  | 'OFFSET'
  | 'FILLET'
  | 'CHAMFER'
  | 'ERASE'
  | 'MEASURE_DIST'
  | 'MEASURE_AREA';

export interface ViewportTransform {
  zoom: number;
  panX: number;
  panY: number;
}

export interface SelectionBox {
  startScreen: Point2D;
  currentScreen: Point2D;
  isCrossing: boolean;
}
