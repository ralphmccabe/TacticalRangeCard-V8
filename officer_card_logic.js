// =========================================================================
// FIRST RESPONDER / OFFICER SITREP CARD LOGIC (v1.2)
// Tactical Range Card Application
// =========================================================================

let officerRosterParties = [];
let officerFirstAidList = [];
window.officerScenePhotos = window.officerScenePhotos || [];
let officerScenePhotos = window.officerScenePhotos;
let officerHazmatList = [];
let officerCanvas = null;
let officerCtx = null;
let isDrawingOfficerCanvas = false;
let currentOfficerDrawTool = 'draw';

window.clearOfficerForm = function() {
    officerRosterParties = [];
    officerFirstAidList = [];
    officerScenePhotos = [];
    window.officerScenePhotos = [];
    officerHazmatList = [];
    window.lastSceneGpsData = null;
    
    // Clear sketch canvas if open
    if (typeof window.clearOfficerCanvas === 'function') {
        window.clearOfficerCanvas();
    }
    
    // Re-render the form completely clean with a fresh ID
    try { localStorage.removeItem('trc_officer_draft'); } catch(e) {}
    if (typeof window.renderOfficerForm === 'function') {
        window.renderOfficerForm({ data: {} });
    }
    
    // Reset field inputs
    const idsToReset = [
        'officer-unit-callsign', 'officer-cad-number', 'officer-incident-notes',
        'officer-tac-comms', 'officer-backup-units', 'officer-ems-hospital',
        'field-trans-src-text'
    ];
    idsToReset.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const counter = document.getElementById('officer-incident-notes-counter');
    if (counter) counter.textContent = '0 / 1000';
    const tgt = document.getElementById('field-trans-tgt-text');
    if (tgt) tgt.textContent = 'Translation will spell out here and pronounce out loud...';

    // Clear GPS banner slot
    const gpsBanner = document.getElementById('officer-scene-gps-banner-slot');
    if (gpsBanner) gpsBanner.innerHTML = '';
    const manualCoords = document.getElementById('officer-manual-coords-input');
    if (manualCoords) manualCoords.value = '';

    if (window.pushTacLog) window.pushTacLog("OFFICER FORM CLEARED TO FRESH STATE", "SYS");
    if (window.showToast) window.showToast("Officer form reset to clean state.");
};

