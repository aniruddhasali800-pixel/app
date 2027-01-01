import { Point2D, ViewportTransform } from './types';

export class Viewport {
  transform: ViewportTransform = {
    zoom: 1.0,      // 1 pixel = 1 world unit
    panX: 0,        // center offset
    panY: 0
  };

  width: number = 800;
  height: number = 600;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    // Set origin at center initially
    this.transform.panX = width / 2;
    this.transform.panY = height / 2;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  /**
   * Converts a screen coordinate (pixels on canvas) to CAD world coordinates (X right, Y up like AutoCAD).
   */
  screenToWorld(screenPt: Point2D): Point2D {
    return {
      x: (screenPt.x - this.transform.panX) / this.transform.zoom,
      y: -(screenPt.y - this.transform.panY) / this.transform.zoom // Invert Y for standard Cartesian CAD system
    };
  }

  /**
   * Converts a CAD world coordinate to screen pixels.
   */
  worldToScreen(worldPt: Point2D): Point2D {
    return {
      x: worldPt.x * this.transform.zoom + this.transform.panX,
      y: -worldPt.y * this.transform.zoom + this.transform.panY
    };
  }

  pan(deltaScreenX: number, deltaScreenY: number) {
    this.transform.panX += deltaScreenX;
    this.transform.panY += deltaScreenY;
  }

  zoomAt(screenAnchor: Point2D, factor: number) {
    const oldZoom = this.transform.zoom;
    let newZoom = oldZoom * factor;
    // Clamp zoom bounds
    newZoom = Math.max(0.005, Math.min(newZoom, 500));

    // Anchor zoom to cursor screen position
    this.transform.panX = screenAnchor.x - ((screenAnchor.x - this.transform.panX) / oldZoom) * newZoom;
    this.transform.panY = screenAnchor.y - ((screenAnchor.y - this.transform.panY) / oldZoom) * newZoom;
    this.transform.zoom = newZoom;
  }

  zoomExtents(minX: number, minY: number, maxX: number, maxY: number, padding: number = 60) {
    const dx = Math.max(1, maxX - minX);
    const dy = Math.max(1, maxY - minY);
    const availableW = Math.max(100, this.width - padding * 2);
    const availableH = Math.max(100, this.height - padding * 2);

    const zoomX = availableW / dx;
    const zoomY = availableH / dy;
    this.transform.zoom = Math.min(zoomX, zoomY);

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    this.transform.panX = this.width / 2 - midX * this.transform.zoom;
    this.transform.panY = this.height / 2 + midY * this.transform.zoom;
  }
}
