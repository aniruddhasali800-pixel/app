import './style.css';
import { createIcons, icons } from 'lucide';
import { Viewport } from './cad/viewport';
import { CADState } from './cad/state';
import { CADRenderer } from './cad/renderer';
import { CADUI } from './cad/ui';
import { CommandRegistry } from './cad/commandParser';
import { OSnapEngine } from './cad/osnap';
import { CADMath } from './cad/math';
import { Point2D, SelectionBox, ToolMode, LineEntity, CircleEntity, RectangleEntity, PolylineEntity, DimensionEntity, HatchEntity, SplineEntity, ArcEntity, CADEntity } from './cad/types';
import {
  offsetLine,
  offsetCircle,
  sideOfLine,
  computeFillet,
  computeChamfer,
  trimLineWithLine,
  extendLineToBoundary,
  polygonArea,
  polygonPerimeter,
  dist
} from './cad/operations';

// Initialize AutoCAD Command Registry
CommandRegistry.init();

const appRoot = document.getElementById('app') || document.body;
const state = new CADState();

// Initialize Viewport with default size
const viewport = new Viewport(window.innerWidth, window.innerHeight - 200);

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let renderer: CADRenderer;
let ui: CADUI;

// Mouse Interaction State
let isMiddleDragging = false;
let isSpacePressed = false;
let dragStartScreen: Point2D = { x: 0, y: 0 };
let selectionBox: SelectionBox | null = null;
let activePolarRay: { origin: Point2D; angleDeg: number } | null = null;
let toolSelectedEntity: CADEntity | null = null;
let toolSelectedEntity2: CADEntity | null = null;

function init() {
  ui = new CADUI(state, viewport, setTool, render);
  ui.buildUI(appRoot);

  // Initialize Lucide icons
  createIcons({ icons });

  canvas = document.getElementById('cad-canvas') as HTMLCanvasElement;
  ctx = canvas.getContext('2d')!;
  renderer = new CADRenderer(ctx, viewport, state);

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  setupCanvasEvents();
  loadSampleArchitecturalDrawing();
  render();
}

function resizeCanvas() {
  const container = document.getElementById('canvas-container');
  if (!container || !canvas) return;
  const rect = container.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  viewport.resize(rect.width, rect.height);
  render();
}

function setTool(tool: ToolMode) {
  state.currentTool = tool;
  state.activeToolPoints = [];
  toolSelectedEntity = null;
  toolSelectedEntity2 = null;
  activePolarRay = null;
  selectionBox = null;
  ui.setCommandPrompt(tool === 'SELECT' ? 'Command:' : `${tool}: Specify start point:`);
  render();
}

function render() {
  if (!renderer) return;
  renderer.render(selectionBox, activePolarRay);
}