// Render Officer Form in Operators Workstation
window.renderOfficerForm = function(cardData = null) {
    const container = document.getElementById('ws-top-action-area');
    if (!container) return;

    if (!cardData) {
        try {
            const draft = JSON.parse(localStorage.getItem('trc_officer_draft'));
            if (draft) cardData = { data: draft };
        } catch(e) {}
    }

    officerRosterParties = (cardData && cardData.data && cardData.data.parties) ? cardData.data.parties : [];
    officerFirstAidList = (cardData && cardData.data && cardData.data.firstAid) ? cardData.data.firstAid : [];
    officerScenePhotos = (cardData && cardData.data && cardData.data.scenePhotos) ? cardData.data.scenePhotos : [];
    window.officerScenePhotos = officerScenePhotos;
    officerHazmatList = (cardData && cardData.data && cardData.data.hazmat) ? cardData.data.hazmat : [];
    window.lastSceneGpsData = (cardData && cardData.data && cardData.data.sceneGps) ? cardData.data.sceneGps : null;
    
    const id = cardData ? cardData.id : Date.now();
    const unitCallsign = (cardData && cardData.data) ? cardData.data.unitCallsign || '' : '';
    const cadNumber = (cardData && cardData.data) ? cardData.data.cadNumber || '' : '';
    const sceneStatus = (cardData && cardData.data) ? cardData.data.sceneStatus || 'ACTIVE' : 'ACTIVE';
    const incidentType = (cardData && cardData.data) ? cardData.data.incidentType || 'TRAFFIC ACCIDENT' : 'TRAFFIC ACCIDENT';
    const incidentNotes = (cardData && cardData.data) ? cardData.data.incidentNotes || '' : '';
    const tacComms = (cardData && cardData.data) ? cardData.data.tacComms || '' : '';
    const backupUnits = (cardData && cardData.data) ? cardData.data.backupUnits || '' : '';
    const emsHospital = (cardData && cardData.data) ? cardData.data.emsHospital || '' : '';
    const existingSketch = (cardData && cardData.data) ? cardData.data.sketchImage || null : null;

    const sketchTools = [
        { label: 'Suspect', color: '#ef4444' }, { label: 'Victim', color: '#fb7185' },
        { label: 'Officer', color: '#3b82f6' }, { label: 'Car', color: '#38bdf8' },
        { label: 'Truck', color: '#818cf8' }, { label: 'Evidence', color: '#f59e0b' },
        { label: 'Accident', color: '#f97316' }, { label: 'Pen', color: '#ffffff' },
        { label: 'Witness', color: '#84cc16' }, { label: 'ByStand', color: '#2dd4bf' },
        { label: 'Shooter', color: '#dc2626' }, { label: 'House', color: '#facc15' },
        { label: 'Building', color: '#94a3b8' }, { label: 'Plane', color: '#22d3ee' },
        { label: 'Helo', color: '#c084fc' }, { label: 'Water', color: '#7dd3fc' },
        { label: 'Road', color: '#d6d3d1' }, { label: 'RR', color: '#a16207' },
        { label: 'Camera', color: '#e879f9' }, { label: 'Cones', color: '#fb923c' },
        { label: 'Rescue', color: '#22c55e' }, { label: 'Teams', color: '#10b981' },
        { label: 'Dog', color: '#d97706' }, { label: 'Drone', color: '#60a5fa' },
        { label: 'TacVeh', color: '#16a34a' }, { label: 'Equip', color: '#a3e635' }
    ];
    
    let customTools = [];
    try {
        customTools = JSON.parse(localStorage.getItem('trc_custom_sketch_tools')) || [];
    } catch(e) {}
    
    const allTools = sketchTools.map(t => ({ ...t, isCustom: false })).concat(
        customTools.map(t => ({ ...t, isCustom: true }))
    );
    
    const toolsHtml = allTools.map(t => `
        <div class="relative inline-block group" style="margin-right: 4px;" id="sketch-tool-wrapper-${t.label.replace(/\s+/g, '-')}">
            <button type="button" onclick="window.setOfficerSketchTool('${t.color}', '${t.label}')" id="sketch-tool-${t.label.replace(/\s+/g, '-')}" data-color="${t.color}" class="sketch-tool-btn text-[9px] font-bold px-2 py-0.5 rounded border transition-colors uppercase shrink-0" style="color: ${t.color}; border-color: ${t.color}; background: rgba(0,0,0,0.4);" title="${t.label}">
                ${t.label}
            </button>
            ${t.isCustom ? `<button type="button" onclick="event.stopPropagation(); window.deleteCustomSketchTool('${t.label}')" class="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-600 hover:bg-red-500 text-white border border-slate-900 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 z-10 shadow" title="Delete ${t.label}">
                <svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>` : ''}
        </div>
    `).join('') + `
        <button type="button" onclick="window.addCustomSketchTool()" id="add-custom-sketch-tool-btn" class="text-[9px] font-black px-2 py-0.5 rounded border border-slate-500 text-slate-300 bg-slate-800 hover:bg-slate-700 uppercase shrink-0 flex items-center gap-1 shadow ml-1">
            <i data-lucide="plus" class="w-3 h-3"></i> CUSTOM
        </button>
    `;

    container.innerHTML = `
        <div id="officer-form-wrapper" class="w-full bg-slate-950 border-2 border-cyan-400 rounded-xl p-3 sm:p-4 shadow-[0_0_30px_rgba(56,189,248,0.3)] relative font-sans text-slate-100  custom-scrollbar">
            
            <!-- Header Bar -->
            <div class="flex items-center justify-between border-b border-cyan-500/40 pb-2 mb-3">
                <div class="flex items-center gap-2">
                    <span class="p-1.5 bg-blue-950 border border-cyan-400 rounded-lg text-cyan-400 shadow">
                        <i data-lucide="shield-alert" class="w-5 h-5 text-cyan-400 animate-pulse"></i>
                    </span>
                    <div>
                        <h2 class="text-xs sm:text-sm font-black text-cyan-300 uppercase tracking-widest flex items-center gap-2">
                            OFFICER SITREP <span class="text-[8px] bg-red-950 text-red-400 border border-red-500/60 px-1.5 py-0.5 rounded font-mono">FIRST RESPONDER</span>
                        </h2>
                        <div class="text-[9px] text-slate-400 font-mono uppercase">Tactical Scene Command & Party Tracker</div>
                    </div>
                </div>
                
                <button type="button" onclick="window.renderWorkstationMenu(true)" class="text-slate-400 hover:text-white bg-slate-900 p-1 px-2 rounded border border-slate-700 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer">
                    <i data-lucide="x" class="w-3.5 h-3.5"></i> Close Form
                </button>
            </div>

            <!-- SECTION 1: INCIDENT COMMAND HEADER -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">Unit / Callsign</label>
                    <input type="text" id="officer-unit-callsign" maxlength="20" value="${unitCallsign}" placeholder="OFFICER-104" class="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs text-white uppercase font-bold focus:border-cyan-400 focus:outline-none">
                </div>
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">CAD / Incident #</label>
                    <input type="text" id="officer-cad-number" maxlength="20" value="${cadNumber}" placeholder="e.g. CAD-2026-8912" class="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs text-white uppercase font-mono focus:border-cyan-400 focus:outline-none">
                </div>
                <div>
                    <label class="block text-[9px] font-black uppercase text-amber-400 tracking-wider mb-1">Scene Threat Status</label>
                    <select id="officer-scene-status" class="w-full bg-slate-950 border border-amber-500/60 rounded p-1.5 text-xs text-amber-300 font-bold uppercase focus:outline-none">
                        <option value="ACTIVE" ${sceneStatus === 'ACTIVE' ? 'selected' : ''}>🔴 ACTIVE SCENE (HIGH THREAT)</option>
                        <option value="CONTAINED" ${sceneStatus === 'CONTAINED' ? 'selected' : ''}>🟡 CONTAINED / MONITORING</option>
                        <option value="SECURED" ${sceneStatus === 'SECURED' ? 'selected' : ''}>🟢 SECURED / CLEAR</option>
                        <option value="ENROUTE" ${sceneStatus === 'ENROUTE' ? 'selected' : ''}>🚙 ENROUTE / RESPONDING</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">Incident Type</label>
                    <select id="officer-incident-type" class="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs text-white uppercase font-bold focus:border-cyan-400 focus:outline-none">
                        <option value="TRAFFIC ACCIDENT" ${incidentType === 'TRAFFIC ACCIDENT' ? 'selected' : ''}>🚗 TRAFFIC ACCIDENT</option>
                        <option value="CRIME SCENE" ${incidentType === 'CRIME SCENE' ? 'selected' : ''}>🔍 CRIME SCENE</option>
                        <option value="ACTIVE THREAT" ${incidentType === 'ACTIVE THREAT' ? 'selected' : ''}>🚨 ACTIVE THREAT</option>
                        <option value="SEARCH & RESCUE" ${incidentType === 'SEARCH & RESCUE' ? 'selected' : ''}>🌲 SEARCH & RESCUE</option>
                        <option value="HIGH-RISK WARRANT" ${incidentType === 'HIGH-RISK WARRANT' ? 'selected' : ''}>🛡️ HIGH-RISK WARRANT</option>
                        <option value="HAZMAT / FIRE" ${incidentType === 'HAZMAT / FIRE' ? 'selected' : ''}>🔥 HAZMAT / FIRE</option>
                        <option value="QUESTIONS" ${incidentType === 'QUESTIONS' ? 'selected' : ''}>🗺️ QUESTIONS</option>
                    </select>
                </div>
                <div class="col-span-1 sm:col-span-4 pt-2 border-t border-slate-800/80 space-y-2">
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="window.pinSceneGpsAndFindHospital()" class="bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-300 font-black text-[9.5px] px-3 py-1.5 rounded-lg uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow">
                                <i data-lucide="map-pin" class="w-3.5 h-3.5 text-emerald-400"></i> PIN SCENE GPS & FIND ER/LZ
                            </button>
                            <button type="button" onclick="window.testSceneGpsSimulation()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-2 py-1.5 rounded border border-slate-700 cursor-pointer" title="Test GPS Simulation (Austin, TX)">🧪 TEST GPS</button>
                        </div>
                        
                        <!-- Civilian GPS & Google Maps Coordinate Input Field -->
                        <div class="flex items-center gap-1.5 flex-1 max-w-sm sm:justify-end">
                            <span class="text-[9px] font-mono text-cyan-400 font-bold uppercase shrink-0">CIVILIAN GPS / MAPS:</span>
                            <input type="text" id="officer-manual-coords-input" placeholder="e.g. 30.267200, -97.743100" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none" title="Enter or paste decimal coordinates or Google Maps link">
                            <button type="button" onclick="window.applyManualCivilianCoords()" class="bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/60 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider shrink-0 cursor-pointer shadow" title="Resolve and Set Location from Coordinates">
                                📍 SET
                            </button>
                        </div>
                    </div>
                    <div class="flex items-center justify-between text-[8.5px] font-mono text-slate-400 flex-wrap gap-1">
                        <span>AUTO-RESOLVES STREET ADDRESS • DECIMAL GPS FOR GOOGLE MAPS • MGRS MILITARY LZ GRID • NEAREST ER</span>
                        <span class="text-cyan-400 font-bold">100% COPY-PASTE READY FOR CIVILIANS & FIRST RESPONDERS</span>
                    </div>
                </div>
                <!-- DEDICATED REAL-TIME SCENE GPS & HOSPITAL BANNER SLOT -->
                <div id="officer-scene-gps-banner-slot" class="col-span-1 sm:col-span-4 empty:hidden"></div>
            </div>

            <!-- SECTION 2: MULTI-PARTY REGISTRY (PARTIES INVOLVED) -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
                    <span class="text-[10px] font-black text-purple-300 uppercase tracking-widest flex items-center gap-1.5">
                        <i data-lucide="users" class="w-4 h-4 text-purple-400"></i> PARTIES & VEHICLES INVOLVED REGISTRY
                    </span>
                    <button type="button" onclick="window.addOfficerPartyRow()" class="bg-purple-950 text-purple-300 hover:bg-purple-900 border border-purple-500/50 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Person / Vehicle
                    </button>
                </div>

                <div id="officer-parties-container" class="space-y-2.5 max-h-60 overflow-y-auto custom-scrollbar p-0.5">
                    <!-- Party Rows rendered dynamically -->
                </div>
            </div>

            <!-- SECTION 2.5: FIRST AID & VET CARE -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
                    <span class="text-[10px] font-black text-pink-400 uppercase tracking-widest flex items-center gap-1.5">
                        <i data-lucide="heart-pulse" class="w-4 h-4 text-pink-500"></i> FIRST AID & VET CARE
                    </span>
                    <button type="button" onclick="window.addOfficerFirstAidRow()" class="bg-pink-950 text-pink-300 hover:bg-pink-900 border border-pink-500/50 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Patient
                    </button>
                </div>
                <div id="officer-firstaid-container" class="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar p-0.5">
                    <!-- First Aid Rows rendered dynamically -->
                </div>
            </div>

            <!-- SECTION 2.7: HAZMAT & CARGO PLACARD REGISTRY -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2 flex-wrap gap-2">
                    <span class="text-[10px] font-black text-red-400 uppercase tracking-widest flex items-center gap-1.5">
                        <i data-lucide="alert-triangle" class="w-4 h-4 text-red-500"></i> HAZMAT & CARGO PLACARDS (ERG 2024)
                    </span>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <input type="text" id="officer-hazmat-un-input" placeholder="4-DIGIT UN #" maxlength="4" class="w-24 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-white uppercase font-mono font-bold focus:border-red-500 focus:outline-none">
                        <button type="button" onclick="window.addOfficerHazmatFromInput()" class="bg-red-950 text-red-300 hover:bg-red-900 border border-red-500/50 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Placard
                        </button>
                        <div class="flex items-center gap-1 ml-1">
                            <button type="button" onclick="window.addOfficerHazmatPlacard('1203')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-0.5 rounded border border-slate-700" title="Add UN 1203 Gasoline">🧪 1203 GAS</button>
                            <button type="button" onclick="window.addOfficerHazmatPlacard('1075')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-0.5 rounded border border-slate-700" title="Add UN 1075 Propane">🧪 1075 PROP</button>
                            <button type="button" onclick="window.addOfficerHazmatPlacard('1005')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-0.5 rounded border border-slate-700" title="Add UN 1005 Ammonia">🧪 1005 AMM</button>
                        </div>
                    </div>
                </div>
                <div id="officer-hazmat-container" class="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar p-0.5">
                    <!-- HazMat Placard Rows rendered dynamically -->
                </div>
            </div>

            <!-- SECTION 3A: SCENE DIAGRAM / CRIME SCENE SKETCHPAD -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2 flex-wrap gap-2">
                    <span class="text-[10px] font-black text-cyan-300 uppercase tracking-widest flex items-center gap-1.5">
                        <i data-lucide="pen-tool" class="w-4 h-4 text-cyan-400"></i> CRIME SCENE SKETCHPAD: <span id="active-sketch-tool-status" class="ml-1 font-mono tracking-widest text-slate-400">NONE</span>
                    </span>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <button type="button" onclick="window.setOfficerSketchTool('#0a0f1a', 'ERASER')" id="sketch-tool-ERASER" data-color="#0a0f1a" class="sketch-tool-btn text-[9px] font-bold px-2 py-1 rounded border border-slate-500 text-slate-300 bg-slate-800 hover:bg-slate-700 uppercase flex items-center gap-1 shrink-0"><i data-lucide="eraser" class="w-3 h-3"></i> ERASER</button>
                        <button type="button" onclick="window.undoOfficerCanvas()" class="bg-slate-800 text-slate-300 text-[9px] font-bold px-2 py-1 rounded border border-slate-600 hover:bg-slate-700 uppercase flex items-center gap-1 shrink-0"><i data-lucide="undo" class="w-3 h-3"></i> UNDO</button>
                        <button type="button" onclick="window.clearOfficerCanvas()" class="bg-red-950/80 text-red-400 text-[9px] font-bold px-2 py-1 rounded border border-red-900 hover:bg-red-900 hover:text-white transition-colors uppercase flex items-center gap-1 shrink-0"><i data-lucide="trash-2" class="w-3 h-3"></i> CLEAR MAP</button>
                    </div>
                </div>

                <!-- Tool Palette -->
                <div id="officer-sketch-tools-palette" class="flex flex-wrap gap-1 mb-2 bg-slate-950 p-1.5 rounded border border-slate-800 shadow-inner">
                    ${toolsHtml}
                </div>

                <div class="relative w-full bg-[#0a0f1a] rounded border-2 border-slate-700 overflow-hidden flex justify-center items-center shadow-inner" style="height: 400px; touch-action: pinch-zoom;">
                    <canvas id="officer-scene-canvas" width="900" height="600" class="w-full h-full cursor-crosshair"></canvas>
                </div>
            </div>

            <!-- SECTION 3B: REAL CRIME / ACCIDENT SCENE EVIDENCE PHOTOS GALLERY (MAX 5) -->
            <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2 flex-wrap gap-2">
                    <span class="text-[10px] font-black text-cyan-300 uppercase tracking-widest flex items-center gap-1.5">
                        <i data-lucide="camera" class="w-4 h-4 text-cyan-400"></i> REAL SCENE EVIDENCE PHOTOS (<span id="officer-photo-count">0/5</span>)
                    </span>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <button type="button" onclick="window.runVisualReconFromEvidence(0)" class="bg-cyan-950 text-cyan-300 hover:bg-cyan-900 border border-cyan-500/50 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow" title="Open AI Visual Explainer: Describe & Explain Whatever is Asked">
                            <i data-lucide="sparkles" class="w-3.5 h-3.5 text-cyan-400"></i> OPEN AI RECON
                        </button>
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="window.addTestEvidencePhoto('chemical')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-1 rounded border border-slate-700 cursor-pointer" title="Attach Chem Drum Photo & Analyze with AI">🧪 CHEM</button>
                            <button type="button" onclick="window.addTestEvidencePhoto('firearm')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-1 rounded border border-slate-700 cursor-pointer" title="Attach Firearm Photo & Analyze with AI">🧪 GUN</button>
                            <button type="button" onclick="window.addTestEvidencePhoto('rollover')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[8px] font-mono px-1.5 py-1 rounded border border-slate-700 cursor-pointer" title="Attach Crash Photo & Analyze with AI">🧪 CRASH</button>
                        </div>
                        <button type="button" onclick="document.getElementById('officer-camera-input').click()" class="bg-red-950 text-red-300 hover:bg-red-900 border border-red-500/60 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shadow">
                            <i data-lucide="camera" class="w-3.5 h-3.5 text-red-400 animate-pulse"></i> Take Live Photo
                        </button>
                        <input type="file" accept="image/*" capture="environment" id="officer-camera-input" class="hidden" onchange="window.handleOfficerPhotoUpload(event)">
                        
                        <button type="button" onclick="document.getElementById('officer-photo-input').click()" class="bg-cyan-950 text-cyan-300 hover:bg-cyan-900 border border-cyan-500/50 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shadow">
                            <i data-lucide="image" class="w-3.5 h-3.5 text-cyan-400"></i> Gallery / Files
                        </button>
                        <input type="file" accept="image/*" multiple id="officer-photo-input" class="hidden" onchange="window.handleOfficerPhotoUpload(event)">
                    </div>
                </div>
                <div id="officer-photos-container" class="flex items-center justify-start gap-2 overflow-x-auto p-1 custom-scrollbar min-h-[70px] flex-wrap sm:flex-nowrap">
                    <!-- Rendered photo thumbnails -->
                </div>
            </div>

            <!-- SECTION 3C: TACTICAL TWO-WAY FIELD VOICE & SPEECH TRANSLATOR -->
            <div id="field-translator-section" class="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 sm:p-3 mb-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2.5 flex-wrap gap-2">
                    <div class="flex items-center gap-1.5">
                        <span class="p-1 bg-emerald-950/80 border border-emerald-500/50 rounded text-emerald-400">
                            <i data-lucide="languages" class="w-3.5 h-3.5"></i>
                        </span>
                        <span class="text-[10px] font-black text-emerald-400 uppercase tracking-widest">
                            TWO-WAY FIELD VOICE & SPEECH TRANSLATOR
                        </span>
                        <span id="field-trans-engine-badge" class="text-[8px] font-mono bg-slate-950 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded font-bold">
                            AI SPEECH SYNTH
                        </span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <button type="button" onclick="window.swapFieldTranslatorLanguages()" class="bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/50 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow transition-colors" title="Swap Speaker 1 and Speaker 2 Languages">
                            <i data-lucide="arrow-left-right" class="w-3 h-3 text-cyan-400"></i> SWAP ⇄
                        </button>
                        <button type="button" id="field-trans-auto-speak-btn" onclick="window.toggleFieldTranslatorAutoSpeak()" class="bg-emerald-950 text-emerald-300 border border-emerald-500/50 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow" title="Toggle Auto-Pronounce Translation">
                            <i data-lucide="volume-2" class="w-3 h-3 text-emerald-400"></i> AUTO-VOICE: ON
                        </button>
                        <button type="button" id="field-trans-voice-mode-btn" onclick="window.toggleFieldTranslatorVoiceMode()" class="bg-slate-950 text-cyan-300 border border-slate-700 hover:border-cyan-400 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow transition-colors" title="Toggle Voice Engine (Auto / Browser Web Speech / Gemini AI Audio)">
                            <i data-lucide="mic" class="w-3 h-3 text-amber-400"></i> <span id="field-trans-voice-mode-label">MIC: AUTO</span>
                        </button>
                        <button type="button" onclick="window.insertFieldTranslationToSitrep()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 text-[9px] font-black px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow" title="Insert this dialogue exchange into Sitrep Master Notes">
                            <i data-lucide="file-plus" class="w-3 h-3 text-cyan-400"></i> INSERT SITREP
                        </button>
                    </div>
                </div>

                <!-- Dual Speaker Columns (Side by Side on sm+, Stacked on Mobile) -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-2.5">
                    <!-- Left: Speaker 1 (You / Officer / Hunter) -->
                    <div class="bg-slate-950/80 border border-cyan-500/30 rounded-lg p-2.5 flex flex-col justify-between shadow-inner">
                        <div class="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                            <div class="flex items-center gap-1">
                                <span class="w-2 h-2 rounded-full bg-cyan-400"></span>
                                <span class="text-[9px] font-black text-cyan-300 uppercase tracking-wider">YOU (SPEAKER 1)</span>
                            </div>
                            <select id="field-trans-lang1" onchange="window.handleFieldTranslatorLangChange()" class="bg-slate-900 border border-cyan-500/40 text-cyan-300 text-[9px] font-bold rounded px-1.5 py-0.5 focus:outline-none cursor-pointer font-mono">
                                <option value="en-US" selected>English (US)</option>
                                <option value="es-ES">Spanish (Español)</option>
                                <option value="zh-CN">Chinese Mandarin (中文)</option>
                                <option value="hi-IN">Hindi (हिन्दी)</option>
                                <option value="ar-SA">Arabic (العربية)</option>
                                <option value="fr-FR">French (Français)</option>
                                <option value="pt-BR">Portuguese (Português)</option>
                                <option value="ru-RU">Russian (Русский)</option>
                                <option value="de-DE">German (Deutsch)</option>
                                <option value="ja-JP">Japanese (日本語)</option>
                                <option value="vi-VN">Vietnamese (Tiếng Việt)</option>
                                <option value="ko-KR">Korean (한국어)</option>
                                <option value="it-IT">Italian (Italiano)</option>
                                <option value="tl-PH">Tagalog (Filipino)</option>
                                <option value="uk-UA">Ukrainian (Українська)</option>
                                <option value="pl-PL">Polish (Polski)</option>
                                <option value="nl-NL">Dutch (Nederlands)</option>
                                <option value="tr-TR">Turkish (Türkçe)</option>
                                <option value="fa-IR">Persian (فارسی)</option>
                                <option value="th-TH">Thai (ไทย)</option>
                                <option value="he-IL">Hebrew (עברית)</option>
                                <option value="el-GR">Greek (Ελληνικά)</option>
                                <option value="id-ID">Indonesian (Bahasa Indonesia)</option>
                                <option value="ro-RO">Romanian (Română)</option>
                                <option value="ur-PK">Urdu (اردو)</option>
                            </select>
                        </div>
                        <div class="mb-2">
                            <button type="button" id="field-trans-mic1" onclick="window.startFieldVoiceInput(1)" class="w-full bg-cyan-950/90 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/60 font-black text-xs py-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow transition-all active:scale-[0.98]" style="touch-action: manipulation;">
                                <i data-lucide="mic" class="w-4 h-4 text-cyan-400"></i>
                                <span>TAP TO TALK (ENGLISH)</span>
                            </button>
                        </div>
                        <textarea id="field-trans-src-text" rows="3" placeholder="Speak with the mic or type here in English..." class="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-white font-sans focus:border-cyan-400 focus:outline-none resize-none custom-scrollbar mb-2"></textarea>
                        <div class="flex items-center justify-between text-[8px] font-mono text-slate-400">
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="window.speakFieldText(document.getElementById('field-trans-src-text').value, document.getElementById('field-trans-lang1').value)" class="bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="volume-2" class="w-2.5 h-2.5"></i> Play
                                </button>
                                <button type="button" onclick="window.copyFieldTranslatorText('field-trans-src-text')" class="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="copy" class="w-2.5 h-2.5"></i> Copy
                                </button>
                                <button type="button" onclick="document.getElementById('field-trans-src-text').value=''" class="text-slate-500 hover:text-slate-300 px-1 cursor-pointer">Clear</button>
                            </div>
                            <button type="button" onclick="window.executeFieldTranslation()" class="bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black text-[9px] px-2.5 py-0.5 rounded uppercase tracking-wider cursor-pointer shadow">
                                Translate ➔
                            </button>
                        </div>
                    </div>

                    <!-- Right: Speaker 2 (Customer / Citizen / Witness) -->
                    <div class="bg-slate-950/80 border border-emerald-500/30 rounded-lg p-2.5 flex flex-col justify-between shadow-inner">
                        <div class="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                            <div class="flex items-center gap-1">
                                <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
                                <span class="text-[9px] font-black text-emerald-300 uppercase tracking-wider">CUSTOMER / CITIZEN (SPEAKER 2)</span>
                            </div>
                            <div class="flex items-center gap-1">
                                <span class="text-[8px] font-mono text-slate-400">Translate to:</span>
                                <select id="field-trans-lang2" onchange="window.handleFieldTranslatorLangChange()" class="bg-slate-900 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold rounded px-1.5 py-0.5 focus:outline-none cursor-pointer font-mono">
                                    <option value="en-US">English (US)</option>
                                    <option value="es-ES" selected>Spanish (Español)</option>
                                    <option value="zh-CN">Chinese Mandarin (中文)</option>
                                    <option value="hi-IN">Hindi (हिन्दी)</option>
                                    <option value="ar-SA">Arabic (العربية)</option>
                                    <option value="fr-FR">French (Français)</option>
                                    <option value="pt-BR">Portuguese (Português)</option>
                                    <option value="ru-RU">Russian (Русский)</option>
                                    <option value="de-DE">German (Deutsch)</option>
                                    <option value="ja-JP">Japanese (日本語)</option>
                                    <option value="vi-VN">Vietnamese (Tiếng Việt)</option>
                                    <option value="ko-KR">Korean (한국어)</option>
                                    <option value="it-IT">Italian (Italiano)</option>
                                    <option value="tl-PH">Tagalog (Filipino)</option>
                                    <option value="uk-UA">Ukrainian (Українська)</option>
                                    <option value="pl-PL">Polish (Polski)</option>
                                    <option value="nl-NL">Dutch (Nederlands)</option>
                                    <option value="tr-TR">Turkish (Türkçe)</option>
                                    <option value="fa-IR">Persian (فارسی)</option>
                                    <option value="th-TH">Thai (ไทย)</option>
                                    <option value="he-IL">Hebrew (עברית)</option>
                                    <option value="el-GR">Greek (Ελληνικά)</option>
                                    <option value="id-ID">Indonesian (Bahasa Indonesia)</option>
                                    <option value="ro-RO">Romanian (Română)</option>
                                    <option value="ur-PK">Urdu (اردو)</option>
                                </select>
                            </div>
                        </div>
                        <div class="mb-2">
                            <button type="button" id="field-trans-mic2" onclick="window.startFieldVoiceInput(2)" class="w-full bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/60 font-black text-xs py-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow transition-all active:scale-[0.98]" style="touch-action: manipulation;">
                                <i data-lucide="mic" class="w-4 h-4 text-emerald-400"></i>
                                <span>TAP FOR CUSTOMER TO TALK (SPANISH)</span>
                            </button>
                        </div>
                        <div id="field-trans-tgt-text" class="w-full bg-slate-900 border border-emerald-500/40 rounded p-2 text-xs text-emerald-300 font-sans min-h-[70px] max-h-[120px] overflow-y-auto custom-scrollbar whitespace-pre-line mb-2 select-text shadow-inner">
                            Translation will spell out here and pronounce out loud...
                        </div>
                        <div class="flex items-center justify-between text-[8px] font-mono text-slate-400">
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="window.speakFieldText(document.getElementById('field-trans-tgt-text').innerText, document.getElementById('field-trans-lang2').value)" class="bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/50 px-2 py-0.5 rounded font-black flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="volume-2" class="w-2.5 h-2.5 text-emerald-400"></i> PRONOUNCE OUT LOUD
                                </button>
                                <button type="button" onclick="window.copyFieldTranslatorText('field-trans-tgt-text')" class="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="copy" class="w-2.5 h-2.5"></i> Copy
                                </button>
                            </div>
                            <span id="field-trans-status-msg" class="text-[7.5px] text-slate-400 font-mono select-none">Ready for speech</span>
                        </div>
                    </div>
                </div>

                <!-- 1-Tap Quick Emergency & Job Field Phrases -->
                <div class="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
                    <div class="text-[8.5px] font-black text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <i data-lucide="zap" class="w-3 h-3 text-amber-400"></i> QUICK FIELD & EMERGENCY PHRASES (TAP TO TRANSLATE & SPEAK):
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" onclick="window.handleQuickFieldPhrase(0)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">🚑 Need Medical / Ambulance?</button>
                        <button type="button" onclick="window.handleQuickFieldPhrase(1)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">🪪 ID / Driver's License?</button>
                        <button type="button" onclick="window.handleQuickFieldPhrase(2)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">🛑 Calm Down / Help On The Way</button>
                        <button type="button" onclick="window.handleQuickFieldPhrase(3)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">🚗 Vehicle Owner?</button>
                        <button type="button" onclick="window.handleQuickFieldPhrase(4)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">📄 Registration & Insurance?</button>
                        <button type="button" onclick="window.handleQuickFieldPhrase(5)" class="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 text-[8.5px] font-mono px-2 py-1 rounded cursor-pointer transition-colors shadow">❓ What Happened Here?</button>
                    </div>
                </div>
            </div>

            <!-- FIELD CURRENCY CONVERTER -->
            <div class="bg-slate-900/70 border border-emerald-500/30 rounded-lg p-2.5 mb-3">
                <div class="flex items-center justify-between mb-2 flex-wrap gap-1">
                    <span class="text-[9.5px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                        <i data-lucide="banknote" class="w-3.5 h-3.5"></i> Field Currency Converter
                    </span>
                    <span id="officer-fx-rate-badge" class="text-[8.5px] font-mono text-slate-400">LIVE / OFFLINE RATES</span>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                    <input type="number" id="officer-fx-amount" value="100" step="any" oninput="window.convertOfficerCurrency()" placeholder="Amount" class="w-full bg-black border border-slate-700 rounded p-1.5 text-xs text-white font-mono focus:border-emerald-400 focus:outline-none">
                    <select id="officer-fx-from" onchange="window.convertOfficerCurrency()" class="w-full bg-black border border-slate-700 rounded p-1.5 text-xs text-white font-bold focus:border-emerald-400 focus:outline-none">
                        <option value="USD" selected>USD ($)</option>
                        <option value="MXN">MXN ($)</option>
                        <option value="CAD">CAD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="GBP">GBP (£)</option>
                        <option value="JPY">JPY (¥)</option>
                        <option value="AUD">AUD ($)</option>
                        <option value="CHF">CHF (Fr)</option>
                        <option value="CNY">CNY (¥)</option>
                        <option value="INR">INR (₹)</option>
                        <option value="BRL">BRL (R$)</option>
                        <option value="KRW">KRW (₩)</option>
                        <option value="SGD">SGD ($)</option>
                        <option value="HKD">HKD ($)</option>
                        <option value="NZD">NZD ($)</option>
                        <option value="ZAR">ZAR (R)</option>
                        <option value="PHP">PHP (₱)</option>
                        <option value="RUB">RUB (₽)</option>
                    </select>
                    <div class="flex items-center justify-center gap-1">
                        <button type="button" onclick="window.swapOfficerCurrency()" class="bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-600 rounded px-2.5 py-1.5 text-xs font-black cursor-pointer" title="Swap Currencies">⇄</button>
                    </div>
                    <select id="officer-fx-to" onchange="window.convertOfficerCurrency()" class="w-full bg-black border border-slate-700 rounded p-1.5 text-xs text-white font-bold focus:border-emerald-400 focus:outline-none">
                        <option value="USD">USD ($)</option>
                        <option value="MXN" selected>MXN ($)</option>
                        <option value="CAD">CAD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="GBP">GBP (£)</option>
                        <option value="JPY">JPY (¥)</option>
                        <option value="AUD">AUD ($)</option>
                        <option value="CHF">CHF (Fr)</option>
                        <option value="CNY">CNY (¥)</option>
                        <option value="INR">INR (₹)</option>
                        <option value="BRL">BRL (R$)</option>
                        <option value="KRW">KRW (₩)</option>
                        <option value="SGD">SGD ($)</option>
                        <option value="HKD">HKD ($)</option>
                        <option value="NZD">NZD ($)</option>
                        <option value="ZAR">ZAR (R)</option>
                        <option value="PHP">PHP (₱)</option>
                        <option value="RUB">RUB (₽)</option>
                    </select>
                    <div class="col-span-2 sm:col-span-1 bg-black border border-emerald-500/40 rounded p-1.5 text-right font-mono text-xs font-black text-emerald-300" id="officer-fx-result">--</div>
                </div>
            </div>

            <!-- SECTION 4: COMMS & SUMMARY NOTES -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">TAC Comms Radio Channel</label>
                    <input type="text" id="officer-tac-comms" value="${tacComms}" placeholder="LAW TAC 3 / 155.370 MHz" class="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono focus:border-cyan-400 focus:outline-none">
                </div>
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">Backup Units on Scene</label>
                    <input type="text" id="officer-backup-units" value="${backupUnits}" placeholder="e.g. K9-2, ENGINE 14, EMS 03" class="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white uppercase focus:border-cyan-400 focus:outline-none">
                </div>
                <div>
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider mb-1">Hospital / EMS Transport</label>
                    <input type="text" id="officer-ems-hospital" value="${emsHospital}" placeholder="e.g. MEMORIAL ER - UNIT 3" class="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white uppercase focus:border-cyan-400 focus:outline-none">
                </div>
            </div>

            <div class="mb-4">
                <div class="flex justify-between items-end mb-1">
                    <label class="block text-[9px] font-black uppercase text-cyan-400 tracking-wider">Master SITREP Summary & Observations</label>
                    <div class="flex items-center gap-2">
                        <button type="button" id="officer-dictate-btn" onclick="window.toggleVoiceDictation('officer-incident-notes', 'officer-dictate-btn')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors shadow" title="Toggle Hands-Free Voice Dictation">
                            <i data-lucide="mic" class="w-3.5 h-3.5 text-cyan-400"></i> <span class="text-[9px] font-black">DICTATE</span>
                        </button>
                        <span id="officer-incident-notes-counter" class="text-[9px] font-mono text-slate-400">${incidentNotes.length} / 1000</span>
                    </div>
                </div>
                <textarea id="officer-incident-notes" maxlength="1000" oninput="document.getElementById('officer-incident-notes-counter').textContent = this.value.length + ' / 1000'" class="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-100 placeholder:text-slate-400 h-16 focus:border-cyan-400 focus:outline-none custom-scrollbar" placeholder="Enter incident summary, suspect flight path, witness remarks, or initial investigation findings...">${incidentNotes}</textarea>
            </div>

            <!-- ACTION PIPELINE BUTTONS -->
            <div class="flex items-center justify-between border-t border-slate-800 pt-3 flex-wrap gap-2">
                <button type="button" onclick="window.clearOfficerForm()" class="bg-red-950/80 hover:bg-red-900 text-red-400 font-black text-xs px-3.5 py-2 rounded-lg uppercase tracking-wider border border-red-800 flex items-center gap-1.5 cursor-pointer shadow">
                    <i data-lucide="refresh-cw" class="w-4 h-4"></i> CLEAR FORM
                </button>
                <div class="flex items-center gap-2 flex-wrap">
                    <button type="button" onclick="window.saveOfficerCardToWorkstation('${id}')" style="background-color: #06b6d4 !important; color: #000000 !important;" class="hover:brightness-110 font-black text-xs px-3.5 py-2 rounded-lg uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(6,182,212,0.4)] cursor-pointer">
                        <i data-lucide="save" class="w-4 h-4"></i> SAVE WORKSTATION
                    </button>
                    <button type="button" onclick="window.saveOfficerCardToVault('${id}')" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-3.5 py-2 rounded-lg uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(245,158,11,0.4)] cursor-pointer">
                        <i data-lucide="folder-lock" class="w-4 h-4 text-slate-950"></i> INTEL VAULT
                    </button>
                    <button type="button" onclick="window.blogOfficerCardToWire('${id}')" class="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs px-3.5 py-2 rounded-lg uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(168,85,247,0.4)] cursor-pointer">
                        <i data-lucide="radio" class="w-4 h-4 text-white"></i> TRANSMIT COMMS
                    </button>
                </div>
            </div>

        </div>
    `;

    if (window.lucide) window.lucide.createIcons();

    // Populate dynamic lists
    window.renderOfficerPartyRows();
    window.renderOfficerFirstAidRows();
    window.renderOfficerHazmatRows();
    window.renderOfficerPhotoThumbnails();
    if (typeof window.initFieldTranslator === 'function') {
        window.initFieldTranslator();
    }

    // Render existing Scene GPS Banner if available
    if (window.lastSceneGpsData && typeof window.renderSceneGpsBanner === 'function') {
        window.renderSceneGpsBanner(window.lastSceneGpsData);
    }

    // Init sketchpad canvas
    setTimeout(() => {
        window.initOfficerCanvas(existingSketch);
    }, 150);

    // Auto-save Officer draft on input/change
    const formEl = document.getElementById('officer-form-wrapper');
    if (formEl) {
        let draftDebounce = null;
        const triggerOfficerDraftSave = () => {
            if (draftDebounce) clearTimeout(draftDebounce);
            draftDebounce = setTimeout(() => {
                try {
                    const card = window.collectOfficerCardData('DRAFT');
                    if (card && card.data) {
                        localStorage.setItem('trc_officer_draft', JSON.stringify(card.data));
                    }
                } catch(e) {}
            }, 300);
        };
        formEl.addEventListener('input', triggerOfficerDraftSave);
        formEl.addEventListener('change', triggerOfficerDraftSave);
    }
};

