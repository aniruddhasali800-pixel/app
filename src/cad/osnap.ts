import { CADEntity, Point2D, SnapResult } from './types';
import { CADMath } from './math';

export class OSnapEngine {
  // Snapping distance threshold in screen pixels
  static SNAP_TOLERANCE_PX = 14;

  static findSnap(
    worldPos: Point2D,
    entities: CADEntity[],
    zoom: number,
    activeSnapModes: {
      endpoint: boolean;
      midpoint: boolean;
      center: boolean;
      quadrant: boolean;
      intersection: boolean;
      perpendicular: boolean;
      nearest: boolean;
    },
    referencePoint?: Point2D
  ): SnapResult | null {
    const worldTolerance = this.SNAP_TOLERANCE_PX / zoom;
    let closestSnap: SnapResult | null = null;
    let minDistance = worldTolerance;

    for (const ent of entities) {
      if (ent.type === 'LINE') {
        // Endpoints
        if (activeSnapModes.endpoint) {
          const d1 = CADMath.dist(worldPos, ent.start);
          if (d1 < minDistance) {
            minDistance = d1;
            closestSnap = { point: { ...ent.start }, type: 'ENDPOINT', entityId: ent.id, markerType: 'SQUARE' };
          }
          const d2 = CADMath.dist(worldPos, ent.end);
          if (d2 < minDistance) {
            minDistance = d2;
            closestSnap = { point: { ...ent.end }, type: 'ENDPOINT', entityId: ent.id, markerType: 'SQUARE' };
          }
        }

        // Midpoint
        if (activeSnapModes.midpoint) {
          const mid = CADMath.midpoint(ent.start, ent.end);
          const dMid = CADMath.dist(worldPos, mid);
          if (dMid < minDistance) {
            minDistance = dMid;
            closestSnap = { point: mid, type: 'MIDPOINT', entityId: ent.id, markerType: 'TRIANGLE' };
          }
        }

        // Perpendicular (if we have a reference point)
        if (activeSnapModes.perpendicular && referencePoint) {
          const proj = CADMath.projectPointOnSegment(referencePoint, ent.start, ent.end);
          const dProj = CADMath.dist(worldPos, proj.point);
          if (dProj < minDistance) {
            minDistance = dProj;
            closestSnap = { point: proj.point, type: 'PERPENDICULAR', entityId: ent.id, markerType: 'PERPENDICULAR' };
          }
        }

        // Nearest
        if (activeSnapModes.nearest && !closestSnap) {
          const proj = CADMath.projectPointOnSegment(worldPos, ent.start, ent.end);
          if (proj.dist < worldTolerance) {
            closestSnap = { point: proj.point, type: 'NEAREST', entityId: ent.id, markerType: 'HOURGLASS' };
          }
        }
      } else if (ent.type === 'POLYLINE') {
        const pts = ent.points;
        for (let i = 0; i < pts.length; i++) {
          if (activeSnapModes.endpoint) {
            const d = CADMath.dist(worldPos, pts[i]);
            if (d < minDistance) {
              minDistance = d;
              closestSnap = { point: { ...pts[i] }, type: 'ENDPOINT', entityId: ent.id, markerType: 'SQUARE' };
            }
          }
          const nextIndex = (i + 1) % pts.length;
          if (i + 1 < pts.length || ent.closed) {
            const p1 = pts[i];
            const p2 = pts[nextIndex];
            if (activeSnapModes.midpoint) {
              const mid = CADMath.midpoint(p1, p2);
              const dMid = CADMath.dist(worldPos, mid);
              if (dMid < minDistance) {
                minDistance = dMid;
                closestSnap = { point: mid, type: 'MIDPOINT', entityId: ent.id, markerType: 'TRIANGLE' };
              }
            }
            if (activeSnapModes.nearest && !closestSnap) {
              const proj = CADMath.projectPointOnSegment(worldPos, p1, p2);
              if (proj.dist < worldTolerance) {
                closestSnap = { point: proj.point, type: 'NEAREST', entityId: ent.id, markerType: 'HOURGLASS' };
              }
            }
          }
        }
      } else if (ent.type === 'CIRCLE' || ent.type === 'ARC') {
        // Center
        if (activeSnapModes.center) {
          const dCenter = CADMath.dist(worldPos, ent.center);
          if (dCenter < minDistance) {
            minDistance = dCenter;
            closestSnap = { point: { ...ent.center }, type: 'CENTER', entityId: ent.id, markerType: 'CIRCLE' };
          }
        }

        // Quadrants
        if (activeSnapModes.quadrant && ent.type === 'CIRCLE') {
          const quads: Point2D[] = [
            { x: ent.center.x + ent.radius, y: ent.center.y },
            { x: ent.center.x - ent.radius, y: ent.center.y },
            { x: ent.center.x, y: ent.center.y + ent.radius },
            { x: ent.center.x, y: ent.center.y - ent.radius }
          ];
          for (const q of quads) {
            const dQ = CADMath.dist(worldPos, q);
            if (dQ < minDistance) {
              minDistance = dQ;
              closestSnap = { point: q, type: 'QUADRANT', entityId: ent.id, markerType: 'DIAMOND' };
            }
          }
        }
      } else if (ent.type === 'RECTANGLE') {
        const p1 = ent.corner1;
        const p2 = { x: ent.corner2.x, y: ent.corner1.y };
        const p3 = ent.corner2;
        const p4 = { x: ent.corner1.x, y: ent.corner2.y };
        const corners = [p1, p2, p3, p4];

        if (activeSnapModes.endpoint) {
          for (const c of corners) {
            const d = CADMath.dist(worldPos, c);
            if (d < minDistance) {
              minDistance = d;
              closestSnap = { point: { ...c }, type: 'ENDPOINT', entityId: ent.id, markerType: 'SQUARE' };
            }
          }
        }
        if (activeSnapModes.midpoint) {
          const mids = [
            CADMath.midpoint(p1, p2),
            CADMath.midpoint(p2, p3),
            CADMath.midpoint(p3, p4),
            CADMath.midpoint(p4, p1)
          ];
          for (const m of mids) {
            const d = CADMath.dist(worldPos, m);
            if (d < minDistance) {
              minDistance = d;
              closestSnap = { point: m, type: 'MIDPOINT', entityId: ent.id, markerType: 'TRIANGLE' };
            }
          }
        }
        if (activeSnapModes.center) {
          const center = CADMath.midpoint(p1, p3);
          const d = CADMath.dist(worldPos, center);
          if (d < minDistance) {
            minDistance = d;
            closestSnap = { point: center, type: 'CENTER', entityId: ent.id, markerType: 'CIRCLE' };
          }
        }
      }
    }

    // Intersections between lines
    if (activeSnapModes.intersection && entities.length > 1) {
      const lineLike: { id: string; p1: Point2D; p2: Point2D }[] = [];
      for (const ent of entities) {
        if (ent.type === 'LINE') {
          lineLike.push({ id: ent.id, p1: ent.start, p2: ent.end });
        } else if (ent.type === 'RECTANGLE') {
          const c1 = ent.corner1;
          const c2 = { x: ent.corner2.x, y: ent.corner1.y };
          const c3 = ent.corner2;
          const c4 = { x: ent.corner1.x, y: ent.corner2.y };
          lineLike.push({ id: ent.id, p1: c1, p2: c2 });
          lineLike.push({ id: ent.id, p1: c2, p2: c3 });
          lineLike.push({ id: ent.id, p1: c3, p2: c4 });
          lineLike.push({ id: ent.id, p1: c4, p2: c1 });
        }
      }

      for (let i = 0; i < lineLike.length; i++) {
        for (let j = i + 1; j < lineLike.length; j++) {
          if (lineLike[i].id === lineLike[j].id) continue;
          const inter = CADMath.lineLineIntersection(
            lineLike[i].p1,
            lineLike[i].p2,
            lineLike[j].p1,
            lineLike[j].p2
          );
          if (inter) {
            const dInter = CADMath.dist(worldPos, inter);
            if (dInter < minDistance) {
              minDistance = dInter;
              closestSnap = { point: inter, type: 'INTERSECTION', entityId: lineLike[i].id, markerType: 'CROSS' };
            }
          }
        }
      }
    }

    return closestSnap;
  }
}