function setupCanvasEvents() {
  // Prevent context menu to allow AutoCAD right-click actions
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (state.activeToolPoints.length > 0 || toolSelectedEntity) {
      // Right click confirms/finishes tool (AutoCAD convention)
      finishCurrentTool();
    } else {
      setTool('SELECT');
    }
  });

  // Track keyboard Space for panning, Enter to finish, Escape to cancel
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;

    if (e.code === 'Space') {
      isSpacePressed = true;
      canvas.style.cursor = 'grab';
    } else if (e.key === 'Enter') {
      finishCurrentTool();
    } else if (e.key === 'Escape') {
      setTool('SELECT');
      state.selectedIds.clear();
      render();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      isSpacePressed = false;
      canvas.style.cursor = 'crosshair';
    }
  });

  // Mouse Move
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const screenPt: Point2D = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    state.cursorScreen = screenPt;

    // Handle Pan
    if (isMiddleDragging || (isSpacePressed && e.buttons === 1)) {
      const dx = screenPt.x - dragStartScreen.x;
      const dy = screenPt.y - dragStartScreen.y;
      viewport.pan(dx, dy);
      dragStartScreen = screenPt;
      render();
      return;
    }

    let worldPt = viewport.screenToWorld(screenPt);

    // 1. Grid Snapping
    if (state.snapToGridEnabled) {
      worldPt = CADMath.snapToGrid(worldPt, state.gridSize);
    }

    // 2. Object Snap (OSNAP) detection
    let snapFound = null;
    if (state.osnapEnabled) {
      const refPt = state.activeToolPoints.length > 0 ? state.activeToolPoints[state.activeToolPoints.length - 1] : undefined;
      snapFound = OSnapEngine.findSnap(worldPt, state.entities, viewport.transform.zoom, state.osnapModes, refPt);
    }
    state.activeSnap = snapFound;

    // Apply snap position if found
    if (snapFound) {
      worldPt = snapFound.point;
      activePolarRay = null;
    } else if (state.activeToolPoints.length > 0) {
      // 3. Ortho Mode or Polar Tracking
      const startPt = state.activeToolPoints[state.activeToolPoints.length - 1];
      if (state.orthoEnabled) {
        worldPt = CADMath.applyOrtho(startPt, worldPt);
      } else if (state.polarEnabled) {
        const polar = CADMath.applyPolar(startPt, worldPt, state.polarAngle);
        if (polar.snapped) {
          worldPt = polar.point;
          activePolarRay = { origin: startPt, angleDeg: polar.angleDeg };
        } else {
          activePolarRay = null;
        }
      }
    } else {
      activePolarRay = null;
    }

    state.cursorWorld = worldPt;
    ui.updateCoordinates(worldPt.x, worldPt.y);

    // Update Selection Box if active
    if (selectionBox) {
      selectionBox.currentScreen = screenPt;
      selectionBox.isCrossing = (screenPt.x < selectionBox.startScreen.x);
    }

    render();
  });

  // Mouse Down
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const screenPt: Point2D = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    dragStartScreen = screenPt;

    // Middle click pan
    if (e.button === 1 || (e.button === 0 && isSpacePressed)) {
      isMiddleDragging = true;
      canvas.style.cursor = 'grabbing';
      return;
    }

    // Left click handling
    if (e.button === 0) {
      const clickedWorld = state.activeSnap ? state.activeSnap.point : state.cursorWorld;

      if (state.currentTool === 'SELECT') {
        // Check if clicking directly on an entity
        const clickedEntity = findEntityAt(clickedWorld, 8 / viewport.transform.zoom);
        if (clickedEntity) {
          if (e.shiftKey) {
            if (state.selectedIds.has(clickedEntity.id)) {
              state.selectedIds.delete(clickedEntity.id);
            } else {
              state.selectedIds.add(clickedEntity.id);
            }
          } else {
            state.selectedIds.clear();
            state.selectedIds.add(clickedEntity.id);
          }
          ui.updatePropertiesSidebar();
          render();
        } else {
          // Start selection rectangle
          if (!e.shiftKey) state.selectedIds.clear();
          selectionBox = {
            startScreen: screenPt,
            currentScreen: screenPt,
            isCrossing: false
          };
        }
      } else {
        // Drawing Tools
        handleToolClick(clickedWorld);
      }
    }
  });

  // Mouse Up
  window.addEventListener('mouseup', (e) => {
    if (isMiddleDragging) {
      isMiddleDragging = false;
      canvas.style.cursor = isSpacePressed ? 'grab' : 'crosshair';
    }

    // Finish Selection Window
    if (selectionBox) {
      finishSelectionBox(selectionBox);
      selectionBox = null;
      ui.updatePropertiesSidebar();
      render();
    }
  });

  // Mouse Wheel (Smooth Zoom towards cursor)
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const screenAnchor: Point2D = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    viewport.zoomAt(screenAnchor, zoomFactor);
    render();
  }, { passive: false });
}