// Scene Evidence Photo Handlers (Max 5 photos)
window.handleOfficerPhotoUpload = function(e) {
    const inputEl = e.target;
    const files = Array.from(inputEl.files || []);
    if (files.length === 0) return;

    officerScenePhotos = window.officerScenePhotos || officerScenePhotos || [];
    let remainingSlots = 5 - officerScenePhotos.length;
    if (remainingSlots <= 0) {
        alert("Maximum 5 Scene Evidence Photos allowed per card.");
        inputEl.value = '';
        return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    let loadedCount = 0;

    filesToProcess.forEach(file => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            officerScenePhotos.push(ev.target.result);
            window.officerScenePhotos = officerScenePhotos;
            loadedCount++;
            if (loadedCount === filesToProcess.length) {
                window.renderOfficerPhotoThumbnails();
                inputEl.value = ''; // Reset input value to allow taking subsequent camera photos!
            }
        };
        reader.readAsDataURL(file);
    });
};

window.removeOfficerPhoto = function(idx) {
    officerScenePhotos = window.officerScenePhotos || officerScenePhotos || [];
    officerScenePhotos.splice(idx, 1);
    window.officerScenePhotos = officerScenePhotos;
    window.renderOfficerPhotoThumbnails();
};

window.addTestEvidencePhoto = function(presetType) {
    if (typeof window.testVisualReconPreset === 'function') {
        window.testVisualReconPreset(presetType);
    }
};

