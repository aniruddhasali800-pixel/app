import { ToolMode } from './types';

export interface CommandDefinition {
  name: string;
  aliases: string[];
  description: string;
  toolMode?: ToolMode;
  action?: () => void;
}

export class CommandRegistry {
  private static commands: Map<string, CommandDefinition> = new Map();
  private static aliasMap: Map<string, string> = new Map();

  static init() {
    // ── Draw ──────────────────────────────────────────────────────────
    this.register({ name: 'LINE',      aliases: ['L'],           description: 'Creates straight line segments',              toolMode: 'LINE' });
    this.register({ name: 'POLYLINE',  aliases: ['PL', 'PLINE'], description: 'Creates a 2D polyline',                       toolMode: 'POLYLINE' });
    this.register({ name: 'CIRCLE',    aliases: ['C'],           description: 'Creates a circle by center and radius',       toolMode: 'CIRCLE' });
    this.register({ name: 'ARC',       aliases: ['A'],           description: 'Creates an arc using 3 points',               toolMode: 'ARC' });
    this.register({ name: 'RECTANGLE', aliases: ['REC','RECTANG'], description: 'Creates a rectangular polyline',            toolMode: 'RECTANGLE' });
    this.register({ name: 'SPLINE',    aliases: ['SPL'],         description: 'Creates a smooth spline curve (NURBS)',        toolMode: 'SPLINE' });
    this.register({ name: 'HATCH',     aliases: ['H', 'BH'],    description: 'Fills an enclosed area with a hatch pattern',  toolMode: 'HATCH' });
    this.register({ name: 'TEXT',      aliases: ['T', 'MTEXT'],  description: 'Creates single-line or multi-line text',      toolMode: 'TEXT' });
    this.register({ name: 'DIMLINEAR', aliases: ['DIM', 'DLI'], description: 'Creates a linear dimension',                   toolMode: 'DIMENSION' });

    // ── Modify ─────────────────────────────────────────────────────────
    this.register({ name: 'ERASE',   aliases: ['E', 'DEL'],    description: 'Removes objects from a drawing',               toolMode: 'ERASE' });
    this.register({ name: 'MOVE',    aliases: ['M'],            description: 'Moves objects a specified distance',            toolMode: 'MOVE' });
    this.register({ name: 'COPY',    aliases: ['CO', 'CP'],    description: 'Copies objects a specified distance',            toolMode: 'COPY' });
    this.register({ name: 'ROTATE',  aliases: ['RO'],           description: 'Rotates objects around a base point',           toolMode: 'ROTATE' });
    this.register({ name: 'SCALE',   aliases: ['SC'],           description: 'Enlarges or reduces selected objects',          toolMode: 'SCALE' });
    this.register({ name: 'MIRROR',  aliases: ['MI'],           description: 'Creates a mirrored copy of objects',            toolMode: 'MIRROR' });
    this.register({ name: 'TRIM',    aliases: ['TR'],           description: 'Trims objects to meet the edges of other objects', toolMode: 'TRIM' });
    this.register({ name: 'EXTEND',  aliases: ['EX'],           description: 'Extends objects to meet a boundary edge',      toolMode: 'EXTEND' });
    this.register({ name: 'OFFSET',  aliases: ['O'],            description: 'Creates parallel lines/arcs at a given distance', toolMode: 'OFFSET' });
    this.register({ name: 'FILLET',  aliases: ['F'],            description: 'Rounds corners between two lines with a radius', toolMode: 'FILLET' });
    this.register({ name: 'CHAMFER', aliases: ['CHA'],          description: 'Cuts a corner between two lines',               toolMode: 'CHAMFER' });
    this.register({ name: 'EXPLODE', aliases: ['X'],            description: 'Breaks a compound object into its components',  toolMode: 'SELECT' });
    this.register({ name: 'STRETCH', aliases: ['S'],            description: 'Moves or stretches objects',                    toolMode: 'SELECT' });
    this.register({ name: 'ARRAY',   aliases: ['AR'],           description: 'Creates copies in a pattern',                   toolMode: 'SELECT' });
    this.register({ name: 'JOIN',    aliases: ['J'],            description: 'Joins similar objects into one',                toolMode: 'SELECT' });
    this.register({ name: 'BREAK',   aliases: ['BR'],           description: 'Breaks a selected object between two points',   toolMode: 'SELECT' });
    this.register({ name: 'LENGTHEN',aliases: ['LEN'],          description: 'Changes the length of an object',               toolMode: 'SELECT' });

    // ── View / Navigation ──────────────────────────────────────────────
    this.register({ name: 'ZOOM',  aliases: ['Z'],  description: 'Increases or decreases the magnification of the view' });
    this.register({ name: 'PAN',   aliases: ['P'],  description: 'Shifts the display without changing magnification' });
    this.register({ name: 'REGEN', aliases: ['RE'], description: 'Regenerates the entire drawing from the current viewport' });
    this.register({ name: 'ZOOMEXTENTS', aliases: ['ZE'], description: 'Zooms to the extents of all objects' });

    // ── Measure ────────────────────────────────────────────────────────
    this.register({ name: 'DIST',  aliases: ['DI'],    description: 'Measures the distance and angle between two points', toolMode: 'MEASURE_DIST' });
    this.register({ name: 'AREA',  aliases: ['AA'],    description: 'Calculates the area and perimeter of objects',       toolMode: 'MEASURE_AREA' });
    this.register({ name: 'ID',    aliases: [],        description: 'Displays the coordinate of a location',              toolMode: 'MEASURE_DIST' });

    // ── Settings / Data ────────────────────────────────────────────────
    this.register({ name: 'LAYER',   aliases: ['LA'],  description: 'Manages layers and layer properties' });
    this.register({ name: 'BLOCK',   aliases: ['B'],   description: 'Creates a block definition from selected objects' });
    this.register({ name: 'INSERT',  aliases: ['I'],   description: 'Inserts a block reference into the drawing' });
    this.register({ name: 'WBLOCK',  aliases: ['W'],   description: 'Writes objects or a block to a new drawing file' });
    this.register({ name: 'DXFOUT', aliases: [],       description: 'Exports the drawing to DXF format' });
    this.register({ name: 'DXFIN',  aliases: [],       description: 'Imports a DXF file' });
    this.register({ name: 'UNITS',  aliases: ['UN'],   description: 'Controls coordinate and angle display formats' });
    this.register({ name: 'LIMITS', aliases: [],       description: 'Sets the drawing limits in the current space' });
    this.register({ name: 'GRID',   aliases: [],       description: 'Displays a grid pattern in the current viewport' });
    this.register({ name: 'SNAP',   aliases: [],       description: 'Restricts cursor movement to specified intervals' });
    this.register({ name: 'ORTHO',  aliases: [],       description: 'Constrains cursor movement to horizontal or vertical' });
    this.register({ name: 'OSNAP',  aliases: ['OS'],   description: 'Sets running object snap modes' });
    this.register({ name: 'OTRACK', aliases: [],       description: 'Toggles object snap tracking' });
    this.register({ name: 'POLAR',  aliases: [],       description: 'Toggles polar tracking' });
    this.register({ name: 'LTSCALE',aliases: ['LTS'],  description: 'Changes the linetype scale factor' });
    this.register({ name: 'COLOR',  aliases: ['COL'],  description: 'Sets the current color' });
    this.register({ name: 'LWEIGHT',aliases: ['LW'],   description: 'Sets the current lineweight' });
    this.register({ name: 'LINETYPE',aliases: ['LT'],  description: 'Loads, sets, and modifies linetypes' });
    this.register({ name: 'PROPERTIES', aliases: ['PR', 'PROPS'], description: 'Controls properties of existing objects' });

    // ── Undo/Redo ──────────────────────────────────────────────────────
    this.register({ name: 'UNDO', aliases: ['U'],  description: 'Reverses the effect of commands' });
    this.register({ name: 'REDO', aliases: [],     description: 'Reverses the effects of previous UNDO' });
  }

