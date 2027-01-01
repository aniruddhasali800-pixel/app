import { CADState } from './state';
import { Viewport } from './viewport';
import { CADEntity, Point2D, SelectionBox, SnapResult, HatchEntity, SplineEntity } from './types';
import { CADMath } from './math';
import { catmullRomPoints, polygonArea, polygonPerimeter } from './operations';

export class CADRenderer {
  ctx: CanvasRenderingContext2D;
  viewport: Viewport;
  state: CADState;

  constructor(ctx: CanvasRenderingContext2D, viewport: Viewport, state: CADState) {
    this.ctx = ctx;
    this.viewport = viewport;
    this.state = state;
  }

  render(selectionBox: SelectionBox | null, polarRay: { origin: Point2D; angleDeg: number } | null) {
    const { ctx, viewport, state } = this;
    const w = viewport.width;
    const h = viewport.height;

    // 1. Clear with AutoCAD Dark Canvas background
    ctx.fillStyle = '#21252b';
    ctx.fillRect(0, 0, w, h);

    // 2. Render CAD Grid
    if (state.gridEnabled) {
      this.renderGrid();
    }

    // 3. Render Axis lines (X=0 and Y=0)
    this.renderAxes();

    // 4. Render All Entities
    for (const ent of state.entities) {
      this.renderEntity(ent);
    }

    // 5. Render Active Tool Rubber-Banding Preview
    this.renderActiveToolPreview();

    // 6. Render Polar Tracking Ray
    if (polarRay && state.polarEnabled) {
      this.renderPolarRay(polarRay.origin, polarRay.angleDeg);
    }

    // 7. Render Selection Box (Blue Window vs Green Crossing)
    if (selectionBox) {
      this.renderSelectionBox(selectionBox);
    }

    // 8. Render OSNAP Indicator & Tooltip
    if (state.osnapEnabled && state.activeSnap) {
      this.renderSnapMarker(state.activeSnap);
    }

    // 9. Render UCS Origin Icon (User Coordinate System)
    this.renderUCSIcon();

    // 10. Render AutoCAD Full-Screen Crosshair Cursor
    this.renderCrosshair();
  }

