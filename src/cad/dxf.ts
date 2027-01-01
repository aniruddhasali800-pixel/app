import { CADEntity, Layer, LineEntity, CircleEntity, ArcEntity, PolylineEntity, TextEntity } from './types';
import { CADMath } from './math';

export class DXFEngine {
  /**
   * Generates standard AutoCAD Release 12 / 2000 compliant ASCII DXF.
   */
  static exportDXF(entities: CADEntity[], layers: Layer[]): string {
    const lines: string[] = [];

    const add = (code: number, value: string | number) => {
      lines.push(`${code}`);
      lines.push(`${value}`);
    };

    // 1. HEADER SECTION
    add(0, 'SECTION');
    add(2, 'HEADER');
    add(9, '$ACADVER');
    add(1, 'AC1009'); // AutoCAD R12 standard (broadest compatibility)
    add(9, '$INSUNITS');
    add(70, 4); // Millimeters
    add(0, 'ENDSEC');

    // 2. TABLES SECTION
    add(0, 'SECTION');
    add(2, 'TABLES');
    add(0, 'TABLE');
    add(2, 'LAYER');
    add(70, layers.length);

    for (const l of layers) {
      add(0, 'LAYER');
      add(2, l.name.toUpperCase());
      add(70, 0);
      add(62, this.colorToACI(l.color)); // AutoCAD Color Index
      add(6, 'CONTINUOUS');
    }
    add(0, 'ENDTAB');
    add(0, 'ENDSEC');

    // 3. BLOCKS SECTION
    add(0, 'SECTION');
    add(2, 'BLOCKS');
    add(0, 'ENDSEC');

    // 4. ENTITIES SECTION
    add(0, 'SECTION');
    add(2, 'ENTITIES');

    for (const ent of entities) {
      const layerName = ent.layer ? ent.layer.toUpperCase() : '0';

      if (ent.type === 'LINE') {
        add(0, 'LINE');
        add(8, layerName);
        add(10, ent.start.x.toFixed(4));
        add(20, ent.start.y.toFixed(4));
        add(30, '0.0');
        add(11, ent.end.x.toFixed(4));
        add(21, ent.end.y.toFixed(4));
        add(31, '0.0');
      } else if (ent.type === 'CIRCLE') {
        add(0, 'CIRCLE');
        add(8, layerName);
        add(10, ent.center.x.toFixed(4));
        add(20, ent.center.y.toFixed(4));
        add(30, '0.0');
        add(40, ent.radius.toFixed(4));
      } else if (ent.type === 'ARC') {
        add(0, 'ARC');
        add(8, layerName);
        add(10, ent.center.x.toFixed(4));
        add(20, ent.center.y.toFixed(4));
        add(30, '0.0');
        add(40, ent.radius.toFixed(4));
        add(50, CADMath.toDegrees(ent.startAngle).toFixed(2));
        add(51, CADMath.toDegrees(ent.endAngle).toFixed(2));
      } else if (ent.type === 'RECTANGLE') {
        // Export rectangle as closed polyline
        add(0, 'POLYLINE');
        add(8, layerName);
        add(66, 1);
        add(70, 1); // Closed

        const p1 = ent.corner1;
        const p2 = { x: ent.corner2.x, y: ent.corner1.y };
        const p3 = ent.corner2;
        const p4 = { x: ent.corner1.x, y: ent.corner2.y };

        for (const p of [p1, p2, p3, p4]) {
          add(0, 'VERTEX');
          add(8, layerName);
          add(10, p.x.toFixed(4));
          add(20, p.y.toFixed(4));
          add(30, '0.0');
        }
        add(0, 'SEQEND');
      } else if (ent.type === 'POLYLINE') {
        add(0, 'POLYLINE');
        add(8, layerName);
        add(66, 1);
        add(70, ent.closed ? 1 : 0);

        for (const p of ent.points) {
          add(0, 'VERTEX');
          add(8, layerName);
          add(10, p.x.toFixed(4));
          add(20, p.y.toFixed(4));
          add(30, '0.0');
        }
        add(0, 'SEQEND');
      } else if (ent.type === 'TEXT') {
        add(0, 'TEXT');
        add(8, layerName);
        add(10, ent.position.x.toFixed(4));
        add(20, ent.position.y.toFixed(4));
        add(30, '0.0');
        add(40, ent.height.toFixed(2));
        add(1, ent.text);
      }
    }

    add(0, 'ENDSEC');
    add(0, 'EOF');

    return lines.join('\r\n');
  }