  static register(def: CommandDefinition) {
    const canonical = def.name.toUpperCase();
    this.commands.set(canonical, def);
    this.aliasMap.set(canonical, canonical);
    for (const a of def.aliases) {
      this.aliasMap.set(a.toUpperCase(), canonical);
    }
  }

  static resolve(input: string): CommandDefinition | null {
    const clean = input.trim().toUpperCase();
    const canonical = this.aliasMap.get(clean);
    if (!canonical) return null;
    return this.commands.get(canonical) || null;
  }

  static getSuggestions(partial: string): CommandDefinition[] {
    const q = partial.trim().toUpperCase();
    if (!q) return [];
    const results: CommandDefinition[] = [];
    const seen = new Set<string>();

    for (const [key, cmd] of this.commands.entries()) {
      if (key.startsWith(q) && !seen.has(key)) {
        results.push(cmd);
        seen.add(key);
      }
    }

    for (const [alias, canonical] of this.aliasMap.entries()) {
      if (alias.startsWith(q)) {
        const cmd = this.commands.get(canonical);
        if (cmd && !seen.has(canonical)) {
          results.push(cmd);
          seen.add(canonical);
        }
      }
    }

    return results.slice(0, 10);
  }

  static getAllCommands(): CommandDefinition[] {
    return Array.from(this.commands.values());
  }
}