function handleToolClick(pt: Point2D) {
  const pts = state.activeToolPoints;
  const tool = state.currentTool;

  if (tool === 'LINE') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('LINE: Specify next point:');
    } else {
      const start = pts[0];
      const line: LineEntity = {
        id: 'line_' + Date.now() + Math.random().toString(36).substr(2, 4),
        type: 'LINE',
        layer: state.activeLayerName,
        color: state.activeColor,
        lineWeight: state.activeLineWeight,
        lineType: state.activeLineType,
        start: { ...start },
        end: { ...pt }
      };
      state.addEntity(line);
      ui.logCommand(`Line drawn: (${start.x.toFixed(2)}, ${start.y.toFixed(2)}) to (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`);
      pts[0] = { ...pt };
      ui.setCommandPrompt('LINE: Specify next point or [Esc to exit]:');
    }
  } else if (tool === 'CIRCLE') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('CIRCLE: Specify radius of circle:');
    } else {
      const center = pts[0];
      const radius = CADMath.dist(center, pt);
      if (radius > 0.01) {
        const circle: CircleEntity = {
          id: 'circle_' + Date.now(),
          type: 'CIRCLE',
          layer: state.activeLayerName,
          color: state.activeColor,
          lineWeight: state.activeLineWeight,
          center: { ...center },
          radius
        };
        state.addEntity(circle);
        ui.logCommand(`Circle created at (${center.x.toFixed(2)}, ${center.y.toFixed(2)}), Radius: ${radius.toFixed(2)}`);
      }
      setTool('SELECT');
    }
  } else if (tool === 'ARC') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('ARC: Specify second point on arc:');
    } else if (pts.length === 1) {
      pts.push(pt);
      ui.setCommandPrompt('ARC: Specify end point of arc:');
    } else {
      const p1 = pts[0], p2 = pts[1], p3 = pt;
      const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y));
      if (Math.abs(d) > 1e-6) {
        const ux = ((p1.x * p1.x + p1.y * p1.y) * (p2.y - p3.y) + (p2.x * p2.x + p2.y * p2.y) * (p3.y - p1.y) + (p3.x * p3.x + p3.y * p3.y) * (p1.y - p2.y)) / d;
        const uy = ((p1.x * p1.x + p1.y * p1.y) * (p3.x - p2.x) + (p2.x * p2.x + p2.y * p2.y) * (p1.x - p3.x) + (p3.x * p3.x + p3.y * p3.y) * (p2.x - p1.x)) / d;
        const center = { x: ux, y: uy };
        const radius = CADMath.dist(center, p1);
        let a1 = Math.atan2(p1.y - uy, p1.x - ux);
        let a3 = Math.atan2(p3.y - uy, p3.x - ux);
        if (a1 < 0) a1 += 2 * Math.PI;
        if (a3 < 0) a3 += 2 * Math.PI;

        const arc: ArcEntity = {
          id: 'arc_' + Date.now(),
          type: 'ARC',
          layer: state.activeLayerName,
          color: state.activeColor,
          lineWeight: state.activeLineWeight,
          center,
          radius,
          startAngle: a1,
          endAngle: a3
        };
        state.addEntity(arc);
        ui.logCommand(`3-Point Arc created (R=${radius.toFixed(2)})`);
      }
      setTool('SELECT');
    }
  } else if (tool === 'RECTANGLE') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('RECTANGLE: Specify other corner point:');
    } else {
      const corner1 = pts[0];
      const rect: RectangleEntity = {
        id: 'rect_' + Date.now(),
        type: 'RECTANGLE',
        layer: state.activeLayerName,
        color: state.activeColor,
        lineWeight: state.activeLineWeight,
        corner1: { ...corner1 },
        corner2: { ...pt }
      };
      state.addEntity(rect);
      ui.logCommand(`Rectangle created.`);
      setTool('SELECT');
    }
  } else if (tool === 'POLYLINE') {
    pts.push(pt);
    ui.setCommandPrompt(`POLYLINE: Specify next point (${pts.length} points) or Right-Click/Enter to finish:`);
  } else if (tool === 'SPLINE') {
    pts.push(pt);
    ui.setCommandPrompt(`SPLINE: Specify control point (${pts.length} points) or Right-Click/Enter to finish:`);
  } else if (tool === 'HATCH') {
    pts.push(pt);
    ui.setCommandPrompt(`HATCH: Specify boundary point (${pts.length} points) or Right-Click/Enter to hatch:`);
  } else if (tool === 'OFFSET') {
    if (!toolSelectedEntity) {
      const target = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target && (target.type === 'LINE' || target.type === 'CIRCLE')) {
        toolSelectedEntity = target;
        ui.setCommandPrompt('OFFSET: Specify point on side to offset:');
      } else {
        ui.logCommand('OFFSET: Please click on a Line or Circle to offset.');
      }
    } else {
      if (toolSelectedEntity.type === 'LINE') {
        const line = toolSelectedEntity as LineEntity;
        const side = sideOfLine(line.start, line.end, pt);
        const off = offsetLine(line.start, line.end, state.offsetDistance, side);
        state.addEntity({
          ...line,
          id: 'line_' + Date.now(),
          start: off.start,
          end: off.end
        });
        ui.logCommand(`Line offset created by distance ${state.offsetDistance}.`);
      } else if (toolSelectedEntity.type === 'CIRCLE') {
        const circle = toolSelectedEntity as CircleEntity;
        const outward = dist(pt, circle.center) > circle.radius;
        const newR = offsetCircle(circle.center, circle.radius, state.offsetDistance, outward);
        state.addEntity({
          ...circle,
          id: 'circle_' + Date.now(),
          radius: newR
        });
        ui.logCommand(`Circle offset created (R=${newR.toFixed(2)}).`);
      }
      toolSelectedEntity = null;
      setTool('SELECT');
    }
  } else if (tool === 'FILLET') {
    if (!toolSelectedEntity) {
      const target = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target && target.type === 'LINE') {
        toolSelectedEntity = target;
        ui.setCommandPrompt('FILLET: Select second line:');
      } else {
        ui.logCommand('FILLET: Please click on the first line.');
      }
    } else {
      const target2 = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target2 && target2.type === 'LINE' && target2.id !== toolSelectedEntity.id) {
        const l1 = toolSelectedEntity as LineEntity;
        const l2 = target2 as LineEntity;
        const res = computeFillet(l1.start, l1.end, l2.start, l2.end, state.filletRadius);
        if (res) {
          state.replaceEntity(l1.id, { ...l1, end: res.line1End });
          state.replaceEntity(l2.id, { ...l2, start: res.line2Start });
          state.addEntity({
            id: 'arc_' + Date.now(),
            type: 'ARC',
            layer: state.activeLayerName,
            color: state.activeColor,
            lineWeight: state.activeLineWeight,
            center: res.arcCenter,
            radius: res.arcRadius,
            startAngle: res.arcStartAngle,
            endAngle: res.arcEndAngle
          });
          ui.logCommand(`FILLET applied (Radius = ${state.filletRadius} mm).`);
        } else {
          ui.logCommand('FILLET: Lines do not intersect or cannot be filleted.');
        }
      }
      toolSelectedEntity = null;
      setTool('SELECT');
    }
  } else if (tool === 'CHAMFER') {
    if (!toolSelectedEntity) {
      const target = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target && target.type === 'LINE') {
        toolSelectedEntity = target;
        ui.setCommandPrompt('CHAMFER: Select second line:');
      } else {
        ui.logCommand('CHAMFER: Please click on the first line.');
      }
    } else {
      const target2 = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target2 && target2.type === 'LINE' && target2.id !== toolSelectedEntity.id) {
        const l1 = toolSelectedEntity as LineEntity;
        const l2 = target2 as LineEntity;
        const res = computeChamfer(l1.start, l1.end, l2.start, l2.end, state.chamferDist1, state.chamferDist2);
        if (res) {
          state.replaceEntity(l1.id, { ...l1, end: res.line1End });
          state.replaceEntity(l2.id, { ...l2, start: res.line2Start });
          state.addEntity({
            id: 'line_' + Date.now(),
            type: 'LINE',
            layer: state.activeLayerName,
            color: state.activeColor,
            lineWeight: state.activeLineWeight,
            start: res.line1End,
            end: res.line2Start
          });
          ui.logCommand(`CHAMFER applied (D1=${state.chamferDist1}, D2=${state.chamferDist2}).`);
        } else {
          ui.logCommand('CHAMFER: Lines do not intersect.');
        }
      }
      toolSelectedEntity = null;
      setTool('SELECT');
    }
  } else if (tool === 'EXTEND') {
    if (!toolSelectedEntity) {
      const boundary = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (boundary && boundary.type === 'LINE') {
        toolSelectedEntity = boundary;
        ui.setCommandPrompt('EXTEND: Select line to extend:');
      } else {
        ui.logCommand('EXTEND: Please click on a boundary line.');
      }
    } else {
      const target = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target && target.type === 'LINE' && target.id !== toolSelectedEntity.id) {
        const extended = extendLineToBoundary(target as LineEntity, toolSelectedEntity as LineEntity, pt);
        if (extended) {
          state.replaceEntity(target.id, extended);
          ui.logCommand('Line extended to boundary.');
        } else {
          ui.logCommand('EXTEND: Line does not meet boundary edge.');
        }
      }
      toolSelectedEntity = null;
      setTool('SELECT');
    }
  } else if (tool === 'TRIM') {
    if (!toolSelectedEntity) {
      const cutter = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (cutter && cutter.type === 'LINE') {
        toolSelectedEntity = cutter;
        ui.setCommandPrompt('TRIM: Select segment to trim:');
      } else {
        ui.logCommand('TRIM: Please click on a cutting edge line.');
      }
    } else {
      const target = findEntityAt(pt, 12 / viewport.transform.zoom);
      if (target && target.type === 'LINE' && target.id !== toolSelectedEntity.id) {
        const trimmed = trimLineWithLine(target as LineEntity, toolSelectedEntity as LineEntity, pt);
        if (trimmed && trimmed.length > 0) {
          state.replaceEntity(target.id, trimmed[0]);
          ui.logCommand('Line trimmed at cutting edge.');
        } else {
          ui.logCommand('TRIM: Line does not intersect cutting edge.');
        }
      }
      toolSelectedEntity = null;
      setTool('SELECT');
    }
  } else if (tool === 'MOVE' || tool === 'COPY') {
    if (state.selectedIds.size === 0) {
      ui.logCommand(`${tool}: No objects selected. Select objects first.`);
      setTool('SELECT');
      return;
    }
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt(`${tool}: Specify destination point:`);
    } else {
      const base = pts[0];
      const dx = pt.x - base.x;
      const dy = pt.y - base.y;

      const toProcess = state.entities.filter(e => state.selectedIds.has(e.id));
      for (const ent of toProcess) {
        if (tool === 'MOVE') {
          if (ent.type === 'LINE') {
            ent.start.x += dx; ent.start.y += dy;
            ent.end.x += dx; ent.end.y += dy;
          } else if (ent.type === 'CIRCLE') {
            ent.center.x += dx; ent.center.y += dy;
          } else if (ent.type === 'RECTANGLE') {
            ent.corner1.x += dx; ent.corner1.y += dy;
            ent.corner2.x += dx; ent.corner2.y += dy;
          } else if (ent.type === 'POLYLINE') {
            ent.points.forEach(p => { p.x += dx; p.y += dy; });
          } else if (ent.type === 'SPLINE') {
            ent.controlPoints.forEach(p => { p.x += dx; p.y += dy; });
          }
        } else {
          // COPY
          const copy = JSON.parse(JSON.stringify(ent));
          copy.id = ent.type.toLowerCase() + '_' + Date.now() + Math.random().toString(36).substr(2, 3);
          if (copy.type === 'LINE') {
            copy.start.x += dx; copy.start.y += dy;
            copy.end.x += dx; copy.end.y += dy;
          } else if (copy.type === 'CIRCLE') {
            copy.center.x += dx; copy.center.y += dy;
          } else if (copy.type === 'RECTANGLE') {
            copy.corner1.x += dx; copy.corner1.y += dy;
            copy.corner2.x += dx; copy.corner2.y += dy;
          } else if (copy.type === 'POLYLINE') {
            copy.points.forEach((p: Point2D) => { p.x += dx; p.y += dy; });
          }
          state.addEntity(copy);
        }
      }
      state.saveStateForUndo();
      ui.logCommand(`${tool} completed on ${toProcess.length} objects.`);
      setTool('SELECT');
    }
  } else if (tool === 'ROTATE') {
    if (state.selectedIds.size === 0) {
      ui.logCommand('ROTATE: No objects selected.');
      setTool('SELECT');
      return;
    }
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('ROTATE: Specify rotation angle point:');
    } else {
      const base = pts[0];
      const angle = Math.atan2(pt.y - base.y, pt.x - base.x);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const rot = (p: Point2D) => {
        const rx = p.x - base.x, ry = p.y - base.y;
        return { x: base.x + rx * cos - ry * sin, y: base.y + rx * sin + ry * cos };
      };
      const toProcess = state.entities.filter(e => state.selectedIds.has(e.id));
      for (const ent of toProcess) {
        if (ent.type === 'LINE') {
          ent.start = rot(ent.start); ent.end = rot(ent.end);
        } else if (ent.type === 'POLYLINE') {
          ent.points = ent.points.map(rot);
        } else if (ent.type === 'SPLINE') {
          ent.controlPoints = ent.controlPoints.map(rot);
        }
      }
      state.saveStateForUndo();
      ui.logCommand(`Rotated ${toProcess.length} objects by ${(angle * 180 / Math.PI).toFixed(1)}°.`);
      setTool('SELECT');
    }
  } else if (tool === 'MIRROR') {
    if (state.selectedIds.size === 0) {
      ui.logCommand('MIRROR: No objects selected.');
      setTool('SELECT');
      return;
    }
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('MIRROR: Specify second point of mirror line:');
    } else {
      const p1 = pts[0], p2 = pt;
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const len2 = dx * dx + dy * dy;
      const mirror = (p: Point2D) => {
        if (len2 < 1e-10) return { ...p };
        const u = ((p.x - p1.x) * dx + (p.y - p1.y) * dy) / len2;
        const proj = { x: p1.x + u * dx, y: p1.y + u * dy };
        return { x: 2 * proj.x - p.x, y: 2 * proj.y - p.y };
      };
      const toProcess = state.entities.filter(e => state.selectedIds.has(e.id));
      for (const ent of toProcess) {
        const copy = JSON.parse(JSON.stringify(ent));
        copy.id = ent.type.toLowerCase() + '_m_' + Date.now();
        if (copy.type === 'LINE') {
          copy.start = mirror(copy.start); copy.end = mirror(copy.end);
        } else if (copy.type === 'CIRCLE') {
          copy.center = mirror(copy.center);
        } else if (copy.type === 'POLYLINE') {
          copy.points = copy.points.map(mirror);
        }
        state.addEntity(copy);
      }
      ui.logCommand(`Mirrored ${toProcess.length} objects.`);
      setTool('SELECT');
    }
  } else if (tool === 'DIMENSION') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('DIM: Specify second extension line origin:');
    } else if (pts.length === 1) {
      pts.push(pt);
      ui.setCommandPrompt('DIM: Specify dimension line location:');
    } else {
      const dim: DimensionEntity = {
        id: 'dim_' + Date.now(),
        type: 'DIMENSION',
        layer: 'Dimensions',
        p1: { ...pts[0] },
        p2: { ...pts[1] },
        dimPoint: { ...pt }
      };
      state.addEntity(dim);
      ui.logCommand(`Dimension placed: ${CADMath.dist(pts[0], pts[1]).toFixed(2)} mm`);
      setTool('SELECT');
    }
  } else if (tool === 'TEXT') {
    const textInput = prompt('Enter text string:', 'AutoCAD Model');
    if (textInput) {
      state.addEntity({
        id: 'text_' + Date.now(),
        type: 'TEXT',
        layer: state.activeLayerName,
        position: { ...pt },
        text: textInput,
        height: 12
      });
      ui.logCommand(`Text placed: "${textInput}"`);
    }
    setTool('SELECT');
  } else if (tool === 'MEASURE_DIST') {
    if (pts.length === 0) {
      pts.push(pt);
      ui.setCommandPrompt('DIST: Specify second point:');
    } else {
      const d = CADMath.dist(pts[0], pt);
      const angle = CADMath.toDegrees(CADMath.angle(pts[0], pt));
      ui.logCommand(`Distance = ${d.toFixed(4)} mm, Angle in XY Plane = ${angle.toFixed(2)}°`);
      setTool('SELECT');
    }
  } else if (tool === 'MEASURE_AREA') {
    pts.push(pt);
    ui.setCommandPrompt(`AREA: Specify next point (${pts.length} pts) or Enter to finish:`);
  } else if (tool === 'ERASE') {
    const clicked = findEntityAt(pt, 10 / viewport.transform.zoom);
    if (clicked) {
      state.entities = state.entities.filter(e => e.id !== clicked.id);
      state.saveStateForUndo();
      ui.logCommand(`Object erased: ${clicked.type}`);
    }
  }
}

