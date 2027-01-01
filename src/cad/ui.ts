import { CADState } from './state';
import { CommandRegistry } from './commandParser';
import { DXFEngine } from './dxf';
import { Viewport } from './viewport';
import { ToolMode, Layer } from './types';
import { CADMath } from './math';

export class CADUI {
  state: CADState;
  viewport: Viewport;
  onToolChange: (tool: ToolMode) => void;
  onRedraw: () => void;
  
  // Elements
  commandInput!: HTMLInputElement;
  commandHistory!: HTMLDivElement;
  commandPromptLabel!: HTMLSpanElement;
  commandSuggestions!: HTMLDivElement;
  coordDisplay!: HTMLSpanElement;

  constructor(
    state: CADState,
    viewport: Viewport,
    onToolChange: (tool: ToolMode) => void,
    onRedraw: () => void
  ) {
    this.state = state;
    this.viewport = viewport;
    this.onToolChange = onToolChange;
    this.onRedraw = onRedraw;
  }

  buildUI(container: HTMLElement) {
    container.innerHTML = `
      <div class="cad-app-container">
        <!-- Title Bar -->
        <header class="cad-titlebar">
          <div class="titlebar-left">
            <div class="cad-app-menu" title="Application Menu">
              <span class="app-icon-a">A</span>
            </div>
            <div class="quick-access-toolbar">
              <button id="btn-new" class="qa-btn" title="New (Ctrl+N)"><i data-lucide="file-plus"></i></button>
              <button id="btn-open-dxf" class="qa-btn" title="Open DXF (Ctrl+O)"><i data-lucide="folder-open"></i></button>
              <button id="btn-save-json" class="qa-btn" title="Save Project"><i data-lucide="save"></i></button>
              <button id="btn-export-dxf" class="qa-btn highlight-btn" title="Export AutoCAD DXF"><i data-lucide="download"></i> <span>DXF</span></button>
              <div class="qa-separator"></div>
              <button id="btn-undo" class="qa-btn" title="Undo (Ctrl+Z)"><i data-lucide="undo-2"></i></button>
              <button id="btn-redo" class="qa-btn" title="Redo (Ctrl+Y)"><i data-lucide="redo-2"></i></button>
              <button id="btn-zoom-extents" class="qa-btn" title="Zoom Extents (Z Enter E Enter)"><i data-lucide="maximize"></i></button>
            </div>
            <div class="drawing-name">Drawing1.dwg - AutoCAD Clone [Antigravity Engine]</div>
          </div>
          <div class="titlebar-right">
            <div class="search-box">
              <i data-lucide="search"></i>
              <input type="text" placeholder="Search commands, help..." readonly />
            </div>
            <button id="btn-help" class="qa-btn" title="Help / Documentation"><i data-lucide="help-circle"></i></button>
          </div>
        </header>

        <!-- Ribbon Bar -->
        <nav class="cad-ribbon">
          <div class="ribbon-tabs">
            <button class="ribbon-tab active" data-tab="home">Home</button>
            <button class="ribbon-tab" data-tab="annotate">Annotate</button>
            <button class="ribbon-tab" data-tab="view">View</button>
            <button class="ribbon-tab" data-tab="output">Output</button>
          </div>
          <div class="ribbon-panels" id="ribbon-home-panel">
            <!-- Draw Panel -->
            <div class="ribbon-panel">
              <div class="panel-content">
                <div class="tool-large" id="tool-line" title="Line (L)">
                  <div class="tool-icon-wrapper"><i data-lucide="minus"></i></div>
                  <span>Line</span>
                </div>
                <div class="tool-large" id="tool-polyline" title="Polyline (PL)">
                  <div class="tool-icon-wrapper"><i data-lucide="spline"></i></div>
                  <span>Polyline</span>
                </div>
                <div class="tool-grid-2x2">
                  <button class="tool-small" id="tool-circle" title="Circle (C)"><i data-lucide="circle"></i> Circle</button>
                  <button class="tool-small" id="tool-arc" title="Arc (A)"><i data-lucide="activity"></i> Arc</button>
                  <button class="tool-small" id="tool-rect" title="Rectangle (REC)"><i data-lucide="square"></i> Rect</button>
                  <button class="tool-small" id="tool-text" title="Text (T)"><i data-lucide="type"></i> Text</button>
                  <button class="tool-small" id="tool-spline" title="Spline (SPL)"><i data-lucide="git-branch"></i> Spline</button>
                  <button class="tool-small" id="tool-hatch" title="Hatch (H)"><i data-lucide="grid"></i> Hatch</button>
                </div>
              </div>
              <div class="panel-label">Draw</div>
            </div>

            <!-- Modify Panel -->
            <div class="ribbon-panel">
              <div class="panel-content">
                <div class="tool-grid-3x2">
                  <button class="tool-small" id="tool-move" title="Move (M)"><i data-lucide="move"></i> Move</button>
                  <button class="tool-small" id="tool-copy" title="Copy (CO)"><i data-lucide="copy"></i> Copy</button>
                  <button class="tool-small" id="tool-rotate" title="Rotate (RO)"><i data-lucide="rotate-cw"></i> Rotate</button>
                  <button class="tool-small" id="tool-scale" title="Scale (SC)"><i data-lucide="scaling"></i> Scale</button>
                  <button class="tool-small" id="tool-mirror" title="Mirror (MI)"><i data-lucide="flip-horizontal"></i> Mirror</button>
                  <button class="tool-small" id="tool-trim" title="Trim (TR)"><i data-lucide="scissors"></i> Trim</button>
                  <button class="tool-small" id="tool-offset" title="Offset (O)"><i data-lucide="arrow-right-from-line"></i> Offset</button>
                  <button class="tool-small" id="tool-fillet" title="Fillet (F)"><i data-lucide="corner-down-right"></i> Fillet</button>
                  <button class="tool-small" id="tool-chamfer" title="Chamfer (CHA)"><i data-lucide="chevron-right"></i> Chamfer</button>
                  <button class="tool-small" id="tool-extend" title="Extend (EX)"><i data-lucide="arrow-right-to-line"></i> Extend</button>
                  <button class="tool-small" id="tool-erase" title="Erase (E)"><i data-lucide="trash-2"></i> Erase</button>
                  <button class="tool-small" id="tool-dist" title="Measure Distance (DI)"><i data-lucide="ruler"></i> Dist</button>
                  <button class="tool-small" id="tool-area" title="Measure Area (AA)"><i data-lucide="pentagon"></i> Area</button>
                </div>
              </div>
              <div class="panel-label">Modify</div>
            </div>

            <!-- Layers Panel -->
            <div class="ribbon-panel">
              <div class="panel-content layers-panel-content">
                <button class="btn-layer-props" id="btn-open-layers" title="Layer Properties Manager (LA)">
                  <i data-lucide="layers"></i>
                  <span>Layer Properties</span>
                </button>
                <div class="active-layer-control">
                  <select id="select-active-layer" class="cad-select"></select>
                  <span id="active-layer-color-badge" class="color-dot"></span>
                </div>
              </div>
              <div class="panel-label">Layers</div>
            </div>

            <!-- Properties Panel -->
            <div class="ribbon-panel">
              <div class="panel-content properties-panel-content">
                <div class="prop-row">
                  <label>Color:</label>
                  <select id="select-color" class="cad-select">
                    <option value="BYLAYER">ByLayer</option>
                    <option value="#ffffff">White</option>
                    <option value="#ff0000">Red</option>
                    <option value="#ffff00">Yellow</option>
                    <option value="#00ff00">Green</option>
                    <option value="#00ffff">Cyan</option>
                    <option value="#0000ff">Blue</option>
                    <option value="#ff00ff">Magenta</option>
                  </select>
                </div>
                <div class="prop-row">
                  <label>LineWeight:</label>
                  <select id="select-lineweight" class="cad-select">
                    <option value="0.18">0.18 mm</option>
                    <option value="0.25" selected>0.25 mm (Default)</option>
                    <option value="0.35">0.35 mm</option>
                    <option value="0.50">0.50 mm</option>
                    <option value="0.70">0.70 mm</option>
                    <option value="1.00">1.00 mm</option>
                  </select>
                </div>
                <div class="prop-row">
                  <label>LineType:</label>
                  <select id="select-linetype" class="cad-select">
                    <option value="CONTINUOUS" selected>Continuous</option>
                    <option value="DASHED">Dashed</option>
                    <option value="DOTTED">Dotted</option>
                  </select>
                </div>
              </div>
              <div class="panel-label">Properties</div>
            </div>

            <!-- Utilities / Dimension Panel -->
            <div class="ribbon-panel">
              <div class="panel-content">
                <button class="tool-large" id="tool-dimension" title="Linear Dimension (DIM)">
                  <div class="tool-icon-wrapper"><i data-lucide="arrow-left-right"></i></div>
                  <span>Dimension</span>
                </button>
                <div class="tool-grid-2x2">
                  <button class="tool-small" id="btn-select-all" title="Select All (Ctrl+A)"><i data-lucide="check-square"></i> All</button>
                  <button class="tool-small" id="btn-delete-all" title="Clear Canvas"><i data-lucide="eraser"></i> Clear</button>
                </div>
              </div>
              <div class="panel-label">Utilities</div>
            </div>
          </div>
        </nav>

        <!-- Main Workspace (Canvas + Side Inspector) -->
        <div class="cad-workspace-body">
          <div class="canvas-wrapper" id="canvas-container">
            <canvas id="cad-canvas"></canvas>

            <!-- Viewport Cube overlay (AutoCAD ViewCube simulation) -->
            <div class="view-cube" title="WCS Navigation">
              <div class="cube-top">TOP</div>
              <div class="cube-compass">N</div>
            </div>

            <!-- Hidden File Input for DXF import -->
            <input type="file" id="dxf-file-input" accept=".dxf,.json" style="display:none;" />
          </div>

          <!-- Properties Inspector Sidebar -->
          <aside class="cad-properties-sidebar" id="properties-sidebar">
            <div class="sidebar-header">
              <span><i data-lucide="sliders"></i> Properties</span>
              <button id="btn-toggle-sidebar" class="icon-btn-sm"><i data-lucide="chevron-right"></i></button>
            </div>
            <div class="sidebar-body" id="properties-content">
              <div class="empty-selection-msg">No objects selected</div>
            </div>
          </aside>
        </div>

        <!-- AutoCAD Bottom Command Line Dock -->
        <div class="cad-command-dock">
          <div class="command-history" id="command-history">
            <div class="history-line muted">AutoCAD 2026 Engine [Antigravity Clone v1.0.0] Ready.</div>
            <div class="history-line muted">Type a command name or shortcut (e.g. L, C, REC, PL, TR, Z, E) and press Enter.</div>
          </div>
          <div class="command-input-row">
            <span class="command-prompt-label" id="command-prompt-label">Command:</span>
            <input type="text" id="command-input" class="command-input" placeholder="Type a command" autocomplete="off" spellcheck="false" />
            <div class="command-suggestions" id="command-suggestions"></div>
          </div>
        </div>

        <!-- AutoCAD Bottom Status Bar -->
        <footer class="cad-statusbar">
          <div class="statusbar-left">
            <div class="model-tabs">
              <button class="model-tab active">Model</button>
              <button class="model-tab">Layout1</button>
              <button class="model-tab">Layout2</button>
            </div>
            <div class="coord-display" id="coord-display">X: 0.0000, Y: 0.0000, Z: 0.0000</div>
          </div>

          <div class="statusbar-toggles">
            <button class="status-btn active" id="toggle-grid" title="Grid Display (F7)">GRID</button>
            <button class="status-btn" id="toggle-snap" title="Snap Mode (F9)">SNAP</button>
            <button class="status-btn" id="toggle-ortho" title="Ortho Mode (F8)">ORTHO</button>
            <button class="status-btn active" id="toggle-polar" title="Polar Tracking (F10)">POLAR</button>
            <button class="status-btn active" id="toggle-osnap" title="Object Snap (F3)">OSNAP</button>
            <button class="status-btn active" id="toggle-dyn" title="Dynamic Input (F12)">DYN</button>
            <div class="status-sep"></div>
            <span class="scale-label" title="Annotation Scale">1:1</span>
          </div>
        </footer>

        <!-- Layer Manager Dialog Modal -->
        <div class="cad-modal-backdrop" id="modal-layers">
          <div class="cad-modal">
            <div class="modal-header">
              <span><i data-lucide="layers"></i> Layer Properties Manager</span>
              <button class="modal-close-btn" id="btn-close-layers">&times;</button>
            </div>
            <div class="modal-toolbar">
              <button id="btn-add-layer" class="modal-btn"><i data-lucide="plus"></i> New Layer</button>
              <button id="btn-set-current-layer" class="modal-btn"><i data-lucide="check"></i> Set Current</button>
              <button id="btn-delete-layer" class="modal-btn danger"><i data-lucide="trash"></i> Delete</button>
            </div>
            <div class="modal-table-container">
              <table class="cad-table" id="layers-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Name</th>
                    <th>On/Off</th>
                    <th>Lock</th>
                    <th>Color</th>
                    <th>LineWeight</th>
                    <th>LineType</th>
                  </tr>
                </thead>
                <tbody id="layers-table-body"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    // Cache elements
    this.commandInput = document.getElementById('command-input') as HTMLInputElement;
    this.commandHistory = document.getElementById('command-history') as HTMLDivElement;
    this.commandPromptLabel = document.getElementById('command-prompt-label') as HTMLSpanElement;
    this.commandSuggestions = document.getElementById('command-suggestions') as HTMLDivElement;
    this.coordDisplay = document.getElementById('coord-display') as HTMLSpanElement;

    this.bindEvents();
    this.refreshLayerDropdown();
  }

  private bindEvents() {
    // Tool buttons binding
    const toolMap: Record<string, ToolMode> = {
      'tool-line': 'LINE',
      'tool-polyline': 'POLYLINE',
      'tool-circle': 'CIRCLE',
      'tool-arc': 'ARC',
      'tool-rect': 'RECTANGLE',
      'tool-text': 'TEXT',
      'tool-spline': 'SPLINE',
      'tool-hatch': 'HATCH',
      'tool-dimension': 'DIMENSION',
      'tool-move': 'MOVE',
      'tool-copy': 'COPY',
      'tool-rotate': 'ROTATE',
      'tool-scale': 'SCALE',
      'tool-mirror': 'MIRROR',
      'tool-trim': 'TRIM',
      'tool-extend': 'EXTEND',
      'tool-offset': 'OFFSET',
      'tool-fillet': 'FILLET',
      'tool-chamfer': 'CHAMFER',
      'tool-erase': 'ERASE',
      'tool-dist': 'MEASURE_DIST',
      'tool-area': 'MEASURE_AREA'
    };


    for (const [id, tool] of Object.entries(toolMap)) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', () => {
          this.setActiveToolButton(id);
          this.onToolChange(tool);
          this.setCommandPrompt(`Command: ${tool}`);
        });
      }
    }

    // Quick access buttons
    document.getElementById('btn-undo')?.addEventListener('click', () => {
      this.state.undo();
      this.logCommand('UNDO: Drawing state reversed.');
      this.onRedraw();
    });

    document.getElementById('btn-redo')?.addEventListener('click', () => {
      this.state.redo();
      this.logCommand('REDO: Re-applied undone action.');
      this.onRedraw();
    });

    document.getElementById('btn-zoom-extents')?.addEventListener('click', () => {
      this.triggerZoomExtents();
    });

    document.getElementById('btn-export-dxf')?.addEventListener('click', () => {
      this.exportDXFFile();
    });

    document.getElementById('btn-save-json')?.addEventListener('click', () => {
      this.saveProjectFile();
    });

    const fileInput = document.getElementById('dxf-file-input') as HTMLInputElement;
    document.getElementById('btn-open-dxf')?.addEventListener('click', () => {
      fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        if (file.name.endsWith('.json')) {
          try {
            const data = JSON.parse(content);
            if (data.entities) this.state.entities = data.entities;
            if (data.layers) this.state.layers = data.layers;
            this.refreshLayerDropdown();
            this.triggerZoomExtents();
            this.logCommand(`Project opened: ${file.name}`);
          } catch (err) {
            alert('Invalid project JSON');
          }
        } else {
          // Parse DXF
          const imported = DXFEngine.importDXF(content);
          this.state.entities.push(...imported);
          this.state.saveStateForUndo();
          this.triggerZoomExtents();
          this.logCommand(`DXF imported: ${imported.length} entities loaded.`);
        }
        this.onRedraw();
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-delete-all')?.addEventListener('click', () => {
      if (confirm('Clear all objects from drawing?')) {
        this.state.entities = [];
        this.state.saveStateForUndo();
        this.onRedraw();
        this.logCommand('Drawing canvas cleared.');
      }
    });

    document.getElementById('btn-select-all')?.addEventListener('click', () => {
      for (const ent of this.state.entities) {
        this.state.selectedIds.add(ent.id);
      }
      this.onRedraw();
      this.updatePropertiesSidebar();
    });

    // Layer selection dropdown
    const layerSelect = document.getElementById('select-active-layer') as HTMLSelectElement;
    layerSelect?.addEventListener('change', () => {
      this.state.activeLayerName = layerSelect.value;
      this.updateActiveLayerBadge();
    });

    // Color, lineweight, linetype dropdowns
    document.getElementById('select-color')?.addEventListener('change', (e) => {
      this.state.activeColor = (e.target as HTMLSelectElement).value;
    });
    document.getElementById('select-lineweight')?.addEventListener('change', (e) => {
      this.state.activeLineWeight = parseFloat((e.target as HTMLSelectElement).value);
    });
    document.getElementById('select-linetype')?.addEventListener('change', (e) => {
      this.state.activeLineType = (e.target as HTMLSelectElement).value as any;
    });

    // Status bar toggles
    this.bindStatusBarToggle('toggle-grid', (active) => { this.state.gridEnabled = active; });
    this.bindStatusBarToggle('toggle-snap', (active) => { this.state.snapToGridEnabled = active; });
    this.bindStatusBarToggle('toggle-ortho', (active) => { this.state.orthoEnabled = active; });
    this.bindStatusBarToggle('toggle-polar', (active) => { this.state.polarEnabled = active; });
    this.bindStatusBarToggle('toggle-osnap', (active) => { this.state.osnapEnabled = active; });
    this.bindStatusBarToggle('toggle-dyn', (active) => { this.state.dynamicInputEnabled = active; });

    // Layer Manager Modal
    const modalLayers = document.getElementById('modal-layers') as HTMLDivElement;
    document.getElementById('btn-open-layers')?.addEventListener('click', () => {
      this.renderLayersTable();
      modalLayers.classList.add('visible');
    });
    document.getElementById('btn-close-layers')?.addEventListener('click', () => {
      modalLayers.classList.remove('visible');
    });

    document.getElementById('btn-add-layer')?.addEventListener('click', () => {
      const name = prompt('Enter new layer name:', `Layer_${this.state.layers.length + 1}`);
      if (name && !this.state.layers.some(l => l.name === name)) {
        this.state.layers.push({
          name,
          color: '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0'),
          visible: true,
          locked: false,
          lineWeight: 0.25,
          lineType: 'CONTINUOUS'
        });
        this.renderLayersTable();
        this.refreshLayerDropdown();
      }
    });

    // Command line input
    this.commandInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = this.commandInput.value.trim();
        this.handleCommandSubmit(val);
        this.commandInput.value = '';
        this.commandSuggestions.style.display = 'none';
      } else if (e.key === 'Escape') {
        this.commandInput.value = '';
        this.commandSuggestions.style.display = 'none';
        this.onToolChange('SELECT');
        this.setCommandPrompt('Command:');
        this.state.activeToolPoints = [];
        this.state.selectedIds.clear();
        this.onRedraw();
      }
    });

    this.commandInput.addEventListener('input', () => {
      const val = this.commandInput.value.trim();
      const suggestions = CommandRegistry.getSuggestions(val);
      if (suggestions.length > 0 && val.length > 0) {
        this.commandSuggestions.innerHTML = suggestions.map(s => `
          <div class="suggestion-item" data-cmd="${s.name}">
            <span class="cmd-name">${s.name}</span>
            <span class="cmd-aliases">${s.aliases.join(', ')}</span>
            <span class="cmd-desc">${s.description}</span>
          </div>
        `).join('');
        this.commandSuggestions.style.display = 'block';

        this.commandSuggestions.querySelectorAll('.suggestion-item').forEach(item => {
          item.addEventListener('click', () => {
            const cmd = item.getAttribute('data-cmd');
            if (cmd) {
              this.handleCommandSubmit(cmd);
              this.commandInput.value = '';
              this.commandSuggestions.style.display = 'none';
            }
          });
        });
      } else {
        this.commandSuggestions.style.display = 'none';
      }
    });

    // Keyboard shortcuts for F-keys
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F7') {
        e.preventDefault();
        this.toggleButton('toggle-grid');
      } else if (e.key === 'F8') {
        e.preventDefault();
        this.toggleButton('toggle-ortho');
      } else if (e.key === 'F9') {
        e.preventDefault();
        this.toggleButton('toggle-snap');
      } else if (e.key === 'F10') {
        e.preventDefault();
        this.toggleButton('toggle-polar');
      } else if (e.key === 'F3') {
        e.preventDefault();
        this.toggleButton('toggle-osnap');
      } else if (e.key === 'Escape') {
        this.onToolChange('SELECT');
        this.setCommandPrompt('Command:');
        this.state.activeToolPoints = [];
        this.state.selectedIds.clear();
        this.onRedraw();
        this.updatePropertiesSidebar();
      } else if (e.key === 'Delete') {
        this.state.deleteSelected();
        this.onRedraw();
        this.updatePropertiesSidebar();
      }
    });

    // Sidebar toggle
    document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
      const sidebar = document.getElementById('properties-sidebar');
      sidebar?.classList.toggle('collapsed');
    });
  }

  private bindStatusBarToggle(btnId: string, callback: (active: boolean) => void) {
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
        callback(btn.classList.contains('active'));
        this.onRedraw();
      });
    }
  }

  private toggleButton(btnId: string) {
    const btn = document.getElementById(btnId);
    if (btn) btn.click();
  }

  handleCommandSubmit(cmdText: string) {
    if (!cmdText) return;
    this.logCommand(`Command: ${cmdText}`);
    const resolved = CommandRegistry.resolve(cmdText);

    if (resolved) {
      if (resolved.toolMode) {
        this.onToolChange(resolved.toolMode);
        this.setCommandPrompt(`${resolved.name}: Specify first point:`);
      } else if (resolved.name === 'ZOOM') {
        this.triggerZoomExtents();
      } else if (resolved.name === 'LAYER') {
        document.getElementById('btn-open-layers')?.click();
      } else if (resolved.name === 'UNDO') {
        this.state.undo();
        this.onRedraw();
      } else if (resolved.name === 'REDO') {
        this.state.redo();
        this.onRedraw();
      } else if (resolved.name === 'REGEN') {
        this.onRedraw();
      }
    } else {
      // Check if coordinate input e.g. "100,50"
      const parts = cmdText.split(',');
      if (parts.length === 2 && !isNaN(parseFloat(parts[0])) && !isNaN(parseFloat(parts[1]))) {
        const x = parseFloat(parts[0]);
        const y = parseFloat(parts[1]);
        this.logCommand(`Point entered: (${x}, ${y})`);
      } else {
        this.logCommand(`Unknown command "${cmdText}". Press F1 for help.`);
      }
    }
  }

  logCommand(text: string) {
    const line = document.createElement('div');
    line.className = 'history-line';
    line.textContent = text;
    this.commandHistory.appendChild(line);
    this.commandHistory.scrollTop = this.commandHistory.scrollHeight;
  }

  setCommandPrompt(prompt: string) {
    this.commandPromptLabel.textContent = prompt;
  }

  updateCoordinates(worldX: number, worldY: number) {
    this.coordDisplay.textContent = `X: ${worldX.toFixed(4)}, Y: ${worldY.toFixed(4)}, Z: 0.0000`;
  }

  updatePropertiesSidebar() {
    const content = document.getElementById('properties-content');
    if (!content) return;

    if (this.state.selectedIds.size === 0) {
      content.innerHTML = '<div class="empty-selection-msg">No objects selected</div>';
      return;
    }

    const selectedEntities = this.state.entities.filter(e => this.state.selectedIds.has(e.id));
    if (selectedEntities.length === 1) {
      const ent = selectedEntities[0];
      let geomHtml = '';

      if (ent.type === 'LINE') {
        const length = CADMath.dist(ent.start, ent.end);
        const angle = CADMath.toDegrees(CADMath.angle(ent.start, ent.end));
        geomHtml = `
          <div class="prop-group-title">Geometry</div>
          <div class="prop-item"><span class="label">Start X:</span> <span class="val">${ent.start.x.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">Start Y:</span> <span class="val">${ent.start.y.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">End X:</span> <span class="val">${ent.end.x.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">End Y:</span> <span class="val">${ent.end.y.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">Length:</span> <span class="val highlight">${length.toFixed(2)} mm</span></div>
          <div class="prop-item"><span class="label">Angle:</span> <span class="val">${angle.toFixed(1)}°</span></div>
        `;
      } else if (ent.type === 'CIRCLE') {
        const area = Math.PI * ent.radius * ent.radius;
        geomHtml = `
          <div class="prop-group-title">Geometry</div>
          <div class="prop-item"><span class="label">Center X:</span> <span class="val">${ent.center.x.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">Center Y:</span> <span class="val">${ent.center.y.toFixed(2)}</span></div>
          <div class="prop-item"><span class="label">Radius:</span> <span class="val highlight">${ent.radius.toFixed(2)} mm</span></div>
          <div class="prop-item"><span class="label">Diameter:</span> <span class="val">${(ent.radius * 2).toFixed(2)} mm</span></div>
          <div class="prop-item"><span class="label">Area:</span> <span class="val">${area.toFixed(2)} mm²</span></div>
        `;
      } else if (ent.type === 'RECTANGLE') {
        const w = Math.abs(ent.corner2.x - ent.corner1.x);
        const h = Math.abs(ent.corner2.y - ent.corner1.y);
        geomHtml = `
          <div class="prop-group-title">Geometry</div>
          <div class="prop-item"><span class="label">Width:</span> <span class="val">${w.toFixed(2)} mm</span></div>
          <div class="prop-item"><span class="label">Height:</span> <span class="val">${h.toFixed(2)} mm</span></div>
          <div class="prop-item"><span class="label">Area:</span> <span class="val highlight">${(w * h).toFixed(2)} mm²</span></div>
        `;
      }

      content.innerHTML = `
        <div class="prop-group-title">General</div>
        <div class="prop-item"><span class="label">Type:</span> <span class="val">${ent.type}</span></div>
        <div class="prop-item"><span class="label">Layer:</span> <span class="val">${ent.layer}</span></div>
        <div class="prop-item"><span class="label">Color:</span> <span class="val">${ent.color || 'ByLayer'}</span></div>
        <div class="prop-item"><span class="label">Linetype:</span> <span class="val">${ent.lineType || 'Continuous'}</span></div>
        <div class="prop-item"><span class="label">Lineweight:</span> <span class="val">${ent.lineWeight || 0.25} mm</span></div>
        ${geomHtml}
      `;
    } else {
      content.innerHTML = `
        <div class="prop-group-title">General</div>
        <div class="prop-item"><span class="label">Selected:</span> <span class="val highlight">${selectedEntities.length} Objects</span></div>
      `;
    }
  }

  private refreshLayerDropdown() {
    const sel = document.getElementById('select-active-layer') as HTMLSelectElement;
    if (!sel) return;
    sel.innerHTML = this.state.layers.map(l => `
      <option value="${l.name}" ${l.name === this.state.activeLayerName ? 'selected' : ''}>${l.name}</option>
    `).join('');
    this.updateActiveLayerBadge();
  }

  private updateActiveLayerBadge() {
    const badge = document.getElementById('active-layer-color-badge');
    const layer = this.state.layers.find(l => l.name === this.state.activeLayerName);
    if (badge && layer) {
      badge.style.backgroundColor = layer.color;
    }
  }

  private renderLayersTable() {
    const tbody = document.getElementById('layers-table-body');
    if (!tbody) return;
    tbody.innerHTML = this.state.layers.map(l => `
      <tr class="${l.name === this.state.activeLayerName ? 'current-layer-row' : ''}">
        <td>${l.name === this.state.activeLayerName ? '✔' : ''}</td>
        <td><strong>${l.name}</strong></td>
        <td><button class="layer-toggle-btn">${l.visible ? '💡' : '🌑'}</button></td>
        <td><button class="layer-toggle-btn">${l.locked ? '🔒' : '🔓'}</button></td>
        <td><span class="color-dot" style="background:${l.color};"></span> ${l.color}</td>
        <td>${l.lineWeight} mm</td>
        <td>${l.lineType}</td>
      </tr>
    `).join('');
  }

  private triggerZoomExtents() {
    const bounds = this.state.getBounds();
    if (bounds) {
      this.viewport.zoomExtents(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY);
    } else {
      this.viewport.transform.zoom = 1.0;
      this.viewport.transform.panX = this.viewport.width / 2;
      this.viewport.transform.panY = this.viewport.height / 2;
    }
    this.onRedraw();
  }

  private exportDXFFile() {
    const dxfString = DXFEngine.exportDXF(this.state.entities, this.state.layers);
    const blob = new Blob([dxfString], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Drawing_${Date.now()}.dxf`;
    a.click();
    URL.revokeObjectURL(url);
    this.logCommand('DXF file generated and downloaded successfully.');
  }

  private saveProjectFile() {
    const data = {
      version: '1.0',
      entities: this.state.entities,
      layers: this.state.layers
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Drawing_${Date.now()}.dwg.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.logCommand('Project saved as DWG JSON.');
  }

  setActiveToolButton(toolId: string) {
    document.querySelectorAll('.tool-large, .tool-small').forEach(btn => btn.classList.remove('active'));
    document.getElementById(toolId)?.classList.add('active');
  }
}
