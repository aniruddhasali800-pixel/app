/**
 * CAD Geometric Operations Engine
 * Equivalent to AutoCAD's C++ geometry kernel for TRIM, OFFSET, FILLET, EXTEND, CHAMFER.
 * All math operates in world-space 2D coordinates.
 */

import { Point2D, CADEntity, LineEntity, CircleEntity, ArcEntity } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Basic Math Helpers
// ─────────────────────────────────────────────────────────────────────────────

export function dist(a: Point2D, b: Point2D): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function lerp(a: Point2D, b: Point2D, t: number): Point2D {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function normalize(v: Point2D): Point2D {
  const len = Math.sqrt(v.x * v.x + v.y * v.y);
  if (len < 1e-10) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function perpendicular(v: Point2D): Point2D {
  return { x: -v.y, y: v.x };
}

export function dot(a: Point2D, b: Point2D): number {
  return a.x * b.x + a.y * b.y;
}

export function cross2D(a: Point2D, b: Point2D): number {
  return a.x * b.y - a.y * b.x;
}

// ─────────────────────────────────────────────────────────────────────────────
// Line-Line Intersection
// ─────────────────────────────────────────────────────────────────────────────

export interface LineSegIntersect {
  point: Point2D;
  t1: number; // parameter on seg1 (0..1)
  t2: number; // parameter on seg2 (0..1)
}

export function lineLineIntersect(
  a1: Point2D, a2: Point2D,
  b1: Point2D, b2: Point2D
): LineSegIntersect | null {
  const d1 = { x: a2.x - a1.x, y: a2.y - a1.y };
  const d2 = { x: b2.x - b1.x, y: b2.y - b1.y };
  const crossD = cross2D(d1, d2);
  if (Math.abs(crossD) < 1e-10) return null; // parallel

  const diff = { x: b1.x - a1.x, y: b1.y - a1.y };
  const t1 = cross2D(diff, d2) / crossD;
  const t2 = cross2D(diff, d1) / crossD;

  return {
    point: { x: a1.x + t1 * d1.x, y: a1.y + t1 * d1.y },
    t1, t2
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Line-Circle Intersection
// ─────────────────────────────────────────────────────────────────────────────

export function lineCircleIntersect(
  p1: Point2D, p2: Point2D,
  center: Point2D, radius: number
): Point2D[] {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const fx = p1.x - center.x;
  const fy = p1.y - center.y;

  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  let disc = b * b - 4 * a * c;

  if (disc < 0) return [];
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);

  const results: Point2D[] = [];
  if (t1 >= 0 && t1 <= 1) results.push({ x: p1.x + t1 * dx, y: p1.y + t1 * dy });
  if (Math.abs(t2 - t1) > 1e-10 && t2 >= 0 && t2 <= 1)
    results.push({ x: p1.x + t2 * dx, y: p1.y + t2 * dy });
  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// Closest Point on Segment
// ─────────────────────────────────────────────────────────────────────────────

export function closestPointOnSegment(p: Point2D, a: Point2D, b: Point2D): { point: Point2D; t: number } {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  const ap = { x: p.x - a.x, y: p.y - a.y };
  const len2 = ab.x * ab.x + ab.y * ab.y;
  if (len2 < 1e-10) return { point: a, t: 0 };
  const t = Math.max(0, Math.min(1, dot(ap, ab) / len2));
  return { point: { x: a.x + t * ab.x, y: a.y + t * ab.y }, t };
}

// ─────────────────────────────────────────────────────────────────────────────
// OFFSET Operation
// AutoCAD: creates parallel line/arc at a given distance
// ─────────────────────────────────────────────────────────────────────────────

export function offsetLine(
  start: Point2D, end: Point2D,
  distance: number, side: 'left' | 'right'
): { start: Point2D; end: Point2D } {
  const dir = normalize({ x: end.x - start.x, y: end.y - start.y });
  const perp = perpendicular(dir);
  const sign = side === 'left' ? 1 : -1;
  const offset = { x: perp.x * distance * sign, y: perp.y * distance * sign };
  return {
    start: { x: start.x + offset.x, y: start.y + offset.y },
    end: { x: end.x + offset.x, y: end.y + offset.y }
  };
}

export function offsetCircle(
  center: Point2D, radius: number,
  distance: number, outward: boolean
): number {
  return outward ? radius + distance : Math.max(0, radius - distance);
}

// Determine which side of a line a click point is on
export function sideOfLine(lineStart: Point2D, lineEnd: Point2D, point: Point2D): 'left' | 'right' {
  const cross = cross2D(
    { x: lineEnd.x - lineStart.x, y: lineEnd.y - lineStart.y },
    { x: point.x - lineStart.x, y: point.y - lineStart.y }
  );
  return cross > 0 ? 'left' : 'right';
}

// ─────────────────────────────────────────────────────────────────────────────
// FILLET Operation
// AutoCAD: rounds corner between two lines with a given radius
// ─────────────────────────────────────────────────────────────────────────────

export interface FilletResult {
  line1End: Point2D;     // trimmed end of line 1
  line2Start: Point2D;   // trimmed start of line 2
  arcCenter: Point2D;
  arcRadius: number;
  arcStartAngle: number;
  arcEndAngle: number;
}

export function computeFillet(
  a1: Point2D, a2: Point2D, // line 1
  b1: Point2D, b2: Point2D, // line 2
  radius: number
): FilletResult | null {
  // Find intersection of the two lines (extended)
  const intersect = lineLineIntersect(a1, a2, b1, b2);
  if (!intersect) return null;

  const corner = intersect.point;

  // Direction vectors from corner
  const dir1 = normalize({ x: a1.x - corner.x, y: a1.y - corner.y });
  const dir2 = normalize({ x: b2.x - corner.x, y: b2.y - corner.y });

  // Angle bisector
  const bisector = normalize({ x: dir1.x + dir2.x, y: dir1.y + dir2.y });

  // Half angle between the two lines
  const cosHalf = dot(dir1, bisector);
  if (Math.abs(cosHalf) < 1e-10) return null;

  // Distance from corner to arc center
  const distToCenter = radius / Math.sin(Math.acos(Math.max(-1, Math.min(1, cosHalf))));

  // Arc center
  const arcCenter = { x: corner.x + bisector.x * distToCenter, y: corner.y + bisector.y * distToCenter };

  // Tangent points on each line
  const perp1 = perpendicular(normalize({ x: a2.x - a1.x, y: a2.y - a1.y }));
  const perp2 = perpendicular(normalize({ x: b2.x - b1.x, y: b2.y - b1.y }));

  // Project arc center onto each line for tangent points
  const t1Closest = closestPointOnSegment(arcCenter, a1, a2);
  const t2Closest = closestPointOnSegment(arcCenter, b1, b2);
  const tp1 = t1Closest.point;
  const tp2 = t2Closest.point;

  // Arc angles
  const angle1 = Math.atan2(tp1.y - arcCenter.y, tp1.x - arcCenter.x);
  const angle2 = Math.atan2(tp2.y - arcCenter.y, tp2.x - arcCenter.x);

  // Determine arc direction (shorter arc)
  let startAngle = angle1;
  let endAngle = angle2;
  let diff = endAngle - startAngle;
  if (diff > Math.PI) diff -= 2 * Math.PI;
  if (diff < -Math.PI) diff += 2 * Math.PI;
  if (diff < 0) { [startAngle, endAngle] = [endAngle, startAngle]; }

  return {
    line1End: tp1,
    line2Start: tp2,
    arcCenter,
    arcRadius: radius,
    arcStartAngle: startAngle,
    arcEndAngle: endAngle
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CHAMFER Operation
// AutoCAD: cuts corner between two lines at given distances
// ─────────────────────────────────────────────────────────────────────────────

export interface ChamferResult {
  line1End: Point2D;   // trimmed end of line 1
  line2Start: Point2D; // trimmed start of line 2
  // chamfer line connects line1End -> line2Start
}

export function computeChamfer(
  a1: Point2D, a2: Point2D,
  b1: Point2D, b2: Point2D,
  dist1: number, dist2: number
): ChamferResult | null {
  const intersect = lineLineIntersect(a1, a2, b1, b2);
  if (!intersect) return null;
  const corner = intersect.point;

  const dir1 = normalize({ x: a1.x - corner.x, y: a1.y - corner.y });
  const dir2 = normalize({ x: b2.x - corner.x, y: b2.y - corner.y });

  const cp1 = { x: corner.x + dir1.x * dist1, y: corner.y + dir1.y * dist1 };
  const cp2 = { x: corner.x + dir2.x * dist2, y: corner.y + dir2.y * dist2 };

  return { line1End: cp1, line2Start: cp2 };
}

// ─────────────────────────────────────────────────────────────────────────────
// TRIM Operation
// AutoCAD: trims part of a line/arc that crosses a cutting edge
// ─────────────────────────────────────────────────────────────────────────────

export interface TrimResult {
  segments: Array<{ start: Point2D; end: Point2D }>;
}

export function trimLineWithLine(
  target: LineEntity,
  cutter: LineEntity,
  clickPoint: Point2D
): LineEntity[] | null {
  const intersect = lineLineIntersect(target.start, target.end, cutter.start, cutter.end);
  if (!intersect || intersect.t1 <= 0 || intersect.t1 >= 1) return null;

  const ip = intersect.point;

  // Determine which side of the intersection the click is on
  const tClick = closestPointOnSegment(clickPoint, target.start, target.end).t;
  const tIntersect = intersect.t1;

  // Keep the segment away from the click side
  if (tClick < tIntersect) {
    // Click is on start side → trim start→intersection, keep intersection→end
    return [{
      ...target,
      id: target.id + '_t',
      start: ip,
      end: target.end
    }];
  } else {
    // Click is on end side → keep start→intersection, trim intersection→end
    return [{
      ...target,
      id: target.id + '_t',
      start: target.start,
      end: ip
    }];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// EXTEND Operation
// AutoCAD: extends a line to meet a boundary edge
// ─────────────────────────────────────────────────────────────────────────────

export function extendLineToBoundary(
  target: LineEntity,
  boundary: LineEntity,
  clickPoint: Point2D
): LineEntity | null {
  // Extended line: use infinite ray
  const dir = normalize({ x: target.end.x - target.start.x, y: target.end.y - target.start.y });
  const farEnd = { x: target.end.x + dir.x * 1e6, y: target.end.y + dir.y * 1e6 };

  const intersect = lineLineIntersect(target.start, farEnd, boundary.start, boundary.end);
  if (!intersect || intersect.t2 < 0 || intersect.t2 > 1) return null;
  if (intersect.t1 < 1) return null; // intersection is before existing end

  return {
    ...target,
    id: target.id + '_e',
    end: intersect.point
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SPLINE Rendering (Catmull-Rom → Cubic Bezier approximation)
// AutoCAD uses NURBS internally; we use Catmull-Rom for smooth curves
// ─────────────────────────────────────────────────────────────────────────────

export function catmullRomPoints(controlPoints: Point2D[], numSegments = 20): Point2D[] {
  if (controlPoints.length < 2) return controlPoints;
  const result: Point2D[] = [];
  const pts = [controlPoints[0], ...controlPoints, controlPoints[controlPoints.length - 1]];

  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2];
    for (let j = 0; j <= numSegments; j++) {
      const t = j / numSegments;
      const t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      result.push({ x, y });
    }
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// HATCH Boundary Fill (polygon point-in-test)
// ─────────────────────────────────────────────────────────────────────────────

export function pointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersects = ((yi > point.y) !== (yj > point.y)) &&
      (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

// ─────────────────────────────────────────────────────────────────────────────
// MEASURE Operations
// ─────────────────────────────────────────────────────────────────────────────

export function measureDistance(a: Point2D, b: Point2D): number {
  return dist(a, b);
}

export function measureAngleDeg(a: Point2D, b: Point2D): number {
  return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
}

export function polygonArea(points: Point2D[]): number {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += (points[j].x + points[i].x) * (points[j].y - points[i].y);
  }
  return Math.abs(area / 2);
}

export function polygonPerimeter(points: Point2D[]): number {
  let perimeter = 0;
  for (let i = 0; i < points.length; i++) {
    const next = (i + 1) % points.length;
    perimeter += dist(points[i], points[next]);
  }
  return perimeter;
}

// ─────────────────────────────────────────────────────────────────────────────
// BLOCK: Apply transform to entities (INSERT operation)
// ─────────────────────────────────────────────────────────────────────────────

export function transformPoint(p: Point2D, pos: Point2D, scaleX: number, scaleY: number, rotation: number): Point2D {
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return {
    x: pos.x + (p.x * scaleX * cos - p.y * scaleY * sin),
    y: pos.y + (p.x * scaleX * sin + p.y * scaleY * cos)
  };
}

// Entity hit test for TRIM/EXTEND target selection
export function distanceToEntity(point: Point2D, entity: CADEntity): number {
  switch (entity.type) {
    case 'LINE': {
      const e = entity as import('./types').LineEntity;
      return dist(closestPointOnSegment(point, e.start, e.end).point, point);
    }
    case 'CIRCLE': {
      const e = entity as import('./types').CircleEntity;
      return Math.abs(dist(point, e.center) - e.radius);
    }
    case 'RECTANGLE': {
      const e = entity as import('./types').RectangleEntity;
      const corners = [
        e.corner1,
        { x: e.corner2.x, y: e.corner1.y },
        e.corner2,
        { x: e.corner1.x, y: e.corner2.y }
      ];
      let minD = Infinity;
      for (let i = 0; i < 4; i++) {
        const d = dist(closestPointOnSegment(point, corners[i], corners[(i + 1) % 4]).point, point);
        if (d < minD) minD = d;
      }
      return minD;
    }
    default:
      return Infinity;
  }
}