function finishCurrentTool() {
  const tool = state.currentTool;
  const pts = state.activeToolPoints;

  if (tool === 'POLYLINE' && pts.length >= 2) {
    const poly: PolylineEntity = {
      id: 'poly_' + Date.now(),
      type: 'POLYLINE',
      layer: state.activeLayerName,
      color: state.activeColor,
      points: [...pts],
      closed: false
    };
    state.addEntity(poly);
    ui.logCommand(`Polyline finished with ${poly.points.length} vertices.`);
  } else if (tool === 'SPLINE' && pts.length >= 2) {
    const spline: SplineEntity = {
      id: 'spline_' + Date.now(),
      type: 'SPLINE',
      layer: state.activeLayerName,
      color: state.activeColor,
      controlPoints: [...pts],
      degree: 3
    };
    state.addEntity(spline);
    ui.logCommand(`Spline created with ${spline.controlPoints.length} control points.`);
  } else if (tool === 'HATCH' && pts.length >= 3) {
    const hatch: HatchEntity = {
      id: 'hatch_' + Date.now(),
      type: 'HATCH',
      layer: 'Hatch',
      color: state.activeColor,
      boundary: [...pts],
      pattern: state.activeHatchPattern,
      angle: state.activeHatchAngle,
      scale: state.activeHatchScale
    };
    state.addEntity(hatch);
    ui.logCommand(`Hatch created (${hatch.pattern}, ${hatch.boundary.length} boundary points).`);
  } else if (tool === 'MEASURE_AREA' && pts.length >= 3) {
    const area = polygonArea(pts);
    const perim = polygonPerimeter(pts);
    ui.logCommand(`Area = ${area.toFixed(4)} mm², Perimeter = ${perim.toFixed(4)} mm`);
  }

  setTool('SELECT');
}

