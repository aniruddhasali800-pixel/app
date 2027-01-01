import { Point2D } from './types';

export class CADMath {
  static dist(p1: Point2D, p2: Point2D): number {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.hypot(dx, dy);
  }

  static distSq(p1: Point2D, p2: Point2D): number {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return dx * dx + dy * dy;
  }

  static angle(p1: Point2D, p2: Point2D): number {
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  static toDegrees(rad: number): number {
    let deg = (rad * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return deg;
  }

  static toRadians(deg: number): number {
    return (deg * Math.PI) / 180;
  }

  static midpoint(p1: Point2D, p2: Point2D): Point2D {
    return {
      x: (p1.x + p2.x) / 2,
      y: (p1.y + p2.y) / 2
    };
  }

  static projectPointOnSegment(p: Point2D, a: Point2D, b: Point2D): { point: Point2D; t: number; dist: number } {
    const l2 = this.distSq(a, b);
    if (l2 === 0) {
      return { point: { ...a }, t: 0, dist: this.dist(p, a) };
    }
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
    const projection = {
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y)
    };
    return {
      point: projection,
      t,
      dist: this.dist(p, projection)
    };
  }

  static lineLineIntersection(p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D): Point2D | null {
    const d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(d) < 1e-9) return null;

    const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
    const u = -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) / d;

    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y)
      };
    }
    return null;
  }

  static applyOrtho(start: Point2D, current: Point2D): Point2D {
    const dx = Math.abs(current.x - start.x);
    const dy = Math.abs(current.y - start.y);
    if (dx >= dy) {
      return { x: current.x, y: start.y };
    } else {
      return { x: start.x, y: current.y };
    }
  }

  static applyPolar(start: Point2D, current: Point2D, stepDegrees: number = 45, toleranceDeg: number = 3): { point: Point2D; snapped: boolean; angleDeg: number } {
    const angleRad = Math.atan2(current.y - start.y, current.x - start.x);
    let deg = this.toDegrees(angleRad);
    const dist = this.dist(start, current);

    // Find nearest step multiple
    const remainder = deg % stepDegrees;
    const snapCandidate = remainder < stepDegrees / 2 
      ? deg - remainder 
      : deg + (stepDegrees - remainder);

    const diff = Math.abs(deg - snapCandidate);
    if (diff <= toleranceDeg || Math.abs(diff - 360) <= toleranceDeg) {
      const snapRad = this.toRadians(snapCandidate);
      return {
        point: {
          x: start.x + dist * Math.cos(snapRad),
          y: start.y + dist * Math.sin(snapRad)
        },
        snapped: true,
        angleDeg: Math.round(snapCandidate) % 360
      };
    }

    return { point: current, snapped: false, angleDeg: Math.round(deg) };
  }

  static snapToGrid(p: Point2D, gridSize: number): Point2D {
    return {
      x: Math.round(p.x / gridSize) * gridSize,
      y: Math.round(p.y / gridSize) * gridSize
    };
  }

  static isPointInBox(p: Point2D, minX: number, minY: number, maxX: number, maxY: number): boolean {
    return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  }
}