  /**
   * Basic ASCII DXF parser for LINES, CIRCLES, ARCS, TEXT, VERTICES
   */
  static importDXF(dxfContent: string): CADEntity[] {
    const rawLines = dxfContent.split(/\r?\n/).map(l => l.trim());
    const entities: CADEntity[] = [];

    let inEntities = false;
    let currentType = '';
    let currentProps: Record<number, string> = {};
    let polylineVertices: { x: number; y: number }[] = [];
    let currentPolylineClosed = false;

    const commitEntity = () => {
      if (!currentType) return;
      const id = 'dxf_' + Math.random().toString(36).substr(2, 9);
      const layer = currentProps[8] || '0';

      if (currentType === 'LINE') {
        const x1 = parseFloat(currentProps[10] || '0');
        const y1 = parseFloat(currentProps[20] || '0');
        const x2 = parseFloat(currentProps[11] || '0');
        const y2 = parseFloat(currentProps[21] || '0');
        entities.push({
          id,
          type: 'LINE',
          layer,
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 }
        } as LineEntity);
      } else if (currentType === 'CIRCLE') {
        const cx = parseFloat(currentProps[10] || '0');
        const cy = parseFloat(currentProps[20] || '0');
        const r = parseFloat(currentProps[40] || '1');
        entities.push({
          id,
          type: 'CIRCLE',
          layer,
          center: { x: cx, y: cy },
          radius: r
        } as CircleEntity);
      } else if (currentType === 'ARC') {
        const cx = parseFloat(currentProps[10] || '0');
        const cy = parseFloat(currentProps[20] || '0');
        const r = parseFloat(currentProps[40] || '1');
        const sa = CADMath.toRadians(parseFloat(currentProps[50] || '0'));
        const ea = CADMath.toRadians(parseFloat(currentProps[51] || '360'));
        entities.push({
          id,
          type: 'ARC',
          layer,
          center: { x: cx, y: cy },
          radius: r,
          startAngle: sa,
          endAngle: ea
        } as ArcEntity);
      } else if (currentType === 'TEXT') {
        const x = parseFloat(currentProps[10] || '0');
        const y = parseFloat(currentProps[20] || '0');
        const h = parseFloat(currentProps[40] || '10');
        const text = currentProps[1] || '';
        entities.push({
          id,
          type: 'TEXT',
          layer,
          position: { x, y },
          text,
          height: h
        } as TextEntity);
      } else if (currentType === 'POLYLINE' && polylineVertices.length > 0) {
        entities.push({
          id,
          type: 'POLYLINE',
          layer,
          points: [...polylineVertices],
          closed: currentPolylineClosed
        } as PolylineEntity);
        polylineVertices = [];
      }

      currentProps = {};
    };

    for (let i = 0; i < rawLines.length - 1; i += 2) {
      const code = parseInt(rawLines[i], 10);
      const val = rawLines[i + 1];

      if (code === 0 && val === 'SECTION') {
        if (i + 3 < rawLines.length && rawLines[i + 3] === 'ENTITIES') {
          inEntities = true;
          i += 2;
          continue;
        }
      }

      if (code === 0 && (val === 'ENDSEC' || val === 'EOF')) {
        commitEntity();
        inEntities = false;
        continue;
      }

      if (inEntities) {
        if (code === 0) {
          if (val === 'VERTEX') {
            const vx = parseFloat(currentProps[10] || '0');
            const vy = parseFloat(currentProps[20] || '0');
            polylineVertices.push({ x: vx, y: vy });
            currentProps = {};
            continue;
          }
          if (val === 'SEQEND') {
            commitEntity();
            currentType = '';
            continue;
          }
          commitEntity();
          currentType = val;
          if (val === 'POLYLINE') {
            polylineVertices = [];
          }
        } else {
          currentProps[code] = val;
          if (code === 70 && currentType === 'POLYLINE') {
            currentPolylineClosed = (parseInt(val, 10) & 1) === 1;
          }
        }
      }
    }

    commitEntity();
    return entities;
  }

  private static colorToACI(hexColor: string): number {
    const map: Record<string, number> = {
      '#ff0000': 1, // Red
      '#ffff00': 2, // Yellow
      '#00ff00': 3, // Green
      '#00ffff': 4, // Cyan
      '#0000ff': 5, // Blue
      '#ff00ff': 6, // Magenta
      '#ffffff': 7, // White/Black
      '#888888': 8, // Dark Gray
      '#c0c0c0': 9  // Light Gray
    };
    return map[hexColor.toLowerCase()] || 7;
  }
}