function finishSelectionBox(box: SelectionBox) {
  const p1 = viewport.screenToWorld(box.startScreen);
  const p2 = viewport.screenToWorld(box.currentScreen);

  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  for (const ent of state.entities) {
    if (ent.type === 'LINE') {
      const in1 = CADMath.isPointInBox(ent.start, minX, minY, maxX, maxY);
      const in2 = CADMath.isPointInBox(ent.end, minX, minY, maxX, maxY);
      if (box.isCrossing ? (in1 || in2) : (in1 && in2)) state.selectedIds.add(ent.id);
    } else if (ent.type === 'CIRCLE') {
      const centerIn = CADMath.isPointInBox(ent.center, minX, minY, maxX, maxY);
      if (box.isCrossing) {
        if (centerIn) state.selectedIds.add(ent.id);
      } else {
        if (
          ent.center.x - ent.radius >= minX &&
          ent.center.x + ent.radius <= maxX &&
          ent.center.y - ent.radius >= minY &&
          ent.center.y + ent.radius <= maxY
        ) {
          state.selectedIds.add(ent.id);
        }
      }
    } else if (ent.type === 'RECTANGLE') {
      const in1 = CADMath.isPointInBox(ent.corner1, minX, minY, maxX, maxY);
      const in2 = CADMath.isPointInBox(ent.corner2, minX, minY, maxX, maxY);
      if (box.isCrossing ? (in1 || in2) : (in1 && in2)) state.selectedIds.add(ent.id);
    } else if (ent.type === 'POLYLINE') {
      const anyIn = ent.points.some(p => CADMath.isPointInBox(p, minX, minY, maxX, maxY));
      const allIn = ent.points.every(p => CADMath.isPointInBox(p, minX, minY, maxX, maxY));
      if (box.isCrossing ? anyIn : allIn) state.selectedIds.add(ent.id);
    } else if (ent.type === 'SPLINE') {
      const anyIn = ent.controlPoints.some(p => CADMath.isPointInBox(p, minX, minY, maxX, maxY));
      if (anyIn) state.selectedIds.add(ent.id);
    }
  }
}