window.renderOfficerPhotoThumbnails = function() {
    const container = document.getElementById('officer-photos-container');
    const countSpan = document.getElementById('officer-photo-count');
    if (!container) return;

    officerScenePhotos = window.officerScenePhotos || officerScenePhotos || [];
    window.officerScenePhotos = officerScenePhotos;

    if (countSpan) countSpan.textContent = `${officerScenePhotos.length}/5`;

    if (!officerScenePhotos || officerScenePhotos.length === 0) {
        container.innerHTML = `
            <div class="w-full text-center py-2.5 px-3 border border-dashed border-slate-700 rounded-lg bg-slate-950/60 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-inner">
                <span class="text-[10px] text-slate-400 italic">No real scene photos attached yet. Tap camera, gallery, or attach a test photo:</span>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="window.addTestEvidencePhoto('chemical')" class="bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/40 text-[9px] px-2 py-1 rounded font-mono cursor-pointer shadow">🧪 Chem Drum</button>
                    <button type="button" onclick="window.addTestEvidencePhoto('firearm')" class="bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/40 text-[9px] px-2 py-1 rounded font-mono cursor-pointer shadow">🧪 Firearm</button>
                    <button type="button" onclick="window.addTestEvidencePhoto('rollover')" class="bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/40 text-[9px] px-2 py-1 rounded font-mono cursor-pointer shadow">🧪 Crash</button>
                </div>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = officerScenePhotos.map((img, idx) => `
        <div class="relative w-20 h-20 rounded border-2 border-cyan-500/70 overflow-hidden bg-slate-950 shrink-0 group shadow-md flex items-center justify-center">
            <img src="${img}" class="w-full h-full object-cover rounded cursor-pointer transition-transform hover:scale-105" onclick="window.runVisualReconFromEvidence(${idx})" title="Click to analyze with Open AI">
            <button type="button" onclick="window.removeOfficerPhoto(${idx}); event.stopPropagation();" class="absolute top-0.5 right-0.5 bg-red-600/90 hover:bg-red-500 text-white rounded-full p-0.5 shadow z-20 cursor-pointer" title="Remove Photo">
                <i data-lucide="x" class="w-3 h-3"></i>
            </button>
            <button type="button" onclick="window.runVisualReconFromEvidence(${idx}); event.stopPropagation();" class="absolute bottom-0 inset-x-0 bg-cyan-950/95 hover:bg-cyan-900 text-cyan-300 text-[8px] font-black py-0.5 text-center flex items-center justify-center gap-0.5 z-10 uppercase border-t border-cyan-500/60 cursor-pointer shadow" title="Analyze with Open AI">
                <i data-lucide="sparkles" class="w-2.5 h-2.5 text-cyan-400"></i> AI RECON
            </button>
        </div>
    `).join('');

    if (window.lucide) window.lucide.createIcons();
    if (window.convertOfficerCurrency) window.convertOfficerCurrency();
};

window.trcFxRatesCache = window.trcFxRatesCache || {
    USD: 1, MXN: 20.1, CAD: 1.43, EUR: 0.95, GBP: 0.79, JPY: 156.0, AUD: 1.59,
    CHF: 0.89, CNY: 7.29, INR: 84.9, BRL: 6.08, KRW: 1435.0, SGD: 1.35, HKD: 7.77, NZD: 1.77, ZAR: 18.1, PHP: 58.6, RUB: 102.5
};
window.trcFxFetchStarted = false;

window.convertOfficerCurrency = function() {
    const amtEl = document.getElementById('officer-fx-amount');
    const fromEl = document.getElementById('officer-fx-from');
    const toEl = document.getElementById('officer-fx-to');
    const resEl = document.getElementById('officer-fx-result');
    const badgeEl = document.getElementById('officer-fx-rate-badge');
    if (!amtEl || !fromEl || !toEl || !resEl) return;

    if (!window.trcFxFetchStarted) {
        window.trcFxFetchStarted = true;
        try {
            const cached = localStorage.getItem('trc_fx_rates_v1');
            if (cached) Object.assign(window.trcFxRatesCache, JSON.parse(cached));
        } catch(e) {}
        fetch('https://open.er-api.com/v6/latest/USD')
            .then(r => r.json())
            .then(d => {
                if (d && d.rates) {
                    ['USD','MXN','CAD','EUR','GBP','JPY','AUD','CHF','CNY','INR','BRL','KRW','SGD','HKD','NZD','ZAR','PHP','RUB'].forEach(c => {
                        if (d.rates[c]) window.trcFxRatesCache[c] = d.rates[c];
                    });
                    try { localStorage.setItem('trc_fx_rates_v1', JSON.stringify(window.trcFxRatesCache)); } catch(e) {}
                    if (badgeEl) badgeEl.textContent = 'LIVE RATES SYNCED';
                    window.convertOfficerCurrency();
                }
            })
            .catch(() => {
                if (badgeEl) badgeEl.textContent = 'OFFLINE CACHED RATES';
            });
    }

    const amt = parseFloat(amtEl.value);
    const from = fromEl.value || 'USD';
    const to = toEl.value || 'MXN';
    if (isNaN(amt)) { resEl.textContent = '--'; return; }
    const rates = window.trcFxRatesCache;
    const usdVal = amt / (rates[from] || 1);
    const outVal = usdVal * (rates[to] || 1);
    resEl.textContent = `${outVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${to}`;
};

window.swapOfficerCurrency = function() {
    const fromEl = document.getElementById('officer-fx-from');
    const toEl = document.getElementById('officer-fx-to');
    if (!fromEl || !toEl) return;
    const tmp = fromEl.value;
    fromEl.value = toEl.value;
    toEl.value = tmp;
    window.convertOfficerCurrency();
};

// Render Multi-Party Roster Rows with Field Intel (DL & VIN Decoders)
window.renderOfficerPartyRows = function() {
    const container = document.getElementById('officer-parties-container');
    if (!container) return;

    if (!officerRosterParties || officerRosterParties.length === 0) {
        officerRosterParties = [{
            role: 'SUSPECT',
            name: '',
            dob: '',
            phone: '',
            license: '',
            vehicle: '',
            plate: '',
            status: 'DETAINED',
            dlData: null,
            vehicleData: null
        }];
    }

    container.innerHTML = officerRosterParties.map((p, idx) => {
        const vData = p.vehicleData;
        const dlData = p.dlData;

        // Vehicle Thumbnail Card (if decoded or available)
        let vehiclePreviewHtml = '';
        if (vData) {
            const hasPhoto = !!vData.photoUrl;
            const previewMedia = hasPhoto 
                ? `<img src="${vData.photoUrl}" class="w-full h-full object-cover rounded" alt="${vData.year} ${vData.make}">`
                : (window.getVehicleSilhouetteSvg ? window.getVehicleSilhouetteSvg(vData.bodyClass) : '<div class="text-[9px] text-cyan-400">VEHICLE</div>');

            const isStolen = vData.stolenStatus && vData.stolenStatus.includes('STOLEN');
            const theftBadge = isStolen 
                ? `<span class="bg-red-600 text-white font-black px-2 py-0.5 rounded text-[8px] animate-pulse shadow">🚨 STOLEN VEHICLE ALERT</span>`
                : `<span class="bg-emerald-950 text-emerald-300 border border-emerald-500/60 font-black px-2 py-0.5 rounded text-[8px]">✓ NICB: CLEAR (NO STOLEN RECORD)</span>`;

            vehiclePreviewHtml = `
                <div class="bg-slate-900/95 border-2 border-cyan-500/70 rounded-lg p-2.5 mt-1.5 flex flex-col sm:flex-row items-center gap-3 shadow-lg">
                    <div class="w-28 h-18 sm:w-32 sm:h-20 shrink-0 bg-slate-950 rounded border border-slate-700 overflow-hidden flex items-center justify-center p-0.5 shadow-inner">
                        ${previewMedia}
                    </div>
                    <div class="flex-1 text-left space-y-1 w-full">
                        <div class="flex items-center justify-between flex-wrap gap-1 border-b border-slate-800 pb-1">
                            <span class="text-xs font-black text-cyan-300 uppercase tracking-wide">${vData.year} ${vData.make} ${vData.model} ${vData.trim || ''}</span>
                            ${theftBadge}
                        </div>
                        <div class="text-[9.5px] font-mono text-slate-300 grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                            <div><span class="text-slate-400 font-bold">BODY:</span> ${vData.bodyClass || 'SEDAN'}</div>
                            <div><span class="text-slate-400 font-bold">DRIVE:</span> ${vData.driveType || '2WD'}</div>
                            <div><span class="text-slate-400 font-bold">ENGINE:</span> ${vData.displacementL || ''} ${vData.engineCylinders ? vData.engineCylinders + '-CYL' : ''}</div>
                            <div><span class="text-slate-400 font-bold">ORIGIN:</span> ${vData.plantCountry || 'USA'}</div>
                        </div>
                    </div>
                    <button type="button" onclick="window.clearOfficerPartyVehicleIntel(${idx})" class="text-slate-400 hover:text-red-400 text-xs p-1" title="Clear Vehicle Intel">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                </div>
            `;
        }

        // Driver License Data Chip (if decoded from barcode)
        let dlChipHtml = '';
        if (dlData) {
            dlChipHtml = `
                <div class="bg-purple-950/70 border border-purple-500/60 rounded p-1.5 text-[9px] font-mono text-purple-200 flex items-center justify-between flex-wrap gap-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span>🪪 <b>${dlData.fullName}</b></span>
                        <span>DOB: <b>${dlData.dob || 'N/A'}</b> (AGE ${dlData.age || 'N/A'})</span>
                        <span>SEX: <b>${dlData.sex || 'N/A'}</b></span>
                        <span>ADDR: <b>${dlData.address || 'N/A'}</b></span>
                    </div>
                    <button type="button" onclick="window.clearOfficerPartyDLIntel(${idx})" class="text-purple-300 hover:text-red-400 text-[9px]" title="Clear ID Intel">
                        <i data-lucide="x" class="w-3 h-3"></i>
                    </button>
                </div>
            `;
        }

        return `
            <div class="bg-slate-950 border border-slate-800 rounded-lg p-2.5 space-y-2 relative shadow-md">
                <!-- Row Header: Role, Status, and Delete -->
                <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 flex-wrap gap-2">
                    <div class="flex items-center gap-2">
                        <span class="text-[9px] text-purple-400 font-black uppercase tracking-wider">Party Role:</span>
                        <select oninput="window.updateOfficerParty(${idx}, 'role', this.value)" onchange="window.updateOfficerParty(${idx}, 'role', this.value)" class="party-role-select bg-slate-900 border border-purple-500/50 rounded px-2 py-0.5 text-[10px] text-purple-300 font-black uppercase focus:outline-none">
                            <option value="SUSPECT" ${p.role === 'SUSPECT' ? 'selected' : ''}>SUSPECT</option>
                            <option value="DRIVER" ${p.role === 'DRIVER' ? 'selected' : ''}>DRIVER</option>
                            <option value="VICTIM" ${p.role === 'VICTIM' ? 'selected' : ''}>VICTIM</option>
                            <option value="WITNESS" ${p.role === 'WITNESS' ? 'selected' : ''}>WITNESS</option>
                            <option value="REPORTING PARTY" ${p.role === 'REPORTING PARTY' ? 'selected' : ''}>REPORTING PARTY</option>
                        </select>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-[9px] text-amber-400 font-black uppercase tracking-wider">Status:</span>
                        <select oninput="window.updateOfficerParty(${idx}, 'status', this.value)" onchange="window.updateOfficerParty(${idx}, 'status', this.value)" class="party-status-select bg-slate-900 border border-amber-500/50 rounded px-2 py-0.5 text-[9.5px] text-amber-300 font-black uppercase focus:outline-none">
                            <option value="UNINJURED" ${p.status === 'UNINJURED' ? 'selected' : ''}>UNINJURED</option>
                            <option value="EMS TRANSPORTED" ${p.status === 'EMS TRANSPORTED' ? 'selected' : ''}>EMS TRANSPORTED</option>
                            <option value="DETAINED" ${p.status === 'DETAINED' ? 'selected' : ''}>DETAINED</option>
                            <option value="GOA (FLED)" ${p.status === 'GOA (FLED)' ? 'selected' : ''}>G.O.A. (FLED)</option>
                        </select>
                        <button type="button" onclick="window.removeOfficerPartyRow(${idx})" class="text-red-400 hover:text-red-300 p-1 hover:bg-red-950/40 rounded transition-colors" title="Remove Party">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>

                <!-- Input Fields Grid -->
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div>
                        <div class="flex justify-between items-center mb-0.5">
                            <span class="text-[8px] text-slate-400 font-bold uppercase">Full Name / Alias</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.scanOfficerPartyDL(${idx})" class="text-[7.5px] bg-purple-950 text-purple-300 hover:bg-purple-900 border border-purple-500/50 px-1.5 py-0.2 rounded font-black uppercase flex items-center gap-0.5 cursor-pointer" title="Scan Driver License Barcode"><i data-lucide="camera" class="w-2.5 h-2.5"></i> SCAN ID</button>
                                <button type="button" onclick="window.testOfficerPartyDL(${idx})" class="text-[7.5px] bg-slate-800 text-slate-300 hover:bg-slate-700 px-1 py-0.2 rounded font-mono cursor-pointer" title="Load Sample Test DL">🧪 TEST</button>
                            </div>
                        </div>
                        <input type="text" maxlength="30" value="${p.name || ''}" oninput="window.updateOfficerParty(${idx}, 'name', this.value)" onchange="window.updateOfficerParty(${idx}, 'name', this.value)" placeholder="NAME" class="party-name-input w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10.5px] text-white uppercase font-bold focus:border-cyan-400 focus:outline-none">
                    </div>

                    <div>
                        <span class="text-[8px] text-slate-400 font-bold uppercase block mb-0.5">Phone / Contact</span>
                        <input type="text" maxlength="25" value="${p.phone || ''}" oninput="window.updateOfficerParty(${idx}, 'phone', this.value)" onchange="window.updateOfficerParty(${idx}, 'phone', this.value)" placeholder="PHONE" class="party-phone-input w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10.5px] text-white focus:border-cyan-400 focus:outline-none">
                    </div>

                    <div>
                        <span class="text-[8px] text-slate-400 font-bold uppercase block mb-0.5">DL # / State</span>
                        <input type="text" maxlength="25" value="${p.license || ''}" oninput="window.updateOfficerParty(${idx}, 'license', this.value)" onchange="window.updateOfficerParty(${idx}, 'license', this.value)" placeholder="DL NUMBER" class="party-license-input w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10.5px] text-white uppercase font-mono focus:border-cyan-400 focus:outline-none">
                    </div>

                    <div>
                        <div class="flex justify-between items-center mb-0.5">
                            <span class="text-[8px] text-slate-400 font-bold uppercase">Vehicle & Plate / VIN</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.decodeOfficerPartyVIN(${idx})" class="text-[7.5px] bg-cyan-950 text-cyan-300 hover:bg-cyan-900 border border-cyan-500/50 px-1.5 py-0.2 rounded font-black uppercase flex items-center gap-0.5 cursor-pointer" title="Decode VIN Specs & Stock Photo"><i data-lucide="search" class="w-2.5 h-2.5"></i> DECODE</button>
                                <button type="button" onclick="window.scanOfficerPartyVIN(${idx})" class="text-[7.5px] bg-slate-800 text-cyan-300 hover:bg-slate-700 px-1 py-0.2 rounded font-black cursor-pointer" title="Scan Barcode"><i data-lucide="camera" class="w-2.5 h-2.5"></i></button>
                                <button type="button" onclick="window.testOfficerPartyVIN(${idx})" class="text-[7.5px] bg-slate-800 text-slate-300 hover:bg-slate-700 px-1 py-0.2 rounded font-mono cursor-pointer" title="Load Sample Test VIN">🧪 TEST</button>
                            </div>
                        </div>
                        <input type="text" maxlength="40" value="${p.vehicle || ''}" oninput="window.updateOfficerParty(${idx}, 'vehicle', this.value)" onchange="window.updateOfficerParty(${idx}, 'vehicle', this.value)" placeholder="MAKE/MODEL/PLATE OR VIN" class="party-vehicle-input w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10.5px] text-white uppercase font-bold focus:border-cyan-400 focus:outline-none">
                    </div>
                </div>

                <!-- Driver License Decoded Chip -->
                ${dlChipHtml}

                <!-- Vehicle Thumbnail & Intelligence Pop-up Card -->
                ${vehiclePreviewHtml}
            </div>
        `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
};

window.addOfficerPartyRow = function() {
    officerRosterParties.push({
        role: 'SUSPECT',
        name: '',
        dob: '',
        phone: '',
        license: '',
        vehicle: '',
        plate: '',
        status: 'UNINJURED',
        dlData: null,
        vehicleData: null
    });
    window.renderOfficerPartyRows();
};

window.removeOfficerPartyRow = function(idx) {
    officerRosterParties.splice(idx, 1);
    window.renderOfficerPartyRows();
};

window.updateOfficerParty = function(idx, key, val) {
    if (officerRosterParties[idx]) {
        officerRosterParties[idx][key] = val;
    }
};

window.clearOfficerPartyVehicleIntel = function(idx) {
    if (officerRosterParties[idx]) {
        officerRosterParties[idx].vehicleData = null;
        window.renderOfficerPartyRows();
    }
};

window.clearOfficerPartyDLIntel = function(idx) {
    if (officerRosterParties[idx]) {
        officerRosterParties[idx].dlData = null;
        window.renderOfficerPartyRows();
    }
};

// Driver License Barcode Scanner Trigger
window.scanOfficerPartyDL = function(idx) {
    if (!window.launchIntelScanner) {
        alert("Field Intel Scanner module not initialized.");
        return;
    }
    window.launchIntelScanner('driver license', (raw) => {
        const dl = window.parseAAMVABarcode ? window.parseAAMVABarcode(raw) : null;
        if (dl && officerRosterParties[idx]) {
            officerRosterParties[idx].name = dl.fullName;
            officerRosterParties[idx].license = `${dl.state ? dl.state + ' ' : ''}${dl.licenseNumber}`;
            officerRosterParties[idx].dlData = dl;
            window.renderOfficerPartyRows();
            if (window.pushTacLog) window.pushTacLog(`DRIVER LICENSE DECODED: ${dl.fullName}`, "SUCCESS");
        } else {
            alert("Could not extract AAMVA driver license fields from barcode.");
        }
    });
};

// Sample Driver License Simulation (For Fast PC Testing)
window.testOfficerPartyDL = function(idx) {
    const sampleRaw = `@\n\x1e\rANSI 636000080002DL00410287ZA03280012DLDAQD98765432\nDCSSMITH\nDACMARCUS\nDADWAYNE\nDBB19850624\nDBC1\nDAYBLU\nDAU072 in\nDAG104 CYBERPUNK BLVD\nDAIAUSTIN\nDAJTX\nDAK78701\nDBA20290624\n`;
    const dl = window.parseAAMVABarcode ? window.parseAAMVABarcode(sampleRaw) : null;
    if (dl && officerRosterParties[idx]) {
        officerRosterParties[idx].name = dl.fullName;
        officerRosterParties[idx].license = `${dl.state} ${dl.licenseNumber}`;
        officerRosterParties[idx].dlData = dl;
        window.renderOfficerPartyRows();
        if (window.pushTacLog) window.pushTacLog(`TEST DL LOADED: ${dl.fullName} (TX)`, "SUCCESS");
    }
};

// VIN Barcode Scanner Trigger
window.scanOfficerPartyVIN = function(idx) {
    if (!window.launchIntelScanner) {
        alert("Field Intel Scanner module not initialized.");
        return;
    }
    window.launchIntelScanner('vehicle vin', (raw) => {
        window.decodeOfficerPartyVIN(idx, raw);
    });
};

// Sample Vehicle VIN Simulation (For Fast Testing)
window.testOfficerPartyVIN = async function(idx) {
    const sampleVin = '5TDZA3EH3MS000001';
    if (officerRosterParties[idx]) {
        officerRosterParties[idx].vehicle = sampleVin;
    }
    await window.decodeOfficerPartyVIN(idx, sampleVin);
    if (window.pushTacLog) window.pushTacLog(`TEST VIN LOADED: ${sampleVin}`, "SUCCESS");
};

// Vehicle VIN Specs Decoder (Calls NHTSA & queries photo/silhouette)
window.decodeOfficerPartyVIN = async function(idx, overrideVin = null) {
    let targetVin = overrideVin ? overrideVin.trim() : (officerRosterParties[idx]?.vehicle || '').trim();
    // Check if input contains a 17-character VIN pattern
    const vinMatch = targetVin.match(/[A-HJ-NPR-Z0-9]{17}/i);
    let vinToQuery = vinMatch ? vinMatch[0].toUpperCase() : '';

    if (!vinToQuery) {
        vinToQuery = prompt("Enter 17-Character Vehicle VIN (e.g. 5TDZA3EH3MS000001):");
        if (!vinToQuery) return;
        vinToQuery = vinToQuery.trim().toUpperCase();
    }

    if (window.pushTacLog) window.pushTacLog(`QUERYING NHTSA VEHICLE SPECS FOR VIN ${vinToQuery}...`, "SYS");

    if (!window.decodeVehicleVin) {
        alert("Vehicle decoder function not loaded.");
        return;
    }

    const res = await window.decodeVehicleVin(vinToQuery);
    if (res.error) {
        alert(`VIN Decode Notice: ${res.error}`);
        return;
    }

    if (officerRosterParties[idx]) {
        officerRosterParties[idx].vehicle = `${res.year} ${res.make} ${res.model} / ${res.vin.substring(11)}`;
        officerRosterParties[idx].vehicleData = res;
        window.renderOfficerPartyRows();
        if (window.pushTacLog) window.pushTacLog(`VEHICLE DECODED: ${res.year} ${res.make} ${res.model} (${res.bodyClass})`, "SUCCESS");
    }
};

// Sample VIN Simulation (For Fast PC Testing)
window.testOfficerPartyVIN = function(idx) {
    // Real Toyota 4Runner / Highlander AWD sample VIN
    const sampleVin = '5TDZA3EH3MS000001';
    window.decodeOfficerPartyVIN(idx, sampleVin);
};

// Render HazMat ERG Placards
window.renderOfficerHazmatRows = function() {
    const container = document.getElementById('officer-hazmat-container');
    if (!container) return;

    if (!officerHazmatList || officerHazmatList.length === 0) {
        container.innerHTML = `<div class="text-[10px] text-slate-400 italic text-center py-2">No HazMat placards recorded. Enter a 4-digit UN number or tap a test button if hazardous cargo/spill is present.</div>`;
        return;
    }

    container.innerHTML = officerHazmatList.map((haz, idx) => {
        const diamondSvg = window.renderHazMatDiamondSvg ? window.renderHazMatDiamondSvg(haz, 95) : '';
        return `
            <div class="bg-slate-950 border-2 border-red-500/60 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-3 relative shadow-[0_0_20px_rgba(239,68,68,0.2)]">
                <!-- Diamond Graphic -->
                <div class="shrink-0 flex items-center justify-center p-1">
                    ${diamondSvg}
                </div>
                <!-- Details -->
                <div class="flex-1 space-y-1 text-left w-full">
                    <div class="flex items-center justify-between flex-wrap gap-1 border-b border-slate-800 pb-1">
                        <div>
                            <span class="text-xs font-black text-red-400 uppercase tracking-wide">UN ${haz.unCode}: ${haz.name}</span>
                            <span class="ml-2 text-[9px] bg-red-950 text-red-300 border border-red-800 px-1.5 py-0.5 rounded font-mono font-bold">CLASS ${haz.hazardClass} • GUIDE #${haz.guide}</span>
                        </div>
                        <button type="button" onclick="window.removeOfficerHazmatPlacard(${idx})" class="text-slate-400 hover:text-red-400 p-1" title="Remove Placard">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[9.5px] text-slate-300 pt-1">
                        <div><span class="text-amber-400 font-bold">ISOLATION:</span> ${haz.isolation}</div>
                        <div><span class="text-red-400 font-bold">EVACUATION:</span> ${haz.evacFire || haz.evacSpill}</div>
                        <div><span class="text-cyan-400 font-bold">PROTECTIVE GEAR:</span> ${haz.ppe}</div>
                        <div><span class="text-emerald-400 font-bold">FIRE ACTION:</span> ${haz.fire}</div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
};

window.addOfficerHazmatFromInput = function() {
    const input = document.getElementById('officer-hazmat-un-input');
    const val = input ? input.value.trim() : '';
    if (!val) {
        alert("Enter a 4-digit UN Placard Number (e.g. 1203 for Gasoline).");
        return;
    }
    window.addOfficerHazmatPlacard(val);
    if (input) input.value = '';
};

window.addOfficerHazmatPlacard = function(unCode) {
    if (!window.lookupHazMatPlacard) {
        alert("HazMat lookup module not initialized.");
        return;
    }
    const haz = window.lookupHazMatPlacard(unCode);
    if (haz) {
        officerHazmatList.push(haz);
        window.renderOfficerHazmatRows();
        if (window.pushTacLog) window.pushTacLog(`HAZMAT PLACARD ADDED: UN ${haz.unCode} (${haz.name})`, "WARNING");
    }
};

window.removeOfficerHazmatPlacard = function(idx) {
    officerHazmatList.splice(idx, 1);
    window.renderOfficerHazmatRows();
};

// Render First Aid Rows with Animal/K9 Microchip & Tag Scanner
window.renderOfficerFirstAidRows = function() {
    const container = document.getElementById('officer-firstaid-container');
    if (!container) return;

    if (!officerFirstAidList || officerFirstAidList.length === 0) {
        container.innerHTML = `<div class="text-[10px] text-slate-400 italic text-center py-2">No patients added. Click + Add Patient if medical care was rendered.</div>`;
        return;
    }

    container.innerHTML = officerFirstAidList.map((p, idx) => {
        const isAnimal = p.faType === 'K9/ANIMAL';
        const animalScannerHtml = isAnimal ? `
            <div class="flex items-center gap-1.5 mt-1">
                <button type="button" onclick="window.scanOfficerPetTag(${idx})" class="text-[8px] bg-pink-950 text-pink-300 hover:bg-pink-900 border border-pink-500/50 px-2 py-0.5 rounded font-black uppercase flex items-center gap-1 cursor-pointer">
                    <i data-lucide="qr-code" class="w-3 h-3"></i> SCAN PET TAG / CHIP
                </button>
                <button type="button" onclick="window.testOfficerPetChip(${idx})" class="text-[8px] bg-slate-800 text-slate-300 hover:bg-slate-700 px-1.5 py-0.5 rounded font-mono cursor-pointer" title="Simulate 15-Digit Microchip Scan">
                    🧪 TEST CHIP
                </button>
            </div>
        ` : '';

        return `
            <div class="bg-slate-950 border border-slate-800 rounded p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 items-center relative shadow">
                <div>
                    <label class="block text-[8px] font-black uppercase text-pink-400/80 tracking-wider mb-0.5">Patient Type</label>
                    <select onchange="window.updateOfficerFirstAid(${idx}, 'faType', this.value); window.renderOfficerFirstAidRows();" class="w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10px] text-white uppercase font-bold">
                        <option value="HUMAN" ${p.faType === 'HUMAN' ? 'selected' : ''}>HUMAN PATIENT</option>
                        <option value="K9/ANIMAL" ${p.faType === 'K9/ANIMAL' ? 'selected' : ''}>K9 / ANIMAL / LIVESTOCK</option>
                    </select>
                    ${animalScannerHtml}
                </div>
                <div>
                    <label class="block text-[8px] font-black uppercase text-pink-400/80 tracking-wider mb-0.5">Patient Name / Tag / Chip ID</label>
                    <input type="text" value="${p.faName || ''}" onchange="window.updateOfficerFirstAid(${idx}, 'faName', this.value)" placeholder="${isAnimal ? 'e.g. K9 Thor / Chip #9851410...' : 'e.g. Officer Smith'}" class="w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10px] text-white font-mono font-bold">
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-[8px] font-black uppercase text-pink-400/80 tracking-wider mb-0.5">Chief Complaint & Vitals (HR/RR/Temp)</label>
                    <input type="text" value="${p.faVitals || ''}" onchange="window.updateOfficerFirstAid(${idx}, 'faVitals', this.value)" placeholder="e.g. Laceration, Heat Stress, Dehydration" class="w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10px] text-white">
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-[8px] font-black uppercase text-pink-400/80 tracking-wider mb-0.5">Treatment / Registry & Owner Info</label>
                    <textarea onchange="window.updateOfficerFirstAid(${idx}, 'faTreatment', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10px] text-white h-12 custom-scrollbar" placeholder="Enter wound treatment or owner recovery contact...">${p.faTreatment || ''}</textarea>
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-[8px] font-black uppercase text-pink-400/80 tracking-wider mb-0.5">Evacuation / Vet Transport Status</label>
                    <select onchange="window.updateOfficerFirstAid(${idx}, 'faEvac', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded p-1 text-[10px] text-white uppercase font-bold">
                        <option value="NONE" ${p.faEvac === 'NONE' ? 'selected' : ''}>NO EVAC REQUIRED</option>
                        <option value="ROUTINE" ${p.faEvac === 'ROUTINE' ? 'selected' : ''}>ROUTINE (NON-EMERGENCY)</option>
                        <option value="PRIORITY" ${p.faEvac === 'PRIORITY' ? 'selected' : ''}>PRIORITY EVAC</option>
                        <option value="URGENT" ${p.faEvac === 'URGENT' ? 'selected' : ''}>URGENT / VET HOSPITAL REQUIRED</option>
                    </select>
                </div>
                <button type="button" onclick="window.removeOfficerFirstAidRow(${idx})" class="absolute top-1.5 right-1.5 w-5 h-5 flex items-center justify-center bg-red-950 text-red-400 rounded hover:bg-red-900" title="Remove Patient">
                    <i data-lucide="x" class="w-3.5 h-3.5"></i>
                </button>
            </div>
        `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
};

window.scanOfficerPetTag = function(idx) {
    if (!window.launchIntelScanner) {
        alert("Scanner module not initialized.");
        return;
    }
    window.launchIntelScanner('pet tag / microchip barcode', (raw) => {
        const tag = window.decodePetLivestockTag ? window.decodePetLivestockTag(raw) : null;
        if (tag && officerFirstAidList[idx]) {
            officerFirstAidList[idx].faName = `${tag.animalType}: ${tag.formatted}`;
            officerFirstAidList[idx].faTreatment = `REGISTRY: ${tag.registryName}\nCONTACT: ${tag.registryContact}`;
            window.renderOfficerFirstAidRows();
            if (window.pushTacLog) window.pushTacLog(`PET TAG DECODED: ${tag.registryName}`, "SUCCESS");
        }
    });
};

window.testOfficerPetChip = function(idx) {
    const sampleChip = '985141002345678';
    const tag = window.decodePetLivestockTag ? window.decodePetLivestockTag(sampleChip) : null;
    if (tag && officerFirstAidList[idx]) {
        officerFirstAidList[idx].faName = `CANINE: ${tag.formatted}`;
        officerFirstAidList[idx].faVitals = 'NORMAL VITALS (HR 90, TEMP 101.5 F)';
        officerFirstAidList[idx].faTreatment = `REGISTRY: ${tag.registryName}\nRECOVERY LINE: ${tag.registryContact}`;
        window.renderOfficerFirstAidRows();
        if (window.pushTacLog) window.pushTacLog(`TEST PET MICROCHIP LOADED (${tag.registryName})`, "SUCCESS");
    }
};

window.addOfficerFirstAidRow = function() {
    officerFirstAidList.push({
        faType: 'HUMAN',
        faName: '',
        faVitals: '',
        faTreatment: '',
        faEvac: 'NONE'
    });
    window.renderOfficerFirstAidRows();
};

window.removeOfficerFirstAidRow = function(idx) {
    officerFirstAidList.splice(idx, 1);
    window.renderOfficerFirstAidRows();
};

window.updateOfficerFirstAid = function(idx, key, val) {
    if (officerFirstAidList[idx]) {
        officerFirstAidList[idx][key] = val;
    }
};

// Canvas Sketchpad Handlers
window.officerUndoStack = [];
window.officerActiveToolLabel = 'Pen';
window.officerActiveColor = '#ffffff';

window.initOfficerCanvas = function(existingImage) {
    officerCanvas = document.getElementById('officer-scene-canvas');
    if (!officerCanvas) return;

    officerCtx = officerCanvas.getContext('2d', { willReadFrequently: true });
    officerCtx.lineCap = 'round';
    officerCtx.lineJoin = 'round';
    
    window.officerUndoStack = [];
    window.setOfficerSketchTool('', '');

    const saveState = () => {
        window.officerUndoStack.push(officerCanvas.toDataURL());
        if (window.officerUndoStack.length > 20) window.officerUndoStack.shift();
    };

    const drawGrid = () => {
        officerCtx.strokeStyle = 'rgba(255,255,255,0.05)';
        officerCtx.lineWidth = 1;
        for (let x = 0; x < officerCanvas.width; x += 30) { officerCtx.beginPath(); officerCtx.moveTo(x,0); officerCtx.lineTo(x,officerCanvas.height); officerCtx.stroke(); }
        for (let y = 0; y < officerCanvas.height; y += 30) { officerCtx.beginPath(); officerCtx.moveTo(0,y); officerCtx.lineTo(officerCanvas.width,y); officerCtx.stroke(); }
    };

    if (existingImage) {
        const img = new Image();
        img.onload = () => {
            officerCtx.drawImage(img, 0, 0, officerCanvas.width, officerCanvas.height);
            saveState();
        };
        img.src = existingImage;
    } else {
        // Init blank
        officerCtx.fillStyle = '#0a0f1a';
        officerCtx.fillRect(0, 0, officerCanvas.width, officerCanvas.height);
        drawGrid();
        saveState();
    }

    const getScaledCoords = (e) => {
        const rect = officerCanvas.getBoundingClientRect();
        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);
        
        const scaleX = officerCanvas.width / rect.width;
        const scaleY = officerCanvas.height / rect.height;
        
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    };

    const startDraw = (e) => {
        if (e.touches && e.touches.length > 1) {
            isDrawingOfficerCanvas = false;
            return; // Abort drawing on multi-touch
        }
        if (!window.officerActiveToolLabel) {
            // Optional: alert or just return silently
            return;
        }
        isDrawingOfficerCanvas = true;
        officerCtx.beginPath();
        const coords = getScaledCoords(e);
        officerCtx.moveTo(coords.x, coords.y);
        window.lastTextPoint = { x: coords.x, y: coords.y };
    };

    const draw = (e) => {
        if (!isDrawingOfficerCanvas || !window.officerActiveToolLabel) return;
        if (e.touches && e.touches.length > 1) {
            isDrawingOfficerCanvas = false;
            return; // Abort drawing if a second finger is added
        }
        const coords = getScaledCoords(e);
        officerCtx.lineTo(coords.x, coords.y);
        
        const isEraser = window.officerActiveToolLabel === 'ERASER';
        const isPen = window.officerActiveToolLabel === 'Pen';
        
        officerCtx.strokeStyle = window.officerActiveColor;
        // Thicker lines for Pen and text to survive heavy 15KB base64 compression later
        officerCtx.lineWidth = isEraser ? 35 : (isPen ? 5 : 2.5);
        
        officerCtx.stroke();
        
        // Dynamic Path Text Stamping
        if (!isPen && !isEraser && window.lastTextPoint) {
            const dx = coords.x - window.lastTextPoint.x;
            const dy = coords.y - window.lastTextPoint.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            // Stamp text much closer together (every 40 pixels)
            if (dist > 40) {
                const angle = Math.atan2(dy, dx);
                
                officerCtx.save();
                officerCtx.translate(coords.x, coords.y);
                
                // Keep text readable left-to-right
                let textAngle = angle;
                if (angle > Math.PI/2 || angle < -Math.PI/2) textAngle += Math.PI;
                officerCtx.rotate(textAngle);
                
                // Slightly smaller, sharper font
                officerCtx.font = "bold 10px monospace";
                officerCtx.textAlign = "center";
                officerCtx.textBaseline = "middle";
                
                // Thinner black outline to prevent blurriness, while keeping the contrast
                officerCtx.strokeStyle = '#000000';
                officerCtx.lineWidth = 1.5;
                officerCtx.strokeText(window.officerActiveToolLabel, 0, 0);
                
                // Bright fill color
                officerCtx.fillStyle = window.officerActiveColor;
                officerCtx.fillText(window.officerActiveToolLabel, 0, 0);
                
                officerCtx.restore();
                
                window.lastTextPoint = { x: coords.x, y: coords.y };
                // Start a new path so stroke doesn't glitch across the text translation
                officerCtx.beginPath();
                officerCtx.moveTo(coords.x, coords.y);
            }
        }
    };

    const stopDraw = () => {
        if (isDrawingOfficerCanvas) {
            isDrawingOfficerCanvas = false;
            saveState();
        }
    };

    officerCanvas.onmousedown = startDraw;
    officerCanvas.onmousemove = draw;
    officerCanvas.onmouseup = stopDraw;
    officerCanvas.onmouseleave = stopDraw;
    
    officerCanvas.addEventListener('touchstart', startDraw, {passive: false});
    officerCanvas.addEventListener('touchmove', draw, {passive: false});
    officerCanvas.addEventListener('touchend', stopDraw);
    officerCanvas.addEventListener('touchcancel', stopDraw);
};

window.setOfficerSketchTool = function(hexColor, label) {
    if (window.officerActiveToolLabel === label) {
        window.officerActiveColor = 'transparent';
        window.officerActiveToolLabel = '';
        label = ''; 
        hexColor = '';
    } else {
        window.officerActiveColor = hexColor || 'transparent';
        window.officerActiveToolLabel = label || '';
    }
    
    document.querySelectorAll('.sketch-tool-btn').forEach(btn => {
        if (label && btn.id === 'sketch-tool-' + label.replace(/\s+/g, '-')) {
            btn.style.backgroundColor = hexColor;
            btn.style.color = '#000000';
            btn.style.boxShadow = `0 0 8px ${hexColor}`;
        } else {
            const orgColor = btn.getAttribute('data-color') || btn.style.borderColor;
            btn.style.backgroundColor = 'rgba(0,0,0,0.4)';
            btn.style.color = orgColor;
            btn.style.boxShadow = 'none';
        }
    });
    
    const statusEl = document.getElementById('active-sketch-tool-status');
    if (statusEl) {
        statusEl.textContent = label ? label.toUpperCase() : 'NONE';
        statusEl.style.color = hexColor || '#64748b';
    }
};

window.addCustomSketchTool = function() {
    let customTools = [];
    try {
        customTools = JSON.parse(localStorage.getItem('trc_custom_sketch_tools')) || [];
    } catch(e) {}
    
    if (customTools.length >= 53) {
        alert("Maximum limit of 53 custom labels reached. Please delete some before creating more.");
        return;
    }

    const label = prompt("Enter custom label name (max 10 chars):");
    if (!label) return;
    const cleanLabel = label.trim().substring(0, 10).toUpperCase();
    if (!cleanLabel) return;
    
    if (customTools.some(t => t.label.toUpperCase() === cleanLabel)) {
        alert("A label with this name already exists.");
        return;
    }
    
    let color = getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim();
    if (!color) color = '#06b6d4'; // fallback cyber cyan
    
    const newTool = { label: cleanLabel, color: color };
    
    customTools.push(newTool);
    localStorage.setItem('trc_custom_sketch_tools', JSON.stringify(customTools));
    
    const palette = document.getElementById('officer-sketch-tools-palette');
    if (palette) {
        const wrapper = document.createElement('div');
        wrapper.className = 'relative inline-block group';
        wrapper.style.marginRight = '4px';
        wrapper.id = 'sketch-tool-wrapper-' + newTool.label.replace(/\s+/g, '-');
        
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => window.setOfficerSketchTool(newTool.color, newTool.label);
        btn.id = 'sketch-tool-' + newTool.label.replace(/\s+/g, '-');
        btn.setAttribute('data-color', newTool.color);
        btn.className = 'sketch-tool-btn text-[9px] font-bold px-2 py-0.5 rounded border transition-colors uppercase shrink-0';
        btn.style.color = newTool.color;
        btn.style.borderColor = newTool.color;
        btn.style.backgroundColor = 'rgba(0,0,0,0.4)';
        btn.title = newTool.label;
        btn.textContent = newTool.label;
        
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.onclick = (event) => {
            event.stopPropagation();
            window.deleteCustomSketchTool(newTool.label);
        };
        delBtn.className = 'absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-600 hover:bg-red-500 text-white border border-slate-900 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 z-10 shadow';
        delBtn.title = 'Delete ' + newTool.label;
        delBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
        
        wrapper.appendChild(btn);
        wrapper.appendChild(delBtn);
        
        const customBtn = document.getElementById('add-custom-sketch-tool-btn');
        if (customBtn) {
            palette.insertBefore(wrapper, customBtn);
        } else {
            palette.appendChild(wrapper);
        }
    }
    
    window.setOfficerSketchTool(newTool.color, newTool.label);
};

window.deleteCustomSketchTool = function(label) {
    if (!confirm(`Delete custom label "${label}"?`)) return;
    
    let customTools = [];
    try {
        customTools = JSON.parse(localStorage.getItem('trc_custom_sketch_tools')) || [];
    } catch(e) {}
    
    customTools = customTools.filter(t => t.label !== label);
    localStorage.setItem('trc_custom_sketch_tools', JSON.stringify(customTools));
    
    const wrapper = document.getElementById('sketch-tool-wrapper-' + label.replace(/\s+/g, '-'));
    if (wrapper) {
        wrapper.remove();
    }
    
    if (window.officerActiveToolLabel === label) {
        window.setOfficerSketchTool('', '');
    }
};

window.undoOfficerCanvas = function() {
    if (window.officerUndoStack.length > 1) {
        window.officerUndoStack.pop(); // Remove current state
        const lastState = window.officerUndoStack[window.officerUndoStack.length - 1];
        const img = new Image();
        img.onload = () => {
            if (officerCtx && officerCanvas) {
                officerCtx.clearRect(0, 0, officerCanvas.width, officerCanvas.height);
                officerCtx.drawImage(img, 0, 0);
            }
        };
        img.src = lastState;
    }
};

window.clearOfficerCanvas = function() {
    if (officerCtx && officerCanvas) {
        officerCtx.fillStyle = '#0a0f1a';
        officerCtx.fillRect(0, 0, officerCanvas.width, officerCanvas.height);
        
        officerCtx.strokeStyle = 'rgba(255,255,255,0.05)';
        officerCtx.lineWidth = 1;
        for (let x = 0; x < officerCanvas.width; x += 30) { officerCtx.beginPath(); officerCtx.moveTo(x,0); officerCtx.lineTo(x,officerCanvas.height); officerCtx.stroke(); }
        for (let y = 0; y < officerCanvas.height; y += 30) { officerCtx.beginPath(); officerCtx.moveTo(0,y); officerCtx.lineTo(officerCanvas.width,y); officerCtx.stroke(); }
        
        window.officerUndoStack = [];
        window.officerUndoStack.push(officerCanvas.toDataURL());
    }
};

// Pack Card Payload with Live DOM Harvesting
window.collectOfficerCardData = function(id = null) {
    const sketchImage = officerCanvas ? officerCanvas.toDataURL('image/png') : null;

    // 1. Live harvest Parties from DOM rows
    const partyContainer = document.getElementById('officer-parties-container');
    if (partyContainer) {
        const partyRows = partyContainer.querySelectorAll(':scope > div');
        if (partyRows && partyRows.length > 0) {
            const liveParties = [];
            partyRows.forEach((row, i) => {
                const existing = (officerRosterParties && officerRosterParties[i]) ? { ...officerRosterParties[i] } : {};
                const roleEl = row.querySelector('.party-role-select') || row.querySelector('select:first-of-type');
                const statusEl = row.querySelector('.party-status-select') || row.querySelectorAll('select')[1];
                const nameEl = row.querySelector('.party-name-input') || row.querySelector('input[placeholder*="NAME"]');
                const phoneEl = row.querySelector('.party-phone-input') || row.querySelector('input[placeholder*="PHONE"]');
                const licenseEl = row.querySelector('.party-license-input') || row.querySelector('input[placeholder*="DL NUMBER"]');
                const vehicleEl = row.querySelector('.party-vehicle-input') || row.querySelector('input[placeholder*="MAKE"]');

                if (roleEl) existing.role = roleEl.value;
                if (statusEl) existing.status = statusEl.value;
                if (nameEl) existing.name = nameEl.value;
                if (phoneEl) existing.phone = phoneEl.value;
                if (licenseEl) existing.license = licenseEl.value;
                if (vehicleEl) existing.vehicle = vehicleEl.value;

                liveParties.push(existing);
            });
            officerRosterParties = liveParties;
        }
    }

    // 2. Live harvest First Aid from DOM rows
    const faContainer = document.getElementById('officer-firstaid-container');
    if (faContainer) {
        const faRows = faContainer.querySelectorAll(':scope > div');
        if (faRows && faRows.length > 0) {
            const liveFa = [];
            faRows.forEach((row, i) => {
                const existing = (officerFirstAidList && officerFirstAidList[i]) ? { ...officerFirstAidList[i] } : {};
                const selects = row.querySelectorAll('select');
                const inputs = row.querySelectorAll('input[type="text"]');
                const textareas = row.querySelectorAll('textarea');
                if (selects.length >= 1) existing.faType = selects[0].value;
                if (selects.length >= 2) existing.faEvac = selects[1].value;
                if (inputs.length >= 1) existing.faName = inputs[0].value;
                if (inputs.length >= 2) existing.faVitals = inputs[1].value;
                if (textareas.length >= 1) existing.faTreatment = textareas[0].value;
                liveFa.push(existing);
            });
            officerFirstAidList = liveFa;
        }
    }

    // 3. Live harvest Main Fields from DOM
    const unitCallsign = document.getElementById('officer-unit-callsign')?.value || '';
    const cadNumber = document.getElementById('officer-cad-number')?.value || '';
    const sceneStatus = document.getElementById('officer-scene-status')?.value || 'ACTIVE';
    const incidentType = document.getElementById('officer-incident-type')?.value || 'TRAFFIC ACCIDENT';
    const tacComms = document.getElementById('officer-tac-comms')?.value || '';
    const backupUnits = document.getElementById('officer-backup-units')?.value || '';
    const emsHospital = document.getElementById('officer-ems-hospital')?.value || '';
    const incidentNotes = document.getElementById('officer-incident-notes')?.value || '';
    
    return {
        id: id || Date.now(),
        timestamp: Date.now(),
        type: 'officer',
        title: `SITREP: ${unitCallsign || 'UNSPECIFIED'}`,
        data: {
            unitCallsign: unitCallsign,
            cadNumber: cadNumber,
            sceneStatus: sceneStatus,
            incidentType: incidentType,
            tacComms: tacComms,
            backupUnits: backupUnits,
            emsHospital: emsHospital,
            incidentNotes: incidentNotes,
            parties: officerRosterParties || [],
            firstAid: officerFirstAidList || [],
            hazmat: officerHazmatList || [],
            scenePhotos: officerScenePhotos || [],
            sketchImage: sketchImage,
            sceneGps: window.lastSceneGpsData || null
        }
    };
};

// Save to Workstation
window.saveOfficerCardToWorkstation = async function(id) {
    const cardData = window.collectOfficerCardData(id);

    let cardImageSnapshot = cardData.data.sketchImage || (cardData.data.scenePhotos && cardData.data.scenePhotos[0]) || '';
    if (typeof html2canvas !== 'undefined') {
        const tempDiv = document.createElement('div');
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '-9999px';
        tempDiv.style.top = '0';
        tempDiv.style.width = '640px';
        tempDiv.style.backgroundColor = '#0b1329';
        tempDiv.innerHTML = window.generateOfficerCardHTML(cardData);
        document.body.appendChild(tempDiv);
        try {
            const canvas = await html2canvas(tempDiv, { backgroundColor: '#0b1329', scale: 1.2, logging: false, useCORS: true });
            cardImageSnapshot = canvas.toDataURL('image/jpeg', 0.85);
        } catch(e) {
            console.error("Html2Canvas snapshot failed", e);
        }
        document.body.removeChild(tempDiv);
    }
    cardData.image = cardImageSnapshot;

    if (window.TRC_IDB) {
        await window.TRC_IDB.set('workstationLibrary', cardData.id, cardData);
    }
    if (typeof pushTacLog === 'function') pushTacLog(`OFFICER SITREP CARD SECURED IN WORKSTATION`, 'SUCCESS');
    try { localStorage.removeItem('trc_officer_draft'); } catch(e) {}
    window.renderWorkstationMenu(true);
};

// Transmit to Intel Vault
window.saveOfficerCardToVault = async function(id) {
    const cardData = window.collectOfficerCardData(id);

    // Create temporary offscreen container to render the master card for high-res snapshot
    let cardImageSnapshot = cardData.data.sketchImage || (cardData.data.scenePhotos && cardData.data.scenePhotos[0]) || '';
    if (typeof html2canvas !== 'undefined') {
        const tempDiv = document.createElement('div');
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '-9999px';
        tempDiv.style.top = '0';
        tempDiv.style.width = '640px';
        tempDiv.style.backgroundColor = '#0b1329';
        tempDiv.innerHTML = window.generateOfficerCardHTML(cardData);
        document.body.appendChild(tempDiv);

        try {
            const canvas = await html2canvas(tempDiv, {
                backgroundColor: '#0b1329',
                scale: 1.2,
                logging: false,
                useCORS: true
            });
            cardImageSnapshot = canvas.toDataURL('image/jpeg', 0.85);
        } catch(e) {
            console.error("Html2Canvas failed for officer card snapshot", e);
        }
        document.body.removeChild(tempDiv);
    }
    
    let vaultMetadata = {
        id: cardData.id,
        timestamp: cardData.timestamp,
        image: cardImageSnapshot,
        label: `OFFICER SITREP: ${cardData.data.unitCallsign || 'UNIT'}`,
        type: 'officer_sitrep',
        workstationData: cardData,
        officerData: cardData.data
    };
    
    if (window.TRC_IDB) {
        await window.TRC_IDB.set('intelVault', vaultMetadata.id.toString(), vaultMetadata);
    }
    if (typeof vaultCache !== 'undefined') {
        vaultCache = vaultCache.filter(v => v.id.toString() !== vaultMetadata.id.toString());
        vaultCache.unshift(vaultMetadata);
        if (typeof refreshVaultGrid === 'function') refreshVaultGrid();
    }
    if (typeof pushTacLog === 'function') pushTacLog(`OFFICER SITREP TRANSMITTED TO INTEL VAULT`, 'SUCCESS');
    alert("Officer SITREP Card Transmitted to Intel Vault!");
};

// Load Officer Card Back to Workstation for Editing / Rework
window.loadOfficerCardBackToEditor = function(rawInput) {
    if (!rawInput) return;
    let cardData = rawInput;
    if (rawInput.workstationData) {
        cardData = rawInput.workstationData;
    } else if (rawInput.officerData) {
        cardData = { data: rawInput.officerData, id: rawInput.id, timestamp: rawInput.timestamp };
    } else if (rawInput.data) {
        cardData = rawInput;
    } else {
        cardData = { data: rawInput, id: rawInput.id || Date.now(), timestamp: rawInput.timestamp || Date.now() };
    }
    
    if (typeof window.toggleFullscreen === 'function') {
        const wsPanel = document.getElementById('panel-workstation');
        if (wsPanel && !wsPanel.classList.contains('is-maximized')) {
            window.toggleFullscreen('panel-workstation');
        }
    }
    
    if (typeof window.renderOfficerForm === 'function') {
        window.renderOfficerForm(cardData);
    }
    
    if (window.pushTacLog) window.pushTacLog("OFFICER SITREP LOADED BACK TO WORKSTATION FOR EDITING", "SUCCESS");
    if (window.showToast) window.showToast("🚓 Officer SITREP loaded to editor.");
};

// Compress Base64 Image Helper for Network Broadcast (Guarantees <40KB payload with HD crispness)
window.compressBase64Image = async function(dataUrl, maxDim = 800, quality = 0.78) {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image')) return '';
    return new Promise((resolve) => {
        try {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
                try {
                    let w = img.width || 800, h = img.height || 600;
                    if (w > maxDim || h > maxDim) {
                        if (w > h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
                        else { w = Math.round(w * (maxDim / h)); h = maxDim; }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w; canvas.height = h;
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                } catch(e) {
                    resolve('');
                }
            };
            img.onerror = () => resolve('');
            img.src = dataUrl;
        } catch(e) {
            resolve('');
        }
    });
};

// Broadcast to Comms Chat & Wire Feed
window.blogOfficerCardToWire = async function(id) {
    const rawCardData = window.collectOfficerCardData(id);
    
    // Save full high-res card to Vault first
    await window.saveOfficerCardToVault(id);

    // Deep clone card data and compress images so broadcast payload stays well under WebRTC/Supabase limits (<140KB)
    const cardData = JSON.parse(JSON.stringify(rawCardData));
    let compressedCardImage = '';
    if (cardData.data) {
        if (cardData.data.sketchImage) {
            compressedCardImage = await window.compressBase64Image(cardData.data.sketchImage, 550, 0.65);
            cardData.data.sketchImage = compressedCardImage;
        }
        if (cardData.data.scenePhotos && cardData.data.scenePhotos.length > 0) {
            cardData.data.scenePhotos = await Promise.all(
                cardData.data.scenePhotos.map(p => window.compressBase64Image(p, 420, 0.55))
            );
        }
    }

    const lightImage = cardData.data?.sketchImage || (cardData.data?.scenePhotos && cardData.data.scenePhotos[0]) || '';

    const payloadItem = {
        type: 'officer_sitrep',
        label: `OFFICER SITREP: ${cardData.data.unitCallsign || 'UNIT'}`,
        title: `OFFICER SITREP: ${cardData.data.unitCallsign || 'UNIT'}`,
        workstationData: cardData,
        officerData: cardData.data,
        data: cardData.data,
        image: lightImage
    };
    const userObj = (typeof commsUser !== 'undefined' && commsUser && commsUser.callsign) ? commsUser : { callsign: 'OPERATOR', role: 'FIRST RESPONDER', team: 'ALPHA' };

    // 1. Broadcast over Encrypted Comms Chat (P2P + Supabase)
    if (typeof commsUser !== 'undefined' && commsUser && commsUser.callsign && typeof TacticalCrypto !== 'undefined') {
        const messageText = `[ 🚓 OFFICER SITREP • ${cardData.data.unitCallsign} ] CAD: ${cardData.data.cadNumber || 'N/A'} - ${cardData.data.incidentType}`;
        const encrypted = TacticalCrypto.encrypt({
            message: messageText,
            user: commsUser,
            timestamp: Date.now(),
            image: lightImage,
            metadata: payloadItem
        });
        const msgId = Math.random().toString(36).substring(2, 9);
        if (window.receivedMsgIds) window.receivedMsgIds.add(msgId);

        // Render locally in sender chat
        if (typeof renderChatMessage === 'function') {
            renderChatMessage(commsUser, messageText, true, lightImage, null, payloadItem);
        }

        // Send over WebRTC P2P DataChannels
        if (window.dataChannels) {
            Object.values(window.dataChannels).forEach(dc => {
                if (dc && dc.readyState === 'open') {
                    try { dc.send(JSON.stringify({ event: 'chat', data: encrypted, msgId })); } catch(e){}
                }
            });
        }

        // Send over Supabase Broadcast channel
        if (typeof commsChannel !== 'undefined' && commsChannel) {
            try {
                commsChannel.send({ type: 'broadcast', event: 'chat', payload: { data: encrypted, msgId } });
            } catch(e) {}
        }
        if (typeof pushTacLog === 'function') pushTacLog(`OFFICER SITREP BROADCASTED TO COMMS CHAT (${Math.round(encrypted.length / 1024)} KB)`, 'SUCCESS');
    }

    // 2. Post to Global Wire Blog Feed if available
    if (typeof window.submitGlobalWirePost === 'function') {
        const wireText = `[ 🚓 FIRST RESPONDER SITREP • ${cardData.data.sceneStatus} ]\nUNIT: ${cardData.data.unitCallsign} | CAD: ${cardData.data.cadNumber || 'N/A'}\nINCIDENT: ${cardData.data.incidentType}\nNOTES: ${cardData.data.incidentNotes || 'None'}`;
        window.submitGlobalWirePost(wireText, lightImage, 'OFFICER SITREP');
    }

    // Reset and clear form fields & photos cleanly after transmit
    if (typeof window.clearOfficerForm === 'function') window.clearOfficerForm();
};

window.sendOfficerCardToComms = window.blogOfficerCardToWire;

// Generate Rendered Master Vertical Card HTML (Tall Cyber Navy & Gold Theme)
window.lastRenderedOfficerCard = null;
window.reworkCurrentOfficerCard = function() {
    if (window.lastRenderedOfficerCard) {
        if (typeof window.loadOfficerCardBackToEditor === 'function') {
            window.loadOfficerCardBackToEditor(window.lastRenderedOfficerCard);
        } else if (typeof window.renderOfficerForm === 'function') {
            window.renderOfficerForm(window.lastRenderedOfficerCard);
        }
    }
};

window.generateOfficerCardHTML = function(card) {
    window.lastRenderedOfficerCard = card;
    const data = card.officerData || card.data || (card.workstationData ? (card.workstationData.data || card.workstationData) : card);
    const parties = data.parties || [];
    const photos = data.scenePhotos || [];
    
    // Status Badge
    const normStatus = (data.sceneStatus || 'ACTIVE').toUpperCase().trim();
    let statusBadge = `<span style="background-color: #dc2626 !important; color: #ffffff !important; border: 1px solid #f87171 !important;" class="font-mono text-[9px] px-2.5 py-1 rounded font-black uppercase animate-pulse shadow">🔴 ACTIVE SCENE</span>`;
    if (normStatus === 'CONTAINED') {
        statusBadge = `<span style="background-color: #d97706 !important; color: #ffffff !important; border: 1px solid #fbbf24 !important;" class="font-mono text-[9px] px-2.5 py-1 rounded font-black uppercase shadow">🟡 CONTAINED</span>`;
    } else if (normStatus === 'SECURED') {
        statusBadge = `<span style="background-color: #059669 !important; color: #ffffff !important; border: 1px solid #34d399 !important;" class="font-mono text-[9px] px-2.5 py-1 rounded font-black uppercase shadow">🟢 SECURED</span>`;
    } else if (normStatus === 'ENROUTE') {
        statusBadge = `<span style="background-color: #2563eb !important; color: #ffffff !important; border: 1px solid #60a5fa !important;" class="font-mono text-[9px] px-2.5 py-1 rounded font-black uppercase shadow">🚙 ENROUTE</span>`;
    } else if (normStatus) {
        statusBadge = `<span style="background-color: #0284c7 !important; color: #ffffff !important; border: 1px solid #38bdf8 !important;" class="font-mono text-[9px] px-2.5 py-1 rounded font-black uppercase shadow">ℹ️ ${normStatus}</span>`;
    }

    // Incident Classification Info & Icon
    const incidentIcons = {
        'TRAFFIC ACCIDENT': '🚗',
        'CRIME SCENE': '🔍',
        'ACTIVE THREAT': '🚨',
        'SEARCH & RESCUE': '🌲',
        'HIGH-RISK WARRANT': '🛡️',
        'HAZMAT / FIRE': '🔥',
        'QUESTIONS': '🗺️'
    };
    const incType = (data.incidentType || 'TRAFFIC ACCIDENT').trim();
    const incIcon = incidentIcons[incType] || '📋';

    // Party Roster HTML
    const partiesHtml = parties.map(p => {
        const vData = p.vehicleData;
        let vPreview = '';
        if (vData) {
            const previewImg = vData.photoUrl 
                ? `<img src="${vData.photoUrl}" style="width: 70px; height: 46px; object-fit: cover; border-radius: 4px; border: 1px solid #0284c7;">`
                : (window.getVehicleSilhouetteSvg ? `<div style="width: 70px; height: 46px;">${window.getVehicleSilhouetteSvg(vData.bodyClass, '#38bdf8')}</div>` : '');
            vPreview = `
                <div style="background-color: #0b1329; border: 1px solid #0284c7; padding: 4px; border-radius: 6px; display: flex; align-items: center; gap: 8px; margin-top: 4px;">
                    ${previewImg}
                    <div style="font-size: 9px; line-height: 1.2;">
                        <div style="color: #38bdf8; font-weight: bold;">${vData.year} ${vData.make} ${vData.model} (${vData.bodyClass || 'SEDAN'})</div>
                        <div style="color: #94a3b8;">${vData.driveType || '2WD'} • ${vData.displacementL || ''} • ${vData.stolenStatus || 'CLEAR'}</div>
                    </div>
                </div>
            `;
        }

        // Distinct Party Status Badges
        const pStatus = (p.status || 'UNINJURED').toUpperCase().trim();
        let partyStatusBadge = `<span style="background-color: #064e3b !important; color: #6ee7b7 !important; border: 1px solid #10b981 !important;" class="font-mono text-[9px] font-black uppercase px-2 py-0.5 rounded shadow">✓ UNINJURED</span>`;
        if (pStatus === 'DETAINED') {
            partyStatusBadge = `<span style="background-color: #7f1d1d !important; color: #fca5a5 !important; border: 1px solid #ef4444 !important;" class="font-mono text-[9px] font-black uppercase px-2 py-0.5 rounded shadow">🔒 DETAINED</span>`;
        } else if (pStatus.includes('EMS') || pStatus.includes('TRANSPORT')) {
            partyStatusBadge = `<span style="background-color: #831843 !important; color: #f472b6 !important; border: 1px solid #ec4899 !important;" class="font-mono text-[9px] font-black uppercase px-2 py-0.5 rounded shadow">🚑 EMS TRANSPORTED</span>`;
        } else if (pStatus.includes('GOA') || pStatus.includes('FLED')) {
            partyStatusBadge = `<span style="background-color: #7c2d12 !important; color: #fdba74 !important; border: 1px solid #f97316 !important;" class="font-mono text-[9px] font-black uppercase px-2 py-0.5 rounded shadow">⚠️ G.O.A. (FLED)</span>`;
        } else if (pStatus !== 'UNINJURED') {
            partyStatusBadge = `<span style="background-color: #1e293b !important; color: #e2e8f0 !important; border: 1px solid #64748b !important;" class="font-mono text-[9px] font-black uppercase px-2 py-0.5 rounded shadow">${p.status}</span>`;
        }

        // Distinct Party Role Styling
        const pRole = (p.role || 'PARTY').toUpperCase().trim();
        let partyRoleColor = '#c084fc';
        let partyRolePrefix = '';
        if (pRole === 'SUSPECT') { partyRoleColor = '#f87171'; partyRolePrefix = '🚨 '; }
        else if (pRole === 'DRIVER') { partyRoleColor = '#38bdf8'; partyRolePrefix = '🚗 '; }
        else if (pRole === 'VICTIM') { partyRoleColor = '#f472b6'; partyRolePrefix = '🩹 '; }
        else if (pRole === 'WITNESS') { partyRoleColor = '#a3e635'; partyRolePrefix = '👁️ '; }
        else if (pRole === 'REPORTING PARTY') { partyRoleColor = '#c084fc'; partyRolePrefix = '📞 '; }

        return `
            <div style="background-color: #020617; border: 1px solid #1e293b;" class="p-2.5 rounded-lg text-xs space-y-1">
                <div class="flex justify-between items-center border-b border-slate-800 pb-1 flex-wrap gap-1">
                    <span style="color: ${partyRoleColor};" class="font-black uppercase text-[10.5px] tracking-wide">${partyRolePrefix}${p.role || 'PARTY'}: ${p.name || 'UNKNOWN'}</span>
                    ${partyStatusBadge}
                </div>
                <div class="grid grid-cols-2 gap-1.5 text-[10px] font-mono text-slate-300 pt-1">
                    <div><span class="text-slate-400 font-bold">PHONE:</span> ${p.phone || '--'}</div>
                    <div><span class="text-slate-400 font-bold">DL #:</span> ${p.license || '--'}</div>
                    <div class="col-span-2"><span class="text-slate-400 font-bold">VEHICLE / PLATE:</span> ${p.vehicle || '--'}</div>
                </div>
                ${vPreview}
            </div>
        `;
    }).join('');

    // Real Scene Photos Grid HTML (Up to 5 photos)
    const photosHtml = photos.length > 0 ? `
        <div style="background-color: #020617; border: 1px solid #1e293b;" class="p-2 rounded-lg">
            <div class="text-[9px] font-black text-cyan-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <i data-lucide="camera" class="w-3.5 h-3.5"></i> Scene Evidence Photos (${photos.length}/5)
            </div>
            <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                ${photos.map(pUrl => `
                    <div class="w-full h-20 rounded overflow-hidden border border-slate-700 bg-slate-950">
                        <img src="${pUrl}" class="w-full h-full object-cover">
                    </div>
                `).join('')}
            </div>
        </div>
    ` : '';

    return `
        <div style="background-color: #0b1329; border: 4px solid #38bdf8;" class="w-full max-w-2xl rounded-2xl p-4 text-slate-100 shadow-[0_0_40px_rgba(56,189,248,0.5)] font-sans relative overflow-y-auto max-h-[85vh] custom-scrollbar my-2 mx-auto space-y-3.5 text-left">
            <!-- Header Dossier Bar -->
            <div style="border-bottom: 2px solid rgba(56,189,248,0.4);" class="flex justify-between items-center pb-3 flex-wrap gap-2">
                <div class="flex items-center gap-2.5">
                    <span class="p-2 bg-blue-950 border border-cyan-400 rounded-xl text-cyan-400 shadow">
                        <i data-lucide="shield-alert" class="w-7 h-7 text-cyan-400"></i>
                    </span>
                    <div>
                        <div class="text-xs font-black text-cyan-300 uppercase tracking-widest flex items-center gap-1.5">
                            OFFICER SITREP DOSSIER <span class="text-[8px] bg-red-950 text-red-400 border border-red-500/60 px-1.5 py-0.5 rounded font-mono">FIRST RESPONDER</span>
                        </div>
                        <div class="text-[10px] font-mono text-slate-400">UNIT: ${data.unitCallsign || 'UNSPECIFIED'} | CAD: ${data.cadNumber || 'N/A'}</div>
                    </div>
                </div>
                <div class="flex items-center gap-2">
                    ${statusBadge}
                </div>
            </div>

            <!-- Incident Overview Sub-panel -->
            <div style="background-color: #0f172a; border: 1px solid #1e293b;" class="p-2.5 rounded-lg flex justify-between items-center flex-wrap gap-2">
                <div>
                    <span class="text-[9px] text-slate-400 font-bold uppercase block">Incident Classification</span>
                    <span class="text-xs font-black text-cyan-300 uppercase flex items-center gap-1">${incIcon} ${incType}</span>
                </div>
                <div class="text-right">
                    <span class="text-[9px] text-slate-400 font-bold uppercase block">TAC Radio Channel</span>
                    <span class="text-xs font-mono text-cyan-400 font-bold">${data.tacComms || 'UNSPECIFIED'}</span>
                </div>
            </div>

            <!-- Scene Location & Medevac LZ if recorded -->
            ${data.sceneGps ? `
            <div style="background-color: #022c22; border: 1px solid #059669;" class="p-2.5 rounded-lg text-xs font-mono space-y-1">
                <div class="flex justify-between items-center text-emerald-300 font-bold border-b border-emerald-900 pb-1">
                    <span class="flex items-center gap-1.5"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-emerald-400"></i> SCENE LOCATION & MEDEVAC LZ</span>
                    <span class="text-[9px] text-emerald-400">MGRS: ${data.sceneGps.mgrs || 'N/A'}</span>
                </div>
                <div class="text-[10px] text-slate-100 pt-0.5 space-y-0.5">
                    <div><span class="text-emerald-400 font-bold">ADDRESS:</span> ${data.sceneGps.streetLocation || 'N/A'}</div>
                    <div><span class="text-cyan-300 font-bold">CIVILIAN GPS:</span> ${Number(data.sceneGps.lat).toFixed(6)}, ${Number(data.sceneGps.lon).toFixed(6)} (<a href="https://www.google.com/maps?q=${Number(data.sceneGps.lat).toFixed(6)},${Number(data.sceneGps.lon).toFixed(6)}" target="_blank" class="text-cyan-400 underline font-bold">GOOGLE MAPS LINK</a>)</div>
                    <div><span class="text-amber-400 font-bold">ER / TRAUMA:</span> ${data.sceneGps.hospital ? (data.sceneGps.hospital.fullString || data.sceneGps.hospital.name) : (data.emsHospital || 'N/A')}</div>
                    <div><span class="text-cyan-400 font-bold">MEDEVAC LZ:</span> ${data.sceneGps.medevacLz?.dimensions || '100x100 FT'} • ${data.sceneGps.medevacLz?.slope || '< 5°'} • ${data.sceneGps.medevacLz?.approach || 'APPROACH INTO WIND'}</div>
                </div>
            </div>
            ` : ''}

            <!-- Crime Scene Layout Diagram (Slot 6) -->
            ${data.sketchImage ? `
            <div style="background-color: #020617; border: 1px solid #1e293b;" class="p-2 rounded-lg overflow-hidden">
                <div class="text-[9px] font-black text-cyan-400 uppercase tracking-wider mb-1 px-1 flex items-center gap-1">
                    <i data-lucide="pen-tool" class="w-3.5 h-3.5 text-cyan-400"></i> Crime Scene Tactical Diagram (Layout)
                </div>
                <img src="${data.sketchImage}" class="w-full h-44 object-contain rounded bg-slate-950 border border-slate-800">
            </div>
            ` : ''}

            <!-- Real Scene Photos Grid (Slots 1-5) -->
            ${photosHtml}

            <!-- Involved Parties Roster -->
            ${parties.length > 0 ? `
            <div class="space-y-1.5">
                <div class="text-[9.5px] font-black text-purple-300 uppercase tracking-wider flex items-center gap-1">
                    <i data-lucide="users" class="w-3.5 h-3.5 text-purple-400"></i> Involved Parties & Vehicles Roster (${parties.length})
                </div>
                <div class="space-y-2">
                    ${partiesHtml}
                </div>
            </div>
            ` : ''}

            <!-- First Aid & Vet Care Snapshot -->
            ${(data.firstAid && data.firstAid.length > 0) ? `
            <div class="space-y-1.5 mt-2">
                <div class="text-[9.5px] font-black text-pink-400 uppercase tracking-wider flex items-center gap-1">
                    <i data-lucide="heart-pulse" class="w-3.5 h-3.5 text-pink-500"></i> First Aid Patients (${data.firstAid.length})
                </div>
                <div class="space-y-2">
                    ${data.firstAid.map(fa => `
                    <div style="background-color: #0f172a; border: 1px solid #1e293b; border-left: 4px solid #f472b6;" class="p-2.5 rounded-lg text-xs space-y-2">
                        <div class="text-[9px] font-black text-pink-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                            <span><i data-lucide="user" class="w-3 h-3 inline-block"></i> ${fa.faType} PATIENT</span>
                            <span class="text-white">${fa.faEvac !== 'NONE' ? fa.faEvac + ' EVAC' : ''}</span>
                        </div>
                        <div class="grid grid-cols-2 gap-2 text-slate-300">
                            <div><span class="text-slate-400 font-bold block text-[9px] uppercase">Patient Name / Tag</span> ${fa.faName || 'UNKNOWN'}</div>
                            <div><span class="text-slate-400 font-bold block text-[9px] uppercase">Complaint & Vitals</span> ${fa.faVitals || 'N/A'}</div>
                            <div class="col-span-2"><span class="text-slate-400 font-bold block text-[9px] uppercase">Treatments & Meds Administered</span> ${fa.faTreatment || 'N/A'}</div>
                        </div>
                    </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <!-- HazMat Cargo Placards Snapshot -->
            ${(data.hazmat && data.hazmat.length > 0) ? `
            <div class="space-y-1.5 mt-2">
                <div class="text-[9.5px] font-black text-red-400 uppercase tracking-wider flex items-center gap-1">
                    <i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-red-500"></i> HazMat Cargo Placards (${data.hazmat.length})
                </div>
                <div class="space-y-2">
                    ${data.hazmat.map(hz => `
                    <div style="background-color: #0f172a; border: 1px solid #7f1d1d; border-left: 4px solid #ef4444;" class="p-2.5 rounded-lg text-xs space-y-1.5 flex items-center gap-3">
                        <div class="shrink-0">${window.renderHazMatDiamondSvg ? window.renderHazMatDiamondSvg(hz, 70) : ''}</div>
                        <div class="space-y-0.5 text-slate-300 flex-1">
                            <div class="text-[10.5px] font-black text-red-400 uppercase">UN ${hz.unCode}: ${hz.name}</div>
                            <div class="text-[9px] font-mono text-slate-400">CLASS ${hz.hazardClass} • GUIDE #${hz.guide}</div>
                            <div class="text-[9px] text-amber-300"><span class="font-bold">ISOLATION:</span> ${hz.isolation}</div>
                            <div class="text-[9px] text-slate-300"><span class="font-bold">PPE:</span> ${hz.ppe}</div>
                        </div>
                    </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <!-- Backup Units & Hospital Transport -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                <div style="background-color: #0f172a; border: 1px solid #1e293b;" class="p-2 rounded">
                    <span class="text-slate-400 font-bold block text-[9px] uppercase">Backup Units on Scene</span>
                    <span class="text-slate-200 font-bold">${data.backupUnits || 'NONE RECORDED'}</span>
                </div>
                <div style="background-color: #0f172a; border: 1px solid #1e293b;" class="p-2 rounded">
                    <span class="text-slate-400 font-bold block text-[9px] uppercase">EMS / Hospital Destination</span>
                    <span class="text-amber-300 font-bold">${data.emsHospital || 'NONE RECORDED'}</span>
                </div>
            </div>

            <!-- SITREP Master Observations -->
            ${data.incidentNotes ? `
            <div style="background-color: #0f172a; border-left: 4px solid #38bdf8;" class="p-3 rounded-lg text-xs text-slate-100 leading-relaxed font-sans">
                <div class="text-[9px] font-black text-cyan-400 uppercase tracking-wider mb-1">Master SITREP Observations</div>
                "${data.incidentNotes}"
            </div>
            ` : ''}

            <!-- Rework Card Action -->
            <div class="border-t border-slate-800 pt-3 flex justify-between items-center">
                <span class="text-[9px] font-mono text-slate-400">${new Date(card.timestamp || Date.now()).toLocaleString()}</span>
                <button type="button" onclick="window.reworkCurrentOfficerCard()" class="bg-cyan-950 text-cyan-300 hover:bg-cyan-900 border border-cyan-500/50 text-[10.5px] font-black px-3.5 py-1.5 rounded-lg uppercase tracking-wider flex items-center gap-1.5 shadow transition-colors cursor-pointer">
                    <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> REWORK THIS SITREP
                </button>
            </div>
        </div>
    `;
};
