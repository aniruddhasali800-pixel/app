import { CADEntity, Layer, Point2D, SnapResult, ToolMode, BlockDefinition } from './types';

export class CADState {
  entities: CADEntity[] = [];
  blocks: Map<string, BlockDefinition> = new Map();

  layers: Layer[] = [
    { name: '0', color: '#ffffff', visible: true, locked: false, lineWeight: 0.25, lineType: 'CONTINUOUS' },
    { name: 'Defpoints', color: '#888888', visible: true, locked: false, lineWeight: 0.25, lineType: 'CONTINUOUS' },
    { name: 'Walls', color: '#00ffff', visible: true, locked: false, lineWeight: 0.50, lineType: 'CONTINUOUS' },
    { name: 'Doors_Windows', color: '#00ff00', visible: true, locked: false, lineWeight: 0.35, lineType: 'CONTINUOUS' },
    { name: 'Dimensions', color: '#ff0000', visible: true, locked: false, lineWeight: 0.18, lineType: 'CONTINUOUS' },
    { name: 'Hatch', color: '#ff8800', visible: true, locked: false, lineWeight: 0.13, lineType: 'CONTINUOUS' },
    { name: 'CenterLines', color: '#ffff00', visible: true, locked: false, lineWeight: 0.18, lineType: 'DASHED' }
  ];

  activeLayerName: string = '0';
  activeColor: string = 'BYLAYER';
  activeLineWeight: number = 0.25;
  activeLineType: 'CONTINUOUS' | 'DASHED' | 'DOTTED' = 'CONTINUOUS';

  currentTool: ToolMode = 'SELECT';

  // Drafting Settings
  gridEnabled: boolean = true;
  snapToGridEnabled: boolean = false;
  gridSize: number = 20;
  orthoEnabled: boolean = false;
  polarEnabled: boolean = true;
  polarAngle: number = 45;
  osnapEnabled: boolean = true;
  dynamicInputEnabled: boolean = true;

  osnapModes = {
    endpoint: true,
    midpoint: true,
    center: true,
    quadrant: true,
    intersection: true,
    perpendicular: true,
    nearest: false
  };

  // Tool-specific state
  offsetDistance: number = 100;        // OFFSET distance
  filletRadius: number = 50;           // FILLET radius
  chamferDist1: number = 50;           // CHAMFER distance 1
  chamferDist2: number = 50;           // CHAMFER distance 2
  trimCuttingEdgeIds: string[] = [];   // TRIM: selected cutting edges
  activeHatchPattern: 'SOLID' | 'ANSI31' | 'ANSI32' | 'CROSS' | 'DOTS' | 'LINE' = 'ANSI31';
  activeHatchAngle: number = 45;
  activeHatchScale: number = 1;

  // Selection
  selectedIds: Set<string> = new Set();

  // Temporary tool state
  activeToolPoints: Point2D[] = [];
  activeSnap: SnapResult | null = null;
  cursorWorld: Point2D = { x: 0, y: 0 };
  cursorScreen: Point2D = { x: 0, y: 0 };

  // Undo / Redo Stacks
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  constructor() {
    this.saveStateForUndo();
  }

  saveStateForUndo() {
    this.undoStack.push(JSON.stringify(this.entities));
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(): boolean {
    if (this.undoStack.length <= 1) return false;
    const current = this.undoStack.pop()!;
    this.redoStack.push(current);
    const prev = this.undoStack[this.undoStack.length - 1];
    this.entities = JSON.parse(prev);
    this.selectedIds.clear();
    return true;
  }

  redo(): boolean {
    if (this.redoStack.length === 0) return false;
    const next = this.redoStack.pop()!;
    this.undoStack.push(next);
    this.entities = JSON.parse(next);
    this.selectedIds.clear();
    return true;
  }

  addEntity(entity: CADEntity) {
    this.entities.push(entity);
    this.saveStateForUndo();
  }

  removeEntities(ids: string[]) {
    const idSet = new Set(ids);
    this.entities = this.entities.filter(e => !idSet.has(e.id));
    ids.forEach(id => this.selectedIds.delete(id));
    this.saveStateForUndo();
  }

  replaceEntity(oldId: string, newEntity: CADEntity) {
    const idx = this.entities.findIndex(e => e.id === oldId);
    if (idx >= 0) {
      this.entities[idx] = newEntity;
      this.saveStateForUndo();
    }
  }

  deleteSelected() {
    if (this.selectedIds.size === 0) return;
    this.entities = this.entities.filter(e => !this.selectedIds.has(e.id));
    this.selectedIds.clear();
    this.saveStateForUndo();
  }

  defineBlock(name: string, entities: CADEntity[], basePoint: Point2D) {
    this.blocks.set(name, { name, entities, basePoint });
  }

  getActiveColor(): string {
    if (this.activeColor === 'BYLAYER') {
      const l = this.layers.find(layer => layer.name === this.activeLayerName);
      return l ? l.color : '#ffffff';
    }
    return this.activeColor;
  }

  getEntityColor(ent: CADEntity): string {
    if (ent.color && ent.color !== 'BYLAYER') return ent.color;
    const layer = this.layers.find(l => l.name === ent.layer);
    return layer ? layer.color : '#ffffff';
  }

  getBounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    if (this.entities.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (const ent of this.entities) {
      if (ent.type === 'LINE') {
        minX = Math.min(minX, ent.start.x, ent.end.x);
        maxX = Math.max(maxX, ent.start.x, ent.end.x);
        minY = Math.min(minY, ent.start.y, ent.end.y);
        maxY = Math.max(maxY, ent.start.y, ent.end.y);
      } else if (ent.type === 'CIRCLE') {
        minX = Math.min(minX, ent.center.x - ent.radius);
        maxX = Math.max(maxX, ent.center.x + ent.radius);
        minY = Math.min(minY, ent.center.y - ent.radius);
        maxY = Math.max(maxY, ent.center.y + ent.radius);
      } else if (ent.type === 'RECTANGLE') {
        minX = Math.min(minX, ent.corner1.x, ent.corner2.x);
        maxX = Math.max(maxX, ent.corner1.x, ent.corner2.x);
        minY = Math.min(minY, ent.corner1.y, ent.corner2.y);
        maxY = Math.max(maxY, ent.corner1.y, ent.corner2.y);
      } else if (ent.type === 'POLYLINE' || ent.type === 'SPLINE') {
        const pts = ent.type === 'POLYLINE' ? ent.points : ent.controlPoints;
        for (const p of pts) {
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        }
      } else if (ent.type === 'HATCH') {
        for (const p of ent.boundary) {
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        }
      }
    }

    if (minX === Infinity) return null;
    return { minX, minY, maxX, maxY };
  }
}