function findEntityAt(p: Point2D, tolerance: number): any {
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type === 'LINE') {
      const proj = CADMath.projectPointOnSegment(p, ent.start, ent.end);
      if (proj.dist <= tolerance) return ent;
    } else if (ent.type === 'CIRCLE') {
      const d = Math.abs(CADMath.dist(p, ent.center) - ent.radius);
      if (d <= tolerance) return ent;
    } else if (ent.type === 'ARC') {
      const d = Math.abs(CADMath.dist(p, ent.center) - ent.radius);
      if (d <= tolerance) return ent;
    } else if (ent.type === 'RECTANGLE') {
      const p1 = ent.corner1;
      const p2 = { x: ent.corner2.x, y: ent.corner1.y };
      const p3 = ent.corner2;
      const p4 = { x: ent.corner1.x, y: ent.corner2.y };
      if (
        CADMath.projectPointOnSegment(p, p1, p2).dist <= tolerance ||
        CADMath.projectPointOnSegment(p, p2, p3).dist <= tolerance ||
        CADMath.projectPointOnSegment(p, p3, p4).dist <= tolerance ||
        CADMath.projectPointOnSegment(p, p4, p1).dist <= tolerance
      ) return ent;
    } else if (ent.type === 'POLYLINE') {
      for (let j = 0; j < ent.points.length - 1; j++) {
        if (CADMath.projectPointOnSegment(p, ent.points[j], ent.points[j + 1]).dist <= tolerance) return ent;
      }
    } else if (ent.type === 'SPLINE') {
      for (let j = 0; j < ent.controlPoints.length - 1; j++) {
        if (CADMath.projectPointOnSegment(p, ent.controlPoints[j], ent.controlPoints[j + 1]).dist <= tolerance) return ent;
      }
    }
  }
  return null;
}