  private renderGrid() {
    const { ctx, viewport } = this;
    const zoom = viewport.transform.zoom;

    // Determine grid step dynamically based on zoom level
    let step = 10;
    while (step * zoom < 20) step *= 5;
    while (step * zoom > 120) step /= 5;

    const topLeftWorld = viewport.screenToWorld({ x: 0, y: 0 });
    const bottomRightWorld = viewport.screenToWorld({ x: viewport.width, y: viewport.height });

    const startX = Math.floor(topLeftWorld.x / step) * step;
    const endX = Math.ceil(bottomRightWorld.x / step) * step;
    const startY = Math.floor(bottomRightWorld.y / step) * step;
    const endY = Math.ceil(topLeftWorld.y / step) * step;

    ctx.save();
    ctx.lineWidth = 1;

    for (let x = startX; x <= endX; x += step) {
      const isMajor = Math.round(x / step) % 5 === 0;
      ctx.strokeStyle = isMajor ? '#333842' : '#282c34';
      const screenX = viewport.worldToScreen({ x, y: 0 }).x;
      ctx.beginPath();
      ctx.moveTo(screenX, 0);
      ctx.lineTo(screenX, viewport.height);
      ctx.stroke();
    }

    for (let y = startY; y <= endY; y += step) {
      const isMajor = Math.round(y / step) % 5 === 0;
      ctx.strokeStyle = isMajor ? '#333842' : '#282c34';
      const screenY = viewport.worldToScreen({ x: 0, y }).y;
      ctx.beginPath();
      ctx.moveTo(0, screenY);
      ctx.lineTo(viewport.width, screenY);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderAxes() {
    const { ctx, viewport } = this;
    const origin = viewport.worldToScreen({ x: 0, y: 0 });

    ctx.save();
    ctx.lineWidth = 1.5;

    // X Axis (Muted Red)
    ctx.strokeStyle = 'rgba(235, 87, 87, 0.4)';
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(viewport.width, origin.y);
    ctx.stroke();

    // Y Axis (Muted Green)
    ctx.strokeStyle = 'rgba(39, 174, 96, 0.4)';
    ctx.beginPath();
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, viewport.height);
    ctx.stroke();

    ctx.restore();
  }

  private renderEntity(ent: CADEntity) {
    const { ctx, viewport, state } = this;
    const isSelected = state.selectedIds.has(ent.id);
    const color = isSelected ? '#00e5ff' : state.getEntityColor(ent);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1, (ent.lineWeight || 0.25) * 3);

    if (ent.lineType === 'DASHED') {
      ctx.setLineDash([8, 6]);
    } else if (ent.lineType === 'DOTTED') {
      ctx.setLineDash([2, 4]);
    } else {
      ctx.setLineDash([]);
    }

    if (isSelected) {
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 6;
    }

    if (ent.type === 'LINE') {
      const p1 = viewport.worldToScreen(ent.start);
      const p2 = viewport.worldToScreen(ent.end);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      if (isSelected) {
        this.renderGrips([p1, p2, CADMath.midpoint(p1, p2)]);
      }
    } else if (ent.type === 'CIRCLE') {
      const c = viewport.worldToScreen(ent.center);
      const r = ent.radius * viewport.transform.zoom;
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(1, r), 0, Math.PI * 2);
      ctx.stroke();

      if (isSelected) {
        this.renderGrips([
          c,
          { x: c.x + r, y: c.y },
          { x: c.x - r, y: c.y },
          { x: c.x, y: c.y + r },
          { x: c.x, y: c.y - r }
        ]);
      }
    } else if (ent.type === 'ARC') {
      const c = viewport.worldToScreen(ent.center);
      const r = ent.radius * viewport.transform.zoom;
      // Invert angles for inverted Y
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(1, r), -ent.endAngle, -ent.startAngle);
      ctx.stroke();
    } else if (ent.type === 'RECTANGLE') {
      const p1 = viewport.worldToScreen(ent.corner1);
      const p2 = viewport.worldToScreen(ent.corner2);
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      ctx.strokeRect(x, y, w, h);

      if (isSelected) {
        this.renderGrips([
          { x, y },
          { x: x + w, y },
          { x: x + w, y: y + h },
          { x, y: y + h }
        ]);
      }
    } else if (ent.type === 'POLYLINE') {
      if (ent.points.length > 0) {
        ctx.beginPath();
        const start = viewport.worldToScreen(ent.points[0]);
        ctx.moveTo(start.x, start.y);
        for (let i = 1; i < ent.points.length; i++) {
          const pt = viewport.worldToScreen(ent.points[i]);
          ctx.lineTo(pt.x, pt.y);
        }
        if (ent.closed) ctx.closePath();
        ctx.stroke();

        if (isSelected) {
          const screenPts = ent.points.map(p => viewport.worldToScreen(p));
          this.renderGrips(screenPts);
        }
      }
    } else if (ent.type === 'TEXT') {
      const p = viewport.worldToScreen(ent.position);
      const fontSize = Math.max(10, ent.height * viewport.transform.zoom);
      ctx.font = `${fontSize}px Inter, sans-serif`;
      ctx.fillText(ent.text, p.x, p.y);
    } else if (ent.type === 'DIMENSION') {
      this.renderDimension(ent);
    } else if (ent.type === 'HATCH') {
      this.renderHatch(ent as HatchEntity, color);
    } else if (ent.type === 'SPLINE') {
      this.renderSpline(ent as SplineEntity);
    } else if (ent.type === 'INSERT') {
      // Block reference — rendered via block entities
      const block = this.state.blocks.get(ent.blockName);
      if (block) {
        ctx.save();
        const origin = viewport.worldToScreen(ent.position);
        ctx.translate(origin.x, origin.y);
        ctx.rotate(-ent.rotation);
        ctx.scale(ent.scaleX, ent.scaleY);
        ctx.translate(-origin.x, -origin.y);
        for (const blockEnt of block.entities) {
          this.renderEntity(blockEnt);
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private renderGrips(points: Point2D[]) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = '#007acc';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    const gripSize = 6;

    for (const pt of points) {
      ctx.fillRect(pt.x - gripSize / 2, pt.y - gripSize / 2, gripSize, gripSize);
      ctx.strokeRect(pt.x - gripSize / 2, pt.y - gripSize / 2, gripSize, gripSize);
    }
    ctx.restore();
  }

  private renderDimension(dim: any) {
    const { ctx, viewport } = this;
    const s1 = viewport.worldToScreen(dim.p1);
    const s2 = viewport.worldToScreen(dim.p2);
    const sDim = viewport.worldToScreen(dim.dimPoint);

    ctx.save();
    ctx.strokeStyle = '#ff5252';
    ctx.fillStyle = '#ff5252';
    ctx.lineWidth = 1;

    // Dimension line
    ctx.beginPath();
    ctx.moveTo(s1.x, sDim.y);
    ctx.lineTo(s2.x, sDim.y);
    ctx.stroke();

    // Extension lines
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.lineTo(s1.x, sDim.y);
    ctx.moveTo(s2.x, s2.y);
    ctx.lineTo(s2.x, sDim.y);
    ctx.stroke();

    // Dimension text
    const dist = CADMath.dist(dim.p1, dim.p2);
    const text = dist.toFixed(2) + ' mm';
    ctx.font = '11px monospace';
    const midX = (s1.x + s2.x) / 2;
    ctx.fillText(text, midX - 20, sDim.y - 4);
    ctx.restore();
  }

  private renderHatch(ent: HatchEntity, color: string) {
    const { ctx, viewport } = this;
    if (ent.boundary.length < 3) return;

    const screenPts = ent.boundary.map(p => viewport.worldToScreen(p));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.closePath();
    ctx.clip(); // Clip to boundary

    if (ent.pattern === 'SOLID') {
      ctx.fillStyle = ent.fillColor || color;
      ctx.globalAlpha = 0.35;
      ctx.fill();
    } else {
      // Hatching lines
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = 0.7;

      // Bounding box of screen pts
      const xs = screenPts.map(p => p.x);
      const ys = screenPts.map(p => p.y);
      const bx = Math.min(...xs) - 40;
      const bX = Math.max(...xs) + 40;
      const by = Math.min(...ys) - 40;
      const bY = Math.max(...ys) + 40;

      const angleRad = (ent.angle * Math.PI) / 180;
      const spacing = Math.max(4, ent.scale * 12);
      const diag = Math.sqrt((bX - bx) ** 2 + (bY - by) ** 2) + 40;

      if (ent.pattern === 'DOTS') {
        for (let x = bx; x < bX; x += spacing) {
          for (let y = by; y < bY; y += spacing) {
            ctx.beginPath();
            ctx.arc(x, y, 1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        const cx = (bx + bX) / 2, cy = (by + bY) / 2;
        const numLines = ent.pattern === 'CROSS' ? 2 : 1;

        for (let pass = 0; pass < numLines; pass++) {
          const passAngle = angleRad + (pass * Math.PI / 2);
          const cos = Math.cos(passAngle + Math.PI / 2);
          const sin = Math.sin(passAngle + Math.PI / 2);
          const lineDir = { x: Math.cos(passAngle), y: Math.sin(passAngle) };

          for (let d = -diag; d <= diag; d += spacing) {
            const ox = cx + cos * d, oy = cy + sin * d;
            ctx.beginPath();
            ctx.moveTo(ox - lineDir.x * diag, oy - lineDir.y * diag);
            ctx.lineTo(ox + lineDir.x * diag, oy + lineDir.y * diag);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  private renderSpline(ent: SplineEntity) {
    const { ctx, viewport } = this;
    if (ent.controlPoints.length < 2) return;

    const smoothPts = catmullRomPoints(ent.controlPoints, 20);
    const screenPts = smoothPts.map(p => viewport.worldToScreen(p));

    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) {
      ctx.lineTo(screenPts[i].x, screenPts[i].y);
    }
    ctx.stroke();

    // Control point indicators (light, dashed)
    if (ent.selected) {
      const ctrlScreen = ent.controlPoints.map(p => viewport.worldToScreen(p));
      ctx.save();
      ctx.strokeStyle = 'rgba(255,200,0,0.4)';
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(ctrlScreen[0].x, ctrlScreen[0].y);
      for (let i = 1; i < ctrlScreen.length; i++) ctx.lineTo(ctrlScreen[i].x, ctrlScreen[i].y);
      ctx.stroke();
      ctx.restore();
      this.renderGrips(ctrlScreen);
    }
  }

  private renderActiveToolPreview() {
    const { ctx, viewport, state } = this;
    if (state.activeToolPoints.length === 0) return;

    const startPt = state.activeToolPoints[0];
    const sStart = viewport.worldToScreen(startPt);
    const sCurrent = viewport.worldToScreen(state.cursorWorld);

    ctx.save();
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);

    if (state.currentTool === 'LINE' || state.currentTool === 'POLYLINE') {
      ctx.beginPath();
      ctx.moveTo(sStart.x, sStart.y);
      ctx.lineTo(sCurrent.x, sCurrent.y);
      ctx.stroke();

      // Dynamic measurement tag
      const dist = CADMath.dist(startPt, state.cursorWorld);
      const angle = CADMath.toDegrees(CADMath.angle(startPt, state.cursorWorld));
      this.renderDynamicTag(sCurrent, `${dist.toFixed(2)} < ${angle.toFixed(1)}°`);
    } else if (state.currentTool === 'CIRCLE') {
      const radius = CADMath.dist(startPt, state.cursorWorld);
      const rScreen = radius * viewport.transform.zoom;
      ctx.beginPath();
      ctx.arc(sStart.x, sStart.y, rScreen, 0, Math.PI * 2);
      ctx.stroke();

      // Radius leader
      ctx.beginPath();
      ctx.moveTo(sStart.x, sStart.y);
      ctx.lineTo(sCurrent.x, sCurrent.y);
      ctx.stroke();

      this.renderDynamicTag(sCurrent, `R: ${radius.toFixed(2)}`);
    } else if (state.currentTool === 'RECTANGLE') {
      const x = Math.min(sStart.x, sCurrent.x);
      const y = Math.min(sStart.y, sCurrent.y);
      const w = Math.abs(sCurrent.x - sStart.x);
      const h = Math.abs(sCurrent.y - sStart.y);
      ctx.strokeRect(x, y, w, h);

      const dx = Math.abs(state.cursorWorld.x - startPt.x);
      const dy = Math.abs(state.cursorWorld.y - startPt.y);
      this.renderDynamicTag(sCurrent, `${dx.toFixed(2)} x ${dy.toFixed(2)}`);
    } else if (state.currentTool === 'MEASURE_DIST') {
      ctx.beginPath();
      ctx.moveTo(sStart.x, sStart.y);
      ctx.lineTo(sCurrent.x, sCurrent.y);
      ctx.stroke();

      const dist = CADMath.dist(startPt, state.cursorWorld);
      const dx = Math.abs(state.cursorWorld.x - startPt.x);
      const dy = Math.abs(state.cursorWorld.y - startPt.y);
      this.renderDynamicTag(sCurrent, `Dist: ${dist.toFixed(2)} (ΔX: ${dx.toFixed(2)}, ΔY: ${dy.toFixed(2)})`);

    } else if (state.currentTool === 'SPLINE') {
      // Draw spline through all collected points + cursor
      const allPts = [...state.activeToolPoints, state.cursorWorld];
      if (allPts.length >= 2) {
        const smooth = catmullRomPoints(allPts, 20);
        const screen = smooth.map(p => viewport.worldToScreen(p));
        ctx.beginPath();
        ctx.moveTo(screen[0].x, screen[0].y);
        for (let i = 1; i < screen.length; i++) ctx.lineTo(screen[i].x, screen[i].y);
        ctx.stroke();
      }
      // Control hull
      ctx.save();
      ctx.strokeStyle = 'rgba(255,200,0,0.3)';
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      for (let i = 0; i < state.activeToolPoints.length; i++) {
        const sp = viewport.worldToScreen(state.activeToolPoints[i]);
        i === 0 ? ctx.moveTo(sp.x, sp.y) : ctx.lineTo(sp.x, sp.y);
      }
      ctx.lineTo(sCurrent.x, sCurrent.y);
      ctx.stroke();
      ctx.restore();
      this.renderDynamicTag(sCurrent, `Spline (${state.activeToolPoints.length} pts) — Enter to finish`);

    } else if (state.currentTool === 'HATCH') {
      // Show boundary polygon preview
      if (state.activeToolPoints.length >= 2) {
        const screenBoundary = state.activeToolPoints.map(p => viewport.worldToScreen(p));
        ctx.save();
        ctx.strokeStyle = '#ff8800';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(screenBoundary[0].x, screenBoundary[0].y);
        for (let i = 1; i < screenBoundary.length; i++) ctx.lineTo(screenBoundary[i].x, screenBoundary[i].y);
        ctx.lineTo(sCurrent.x, sCurrent.y);
        ctx.stroke();
        ctx.restore();
        this.renderDynamicTag(sCurrent, `Pick boundary points — Enter to close & hatch`);
      }

    } else if (state.currentTool === 'MEASURE_AREA') {
      if (state.activeToolPoints.length >= 1) {
        const screenPts = state.activeToolPoints.map(p => viewport.worldToScreen(p));
        ctx.beginPath();
        ctx.moveTo(screenPts[0].x, screenPts[0].y);
        for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
        ctx.lineTo(sCurrent.x, sCurrent.y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(100, 200, 255, 0.1)';
        ctx.fill();
        ctx.stroke();

        if (state.activeToolPoints.length >= 2) {
          const pts = [...state.activeToolPoints, state.cursorWorld];
          const area = polygonArea(pts);
          const perim = polygonPerimeter(pts);
          this.renderDynamicTag(sCurrent, `Area: ${area.toFixed(2)} | Perim: ${perim.toFixed(2)}`);
        }
      }
    }

    ctx.restore();
  }


  private renderDynamicTag(screenPt: Point2D, text: string) {
    const { ctx } = this;
    ctx.save();
    ctx.font = '12px "Consolas", monospace';
    const padding = 6;
    const metrics = ctx.measureText(text);
    const w = metrics.width + padding * 2;
    const h = 20;

    const x = screenPt.x + 16;
    const y = screenPt.y - 12;

    ctx.fillStyle = 'rgba(30, 34, 42, 0.88)';
    ctx.strokeStyle = '#61afef';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y - h + 4, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x + padding, y);
    ctx.restore();
  }

  private renderPolarRay(originWorld: Point2D, angleDeg: number) {
    const { ctx, viewport } = this;
    const rad = CADMath.toRadians(angleDeg);
    const sOrigin = viewport.worldToScreen(originWorld);

    ctx.save();
    ctx.strokeStyle = '#98c379'; // AutoCAD polar green
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);

    const length = 2000;
    // Invert angle for Y
    const x2 = sOrigin.x + length * Math.cos(rad);
    const y2 = sOrigin.y - length * Math.sin(rad);

    ctx.beginPath();
    ctx.moveTo(sOrigin.x, sOrigin.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.restore();
  }

  private renderSelectionBox(box: SelectionBox) {
    const { ctx } = this;
    const x1 = box.startScreen.x;
    const y1 = box.startScreen.y;
    const x2 = box.currentScreen.x;
    const y2 = box.currentScreen.y;

    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);

    ctx.save();
    if (box.isCrossing) {
      // Right-to-Left: Green Crossing Selection
      ctx.fillStyle = 'rgba(76, 175, 80, 0.18)';
      ctx.strokeStyle = '#4caf50';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
    } else {
      // Left-to-Right: Blue Window Selection
      ctx.fillStyle = 'rgba(33, 150, 243, 0.18)';
      ctx.strokeStyle = '#2196f3';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([]);
    }

    ctx.fillRect(left, top, width, height);
    ctx.strokeRect(left, top, width, height);
    ctx.restore();
  }

  private renderSnapMarker(snap: SnapResult) {
    const { ctx, viewport } = this;
    const s = viewport.worldToScreen(snap.point);
    const size = 10;

    ctx.save();
    ctx.strokeStyle = '#ffff00'; // AutoCAD bright yellow/green snap marker
    ctx.fillStyle = '#ffff00';
    ctx.lineWidth = 2;

    if (snap.markerType === 'SQUARE') {
      ctx.strokeRect(s.x - size / 2, s.y - size / 2, size, size);
    } else if (snap.markerType === 'TRIANGLE') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - size / 2);
      ctx.lineTo(s.x + size / 2, s.y + size / 2);
      ctx.lineTo(s.x - size / 2, s.y + size / 2);
      ctx.closePath();
      ctx.stroke();
    } else if (snap.markerType === 'CIRCLE') {
      ctx.beginPath();
      ctx.arc(s.x, s.y, size / 2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (snap.markerType === 'CROSS') {
      ctx.beginPath();
      ctx.moveTo(s.x - size / 2, s.y - size / 2);
      ctx.lineTo(s.x + size / 2, s.y + size / 2);
      ctx.moveTo(s.x + size / 2, s.y - size / 2);
      ctx.lineTo(s.x - size / 2, s.y + size / 2);
      ctx.stroke();
    } else if (snap.markerType === 'DIAMOND') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - size / 2);
      ctx.lineTo(s.x + size / 2, s.y);
      ctx.lineTo(s.x, s.y + size / 2);
      ctx.lineTo(s.x - size / 2, s.y);
      ctx.closePath();
      ctx.stroke();
    } else {
      // Default / Nearest
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Snap label tooltip
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#ffff00';
    ctx.fillText(snap.type, s.x + 12, s.y - 6);

    ctx.restore();
  }

  private renderUCSIcon() {
    const { ctx, viewport } = this;
    const origin = viewport.worldToScreen({ x: 0, y: 0 });

    // Anchor UCS to bottom-left if origin is offscreen
    let ucsX = origin.x;
    let ucsY = origin.y;
    const margin = 50;
    const isDocked = (ucsX < margin || ucsX > viewport.width - margin || ucsY < margin || ucsY > viewport.height - margin);

    if (isDocked) {
      ucsX = 40;
      ucsY = viewport.height - 40;
    }

    ctx.save();
    ctx.lineWidth = 2.5;

    // X Axis (Red Arrow)
    ctx.strokeStyle = '#e06c75';
    ctx.beginPath();
    ctx.moveTo(ucsX, ucsY);
    ctx.lineTo(ucsX + 32, ucsY);
    ctx.stroke();

    ctx.fillStyle = '#e06c75';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('X', ucsX + 36, ucsY + 4);

    // Y Axis (Green Arrow)
    ctx.strokeStyle = '#98c379';
    ctx.beginPath();
    ctx.moveTo(ucsX, ucsY);
    ctx.lineTo(ucsX, ucsY - 32);
    ctx.stroke();

    ctx.fillStyle = '#98c379';
    ctx.fillText('Y', ucsX - 4, ucsY - 36);

    // Center square or WCS marker
    ctx.strokeStyle = '#abb2bf';
    ctx.lineWidth = 1;
    ctx.strokeRect(ucsX - 3, ucsY - 3, 6, 6);

    if (isDocked) {
      ctx.fillStyle = '#abb2bf';
      ctx.font = '9px monospace';
      ctx.fillText('WCS', ucsX + 6, ucsY + 14);
    }

    ctx.restore();
  }

  private renderCrosshair() {
    const { ctx, viewport, state } = this;
    const cursor = state.cursorScreen;
    const pickBoxSize = 8; // AutoCAD aperture pickbox

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;

    // Horizontal full line
    ctx.beginPath();
    ctx.moveTo(0, cursor.y);
    ctx.lineTo(cursor.x - pickBoxSize / 2, cursor.y);
    ctx.moveTo(cursor.x + pickBoxSize / 2, cursor.y);
    ctx.lineTo(viewport.width, cursor.y);
    ctx.stroke();

    // Vertical full line
    ctx.beginPath();
    ctx.moveTo(cursor.x, 0);
    ctx.lineTo(cursor.x, cursor.y - pickBoxSize / 2);
    ctx.moveTo(cursor.x, cursor.y + pickBoxSize / 2);
    ctx.lineTo(cursor.x, viewport.height);
    ctx.stroke();

    // Center Pickbox aperture
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(cursor.x - pickBoxSize / 2, cursor.y - pickBoxSize / 2, pickBoxSize, pickBoxSize);

    ctx.restore();
  }
}