function loadSampleArchitecturalDrawing() {
  // Preload a clean, impressive architectural plan (exterior walls, interior rooms, door opening, centerlines, dimensions)
  state.entities = [
    // Outer Walls (Walls layer, cyan)
    { id: 'w1', type: 'LINE', layer: 'Walls', lineWeight: 0.5, start: { x: -150, y: -100 }, end: { x: 150, y: -100 } },
    { id: 'w2', type: 'LINE', layer: 'Walls', lineWeight: 0.5, start: { x: 150, y: -100 }, end: { x: 150, y: 100 } },
    { id: 'w3', type: 'LINE', layer: 'Walls', lineWeight: 0.5, start: { x: 150, y: 100 }, end: { x: -150, y: 100 } },
    { id: 'w4', type: 'LINE', layer: 'Walls', lineWeight: 0.5, start: { x: -150, y: 100 }, end: { x: -150, y: -100 } },

    // Partition Wall
    { id: 'w5', type: 'LINE', layer: 'Walls', lineWeight: 0.35, start: { x: 0, y: -100 }, end: { x: 0, y: 30 } },
    { id: 'w6', type: 'LINE', layer: 'Walls', lineWeight: 0.35, start: { x: 0, y: 60 }, end: { x: 0, y: 100 } },

    // Column Pier / Foundations (Rectangles)
    { id: 'c1', type: 'RECTANGLE', layer: 'Walls', corner1: { x: -160, y: -110 }, corner2: { x: -140, y: -90 } },
    { id: 'c2', type: 'RECTANGLE', layer: 'Walls', corner1: { x: 140, y: -110 }, corner2: { x: 160, y: -90 } },
    { id: 'c3', type: 'RECTANGLE', layer: 'Walls', corner1: { x: 140, y: 90 }, corner2: { x: 160, y: 110 } },
    { id: 'c4', type: 'RECTANGLE', layer: 'Walls', corner1: { x: -160, y: 90 }, corner2: { x: -140, y: 110 } },

    // Center Lines (Dashed, yellow)
    { id: 'cl1', type: 'LINE', layer: 'CenterLines', lineType: 'DASHED', lineWeight: 0.18, start: { x: -180, y: 0 }, end: { x: 180, y: 0 } },
    { id: 'cl2', type: 'LINE', layer: 'CenterLines', lineType: 'DASHED', lineWeight: 0.18, start: { x: 0, y: -130 }, end: { x: 0, y: 130 } },

    // Meeting Table & Chairs (Center feature)
    { id: 'tbl', type: 'CIRCLE', layer: 'Doors_Windows', lineWeight: 0.25, center: { x: 75, y: 0 }, radius: 35 },
    { id: 'ch1', type: 'CIRCLE', layer: 'Doors_Windows', lineWeight: 0.18, center: { x: 75, y: 48 }, radius: 8 },
    { id: 'ch2', type: 'CIRCLE', layer: 'Doors_Windows', lineWeight: 0.18, center: { x: 75, y: -48 }, radius: 8 },
    { id: 'ch3', type: 'CIRCLE', layer: 'Doors_Windows', lineWeight: 0.18, center: { x: 27, y: 0 }, radius: 8 },
    { id: 'ch4', type: 'CIRCLE', layer: 'Doors_Windows', lineWeight: 0.18, center: { x: 123, y: 0 }, radius: 8 },

    // Room Annotation
    { id: 'txt1', type: 'TEXT', layer: '0', position: { x: -120, y: 40 }, text: 'OFFICE SUITE A', height: 10 },
    { id: 'txt2', type: 'TEXT', layer: '0', position: { x: 40, y: -70 }, text: 'CONFERENCE RM', height: 10 },

    // Dimensions
    { id: 'dim1', type: 'DIMENSION', layer: 'Dimensions', p1: { x: -150, y: 100 }, p2: { x: 150, y: 100 }, dimPoint: { x: 0, y: 125 } },
    { id: 'dim2', type: 'DIMENSION', layer: 'Dimensions', p1: { x: 150, y: -100 }, p2: { x: 150, y: 100 }, dimPoint: { x: 175, y: 0 } }
  ];

  state.saveStateForUndo();
  // Adjust viewport to center the sample
  viewport.transform.zoom = 2.2;
  viewport.transform.panX = viewport.width / 2;
  viewport.transform.panY = viewport.height / 2;
}

// Start application
window.addEventListener('DOMContentLoaded', init);
