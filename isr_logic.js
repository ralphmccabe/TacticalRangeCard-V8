/**
 * Tactical Range Card - Window 7: Tactical ISR & Multi-Feed Matrix Logic
 * Handles Drone feeds, Bodycams, Trail-Cams, Real Device Camera Broadcasts, and K9 Hound Telemetry
 */

(function() {
    'use strict';

    // Default Feed Registry
    const DEFAULT_FEEDS = [
        {
            id: 'feed-drone-1',
            type: 'drone',
            name: 'OVERHEAD DRONE (AIR-1)',
            source: 'DJI / Autel 4K Feed',
            resolution: '1080P 30FPS',
            battery: '84%',
            signal: '98%',
            status: 'ONLINE',
            hudMode: 'crosshair',
            placeholderColor: '#064e3b'
        },
        {
            id: 'feed-body-1',
            type: 'bodycam',
            name: 'LEAD BODYCAM (CHEST-RIG)',
            source: 'Player #1 Phone Cam',
            resolution: '720P 30FPS',
            battery: '91%',
            signal: '100%',
            status: 'ONLINE',
            hudMode: 'tactical',
            placeholderColor: '#1e3a8a'
        },
        {
            id: 'feed-body-2',
            type: 'bodycam',
            name: 'POINT SCOUT BODYCAM',
            source: 'Player #9 Phone Cam',
            resolution: '720P 30FPS',
            battery: '78%',
            signal: '92%',
            status: 'ONLINE',
            hudMode: 'tactical',
            placeholderColor: '#312e81'
        },
        {
            id: 'feed-base-c2',
            type: 'basecam',
            name: 'BASE C2 (COMMAND POST)',
            source: 'PC Command Desk Webcam',
            resolution: '1080P 30FPS',
            battery: 'AC PWR',
            signal: '100%',
            status: 'ONLINE',
            hudMode: 'crosshair',
            placeholderColor: '#0f172a'
        },
        {
            id: 'feed-trail-1',
            type: 'trailcam',
            name: 'NORTH FENCE TRAIL-CAM',
            source: 'Old Android on Fence Post',
            resolution: '1080P 15FPS',
            battery: '96% (Solar)',
            signal: '88%',
            status: 'ONLINE',
            hudMode: 'perimeter',
            placeholderColor: '#78350f'
        },
        {
            id: 'feed-trail-2',
            type: 'trailcam',
            name: 'DEER BLIND / FEEDER CAM',
            source: 'RTSP Remote Blind Cam',
            resolution: '1080P 15FPS',
            battery: '100% (Solar)',
            signal: '82%',
            status: 'ONLINE',
            hudMode: 'perimeter',
            placeholderColor: '#701a75'
        }
    ];

    // Default Hounds
    const DEFAULT_HOUNDS = [
        {
            id: 'dog-1',
            name: 'BUCK',
            role: 'LEAD HOUND',
            collarType: 'Garmin TT15',
            distance: '1.2 mi NW',
            speed: '14 MPH',
            heading: '315° NW',
            lat: 31.9542,
            lng: -102.1784,
            status: 'TRAILING',
            statusClass: 'bg-emerald-500 text-black'
        },
        {
            id: 'dog-2',
            name: 'BLUE',
            role: 'TRACKER',
            collarType: 'LoRa 915MHz',
            distance: '1.1 mi NW',
            speed: '12 MPH',
            heading: '310° NW',
            lat: 31.9538,
            lng: -102.1760,
            status: 'TRAILING',
            statusClass: 'bg-emerald-500 text-black'
        },
        {
            id: 'dog-3',
            name: 'DAISY',
            role: 'STRIKER',
            collarType: 'Phone-Beacon',
            distance: '2.3 mi N',
            speed: '0 MPH',
            heading: '005° N',
            lat: 31.9782,
            lng: -102.1691,
            status: 'TREE\'D ALERT 🚨',
            statusClass: 'bg-amber-400 text-black animate-pulse font-black'
        }
    ];

    let currentActiveFeedId = 'feed-drone-1';
    let currentOpMode = 'SQUAD'; // 'LONE' or 'SQUAD'
    let feeds = [...DEFAULT_FEEDS];
    let hounds = [...DEFAULT_HOUNDS];
    let isRecording = false;

    // Real Broadcasting State
    let activeMediaStream = null;
    let broadcastInterval = null;
    let isBroadcasting = false;
    let broadcastAudioCtx = null;
    let broadcastAudioProc = null;
    let viewerAudioCtx = null;
    let viewerAudioNextTime = 0;
    let broadcastRoleId = 'feed-body-1';
    let lastActiveStreamsList = [];
    let broadcastFacingMode = 'environment';
    let broadcastFps = 10;
    let deviceSensors = {
        battery: '95%',
        heading: '0° N',
        speed: '0 MPH',
        lat: 31.9542,
        lng: -102.1784
    };

    // Live Viewer State
    let viewerPollInterval = null;
    let lastReceivedFrame = null;
    let lastReceivedTelemetry = null;
    let feedTelemetry = {};
    window.feedTelemetry = feedTelemetry;
    let isMirroredToMain = false;

    // --- Tactical Mission Room State ---
    let currentMissionCode = 'ALPHA-1';
    try {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('mission')) {
            currentMissionCode = urlParams.get('mission').toUpperCase().trim();
            localStorage.setItem('trc_isr_mission', currentMissionCode);
        } else {
            const stored = localStorage.getItem('trc_isr_mission');
            if (stored) currentMissionCode = stored.toUpperCase().trim();
        }
    } catch(e) {}

    // --- Multi-Cam 2x2 Matrix Mode State ---
    let isMatrixGridMode = false;
    let userManuallySelectedFeed = false;

    // --- Screen WakeLock Management (Keeps bodycam/phone display awake during broadcast) ---
    let screenWakeLock = null;
    async function acquireScreenWakeLock() {
        try {
            if ('wakeLock' in navigator) {
                screenWakeLock = await navigator.wakeLock.request('screen');
                screenWakeLock.addEventListener('release', () => {
                    screenWakeLock = null;
                    console.log("[ISR] Screen WakeLock released");
                });
                console.log("[ISR] Screen WakeLock acquired: device display will stay active");
            }
        } catch (err) {
            console.warn("[ISR] Screen WakeLock error:", err);
        }
    }

    function releaseScreenWakeLock() {
        if (screenWakeLock) {
            try {
                screenWakeLock.release();
            } catch(e) {}
            screenWakeLock = null;
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && isBroadcasting) {
            acquireScreenWakeLock();
        }
    });

    // --- Device Sensor Listeners ---
    function initDeviceSensors() {
        // Battery Status
        if (navigator.getBattery) {
            navigator.getBattery().then(bat => {
                const updateBat = () => {
                    deviceSensors.battery = `${Math.round(bat.level * 100)}%${bat.charging ? ' (CHG)' : ''}`;
                };
                updateBat();
                bat.addEventListener('levelchange', updateBat);
                bat.addEventListener('chargingchange', updateBat);
            }).catch(() => {});
        }

        // Compass / Orientation
        if (window.DeviceOrientationEvent) {
            window.addEventListener('deviceorientation', (e) => {
                if (e.alpha !== null && e.alpha !== undefined) {
                    const deg = Math.round(e.alpha);
                    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
                    const dir = dirs[Math.round(deg / 45) % 8];
                    deviceSensors.heading = `${deg}° ${dir}`;
                }
            }, true);
        }

        // GPS Geolocation (Instant Query + Continuous Watch)
        if (navigator.geolocation) {
            const onPos = (pos) => {
                deviceSensors.lat = pos.coords.latitude;
                deviceSensors.lng = pos.coords.longitude;
                if (pos.coords.speed !== null && pos.coords.speed !== undefined) {
                    const mph = Math.round(pos.coords.speed * 2.23694);
                    deviceSensors.speed = `${mph} MPH`;
                }
            };
            try {
                navigator.geolocation.getCurrentPosition(onPos, () => {}, { enableHighAccuracy: false, timeout: 6000 });
                navigator.geolocation.watchPosition(onPos, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
            } catch(e) {}
        }
    }

    // --- Switch Active Feed ---
    window.switchIsrFeed = function(feedId, isAutoSwitch = false) {
        if (!isAutoSwitch) {
            userManuallySelectedFeed = true;
            unlockViewerAudio();
        }
        currentActiveFeedId = feedId;
        const feed = feeds.find(f => f.id === feedId) || feeds[0];

        // Clear stale frame from previous camera, then seed from cloud stream if new camera is live
        lastReceivedFrame = null;
        lastReceivedTelemetry = null;
        const cloudSeed = getCloudStream(feedId);
        if (cloudSeed && cloudSeed.image) {
            lastReceivedFrame = cloudSeed.image;
            lastReceivedTelemetry = cloudSeed.telemetry || {};
        }
        
        const titleEl = document.getElementById('isr-active-cam-title');
        const teleEl = document.getElementById('isr-active-telemetry');
        const badgeEl = document.getElementById('isr-active-source-badge');

        if (titleEl) titleEl.textContent = feed.name;
        if (teleEl) teleEl.textContent = `${feed.resolution} • BAT: ${feed.battery} • SIGNAL: ${feed.signal}`;
        if (badgeEl) badgeEl.textContent = feed.source;

        // Highlight selected feed card
        document.querySelectorAll('.isr-feed-card').forEach(card => {
            if (card.dataset.feedId === feedId) {
                card.classList.add('border-emerald-400', 'ring-2', 'ring-emerald-400/50', 'bg-emerald-950/40');
                card.classList.remove('border-slate-800', 'bg-slate-900/80');
            } else {
                card.classList.remove('border-emerald-400', 'ring-2', 'ring-emerald-400/50', 'bg-emerald-950/40');
                card.classList.add('border-slate-800', 'bg-slate-900/80');
            }
        });

        if (isMirroredToMain) {
            const topLabel = document.getElementById('feed-label-source');
            if (topLabel) topLabel.textContent = `SQUAD ISR: ${feed.name}`;
        }

        if (!isAutoSwitch && isMatrixGridMode) {
            window.toggleIsrMatrixView();
            return;
        }

        // Trigger immediate render
        renderCurrentActiveView();
        if (!isAutoSwitch) {
            showToast(`📺 VIEWING: ${feed.name.toUpperCase()}`);
        }
    };

    // --- Broadcast Modal Tab Switcher ---
    window.switchBroadcastModalTab = function(tab) {
        const btnBroadcast = document.getElementById('isr-tab-btn-broadcast');
        const btnRemote = document.getElementById('isr-tab-btn-remote');
        const formBox = document.getElementById('isr-broadcast-form-container');
        const guideBox = document.getElementById('isr-broadcast-pc-guide');

        if (tab === 'remote') {
            if (btnRemote) {
                btnRemote.className = "flex-1 py-2 px-3 text-center font-black text-[11px] uppercase tracking-wider rounded-t border-b-2 border-cyan-400 text-cyan-300 bg-cyan-950/60 transition-all cursor-pointer";
            }
            if (btnBroadcast) {
                btnBroadcast.className = "flex-1 py-2 px-3 text-center font-black text-[11px] uppercase tracking-wider rounded-t border-b-2 border-transparent text-slate-400 hover:text-white bg-slate-900/60 transition-all cursor-pointer";
            }
            if (guideBox) guideBox.classList.remove('hidden');
            if (formBox) formBox.classList.add('hidden');
        } else {
            if (btnBroadcast) {
                btnBroadcast.className = "flex-1 py-2 px-3 text-center font-black text-[11px] uppercase tracking-wider rounded-t border-b-2 border-cyan-400 text-cyan-300 bg-cyan-950/60 transition-all cursor-pointer";
            }
            if (btnRemote) {
                btnRemote.className = "flex-1 py-2 px-3 text-center font-black text-[11px] uppercase tracking-wider rounded-t border-b-2 border-transparent text-slate-400 hover:text-white bg-slate-900/60 transition-all cursor-pointer";
            }
            if (formBox) formBox.classList.remove('hidden');
            if (guideBox) guideBox.classList.add('hidden');
        }
        if (window.lucide) window.lucide.createIcons();
    };

    // Helper to generate role-specific QR code
    window.generateQrForRole = function(roleId) {
        const host = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? '192.168.12.112' : location.hostname;
        const targetUrl = `https://${host}:8443/?role=${encodeURIComponent(roleId)}&mission=${encodeURIComponent(currentMissionCode)}`;
        const qrImg = document.getElementById('isr-phone-qr-img');
        const phoneLink = document.getElementById('isr-phone-connect-url');
        if (qrImg) qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(targetUrl)}`;
        if (phoneLink) {
            phoneLink.href = targetUrl;
            phoneLink.textContent = targetUrl;
        }
        showToast(`📲 QR CODE & LINK UPDATED FOR: ${roleId.replace('feed-', '').toUpperCase()}`);
    };

    window.onBroadcastRoleChange = function() {
        const roleSelect = document.getElementById('isr-broadcast-role-select');
        const sourceBox = document.getElementById('isr-broadcast-source-box');
        const facingSelect = document.getElementById('isr-broadcast-facing-select');
        const warnBox = document.getElementById('isr-broadcast-role-warning');
        const warnText = document.getElementById('isr-broadcast-role-warning-text');
        const role = roleSelect ? roleSelect.value : 'feed-base-c2';

        if (role === 'feed-base-c2') {
            if (sourceBox) sourceBox.classList.remove('hidden');
            if (facingSelect) facingSelect.value = 'user';
        } else {
            if (sourceBox) sourceBox.classList.add('hidden');
            if (facingSelect) facingSelect.value = (role === 'feed-body-2' && /CrOS/i.test(navigator.userAgent)) ? 'user' : 'environment';
        }

        // Check if selected role is currently in use by another device
        if (warnBox && warnText) {
            const inUseByOther = (lastActiveStreamsList || []).some(s => s.feedId === role && (!isBroadcasting || broadcastRoleId !== role));
            if (inUseByOther) {
                const roleNames = {
                    'feed-base-c2': 'Base C2 Command (PC)',
                    'feed-body-1': 'Lead Bodycam (Phone #1)',
                    'feed-body-2': 'Point Scout (Chromebook / Phone #2)',
                    'feed-drone-1': 'Air-1 Drone'
                };
                warnText.innerHTML = `<strong>CHANNEL IN USE:</strong> ${roleNames[role] || role} is already streaming live from another squad device! Broadcasting here will overwrite their feed. Recommended: Select an available channel (e.g. POINT SCOUT).`;
                warnBox.classList.remove('hidden');
            } else {
                warnBox.classList.add('hidden');
            }
        }
    };

    async function populateCameraDeviceDropdown() {
        const select = document.getElementById('isr-broadcast-device-select');
        if (!select || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter(d => d.kind === 'videoinput');
            if (videoDevices.length === 0) return;

            select.innerHTML = '';
            const ghostKeywords = ['phone', 'link', 'virtual', 's25', 'galaxy', 'droidcam', 'iriun', 'epoccam', 'obs'];
            let autoChosen = false;

            videoDevices.forEach((dev, idx) => {
                const opt = document.createElement('option');
                opt.value = dev.deviceId;
                const lbl = dev.label || `Camera ${idx + 1}`;
                const isGhost = ghostKeywords.some(k => lbl.toLowerCase().includes(k));

                if (isGhost) {
                    opt.textContent = `⚠️ ${lbl} (Ghost / Phone Link - Offline)`;
                } else {
                    opt.textContent = `📷 ${lbl} (Physical Hardware)`;
                    if (!autoChosen) {
                        opt.selected = true;
                        autoChosen = true;
                    }
                }
                select.appendChild(opt);
            });
        } catch(e) {}
    }

    window.onBroadcastSourceTypeChange = function() {
        const srcType = document.getElementById('isr-broadcast-source-type')?.value;
        const facingBox = document.getElementById('isr-broadcast-facing-box');
        if (facingBox) {
            if (srcType === 'screen') {
                facingBox.classList.add('hidden');
            } else {
                facingBox.classList.remove('hidden');
            }
        }
    };

    // --- Broadcast Setup Modal Controls ---
    window.openBroadcastSetupModal = async function(roleHint) {
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
        const isChromeOS = /CrOS/i.test(navigator.userAgent);
        const host = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? '192.168.12.112' : location.hostname;

        // Query URL parameters for explicit role assignment
        const urlParams = new URLSearchParams(window.location.search);
        let requestedRole = (typeof roleHint === 'string' ? roleHint : '') || urlParams.get('role') || urlParams.get('feed');
        if (requestedRole) {
            requestedRole = requestedRole.toLowerCase().trim();
            if (['scout', 'point', 'body-2', 'feed-body-2', 'chromebook', 'player9'].includes(requestedRole)) requestedRole = 'feed-body-2';
            else if (['lead', 'phone', 'body-1', 'feed-body-1', 'player1'].includes(requestedRole)) requestedRole = 'feed-body-1';
            else if (['c2', 'base', 'pc', 'command', 'feed-base-c2'].includes(requestedRole)) requestedRole = 'feed-base-c2';
            else if (['drone', 'air-1', 'feed-drone-1'].includes(requestedRole)) requestedRole = 'feed-drone-1';
            else if (['trail-1', 'fence', 'feed-trail-1'].includes(requestedRole)) requestedRole = 'feed-trail-1';
            else if (['trail-2', 'blind', 'feeder', 'feed-trail-2'].includes(requestedRole)) requestedRole = 'feed-trail-2';
        }

        // Fetch fresh active streams from server to avoid squad collision
        try {
            const actRes = await fetch(`/api/isr_active?missionId=${encodeURIComponent(currentMissionCode)}`);
            if (actRes.ok) {
                const actData = await actRes.json();
                lastActiveStreamsList = actData.activeStreams || [];
            }
        } catch(e) {}

        const activeList = lastActiveStreamsList || [];
        const inUseByOthers = activeList
            .filter(s => (!isBroadcasting || s.feedId !== broadcastRoleId))
            .map(s => s.feedId);

        // Auto-select optimal conflict-free role
        let targetRole = requestedRole;
        if (!targetRole) {
            if (isChromeOS) {
                // Chromebook is a scout station: default to Point Scout (feed-body-2)
                if (!inUseByOthers.includes('feed-body-2')) {
                    targetRole = 'feed-body-2';
                } else if (!inUseByOthers.includes('feed-body-1')) {
                    targetRole = 'feed-body-1';
                } else if (!inUseByOthers.includes('feed-base-c2')) {
                    targetRole = 'feed-base-c2';
                } else {
                    targetRole = 'feed-drone-1';
                }
            } else if (isMobile) {
                // Mobile phone: default to Lead Bodycam (feed-body-1)
                if (!inUseByOthers.includes('feed-body-1')) {
                    targetRole = 'feed-body-1';
                } else if (!inUseByOthers.includes('feed-body-2')) {
                    targetRole = 'feed-body-2';
                } else {
                    targetRole = 'feed-drone-1';
                }
            } else {
                // Desktop PC: If Base C2 is free, pick Base C2. If in use by another PC, default to Point Scout!
                if (!inUseByOthers.includes('feed-base-c2')) {
                    targetRole = 'feed-base-c2';
                } else if (!inUseByOthers.includes('feed-body-2')) {
                    targetRole = 'feed-body-2';
                } else {
                    targetRole = 'feed-body-1';
                }
            }
        }

        // Decorate role options with live status badges
        const roleLabels = {
            'feed-base-c2': '💻 BASE C2 (Command Post PC Webcam / Screen)',
            'feed-body-1': '🦺 LEAD BODYCAM (Player #1 - Chest Rig Phone)',
            'feed-body-2': '🎯 POINT SCOUT BODYCAM (Player #9 - Pack / Chromebook)',
            'feed-trail-1': '🌲 NORTH FENCE TRAIL-CAM (Solar Fence Post Phone)',
            'feed-trail-2': '🦌 DEER BLIND / FEEDER CAM (Blind Window Phone)',
            'feed-drone-1': '🚁 OVERHEAD DRONE (AIR-1 Relay)'
        };

        const roleSelect = document.getElementById('isr-broadcast-role-select');
        if (roleSelect) {
            Array.from(roleSelect.options).forEach(opt => {
                const base = roleLabels[opt.value] || opt.textContent.split(' [')[0];
                if (isBroadcasting && broadcastRoleId === opt.value) {
                    opt.textContent = `${base} [🟢 CURRENTLY BROADCASTING]`;
                } else if (inUseByOthers.includes(opt.value)) {
                    opt.textContent = `${base} [🔴 IN USE BY SQUAD]`;
                } else {
                    opt.textContent = `${base} [🟢 AVAILABLE]`;
                }
            });
            if (targetRole) {
                roleSelect.value = targetRole;
            }
        }

        window.generateQrForRole(targetRole || 'feed-body-1');
        window.onBroadcastRoleChange();

        // Populate physical camera hardware dropdown (filters out ghost phones)
        populateCameraDeviceDropdown();

        // Default to broadcast tab
        window.switchBroadcastModalTab('broadcast');

        const m = document.getElementById('modal-isr-broadcast');
        if (m) {
            m.style.setProperty('display', 'flex', 'important');
            m.style.setProperty('z-index', '100000070', 'important');
            m.classList.remove('hidden');
        }

        const isSecure = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        const httpsWarn = document.getElementById('isr-broadcast-https-warn');
        if (httpsWarn) {
            if (!isSecure) {
                httpsWarn.classList.remove('hidden');
                const link = document.getElementById('isr-broadcast-https-link');
                if (link) {
                    const secureUrl = `https://${location.hostname}:8443/`;
                    link.href = secureUrl;
                    link.textContent = `SWITCH TO SECURE CAMERA PORT (8443): ${secureUrl}`;
                }
            } else {
                httpsWarn.classList.add('hidden');
            }
        }

        if (window.lucide) window.lucide.createIcons();
    };

    window.closeBroadcastSetupModal = function() {
        const m = document.getElementById('modal-isr-broadcast');
        if (m) {
            m.style.setProperty('display', 'none', 'important');
            m.classList.add('hidden');
        }
    };

    // --- Start Broadcasting From Local Device Camera or Screen ---
    window.startLocalBroadcasting = async function() {
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
        const roleSelect = document.getElementById('isr-broadcast-role-select');
        const facingSelect = document.getElementById('isr-broadcast-facing-select');
        const srcTypeSelect = document.getElementById('isr-broadcast-source-type');

        if (roleSelect) broadcastRoleId = roleSelect.value;
        if (facingSelect) broadcastFacingMode = facingSelect.value;
        const sourceType = srcTypeSelect ? srcTypeSelect.value : 'camera';

        if (!navigator.mediaDevices) {
            const secureUrl = `https://${location.hostname}:8443/`;
            alert(`⚠️ BROWSER SECURITY NOTICE:

Camera & Display APIs require a secure context.

Please open:
${secureUrl}`);
            return;
        }

        window.closeBroadcastSetupModal();

        try {
            // Stop existing broadcast stream if any
            if (activeMediaStream) {
                activeMediaStream.getTracks().forEach(t => t.stop());
            }

            let stream = null;

            if (sourceType === 'screen' && !isMobile) {
                if (!navigator.mediaDevices.getDisplayMedia) {
                    alert("⚠️ Screen capture is not supported by your current browser.");
                    return;
                }
                try {
                    stream = await navigator.mediaDevices.getDisplayMedia({
                        video: {
                            displaySurface: 'monitor',
                            frameRate: { ideal: 10, max: 15 }
                        },
                        audio: false
                    });
                    if (stream && stream.getVideoTracks().length > 0) {
                        stream.getVideoTracks()[0].addEventListener('ended', () => {
                            window.stopLocalBroadcasting();
                        });
                    }
                } catch(err) {
                    if (err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
                        console.error('Screen capture error:', err);
                    }
                    return;
                }
            } else {
                try {
                    const devSelect = document.getElementById('isr-broadcast-device-select');
                    const targetDevId = devSelect && devSelect.value && devSelect.value !== 'auto' ? devSelect.value : null;

                    let constraints;
                    if (isMobile) {
                        constraints = {
                            video: {
                                facingMode: { ideal: broadcastFacingMode },
                                width: { ideal: 640 },
                                height: { ideal: 480 }
                            },
                            audio: false
                        };
                    } else if (targetDevId) {
                        // Explicitly target selected physical webcam deviceId to bypass ghost phone links
                        constraints = {
                            video: {
                                deviceId: { exact: targetDevId },
                                width: { ideal: 640 },
                                height: { ideal: 480 }
                            },
                            audio: false
                        };
                    } else {
                        constraints = {
                            video: {
                                width: { ideal: 640 },
                                height: { ideal: 480 }
                            },
                            audio: false
                        };
                    }
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({
                            video: constraints.video,
                            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
                        });
                    } catch(eAudio) {
                        try {
                            stream = await navigator.mediaDevices.getUserMedia(constraints);
                        } catch(eExact) {
                            if (targetDevId) {
                                // Retry with ideal deviceId
                                stream = await navigator.mediaDevices.getUserMedia({
                                    video: { deviceId: { ideal: targetDevId }, width: { ideal: 640 }, height: { ideal: 480 } },
                                    audio: true
                                }).catch(() => navigator.mediaDevices.getUserMedia({
                                    video: { deviceId: { ideal: targetDevId }, width: { ideal: 640 }, height: { ideal: 480 } },
                                    audio: false
                                }));
                            } else {
                                throw eExact;
                            }
                        }
                    }
                } catch(e1) {
                    console.warn("Primary broadcast camera constraint failed, falling back to video: true", e1);
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                    } catch(e2) {
                        if (e2.name === 'NotReadableError' || e2.name === 'TrackStartError') {
                            alert("⚠️ PC WEBCAM IS CURRENTLY IN USE BY ANOTHER APP:\n\nWindows Settings or the Windows Camera app is holding your webcam preview.\n\nPlease close the Windows Settings / Troubleshooting camera window and try again!");
                        } else if (e2.name === 'NotAllowedError' || e2.name === 'PermissionDeniedError') {
                            alert("⚠️ CAMERA ACCESS BLOCKED:\n\nPlease click the lock or camera icon in your browser URL bar and click 'Allow' to grant camera access.");
                        } else {
                            alert(`⚠️ WEBCAM ACCESS ERROR: ${e2.message || e2.name}`);
                        }
                        throw e2;
                    }
                }
            }

            activeMediaStream = stream;
            isBroadcasting = true;

            // Acquire Screen WakeLock so device stays on
            acquireScreenWakeLock();

            let video = document.getElementById('isr-broadcaster-video');
            if (!video) {
                video = document.createElement('video');
                video.id = 'isr-broadcaster-video';
                video.setAttribute('autoplay', '');
                video.setAttribute('playsinline', '');
                video.setAttribute('webkit-playsinline', '');
                video.muted = true;
                video.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;opacity:0.01;pointer-events:none;';
                document.body.appendChild(video);
            }
            video.srcObject = stream;
            await video.play();

            // Create offscreen canvas for frame capture
            let captureCanvas = document.getElementById('isr-broadcaster-canvas');
            if (!captureCanvas) {
                captureCanvas = document.createElement('canvas');
                captureCanvas.id = 'isr-broadcaster-canvas';
                captureCanvas.width = 480;
                captureCanvas.height = 360;
                captureCanvas.style.display = 'none';
                document.body.appendChild(captureCanvas);
            }
            const captureCtx = captureCanvas.getContext('2d');

            // Show floating broadcasting HUD on this device
            showBroadcastingHud(broadcastRoleId);

            // Start live microphone audio capture & relay (if mic track available)
            startBroadcastMicRelay(stream, broadcastRoleId);

            // Transmit frames periodically (with in-flight guard to prevent connection pool saturation)
            if (broadcastInterval) clearInterval(broadcastInterval);
            const intervalMs = Math.round(1000 / broadcastFps);
            let isBroadcastPostInFlight = false;

            broadcastInterval = setInterval(() => {
                if (!isBroadcasting || !video || video.readyState < 2) return;

                captureCtx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);
                const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.55);

                const isC2 = broadcastRoleId === 'feed-base-c2';
                const isScout = broadcastRoleId === 'feed-body-2';
                let bLat = deviceSensors.lat;
                let bLng = deviceSensors.lng;

                if (!bLat || !bLng || isNaN(parseFloat(bLat))) {
                    if (isScout) {
                        // Point Scout flank separation offset from Lead Bodycam or Map Center
                        if (feedTelemetry['feed-body-1'] && !isNaN(parseFloat(feedTelemetry['feed-body-1'].lat))) {
                            bLat = parseFloat(feedTelemetry['feed-body-1'].lat) - 0.00045;
                            bLng = parseFloat(feedTelemetry['feed-body-1'].lng) + 0.00045;
                        } else if (window.orbitalMap && typeof window.orbitalMap.getCenter === 'function') {
                            const c = window.orbitalMap.getCenter();
                            bLat = c.lat - 0.00045;
                            bLng = c.lng + 0.00045;
                        } else {
                            bLat = 31.9494;
                            bLng = -102.1693;
                        }
                    } else if (isC2) {
                        if (window.orbitalMap && typeof window.orbitalMap.getCenter === 'function') {
                            const c = window.orbitalMap.getCenter();
                            bLat = c.lat;
                            bLng = c.lng;
                        } else if (feedTelemetry['feed-body-1'] && !isNaN(parseFloat(feedTelemetry['feed-body-1'].lat))) {
                            bLat = parseFloat(feedTelemetry['feed-body-1'].lat) + 0.00035;
                            bLng = parseFloat(feedTelemetry['feed-body-1'].lng) + 0.00035;
                        } else {
                            bLat = 31.9498;
                            bLng = -102.1697;
                        }
                    }
                }

                const roleLabel = isC2 ? 'BASE C2 COMMAND' : (isScout ? 'POINT SCOUT BODYCAM' : 'LEAD BODYCAM');
                const roleType = isC2 ? 'BASE_C2' : (isScout ? 'POINT_SCOUT' : 'FIELD_OPERATOR');

                const payload = {
                    missionId: currentMissionCode,
                    feedId: broadcastRoleId,
                    image: dataUrl,
                    telemetry: {
                        battery: isC2 ? '100% (AC)' : (deviceSensors.battery || '100%'),
                        heading: isC2 ? '000° N (C2)' : (deviceSensors.heading || '000° N'),
                        speed: isC2 ? '0.0 MPH' : (deviceSensors.speed || '0.0 MPH'),
                        lat: bLat,
                        lng: bLng,
                        role: roleType,
                        label: roleLabel,
                        fps: `${broadcastFps} FPS`
                    }
                };
                feedTelemetry[broadcastRoleId] = payload.telemetry;
                publishCloudIsrFrame(payload);
                // POST to local server (if running locally, skip if previous POST is still in flight)
                if (!isBroadcastPostInFlight) {
                    isBroadcastPostInFlight = true;
                    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                    const tid = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
                    fetch('/api/isr_frame', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        signal: ctrl ? ctrl.signal : undefined
                    }).catch(() => {}).finally(() => {
                        if (tid) clearTimeout(tid);
                        isBroadcastPostInFlight = false;
                    });
                }
            }, intervalMs);

            showToast(`🟢 BROADCASTING LIVE AS ${broadcastRoleId.toUpperCase()}!`);

            // If not in 2x2 matrix mode and not Base C2 on PC, switch to this feed
            if (broadcastRoleId !== 'feed-base-c2' && !isMatrixGridMode) {
                window.switchIsrFeed(broadcastRoleId);
            } else if (isMatrixGridMode) {
                renderCurrentActiveView();
            }

        } catch (err) {
            console.error('Camera access error:', err);
            showToast(`⚠️ CAMERA ACCESS ERROR: ${err.message || 'Permission denied'}`);
        }
    };

    // --- Stop Broadcasting ---
    window.stopLocalBroadcasting = function() {
        isBroadcasting = false;
        stopBroadcastMicRelay();
        releaseScreenWakeLock();
        if (broadcastInterval) {
            clearInterval(broadcastInterval);
            broadcastInterval = null;
        }
        if (activeMediaStream) {
            activeMediaStream.getTracks().forEach(t => t.stop());
            activeMediaStream = null;
        }
        const video = document.getElementById('isr-broadcaster-video');
        if (video) video.srcObject = null;

        const hud = document.getElementById('isr-broadcasting-hud');
        if (hud) hud.classList.add('hidden');

        // Notify relay server & cloud channel that stream has ended
        if (broadcastRoleId) {
            publishCloudIsrStop(broadcastRoleId);
            fetch(`/api/isr_stop?missionId=${encodeURIComponent(currentMissionCode)}&feedId=${encodeURIComponent(broadcastRoleId)}`, { method: 'POST' }).catch(() => {});
        }

        const broadcastBtn = document.getElementById('isr-live-cam-toggle-btn');
        if (broadcastBtn) {
            broadcastBtn.style.background = 'linear-gradient(135deg, #06b6d4, #10b981) !important';
            broadcastBtn.style.border = '2px solid #22d3ee !important';
            broadcastBtn.style.boxShadow = '0 0 20px rgba(6,182,212,0.8) !important';
            broadcastBtn.innerHTML = '<i data-lucide="smartphone" class="w-4 h-4 text-black shrink-0"></i> <span>📱 BROADCAST FROM PHONE</span>';
            broadcastBtn.onclick = () => window.openBroadcastSetupModal();
            if (window.lucide) window.lucide.createIcons();
        }

        showToast('⏹️ CAMERA TRANSMISSION TERMINATED');
        renderCurrentActiveView();
    };

    // Dedicated function to stop and disconnect ONLY this device's active broadcast or local stream
    window.stopActiveIsrFeed = async function() {
        let stoppedOwn = false;
        if (isBroadcasting) {
            window.stopLocalBroadcasting();
            stoppedOwn = true;
        }
        if (customStreamInterval) {
            stopCustomStreamConnector();
            stoppedOwn = true;
        }

        if (stoppedOwn) {
            renderCurrentActiveView();
            return;
        }

        // If viewer (not broadcasting), clear local view and any stale relay buffer for ONLY this single feed
        delete cloudStreams[currentActiveFeedId];
        try {
            await fetch(`/api/isr_stop?missionId=${encodeURIComponent(currentMissionCode)}&feedId=${encodeURIComponent(currentActiveFeedId)}`, { method: 'POST' });
        } catch(e) {}
        const feed = feeds.find(f => f.id === currentActiveFeedId);
        if (feed) {
            feed.isOnline = false;
            feed.currentImg = null;
        }
        lastReceivedFrame = null;
        lastReceivedTelemetry = null;
        renderCurrentActiveView();
        showToast(`🛑 FEED STOPPED: ${currentActiveFeedId.replace('feed-', '').toUpperCase()}`);
    };

    // Stop a specific single feed from 2x2 tile or control
    window.stopSpecificIsrFeed = async function(feedId) {
        if (feedId === 'feed-drone-1') {
            stopCustomStreamConnector();
        }
        if (isBroadcasting && feedId === broadcastRoleId) {
            window.stopLocalBroadcasting();
        }
        if (feedId === currentActiveFeedId) {
            lastReceivedFrame = null;
            lastReceivedTelemetry = null;
        }
        publishCloudIsrStop(feedId);
        try {
            await fetch(`/api/isr_stop?missionId=${encodeURIComponent(currentMissionCode)}&feedId=${encodeURIComponent(feedId)}`, { method: 'POST' });
        } catch(e) {}

        const feed = feeds.find(f => f.id === feedId);
        if (feed) {
            feed.isOnline = false;
            feed.currentImg = null;
        }
        const quadFeedIds = ['feed-drone-1', 'feed-body-1', 'feed-body-2', 'feed-base-c2', 'feed-trail-1', 'feed-trail-2'];
        const qIdx = quadFeedIds.indexOf(feedId);
        if (qIdx !== -1) {
            const qLiveBadge = document.getElementById(`isr-quad-live-${qIdx + 1}`);
            if (qLiveBadge) qLiveBadge.classList.add('hidden');
            const qCanvas = document.getElementById(`isr-quad-canvas-${qIdx + 1}`);
            if (qCanvas) {
                const qCtx = qCanvas.getContext('2d');
                if (qCtx) {
                    qCanvas.width = 320;
                    qCanvas.height = 240;
                    qCtx.fillStyle = '#090d16';
                    qCtx.fillRect(0, 0, 320, 240);
                    qCtx.fillStyle = '#64748b';
                    qCtx.font = 'bold 11px monospace';
                    qCtx.textAlign = 'center';
                    qCtx.fillText('STANDBY / NO SIGNAL', 160, 125);
                }
            }
        }
        showToast(`🛑 FEED TERMINATED: ${feed ? feed.name.toUpperCase() : feedId.toUpperCase()}`);
        if (typeof window.pushTacLog === 'function') {
            window.pushTacLog(`ISR FEED STOPPED: ${feed ? feed.name : feedId}`, "WARN");
        }
        renderCurrentActiveView();
    };

    function showBroadcastingHud(roleId) {
        let hud = document.getElementById('isr-broadcasting-hud');
        if (hud) {
            hud.classList.remove('hidden');
            const lbl = document.getElementById('isr-broadcasting-hud-label');
            if (lbl) lbl.textContent = `🔴 LIVE: ${roleId.replace('feed-', '').toUpperCase()}`;
        }
    }

    // --- Viewer Frame Poller ---
    let pollTick = 0;

    // --- Mission Room Manager Functions ---
    window.openMissionRoomModal = function() {
        const modal = document.getElementById('modal-isr-mission-room');
        if (!modal) return;
        const input = document.getElementById('isr-mission-code-input');
        if (input) input.value = currentMissionCode;
        const disp = document.getElementById('isr-mission-code-display');
        if (disp) disp.textContent = currentMissionCode;
        ensureIsrCloudChannel(currentMissionCode);
        updateMissionRoomModalQr();
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        if (window.lucide) window.lucide.createIcons();
    };

    window.closeMissionRoomModal = function() {
        const modal = document.getElementById('modal-isr-mission-room');
        if (modal) {
            modal.classList.add('hidden');
            modal.style.display = 'none';
        }
    };

    window.setMissionCode = function(newCode) {
        if (!newCode) return;
        currentMissionCode = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        localStorage.setItem('trc_isr_mission', currentMissionCode);

        // Update label in Window 7 header
        const lbl = document.getElementById('isr-mission-label');
        if (lbl) lbl.textContent = `ROOM: ${currentMissionCode}`;
        ensureIsrCloudChannel(currentMissionCode);

        // Sync to Window 5 Comms passcode
        const commsCode = document.getElementById('comms-passcode');
        if (commsCode) commsCode.value = currentMissionCode;

        const disp = document.getElementById('isr-mission-code-display');
        if (disp) disp.textContent = currentMissionCode;
        ensureIsrCloudChannel(currentMissionCode);

        updateMissionRoomModalQr();
        showToast(`🔑 CONNECTED TO MISSION ROOM: ${currentMissionCode}`);
        if (typeof window.pushTacLog === 'function') {
            window.pushTacLog(`MISSION ROOM JOINED: ${currentMissionCode}`, "SUCCESS");
        }

        window.closeMissionRoomModal();
        renderCurrentActiveView();
    };

    window.applyMissionCodeFromInput = function() {
        const input = document.getElementById('isr-mission-code-input');
        if (input && input.value) {
            window.setMissionCode(input.value);
        }
    };

    function updateMissionRoomModalQr() {
        const qrImg = document.getElementById('isr-mission-qr-img');
        const host = location.hostname || '192.168.12.112';
        const fullUrl = `https://${host}:8443/?mission=${encodeURIComponent(currentMissionCode)}`;
        if (qrImg) {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(fullUrl)}`;
        }
    }

    window.copyMissionShareLink = function() {
        const host = location.hostname || '192.168.12.112';
        const fullUrl = `https://${host}:8443/?mission=${encodeURIComponent(currentMissionCode)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(fullUrl).then(() => {
                showToast("📋 SQUAD JOIN LINK COPIED TO CLIPBOARD!");
            }).catch(() => {
                prompt("Copy this Squad Join link:", fullUrl);
            });
        } else {
            prompt("Copy this Squad Join link:", fullUrl);
        }
    };

    // --- 2x2 Multi-Cam Quad Matrix Mode ---
    window.toggleIsrMatrixView = function() {
        isMatrixGridMode = !isMatrixGridMode;
        const grid = document.getElementById('isr-matrix-grid');
        const singleCanvas = document.getElementById('isr-stream-canvas');
        const btnText = document.getElementById('isr-matrix-view-btn-text');
        const hdrLabel = document.getElementById('isr-hdr-matrix-label');
        const titleEl = document.getElementById('isr-active-cam-title');
        const snapBtnText = document.getElementById('isr-snapshot-btn-text');
        const recBtnText = document.getElementById('isr-record-btn-text');
        const stopBtnText = document.getElementById('isr-stop-feed-btn-text');

        const stage = document.getElementById('isr-viewport-stage');
        if (isMatrixGridMode) {
            if (stage) {
                stage.classList.remove('min-h-[340px]', 'sm:min-h-[400px]');
                stage.classList.add('min-h-[660px]', 'sm:min-h-[580px]');
            }
            if (singleCanvas) singleCanvas.classList.add('hidden');
            if (grid) grid.classList.remove('hidden');
            if (btnText) btnText.textContent = "⊡ SINGLE FOCUS";
            if (hdrLabel) hdrLabel.textContent = "⊡ SINGLE FOCUS";
            if (titleEl) titleEl.textContent = "⊞ 2x3 SQUAD TACTICAL MATRIX (6 CHANNELS)";
            if (snapBtnText) snapBtnText.textContent = "SNAPSHOT (6-CAM MATRIX)";
            if (recBtnText && !isRecording) recBtnText.textContent = "REC MATRIX";
            if (stopBtnText) stopBtnText.textContent = "STOP MY FEED";
            showToast("⊞ 2x3 6-CAM MATRIX ACTIVE — TAP ANY TILE TO EXPAND");
        } else {
            if (stage) {
                stage.classList.remove('min-h-[660px]', 'sm:min-h-[580px]');
                stage.classList.add('min-h-[340px]', 'sm:min-h-[400px]');
            }
            if (grid) grid.classList.add('hidden');
            if (singleCanvas) singleCanvas.classList.remove('hidden');
            if (btnText) btnText.textContent = "⊞ 2x6 MATRIX";
            if (hdrLabel) hdrLabel.textContent = "⊞ 2x6 MATRIX";
            const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
            if (titleEl) titleEl.textContent = feed.name;
            if (snapBtnText) snapBtnText.textContent = "SNAPSHOT";
            if (recBtnText && !isRecording) recBtnText.textContent = "REC";
            if (stopBtnText) stopBtnText.textContent = "STOP FEED";
            showToast(`⊡ SINGLE FOCUS ACTIVE: ${feed.name.toUpperCase()}`);
            renderCurrentActiveView();
        }
        if (window.lucide) window.lucide.createIcons();
    };

    window.selectMatrixTile = function(feedId) {
        window.switchIsrFeed(feedId);
        // Switch back to single focus on click
        if (isMatrixGridMode) {
            window.toggleIsrMatrixView();
        }
        const feed = feeds.find(f => f.id === feedId) || { name: feedId };
        showToast(`🔍 FOCUSED ON ${feed.name.toUpperCase()}`);
    };

    // Instant snapshot of a specific tile in the 2x2 matrix
    window.captureSingleTileSnapshot = async function(feedId, tileIndex) {
        const qCanvas = document.getElementById(`isr-quad-canvas-${tileIndex}`);
        if (!qCanvas) return;
        const feed = feeds.find(f => f.id === feedId) || { name: feedId.replace('feed-', '').toUpperCase(), source: 'ISR' };
        const dataUrl = qCanvas.toDataURL('image/jpeg', 0.90);
        const now = new Date();
        const timeStr = now.toLocaleTimeString('en-US', { hour12: false });
        const label = `ISR-${feed.name.replace(/[^a-zA-Z0-9]/g, '_')}-${timeStr}`;

        // Shutter flash effect on the viewport
        const vpBox = document.getElementById('isr-stream-viewport-box');
        if (vpBox) {
            const flash = document.createElement('div');
            flash.className = 'absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300';
            flash.style.opacity = '0.85';
            vpBox.appendChild(flash);
            setTimeout(() => {
                flash.style.opacity = '0';
                setTimeout(() => flash.remove(), 300);
            }, 60);
        }

        try {
            if (typeof window.saveIntelSnapshot === 'function') {
                await window.saveIntelSnapshot(label, dataUrl, {
                    type: 'isr-snapshot',
                    feedId: feedId,
                    feedName: feed.name,
                    telemetry: lastReceivedTelemetry || {},
                    notes: `Optics snapshot from ${feed.name} (${feed.source || 'ISR'})`
                });
            } else if (window.TRC_IDB) {
                const entry = {
                    id: Date.now(),
                    label: label,
                    timestamp: now.toISOString(),
                    image: dataUrl,
                    type: 'isr-snapshot',
                    feedName: feed.name
                };
                await window.TRC_IDB.set('intelVault', entry.id.toString(), entry);
                if (typeof window.refreshVaultGrid === 'function') window.refreshVaultGrid();
            }

            if (typeof window.pushTacLog === 'function') {
                window.pushTacLog(`ISR TILE SNAPSHOT SAVED: ${label}`, "INTEL");
            }
            showToast(`📸 SNAPSHOT OF ${feed.name.toUpperCase()} SAVED TO INTEL VAULT!`);
        } catch(e) {
            console.error("Tile snapshot error:", e);
            showToast(`✅ SNAPSHOT CAPTURED`);
        }
    };
    
    function startViewerPolling() {
        if (viewerPollInterval) clearInterval(viewerPollInterval);
        let isPollInFlight = false;

        viewerPollInterval = setInterval(async () => {
            if (isPollInFlight) return;
            isPollInFlight = true;
            try {
            pollTick++;

            // Every ~1 second (8 ticks @ 120ms), poll active streams across all feeds (cloud + local)
            if (pollTick % 8 === 0) {
                try {
                    const cloudActive = getActiveCloudStreams();
                    let localActive = [];
                    try {
                        const actRes = await fetch(`/api/isr_active?missionId=${encodeURIComponent(currentMissionCode)}`);
                        if (actRes.ok) {
                            const actData = await actRes.json();
                            localActive = actData.activeStreams || [];
                        }
                    } catch (e) {}

                    const mergedMap = new Map();
                    cloudActive.forEach(s => mergedMap.set(s.feedId, s));
                    localActive.forEach(s => mergedMap.set(s.feedId, s));
                    const activeList = Array.from(mergedMap.values());
                    lastActiveStreamsList = activeList;

                    // Update feed cards with LIVE indicator badges
                    feeds.forEach(f => {
                        const isLive = activeList.some(s => s.feedId === f.id);
                        const card = document.querySelector(`.isr-feed-card[data-feed-id="${f.id}"]`);
                        if (card) {
                            let badge = card.querySelector('.isr-live-badge');
                            if (isLive) {
                                if (!badge) {
                                    badge = document.createElement('span');
                                    badge.className = 'isr-live-badge bg-red-600 text-white font-black text-[8px] px-1.5 py-0.5 rounded-full animate-pulse uppercase tracking-wider ml-auto';
                                    badge.textContent = '● LIVE';
                                    const hdr = card.querySelector('div:first-child');
                                    if (hdr) hdr.appendChild(badge);
                                }
                                card.classList.add('border-red-500', 'ring-2', 'ring-red-500/60');
                            } else {
                                if (badge) badge.remove();
                                card.classList.remove('border-red-500', 'ring-2', 'ring-red-500/60');
                            }
                        }
                    });

                    // Do not auto-switch or pop up unsolicited live-feed toast on startup; user selects camera manually

                    // Incoming Base C2 Command Live Alert Banner (for field phones)
                    const c2Active = activeList.some(s => s.feedId === 'feed-base-c2');
                    const c2Banner = document.getElementById('isr-c2-live-banner');
                    if (c2Banner) {
                        if (c2Active && currentActiveFeedId !== 'feed-base-c2' && !isMatrixGridMode && broadcastRoleId !== 'feed-base-c2') {
                            c2Banner.classList.remove('hidden');
                        } else {
                            c2Banner.classList.add('hidden');
                        }
                    }
                } catch (e) {}
            }

            // If this device is broadcasting on the currently focused feed, draw directly from its own camera video
            if (isBroadcasting && !isMatrixGridMode && currentActiveFeedId === broadcastRoleId) {
                const bVid = document.getElementById('isr-broadcaster-video');
                const bCap = document.getElementById('isr-broadcaster-canvas');
                const src = (bVid && bVid.readyState >= 2) ? bVid : bCap;
                const canvas = document.getElementById('isr-stream-canvas');
                if (src && canvas) {
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        const w = canvas.width = canvas.clientWidth || 640;
                        const h = canvas.height = canvas.clientHeight || 360;
                        ctx.drawImage(src, 0, 0, w, h);
                        drawTacticalHud(ctx, w, h, feedTelemetry[broadcastRoleId] || {}, true);
                        if (isMirroredToMain) {
                            renderMainviewMirror(src, feedTelemetry[broadcastRoleId] || {});
                        }
                        return;
                    }
                }
            }

            // Check if current active feed has a live stream (cloud first, then local server)
            const cloudCurrent = getCloudStream(currentActiveFeedId);
            if (cloudCurrent && cloudCurrent.image) {
                lastReceivedFrame = cloudCurrent.image;
                lastReceivedTelemetry = cloudCurrent.telemetry;
                if (cloudCurrent.telemetry) { feedTelemetry[currentActiveFeedId] = cloudCurrent.telemetry; }
                renderLiveFrame(cloudCurrent.image, cloudCurrent.telemetry);
                if (!isMatrixGridMode) return;
            }

            try {
                const res = await fetch(`/api/isr_frame?missionId=${encodeURIComponent(currentMissionCode)}&feedId=${currentActiveFeedId}`);
                
            // If in 2x2 Matrix Mode, update all 4 quad tiles
            if (isMatrixGridMode && pollTick % 2 === 0) {
                const quadFeedIds = ['feed-drone-1', 'feed-body-1', 'feed-body-2', 'feed-base-c2', 'feed-trail-1', 'feed-trail-2'];
                quadFeedIds.forEach(async (qFid, idx) => {
                    if (customStreamInterval && qFid === 'feed-drone-1') return;
                    if (isBroadcasting && qFid === broadcastRoleId) {
                        const bVid = document.getElementById('isr-broadcaster-video');
                        const bCap = document.getElementById('isr-broadcaster-canvas');
                        const src = (bVid && bVid.readyState >= 2) ? bVid : bCap;
                        const qCanvas = document.getElementById(`isr-quad-canvas-${idx + 1}`);
                        const qLiveBadge = document.getElementById(`isr-quad-live-${idx + 1}`);
                        if (src && qCanvas) {
                            if (qLiveBadge) qLiveBadge.classList.remove('hidden');
                            const qCtx = qCanvas.getContext('2d');
                            if (qCtx) {
                                qCanvas.width = 320;
                                qCanvas.height = 240;
                                qCtx.drawImage(src, 0, 0, 320, 240);
                            }
                            return;
                        }
                    }
                    let tileRendered = false;
                    const cloudTile = getCloudStream(qFid);
                    if (cloudTile && cloudTile.image) {
                        tileRendered = true;
                        const qCanvas = document.getElementById(`isr-quad-canvas-${idx + 1}`);
                        const qLiveBadge = document.getElementById(`isr-quad-live-${idx + 1}`);
                        if (qCanvas) {
                            const qCtx = qCanvas.getContext('2d');
                            if (qLiveBadge) qLiveBadge.classList.remove('hidden');
                            const qImg = new Image();
                            qImg.onload = () => {
                                qCanvas.width = 320;
                                qCanvas.height = 240;
                                qCtx.drawImage(qImg, 0, 0, qCanvas.width, qCanvas.height);
                            };
                            qImg.src = cloudTile.image;
                        }
                    }
                    if (!tileRendered) {
                        try {
                            const qRes = await fetch(`/api/isr_frame?missionId=${encodeURIComponent(currentMissionCode)}&feedId=${qFid}`);
                            if (qRes.ok) {
                                const qData = await qRes.json();
                                if (qData.telemetry) { feedTelemetry[qFid] = qData.telemetry; }
                                if (qData.active && qData.image) {
                                    tileRendered = true;
                                    const qCanvas = document.getElementById(`isr-quad-canvas-${idx + 1}`);
                                    const qLiveBadge = document.getElementById(`isr-quad-live-${idx + 1}`);
                                    if (qCanvas) {
                                        const qCtx = qCanvas.getContext('2d');
                                        if (qLiveBadge) qLiveBadge.classList.remove('hidden');
                                        const qImg = new Image();
                                        qImg.onload = () => {
                                            qCanvas.width = 320;
                                            qCanvas.height = 240;
                                            qCtx.drawImage(qImg, 0, 0, qCanvas.width, qCanvas.height);
                                        };
                                        qImg.src = qData.image;
                                    }
                                }
                            }
                        } catch(e) {}
                    }
                    if (!tileRendered) {
                        const qCanvas = document.getElementById(`isr-quad-canvas-${idx + 1}`);
                        const qLiveBadge = document.getElementById(`isr-quad-live-${idx + 1}`);
                        if (qLiveBadge) qLiveBadge.classList.add('hidden');
                        if (qCanvas) {
                            const qCtx = qCanvas.getContext('2d');
                            qCanvas.width = 320;
                            qCanvas.height = 240;
                            qCtx.fillStyle = '#090d16';
                            qCtx.fillRect(0, 0, 320, 240);
                            qCtx.strokeStyle = 'rgba(6,182,212,0.15)';
                            qCtx.lineWidth = 1;
                            for(let x=0; x<320; x+=20) { qCtx.beginPath(); qCtx.moveTo(x,0); qCtx.lineTo(x,240); qCtx.stroke(); }
                            for(let y=0; y<240; y+=20) { qCtx.beginPath(); qCtx.moveTo(0,y); qCtx.lineTo(320,y); qCtx.stroke(); }
                            qCtx.fillStyle = '#64748b';
                            qCtx.font = 'bold 11px monospace';
                            qCtx.textAlign = 'center';
                            qCtx.fillText('STANDBY / NO SIGNAL', 160, 125);
                        }
                    }
                });
            }
            if (cloudCurrent && cloudCurrent.image) return;
    
                if (!res.ok) return;
                const data = await res.json();

                if (data.active && data.image) {
                    lastReceivedFrame = data.image;
                    lastReceivedTelemetry = data.telemetry;
                    if (data.telemetry) { feedTelemetry[currentActiveFeedId] = data.telemetry; }
                    renderLiveFrame(data.image, data.telemetry);
                } else {
                    if (customStreamInterval && currentActiveFeedId === 'feed-drone-1') return;
                    lastReceivedFrame = null;
                    lastReceivedTelemetry = null;
                    // Render simulation
                    const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
                    renderSimulationFrame(feed);
                }
            } catch (e) {
                if (customStreamInterval && currentActiveFeedId === 'feed-drone-1') return;
                // Server down or offline: render simulation
                const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
                renderSimulationFrame(feed);
            }
            } finally {
                isPollInFlight = false;
            }
        }, 180);
    }

    function renderCurrentActiveView() {
        if (isBroadcasting && !isMatrixGridMode && currentActiveFeedId === broadcastRoleId) {
            const bVid = document.getElementById('isr-broadcaster-video');
            const bCap = document.getElementById('isr-broadcaster-canvas');
            const src = (bVid && bVid.readyState >= 2) ? bVid : bCap;
            const canvas = document.getElementById('isr-stream-canvas');
            if (src && canvas) {
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    const w = canvas.width = canvas.clientWidth || 640;
                    const h = canvas.height = canvas.clientHeight || 360;
                    ctx.drawImage(src, 0, 0, w, h);
                    drawTacticalHud(ctx, w, h, feedTelemetry[broadcastRoleId] || {}, true);
                    if (isMirroredToMain) {
                        renderMainviewMirror(src, feedTelemetry[broadcastRoleId] || {});
                    }
                    return;
                }
            }
        }
        if (lastReceivedFrame && lastReceivedTelemetry) {
            renderLiveFrame(lastReceivedFrame, lastReceivedTelemetry);
        } else {
            const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
            renderSimulationFrame(feed);
        }
    }

    // --- Render Live Camera Frame With Tactical HUD ---
    function renderLiveFrame(imageDataUrl, telemetry) {
        const canvas = document.getElementById('isr-stream-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const img = new Image();
        img.onload = function() {
            const w = canvas.width = canvas.clientWidth || 640;
            const h = canvas.height = canvas.clientHeight || 360;

            // Draw incoming camera image
            ctx.drawImage(img, 0, 0, w, h);

            // Overlay subtle scanlines
            ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
            for (let y = 0; y < h; y += 4) {
                ctx.fillRect(0, y, w, 1);
            }

            // Tactical Green Reticle
            drawTacticalHud(ctx, w, h, telemetry, true);

            // Mirror to main viewport if active
            if (isMirroredToMain) {
                renderMainviewMirror(img, telemetry);
            }
        };
        img.src = imageDataUrl;
    }

    // --- Render Simulation Tactical HUD Frame ---
    function renderSimulationFrame(feed) {
        const canvas = document.getElementById('isr-stream-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width = canvas.clientWidth || 640;
        const h = canvas.height = canvas.clientHeight || 360;

        // Background
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, feed.placeholderColor || '#064e3b');
        grad.addColorStop(1, '#020617');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Grid lines
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.15)';
        ctx.lineWidth = 1;
        for (let x = 0; x < w; x += 40) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let y = 0; y < h; y += 40) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }

        // Tactical HUD
        drawTacticalHud(ctx, w, h, {
            battery: feed.battery,
            heading: '315° NW',
            speed: '12 MPH'
        }, false);

        // Center Feed Title
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(feed.name, w / 2, h / 2 - 40);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px monospace';
        ctx.fillText(`STANDBY / SIMULATION • TAP "BROADCAST FROM PHONE" TO GO LIVE`, w / 2, h / 2 + 50);

        // Mirror to main viewport if active
        if (isMirroredToMain) {
            renderMainviewSimulation(feed);
        }
    }

    // --- Shared Tactical HUD Overlay ---
    function drawTacticalHud(ctx, w, h, telemetry, isLive) {
        ctx.strokeStyle = isLive ? '#34d399' : '#10b981';
        ctx.lineWidth = 1.5;

        const cx = w / 2;
        const cy = h / 2;

        // Reticle
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.moveTo(cx - 40, cy); ctx.lineTo(cx - 12, cy);
        ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 40, cy);
        ctx.moveTo(cx, cy - 40); ctx.lineTo(cx, cy - 12);
        ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 40);
        ctx.stroke();

        // Corner Brackets
        const b = 18;
        const pad = 16;
        // Top Left
        ctx.beginPath(); ctx.moveTo(pad, pad + b); ctx.lineTo(pad, pad); ctx.lineTo(pad + b, pad); ctx.stroke();
        // Top Right
        ctx.beginPath(); ctx.moveTo(w - pad - b, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + b); ctx.stroke();
        // Bottom Left
        ctx.beginPath(); ctx.moveTo(pad, h - pad - b); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + b, h - pad); ctx.stroke();
        // Bottom Right
        ctx.beginPath(); ctx.moveTo(w - pad - b, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - b); ctx.stroke();

        // Live Badge
        if (isLive) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(28, 28, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            ctx.fillText('LIVE STREAM', 38, 31);
        }

        // Telemetry readout
        if (telemetry) {
            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'right';
            const bat = telemetry.battery || '95%';
            const head = telemetry.heading || '315° NW';
            ctx.fillText(`BAT: ${bat} • HDG: ${head}`, w - pad, pad + 12);
        }

        // Recording indicator
        if (isRecording) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(pad + 10, h - pad - 10, 6, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            ctx.fillText('REC', pad + 22, h - pad - 6);
        }
    }

    // --- Update Window 7 Button Status ---
    function updateTopScreenButton() {
        const btn = document.getElementById('isr-top-screen-btn');
        if (!btn) return;
        if (isMirroredToMain) {
            btn.className = "bg-red-600 hover:bg-red-500 text-white border-2 border-red-400 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow-[0_0_15px_rgba(239,68,68,0.8)] animate-pulse";
            btn.innerHTML = `<i data-lucide="x" class="w-3.5 h-3.5 text-white"></i> <span>EXIT TOP</span>`;
        } else {
            btn.className = "bg-cyan-950/90 hover:bg-cyan-800 text-cyan-300 hover:text-white border border-cyan-500/50 text-[9px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow";
            btn.innerHTML = `<i data-lucide="tv" class="w-3.5 h-3.5 text-cyan-400"></i> <span>TOP SCREEN</span>`;
        }
        if (window.lucide) window.lucide.createIcons();
    }

    // --- Main Viewport Mirror Controls ---
    window.displayIsrInMainViewport = function() {
        if (isMirroredToMain) {
            // Toggle off if already mirrored!
            window.stopIsrMainViewport();
            return;
        }

        isMirroredToMain = true;

        // If the currently focused feed is in standby, auto-pick this device's live broadcast or any live feed
        const currentIsLive = (isBroadcasting && currentActiveFeedId === broadcastRoleId) ||
            (customStreamInterval && currentActiveFeedId === 'feed-drone-1') ||
            !!getCloudStream(currentActiveFeedId);
        if (!currentIsLive) {
            if (isBroadcasting && broadcastRoleId) {
                window.switchIsrFeed(broadcastRoleId, true);
            } else {
                const liveList = getActiveCloudStreams();
                if (liveList.length > 0) {
                    window.switchIsrFeed(liveList[0].feedId, true);
                }
            }
        }
        const mainCanvas = document.getElementById('mainview-isr-canvas');
        const placeholder = document.getElementById('surveillance-placeholder');
        const killBtn = document.getElementById('feed-kill-btn');
        const exitBtn = document.getElementById('isr-topview-exit-btn');
        const floatExit = document.getElementById('isr-canvas-floating-exit-btn');
        const label = document.getElementById('feed-label-source');

        if (mainCanvas) {
            mainCanvas.classList.remove('hidden');
            mainCanvas.style.display = 'block';
        }
        if (placeholder) {
            placeholder.classList.add('hidden');
            placeholder.style.display = 'none';
        }
        if (killBtn) {
            killBtn.classList.add('hidden');
            killBtn.style.display = '';
            killBtn.onclick = null;
        }
        if (exitBtn) {
            exitBtn.classList.remove('hidden');
            exitBtn.style.display = 'flex';
        }
        if (floatExit) {
            floatExit.classList.add('hidden');
            floatExit.style.display = 'none';
        }

        const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
        if (label) label.textContent = `SQUAD ISR: ${feed.name}`;

        updateTopScreenButton();

        showToast(`📺 MIRRORING ${feed.name} TO TOP COMMAND SCREEN!`);
        renderCurrentActiveView();
        if (window.lucide) window.lucide.createIcons();
    };

    window.stopIsrMainViewport = function() {
        isMirroredToMain = false;
        const mainCanvas = document.getElementById('mainview-isr-canvas');
        const imgViewer = document.getElementById('surveillance-snapshot-viewer');
        const cardViewer = document.getElementById('surveillance-card-viewer');
        const videoEl = document.getElementById('surveillance-stream');
        const hud = document.getElementById('surveillance-hud');
        const survFooter = document.getElementById('surveillance-footer');
        const placeholder = document.getElementById('surveillance-placeholder');
        const killBtn = document.getElementById('feed-kill-btn');
        const exitBtn = document.getElementById('isr-topview-exit-btn');
        const floatExit = document.getElementById('isr-canvas-floating-exit-btn');
        const label = document.getElementById('feed-label-source');

        if (mainCanvas) {
            mainCanvas.classList.add('hidden');
            mainCanvas.style.display = 'none';
        }
        if (imgViewer) {
            imgViewer.src = '';
            imgViewer.classList.add('hidden');
        }
        if (cardViewer) {
            cardViewer.innerHTML = '';
            cardViewer.classList.add('hidden');
        }
        if (videoEl) {
            videoEl.pause();
            videoEl.srcObject = null;
            videoEl.src = '';
            videoEl.controls = false;
            videoEl.classList.add('hidden');
        }
        if (hud) hud.classList.add('hidden');
        if (survFooter) survFooter.classList.add('hidden');
        if (placeholder) {
            placeholder.classList.remove('hidden');
            placeholder.style.display = '';
        }
        if (killBtn) {
            killBtn.classList.add('hidden');
            killBtn.style.display = '';
            killBtn.onclick = null;
        }
        if (exitBtn) {
            exitBtn.classList.add('hidden');
            exitBtn.style.display = 'none';
        }
        if (floatExit) {
            floatExit.classList.add('hidden');
            floatExit.style.display = 'none';
        }
        if (label) label.textContent = 'OFFLINE';

        updateTopScreenButton();

        showToast('⏹️ TOP SCREEN RESTORED TO DEFAULT DASHBOARD');
        if (window.lucide) window.lucide.createIcons();
    };

    // ESC key closes mirror
    window.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && isMirroredToMain) {
            window.stopIsrMainViewport();
        }
    });

    function renderMainviewMirror(img, telemetry) {
        const canvas = document.getElementById('mainview-isr-canvas');
        if (!canvas || canvas.classList.contains('hidden')) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width = canvas.clientWidth || 800;
        const h = canvas.height = canvas.clientHeight || 450;

        ctx.drawImage(img, 0, 0, w, h);
        drawTacticalHud(ctx, w, h, telemetry, true);
    }

    function renderMainviewSimulation(feed) {
        const canvas = document.getElementById('mainview-isr-canvas');
        if (!canvas || canvas.classList.contains('hidden')) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width = canvas.clientWidth || 800;
        const h = canvas.height = canvas.clientHeight || 450;

        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, w, h);
        drawTacticalHud(ctx, w, h, { battery: feed.battery, heading: '315° NW' }, false);
    }

    // --- Mode Toggle: Lone Hunter vs Squad C2 ---
    window.setIsrOpMode = function(mode) {
        currentOpMode = mode;
        const loneBtn = document.getElementById('isr-mode-btn-lone');
        const squadBtn = document.getElementById('isr-mode-btn-squad');
        const bodycamRow = document.getElementById('isr-bodycam-feeds-group');

        if (mode === 'LONE') {
            if (loneBtn) {
                loneBtn.className = "bg-emerald-500 text-black font-black text-[10px] sm:text-xs py-1.5 px-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-1 shadow transition-all border border-emerald-400 cursor-pointer";
            }
            if (squadBtn) {
                squadBtn.className = "bg-slate-900 text-slate-400 font-bold text-[10px] sm:text-xs py-1.5 px-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-1 hover:text-white transition-all cursor-pointer";
            }
            if (bodycamRow) bodycamRow.classList.add('hidden');
            showToast('LONE HUNTER MODE ACTIVE (1 SENSOR & 1 K9)');
        } else {
            if (squadBtn) {
                squadBtn.className = "bg-emerald-500 text-black font-black text-[10px] sm:text-xs py-1.5 px-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-1 shadow transition-all border border-emerald-400 cursor-pointer";
            }
            if (loneBtn) {
                loneBtn.className = "bg-slate-900 text-slate-400 font-bold text-[10px] sm:text-xs py-1.5 px-2.5 rounded uppercase tracking-wider flex items-center justify-center gap-1 hover:text-white transition-all cursor-pointer";
            }
            if (bodycamRow) bodycamRow.classList.remove('hidden');
            showToast('SQUAD C2 ACTIVE (FULL 5-MAN BODYCAMS & K9 TELEMETRY)');
        }
        if (window.lucide) window.lucide.createIcons();
    };

    let isrMediaRecorder = null;
    let isrRecordedChunks = [];
    let isrRecordStartTime = 0;

    // --- Snapshot to Intel Vault ---
    window.captureIsrSnapshotToVault = async function() {
        const vpBox = document.getElementById('isr-stream-viewport-box');
        if (vpBox) {
            const flash = document.createElement('div');
            flash.className = 'absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300';
            flash.style.opacity = '0.85';
            vpBox.appendChild(flash);
            setTimeout(() => {
                flash.style.opacity = '0';
                setTimeout(() => flash.remove(), 300);
            }, 60);
        }

        const now = new Date();
        const timeStr = now.toLocaleTimeString('en-US', { hour12: false });

        if (isMatrixGridMode) {
            // COMPOSITE ALL 4 QUAD CANVASES INTO ONE TACTICAL RECON IMAGE
            const comp = document.createElement('canvas');
            comp.width = 640;
            comp.height = 480;
            const cCtx = comp.getContext('2d');
            cCtx.fillStyle = '#020617';
            cCtx.fillRect(0, 0, 640, 480);

            const q1 = document.getElementById('isr-quad-canvas-1');
            const q2 = document.getElementById('isr-quad-canvas-2');
            const q3 = document.getElementById('isr-quad-canvas-3');
            const q4 = document.getElementById('isr-quad-canvas-4');

            if (q1) cCtx.drawImage(q1, 0, 0, 320, 240);
            if (q2) cCtx.drawImage(q2, 320, 0, 320, 240);
            if (q3) cCtx.drawImage(q3, 0, 240, 320, 240);
            if (q4) cCtx.drawImage(q4, 320, 240, 320, 240);

            // Tactical Matrix HUD Overlays
            cCtx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
            cCtx.lineWidth = 2;
            cCtx.strokeRect(0, 0, 640, 480);
            cCtx.beginPath();
            cCtx.moveTo(320, 0); cCtx.lineTo(320, 480);
            cCtx.moveTo(0, 240); cCtx.lineTo(640, 240);
            cCtx.stroke();

            // Quad Labels
            cCtx.font = 'bold 11px monospace';
            cCtx.fillStyle = '#10b981';
            cCtx.fillText('🚁 CH-1: AIR-1 DRONE', 10, 18);
            cCtx.fillText('🦺 CH-2: LEAD BODYCAM', 330, 18);
            cCtx.fillText('🎯 CH-3: POINT SCOUT', 10, 258);
            cCtx.fillText('💻 CH-4: BASE C2 COMMAND', 330, 258);

            // Footer Telemetry Stamp
            cCtx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            cCtx.fillRect(160, 458, 320, 22);
            cCtx.strokeStyle = '#06b6d4';
            cCtx.strokeRect(160, 458, 320, 22);
            cCtx.fillStyle = '#38bdf8';
            cCtx.font = 'bold 9px monospace';
            cCtx.textAlign = 'center';
            cCtx.fillText(`TACTICAL ISR QUAD RECON | ROOM: ${currentMissionCode} | ${timeStr}`, 320, 473);

            const dataUrl = comp.toDataURL('image/jpeg', 0.90);
            const label = `QUAD_ISR_MATRIX_${timeStr.replace(/[^0-9]/g, '')}`;

            try {
                if (typeof window.saveIntelSnapshot === 'function') {
                    await window.saveIntelSnapshot(label, dataUrl, {
                        type: 'isr-quad-matrix',
                        feedId: 'quad-matrix',
                        feedName: '4-CAM SQUAD MATRIX',
                        telemetry: lastReceivedTelemetry || {},
                        notes: `4-Channel Tactical Quad Recon Matrix snapshot (Room: ${currentMissionCode})`
                    });
                } else if (window.TRC_IDB) {
                    const entry = {
                        id: Date.now(),
                        label: label,
                        timestamp: now.toISOString(),
                        image: dataUrl,
                        type: 'isr-quad-matrix',
                        feedName: '4-CAM SQUAD MATRIX'
                    };
                    await window.TRC_IDB.set('intelVault', entry.id.toString(), entry);
                    if (typeof window.refreshVaultGrid === 'function') window.refreshVaultGrid();
                }

                if (typeof window.pushTacLog === 'function') {
                    window.pushTacLog(`QUAD ISR MATRIX SNAPSHOT SAVED: ${label}`, "INTEL");
                }
                showToast(`📸 4-CAM SQUAD MATRIX RECON SAVED TO INTEL VAULT!`);
            } catch(e) {
                console.error("Quad snapshot save error:", e);
                showToast(`✅ QUAD MATRIX CAPTURED LOCALLY`);
            }
            return;
        }

        // SINGLE VIEW CANVAS SNAPSHOT
        const canvas = document.getElementById('isr-stream-canvas');
        if (!canvas) return;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.90);
        const feed = feeds.find(f => f.id === currentActiveFeedId) || feeds[0];
        const label = `ISR-${feed.name.replace(/[^a-zA-Z0-9]/g, '_')}-${timeStr}`;

        try {
            if (typeof window.saveIntelSnapshot === 'function') {
                await window.saveIntelSnapshot(label, dataUrl, {
                    type: 'isr-snapshot',
                    feedId: currentActiveFeedId,
                    feedName: feed.name,
                    telemetry: lastReceivedTelemetry || {},
                    notes: `Live optics snapshot from ${feed.name} (${feed.source})`
                });
            } else if (window.TRC_IDB) {
                const entry = {
                    id: Date.now(),
                    label: label,
                    timestamp: now.toISOString(),
                    image: dataUrl,
                    type: 'isr-snapshot',
                    feedName: feed.name
                };
                await window.TRC_IDB.set('intelVault', entry.id.toString(), entry);
                if (typeof window.refreshVaultGrid === 'function') window.refreshVaultGrid();
            }

            if (typeof window.pushTacLog === 'function') {
                window.pushTacLog(`ISR SNAPSHOT SAVED: ${label}`, "INTEL");
            }
            showToast(`📸 SNAPSHOT SAVED TO INTEL VAULT (WIN #4)!`);
        } catch(e) {
            console.error("Snapshot save error:", e);
            showToast(`✅ SNAPSHOT CAPTURED LOCALLY`);
        }
    };

    // --- Record Video Clip Toggle ---
    window.toggleIsrRecording = function() {
        const btn = document.getElementById('isr-record-btn');
        const feed = isMatrixGridMode ? { name: 'QUAD_MATRIX' } : (feeds.find(f => f.id === currentActiveFeedId) || feeds[0]);

        if (!isRecording) {
            // START RECORDING
            try {
                isrRecordedChunks = [];
                let stream = null;
                let recordCanvas = null;

                if (isMatrixGridMode) {
                    recordCanvas = document.createElement('canvas');
                    recordCanvas.width = 640;
                    recordCanvas.height = 480;
                    const rCtx = recordCanvas.getContext('2d');

                    const compInterval = setInterval(() => {
                        if (!isRecording) {
                            clearInterval(compInterval);
                            return;
                        }
                        const q1 = document.getElementById('isr-quad-canvas-1');
                        const q2 = document.getElementById('isr-quad-canvas-2');
                        const q3 = document.getElementById('isr-quad-canvas-3');
                        const q4 = document.getElementById('isr-quad-canvas-4');
                        rCtx.fillStyle = '#020617';
                        rCtx.fillRect(0, 0, 640, 480);
                        if (q1) rCtx.drawImage(q1, 0, 0, 320, 240);
                        if (q2) rCtx.drawImage(q2, 320, 0, 320, 240);
                        if (q3) rCtx.drawImage(q3, 0, 240, 320, 240);
                        if (q4) rCtx.drawImage(q4, 320, 240, 320, 240);
                        rCtx.strokeStyle = '#10b981';
                        rCtx.lineWidth = 2;
                        rCtx.strokeRect(0, 0, 640, 480);
                        rCtx.beginPath();
                        rCtx.moveTo(320, 0); rCtx.lineTo(320, 480);
                        rCtx.moveTo(0, 240); rCtx.lineTo(640, 240);
                        rCtx.stroke();
                    }, 50);

                    stream = recordCanvas.captureStream ? recordCanvas.captureStream(20) : null;
                } else {
                    const canvas = document.getElementById('isr-stream-canvas');
                    if (!canvas) {
                        showToast("⚠️ CANVAS NOT READY");
                        return;
                    }
                    recordCanvas = canvas;
                    stream = canvas.captureStream ? canvas.captureStream(20) : null;
                }

                if (!stream) {
                    showToast("⚠️ VIDEO STREAM CAPTURE UNSUPPORTED");
                    return;
                }

                let options = { mimeType: 'video/webm;codecs=vp8' };
                if (window.MediaRecorder && !MediaRecorder.isTypeSupported(options.mimeType)) {
                    options = { mimeType: 'video/webm' };
                }

                isrMediaRecorder = new MediaRecorder(stream, options);
                isrMediaRecorder.ondataavailable = function(e) {
                    if (e.data && e.data.size > 0) isrRecordedChunks.push(e.data);
                };

                isrMediaRecorder.onstop = async function() {
                    const blob = new Blob(isrRecordedChunks, { type: 'video/webm' });
                    const thumbDataUrl = recordCanvas ? recordCanvas.toDataURL('image/jpeg', 0.85) : '';
                    const clipName = `VIDEO_${feed.name.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now().toString().slice(-4)}`;
                    const durationSec = Math.max(1, Math.round((Date.now() - isrRecordStartTime) / 1000));

                    const reader = new FileReader();
                    reader.onloadend = async function() {
                        const videoDataUrl = reader.result;

                        if (typeof window.saveIntelSnapshot === 'function') {
                            await window.saveIntelSnapshot(clipName, videoDataUrl, {
                                type: 'video',
                                video: videoDataUrl,
                                thumb: thumbDataUrl,
                                feedId: isMatrixGridMode ? 'quad-matrix' : currentActiveFeedId,
                                feedName: feed.name,
                                duration: `${durationSec}s`,
                                notes: `Live video clip from ${feed.name} (${durationSec}s)`
                            });
                        }

                        if (typeof window.pushTacLog === 'function') {
                            window.pushTacLog(`ISR VIDEO SAVED TO INTEL VAULT: ${clipName} (${durationSec}s)`, "INTEL");
                        }
                        showToast(`💾 VIDEO RECORDING SAVED TO INTEL VAULT!`);
                    };
                    reader.readAsDataURL(blob);
                };

                isrMediaRecorder.start(250);
                isRecording = true;
                isrRecordStartTime = Date.now();

                if (btn) {
                    btn.className = "bg-red-600 hover:bg-red-500 text-white font-black text-[9px] sm:text-[10px] px-2.5 py-1 rounded-md uppercase tracking-wider flex items-center gap-1 shadow animate-pulse border border-red-400 cursor-pointer";
                    btn.innerHTML = `<i data-lucide="circle-stop" class="w-3.5 h-3.5"></i> <span id="isr-record-btn-text">STOP REC</span>`;
                }
                showToast(`🔴 RECORDING LIVE ${isMatrixGridMode ? 'QUAD MATRIX' : feed.name.toUpperCase()} CLIP...`);
            } catch (err) {
                console.error("Recording error:", err);
                showToast(`⚠️ RECORDING ERROR: ${err.message}`);
            }
        } else {
            // STOP RECORDING
            isRecording = false;
            if (isrMediaRecorder && isrMediaRecorder.state !== 'inactive') {
                isrMediaRecorder.stop();
            }
            if (btn) {
                btn.className = "bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[9px] sm:text-[10px] px-2.5 py-1 rounded-md uppercase tracking-wider flex items-center gap-1 border border-slate-600 transition-all cursor-pointer";
                btn.innerHTML = `<i data-lucide="video" class="w-3.5 h-3.5"></i> <span id="isr-record-btn-text">${isMatrixGridMode ? 'REC MATRIX' : 'REC'}</span>`;
            }
        }

        if (window.lucide) window.lucide.createIcons();
        renderCurrentActiveView();
    };

    // --- Dedicated Pin Function for Specific Feed (PC C2, Mobile, Drone, Scout) ---
    window.pinSpecificFeedToMap = async function(feedId, tileIndex = null) {
        try {
            const feed = feeds.find(f => f.id === feedId) || { id: feedId, name: feedId.replace('feed-', '').toUpperCase() };
            
            // 1. Capture snapshot image of this feed
            let dataUrl = null;
            if (tileIndex) {
                const qCanvas = document.getElementById(`isr-quad-canvas-${tileIndex}`);
                if (qCanvas) dataUrl = qCanvas.toDataURL('image/jpeg', 0.85);
            }
            if (!dataUrl) {
                if (isBroadcasting && broadcastRoleId === feedId) {
                    const bVid = document.getElementById('isr-broadcaster-video');
                    if (bVid && bVid.videoWidth > 0) {
                        const off = document.createElement('canvas');
                        off.width = bVid.videoWidth;
                        off.height = bVid.videoHeight;
                        off.getContext('2d').drawImage(bVid, 0, 0);
                        dataUrl = off.toDataURL('image/jpeg', 0.85);
                    }
                }
            }
            if (!dataUrl) {
                const sCanvas = document.getElementById('isr-stream-canvas');
                if (sCanvas) dataUrl = sCanvas.toDataURL('image/jpeg', 0.85);
            }

            // 2. Resolve coordinates specifically for THIS feed
            let pinLat = null;
            let pinLng = null;
            
            // Check per-feed telemetry cache first
            const telem = feedTelemetry[feedId];
            if (telem && telem.lat && telem.lng) {
                const tLat = parseFloat(telem.lat);
                const tLng = parseFloat(telem.lng);
                if (!isNaN(tLat) && !isNaN(tLng)) {
                    pinLat = tLat;
                    pinLng = tLng;
                }
            }
            
            // If Base C2 on PC, check local device sensors or map center
            if ((pinLat === null || pinLng === null) && (feedId === 'feed-base-c2' || broadcastRoleId === 'feed-base-c2')) {
                if (deviceSensors && deviceSensors.lat && deviceSensors.lng && !isNaN(parseFloat(deviceSensors.lat))) {
                    pinLat = parseFloat(deviceSensors.lat);
                    pinLng = parseFloat(deviceSensors.lng);
                } else if (window.orbitalMap && typeof window.orbitalMap.getCenter === 'function') {
                    const c = window.orbitalMap.getCenter();
                    pinLat = c.lat;
                    pinLng = c.lng;
                } else if (feedTelemetry['feed-body-1'] && !isNaN(parseFloat(feedTelemetry['feed-body-1'].lat))) {
                    pinLat = parseFloat(feedTelemetry['feed-body-1'].lat) + 0.00035;
                    pinLng = parseFloat(feedTelemetry['feed-body-1'].lng) + 0.00035;
                } else {
                    pinLat = 31.9498;
                    pinLng = -102.1697;
                }
            }

            // Fallback for mobile / single feed
            if (pinLat === null || pinLng === null) {
                if (lastReceivedTelemetry && lastReceivedTelemetry.lat && lastReceivedTelemetry.lng) {
                    const lLat = parseFloat(lastReceivedTelemetry.lat);
                    const lLng = parseFloat(lastReceivedTelemetry.lng);
                    if (!isNaN(lLat) && !isNaN(lLng)) {
                        pinLat = lLat;
                        pinLng = lLng;
                    }
                }
            }

            if (pinLat === null || pinLng === null) {
                if (window.orbitalMap && typeof window.orbitalMap.getCenter === 'function') {
                    const c = window.orbitalMap.getCenter();
                    pinLat = c.lat;
                    pinLng = c.lng;
                } else {
                    pinLat = 31.9498;
                    pinLng = -102.1697;
                }
            }

            // If Base C2 coordinates are identical to mobile, apply slight 35m tactical separation
            if (feedId === 'feed-base-c2' && feedTelemetry['feed-body-1']) {
                const mLat = parseFloat(feedTelemetry['feed-body-1'].lat);
                const mLng = parseFloat(feedTelemetry['feed-body-1'].lng);
                if (!isNaN(mLat) && Math.abs(pinLat - mLat) < 0.00005 && Math.abs(pinLng - mLng) < 0.00005) {
                    pinLat += 0.00035;
                    pinLng += 0.00035;
                }
            }
            // If Point Scout coordinates are identical to mobile, apply tactical scout separation (50m SE)
            if (feedId === 'feed-body-2' && feedTelemetry['feed-body-1']) {
                const mLat = parseFloat(feedTelemetry['feed-body-1'].lat);
                const mLng = parseFloat(feedTelemetry['feed-body-1'].lng);
                if (!isNaN(mLat) && Math.abs(pinLat - mLat) < 0.00005 && Math.abs(pinLng - mLng) < 0.00005) {
                    pinLat -= 0.00045;
                    pinLng += 0.00045;
                }
            }

            // 3. Determine tactical icon, halo, and labels based on feed type
            const isC2 = feedId === 'feed-base-c2';
            const isBody = feedId === 'feed-body-1';
            const isScout = feedId === 'feed-body-2';
            const isDrone = feedId === 'feed-drone-1';

            let pinEmoji = isC2 ? '💻' : (isBody ? '🦺' : (isScout ? '🎯' : (isDrone ? '🚁' : '🌲')));
            let pinColor = isC2 ? '#06b6d4' : (isBody ? '#3b82f6' : (isScout ? '#a855f7' : (isDrone ? '#10b981' : '#eab308')));
            let pinBg = isC2 ? 'rgba(8, 51, 68, 0.95)' : (isBody ? 'rgba(30, 58, 138, 0.95)' : (isScout ? 'rgba(88, 28, 135, 0.95)' : (isDrone ? 'rgba(6, 78, 59, 0.95)' : 'rgba(113, 63, 18, 0.95)')));
            let pinTitle = isC2 ? '💻 BASE C2 COMMAND POST (PC)' : (isBody ? '🦺 LEAD BODYCAM (CHEST-RIG)' : (isScout ? '🎯 POINT SCOUT (CHROMEBOOK / SCOUT #9)' : (isDrone ? '🚁 AIR-1 RECON DRONE' : '🌲 TRAIL-CAM')));

            // 4. Plot to Leaflet Orbital Map (Window 3: Geo Matrix)
            if (window.orbitalMap && window.L) {
                const targetIcon = window.L.divIcon({
                    className: 'isr-map-pin-' + feedId,
                    html: `<div style="background: ${pinBg}; border: 2.5px solid ${pinColor}; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 20px ${pinColor}; color: white; font-weight: 900; font-size: 15px; cursor: pointer;">${pinEmoji}</div>`,
                    iconSize: [32, 32],
                    iconAnchor: [16, 16]
                });

                const marker = window.L.marker([pinLat, pinLng], { icon: targetIcon }).addTo(window.orbitalMap);
                marker.bindPopup(`
                    <div style="font-family: monospace; font-size: 11px; color: #000; min-width: 190px;">
                        <b style="color: ${pinColor}; font-size: 12px;">${pinTitle}</b><br>
                        <b>CHANNEL:</b> ${feed.name}<br>
                        <b>COORDS:</b> ${pinLat.toFixed(5)}, ${pinLng.toFixed(5)}<br>
                        <b>TIME:</b> ${new Date().toLocaleTimeString()}<br>
                        <b>STATUS:</b> <span style="color: #10b981; font-weight: bold;">● LIVE ASSET</span><br>
                        ${dataUrl ? `<img src="${dataUrl}" style="width: 100%; border-radius: 4px; margin-top: 4px; border: 1.5px solid ${pinColor};">` : ''}
                    </div>
                `).openPopup();

                window.orbitalMap.setView([pinLat, pinLng], 15);
            }

            // 5. Save to Intel Vault
            if (dataUrl && typeof window.saveIntelSnapshot === 'function') {
                const pinLabel = `PIN-${feed.name.replace(/[^a-zA-Z0-9]/g, '_')}-${Date.now().toString().slice(-4)}`;
                await window.saveIntelSnapshot(pinLabel, dataUrl, {
                    type: 'target-pin',
                    lat: pinLat,
                    lng: pinLng,
                    feedId: feedId,
                    feedName: feed.name,
                    notes: `Tactical optical pin: ${pinTitle}`
                });
            }

            if (typeof window.pushTacLog === 'function') {
                window.pushTacLog(`ISR ASSET PINNED: ${feed.name} AT ${pinLat.toFixed(5)}, ${pinLng.toFixed(5)}`, "SUCCESS");
            }
            showToast(`📍 ${pinTitle} PLOTTED TO GEO MATRIX & INTEL VAULT!`);
        } catch(err) {
            console.error("Pin map error:", err);
            showToast(`⚠️ PIN ERROR: ${err.message}`);
        }
    };

    // --- Pin Target to Recon Map (Bottom Bar Action) ---
    window.pinIsrTargetToMap = async function() {
        if (isMatrixGridMode) {
            const activePins = [];
            const quadFeedIds = ['feed-drone-1', 'feed-body-1', 'feed-body-2', 'feed-base-c2', 'feed-trail-1', 'feed-trail-2'];
            quadFeedIds.forEach((qFid, idx) => {
                const badge = document.getElementById(`isr-quad-live-${idx + 1}`);
                if (badge && !badge.classList.contains('hidden')) {
                    activePins.push({ fid: qFid, tileIdx: idx + 1 });
                }
            });

            if (isBroadcasting && broadcastRoleId && !activePins.some(a => a.fid === broadcastRoleId)) {
                const tileMap = { 'feed-drone-1': 1, 'feed-body-1': 2, 'feed-body-2': 3, 'feed-base-c2': 4 };
                activePins.push({ fid: broadcastRoleId, tileIdx: tileMap[broadcastRoleId] || 4 });
            }

            if (activePins.length > 0) {
                for (const item of activePins) {
                    await window.pinSpecificFeedToMap(item.fid, item.tileIdx);
                }
                showToast(`📍 PINNED ALL ACTIVE SQUAD ASSETS TO GEO MATRIX (${activePins.length} ASSETS)!`);
                return;
            }
        }

        // Single Focus mode fallback: Pin currently focused camera
        await window.pinSpecificFeedToMap(currentActiveFeedId);
    };
    // --- Hound Intercept Route ---
    window.interceptHound = function(houndId) {
        const h = hounds.find(d => d.id === houndId);
        if (!h) return;
        showToast(`🎯 ROUTE CALCULATED TO ${h.name} (${h.distance})! OPENING RECON MAP...`);
        if (window.toggleFullscreen) {
            window.toggleFullscreen('panel-comms');
        }
    };

    // --- Add Custom Feed Wizard ---
    window.openByodWizardModal = function() {
        const m = document.getElementById('modal-byod-wizard');
        if (m) {
            m.style.setProperty('display', 'flex', 'important');
            m.style.setProperty('z-index', '100000060', 'important');
            m.classList.remove('hidden');
        }
        if (window.lucide) window.lucide.createIcons();
    };

    window.closeByodWizardModal = function() {
        const m = document.getElementById('modal-byod-wizard');
        if (m) {
            m.style.setProperty('display', 'none', 'important');
            m.classList.add('hidden');
        }
    };

    // --- Guide Modal ---
    window.openIsrGuideModal = function() {
        const m = document.getElementById('modal-isr-guide');
        if (m) {
            m.style.setProperty('display', 'flex', 'important');
            m.style.setProperty('z-index', '100000060', 'important');
            m.classList.remove('hidden');
        }
        if (window.lucide) window.lucide.createIcons();
    };

    window.closeIsrGuideModal = function() {
        const m = document.getElementById('modal-isr-guide');
        if (m) {
            m.style.setProperty('display', 'none', 'important');
            m.classList.add('hidden');
        }
    };

    // --- Toast Helper ---
    function showToast(msg) {
        let toast = document.getElementById('isr-toast-notify');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'isr-toast-notify';
            toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#047857;color:#fff;font-family:monospace;font-weight:900;padding:10px 20px;border-radius:8px;border:2px solid #34d399;box-shadow:0 10px 30px rgba(0,0,0,0.5);z-index:9999999;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;pointer-events:none;transition:opacity 0.3s;';
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.style.opacity = '1';
        toast.style.display = 'block';
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => { toast.style.display = 'none'; }, 300);
        }, 3000);
    }

    // Initialize on window load or script load
    function initIsr() {
        const hdrMatrixLabel = document.getElementById('isr-hdr-matrix-label');
        if (hdrMatrixLabel) hdrMatrixLabel.textContent = isMatrixGridMode ? "⊡ SINGLE FOCUS" : "⊞ 2x6 MATRIX";
        initDeviceSensors();
        startViewerPolling();

        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
        const isChromeOS = /CrOS/i.test(navigator.userAgent);
        const hdrText = document.getElementById('isr-header-broadcast-btn-text');
        const viewText = document.getElementById('isr-viewport-broadcast-btn-text');
        const qrQuickBtn = document.getElementById('isr-header-phone-qr-btn');

        // Check URL parameters for direct role assignment
        const urlParams = new URLSearchParams(window.location.search);
        let requestedRole = urlParams.get('role') || urlParams.get('feed');
        if (requestedRole) {
            requestedRole = requestedRole.toLowerCase().trim();
            if (['scout', 'point', 'body-2', 'feed-body-2', 'chromebook', 'player9'].includes(requestedRole)) requestedRole = 'feed-body-2';
            else if (['lead', 'phone', 'body-1', 'feed-body-1', 'player1'].includes(requestedRole)) requestedRole = 'feed-body-1';
            else if (['c2', 'base', 'pc', 'command', 'feed-base-c2'].includes(requestedRole)) requestedRole = 'feed-base-c2';
            else if (['drone', 'air-1', 'feed-drone-1'].includes(requestedRole)) requestedRole = 'feed-drone-1';
            
            broadcastRoleId = requestedRole;

            // Auto-maximize Window 7 if opened with role deep-link
            setTimeout(() => {
                const p = document.getElementById('panel-isr');
                if (p && !p.classList.contains('is-maximized') && typeof window.toggleFullscreen === 'function') {
                    window.toggleFullscreen('panel-isr');
                }
            }, 300);
        }

        if (requestedRole === 'feed-body-2' || isChromeOS) {
            if (hdrText) hdrText.textContent = "[🎯 BROADCAST POINT SCOUT]";
            if (viewText) viewText.textContent = "🎯 BROADCAST POINT SCOUT";
            if (qrQuickBtn) qrQuickBtn.classList.remove('hidden');
            broadcastRoleId = 'feed-body-2';
        } else if (!isMobile) {
            if (hdrText) hdrText.textContent = "[💻 BROADCAST PC WEBCAM / C2]";
            if (viewText) viewText.textContent = "💻 BROADCAST PC WEBCAM";
            if (qrQuickBtn) qrQuickBtn.classList.remove('hidden');
        } else {
            if (hdrText) hdrText.textContent = "[🦺 BROADCAST BODYCAM]";
            if (viewText) viewText.textContent = "🦺 BROADCAST BODYCAM";
            if (qrQuickBtn) qrQuickBtn.classList.add('hidden');
        }

        const lbl = document.getElementById('isr-mission-label');
        if (lbl) lbl.textContent = `ROOM: ${currentMissionCode}`;
        ensureIsrCloudChannel(currentMissionCode);

        const feed = feeds[0];
        setTimeout(() => {
            renderSimulationFrame(feed);
            if (window.lucide) window.lucide.createIcons();
        }, 500);

        window.addEventListener('resize', () => {
            renderCurrentActiveView();
        });
    }

    // --- Supabase Realtime Cloud Relay (No .bat server required) ---
    const cloudStreams = {};
    let isrCloudChannel = null;
    let isrCloudMission = null;
    let lastCloudSendTs = 0;

    function getIsrSupabaseClient() {
        if (window.supabaseClient) return window.supabaseClient;
        if (window.supabase && window.supabase.createClient && window.SUPABASE_URL && window.SUPABASE_KEY) {
            window.supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY);
            return window.supabaseClient;
        }
        return null;
    }

    function ensureIsrCloudChannel(missionCode) {
        const sb = getIsrSupabaseClient();
        const code = (missionCode || 'ALPHA-1').toUpperCase().trim();
        if (!sb || isrCloudMission === code && isrCloudChannel) return;

        if (isrCloudChannel) {
            try { sb.removeChannel(isrCloudChannel); } catch (e) {}
            isrCloudChannel = null;
        }
        Object.keys(cloudStreams).forEach(k => delete cloudStreams[k]);
        isrCloudMission = code;

        isrCloudChannel = sb.channel(`isr:${code}`, {
            config: { broadcast: { self: false } }
        });

        isrCloudChannel.on('broadcast', { event: 'isr_frame' }, ({ payload }) => {
            if (!payload || !payload.feedId || !payload.image) return;
            cloudStreams[payload.feedId] = {
                image: payload.image,
                telemetry: payload.telemetry || {},
                ts: Date.now()
            };
        });

        isrCloudChannel.on('broadcast', { event: 'isr_audio' }, ({ payload }) => {
            if (!payload || !payload.feedId || !payload.pcm || !payload.sr) return;
            playRemoteIsrAudioChunk(payload);
        });

        isrCloudChannel.on('broadcast', { event: 'isr_stop' }, ({ payload }) => {
            const targetId = payload && payload.feedId ? payload.feedId : null;
            if (!targetId) return;
            delete cloudStreams[targetId];
            const feed = feeds.find(f => f.id === targetId);
            if (feed) {
                feed.isOnline = false;
                feed.currentImg = null;
            }
            const card = document.querySelector(`.isr-feed-card[data-feed-id="${targetId}"]`);
            if (card) {
                const badge = card.querySelector('.live-badge-pill');
                if (badge) badge.remove();
            }
            const quadFeedIds = ['feed-drone-1', 'feed-body-1', 'feed-body-2', 'feed-base-c2', 'feed-trail-1', 'feed-trail-2'];
            const qIdx = quadFeedIds.indexOf(targetId);
            if (qIdx !== -1) {
                const qLiveBadge = document.getElementById(`isr-quad-live-${qIdx + 1}`);
                if (qLiveBadge) qLiveBadge.classList.add('hidden');
                const qCanvas = document.getElementById(`isr-quad-canvas-${qIdx + 1}`);
                if (qCanvas) {
                    const qCtx = qCanvas.getContext('2d');
                    qCanvas.width = 320;
                    qCanvas.height = 240;
                    qCtx.fillStyle = '#090d16';
                    qCtx.fillRect(0, 0, 320, 240);
                    qCtx.fillStyle = '#64748b';
                    qCtx.font = 'bold 11px monospace';
                    qCtx.textAlign = 'center';
                    qCtx.fillText('STANDBY / NO SIGNAL', 160, 125);
                }
            }
            if (targetId === currentActiveFeedId) {
                lastReceivedFrame = null;
                lastReceivedTelemetry = null;
            }
            renderCurrentActiveView();
        });

        isrCloudChannel.subscribe((status) => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                const missionSnapshot = code;
                setTimeout(() => {
                    if (isrCloudMission === missionSnapshot && isrCloudChannel) {
                        isrCloudChannel = null;
                        ensureIsrCloudChannel(missionSnapshot);
                    }
                }, 2000);
            }
        });
    }

    function publishCloudIsrFrame(payload) {
        if (!payload || !payload.feedId || !payload.image) return;
        const now = Date.now();
        cloudStreams[payload.feedId] = {
            image: payload.image,
            telemetry: payload.telemetry || {},
            ts: now
        };
        if (!isrCloudChannel) ensureIsrCloudChannel(currentMissionCode);
        if (!isrCloudChannel || now - lastCloudSendTs < 280) return;
        lastCloudSendTs = now;
        isrCloudChannel.send({
            type: 'broadcast',
            event: 'isr_frame',
            payload: payload
        }).catch(() => {});
    }

    function publishCloudIsrStop(feedId) {
        if (feedId) {
            delete cloudStreams[feedId];
        } else {
            Object.keys(cloudStreams).forEach(k => delete cloudStreams[k]);
        }
        if (!isrCloudChannel) return;
        isrCloudChannel.send({
            type: 'broadcast',
            event: 'isr_stop',
            payload: { feedId: feedId }
        }).catch(() => {});
    }

    function getCloudStream(feedId) {
        const s = cloudStreams[feedId];
        if (s && Date.now() - s.ts < 15000) return s;
        return null;
    }

    function getActiveCloudStreams() {
        const now = Date.now();
        const out = [];
        for (const [fid, s] of Object.entries(cloudStreams)) {
            if (now - s.ts < 15000) {
                out.push({ feedId: fid, telemetry: s.telemetry, ageMs: now - s.ts });
            }
        }
        return out;
    }

    // --- Live Microphone Audio Relay (Single Focus Viewer hears active Bodycam/Drone mic) ---
    function unlockViewerAudio() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!viewerAudioCtx) {
                viewerAudioCtx = new AC();
            }
            if (viewerAudioCtx.state === 'suspended') {
                viewerAudioCtx.resume().catch(() => {});
            }
        } catch (e) {}
    }

    function startBroadcastMicRelay(mediaStream, roleId) {
        stopBroadcastMicRelay();
        try {
            if (!mediaStream || mediaStream.getAudioTracks().length === 0) return;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            broadcastAudioCtx = new AC({ sampleRate: 16000 });
            const source = broadcastAudioCtx.createMediaStreamSource(mediaStream);
            const proc = broadcastAudioCtx.createScriptProcessor(4096, 1, 1);
            const silentGain = broadcastAudioCtx.createGain();
            silentGain.gain.value = 0;

            proc.onaudioprocess = (ev) => {
                if (!isBroadcasting || !isrCloudChannel) return;
                const input = ev.inputBuffer.getChannelData(0);
                const i16 = new Int16Array(input.length);
                for (let i = 0; i < input.length; i++) {
                    const s = Math.max(-1, Math.min(1, input[i]));
                    i16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                const bytes = new Uint8Array(i16.buffer);
                let bin = '';
                for (let i = 0; i < bytes.length; i++) {
                    bin += String.fromCharCode(bytes[i]);
                }
                isrCloudChannel.send({
                    type: 'broadcast',
                    event: 'isr_audio',
                    payload: {
                        feedId: roleId,
                        sr: broadcastAudioCtx ? broadcastAudioCtx.sampleRate : 16000,
                        pcm: btoa(bin)
                    }
                }).catch(() => {});
            };

            source.connect(proc);
            proc.connect(silentGain);
            silentGain.connect(broadcastAudioCtx.destination);
            broadcastAudioProc = proc;
        } catch (e) {
            console.warn('[ISR] Mic audio relay unavailable:', e);
        }
    }

    function stopBroadcastMicRelay() {
        try {
            if (broadcastAudioProc) {
                broadcastAudioProc.disconnect();
                broadcastAudioProc = null;
            }
            if (broadcastAudioCtx) {
                broadcastAudioCtx.close().catch(() => {});
                broadcastAudioCtx = null;
            }
        } catch (e) {}
    }

    function playRemoteIsrAudioChunk(payload) {
        // Only play sound in Single Focus mode for the currently watched camera (and never echo own mic)
        if (isMatrixGridMode) return;
        if (currentActiveFeedId !== payload.feedId) return;
        if (isBroadcasting && broadcastRoleId === payload.feedId) return;

        try {
            unlockViewerAudio();
            if (!viewerAudioCtx || viewerAudioCtx.state !== 'running') return;
            const bin = atob(payload.pcm);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const i16 = new Int16Array(bytes.buffer);
            const f32 = new Float32Array(i16.length);
            for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;

            const buf = viewerAudioCtx.createBuffer(1, f32.length, payload.sr || 16000);
            buf.getChannelData(0).set(f32);
            const src = viewerAudioCtx.createBufferSource();
            src.buffer = buf;
            src.connect(viewerAudioCtx.destination);

            const now = viewerAudioCtx.currentTime;
            if (viewerAudioNextTime < now || viewerAudioNextTime > now + 0.35) {
                viewerAudioNextTime = now + 0.03;
            }
            src.start(viewerAudioNextTime);
            viewerAudioNextTime += buf.duration;
        } catch (e) {}
    }

    // --- Custom External Stream Connector (HLS / MP4 / MJPEG / RTSP Bridge) ---
    let customStreamInterval = null;
    let customStreamVideo = null;
    let customStreamImg = null;
    let customStreamHls = null;
    let extVideoMutedByFeedSwitch = false;

    function stopCustomStreamConnector() {
        if (customStreamInterval) {
            clearInterval(customStreamInterval);
            customStreamInterval = null;
        }
        if (customStreamHls) {
            try { customStreamHls.destroy(); } catch (e) {}
            customStreamHls = null;
        }
        if (customStreamVideo) {
            try {
                customStreamVideo.muted = true;
                customStreamVideo.volume = 0;
                customStreamVideo.pause();
                customStreamVideo.removeAttribute('src');
                customStreamVideo.load();
                if (customStreamVideo.parentNode) customStreamVideo.parentNode.removeChild(customStreamVideo);
            } catch (e) {}
            customStreamVideo = null;
        }
        document.querySelectorAll('video[data-trc-ext-stream="1"]').forEach(v => {
            try {
                v.muted = true;
                v.volume = 0;
                v.pause();
                v.removeAttribute('src');
                v.load();
                if (v.parentNode) v.parentNode.removeChild(v);
            } catch (e) {}
        });
        if (customStreamImg) {
            try {
                customStreamImg.src = '';
                if (customStreamImg.parentNode) customStreamImg.parentNode.removeChild(customStreamImg);
            } catch (e) {}
            customStreamImg = null;
        }
    }

    function drawExternalFrameToQuadOrSingle(sourceEl, labelText, hudBadge) {
        if (isMatrixGridMode) {
            if (customStreamVideo && !customStreamVideo.muted) {
                extVideoMutedByFeedSwitch = true;
                customStreamVideo.muted = true;
            }
            const qCanvas = document.getElementById('isr-quad-canvas-1');
            const qLiveBadge = document.getElementById('isr-quad-live-1');
            if (qLiveBadge) qLiveBadge.classList.remove('hidden');
            if (qCanvas) {
                const qCtx = qCanvas.getContext('2d');
                if (qCtx) {
                    qCanvas.width = 320;
                    qCanvas.height = 240;
                    qCtx.drawImage(sourceEl, 0, 0, 320, 240);
                }
            }
            return;
        }

        if (currentActiveFeedId !== 'feed-drone-1') {
            if (customStreamVideo && !customStreamVideo.muted) {
                extVideoMutedByFeedSwitch = true;
                customStreamVideo.muted = true;
            }
            return;
        }

        if (extVideoMutedByFeedSwitch && customStreamVideo && customStreamVideo.dataset.pttPrevMuted === undefined) {
            extVideoMutedByFeedSwitch = false;
            customStreamVideo.muted = false;
        }

        const canvas = document.getElementById('isr-stream-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width = canvas.clientWidth || 640;
        const h = canvas.height = canvas.clientHeight || 360;
        ctx.drawImage(sourceEl, 0, 0, w, h);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        for (let y = 0; y < h; y += 4) {
            ctx.fillRect(0, y, w, 1);
        }

        const telemetry = {
            battery: hudBadge || 'EXT STREAM',
            heading: 'LIVE',
            speed: 'DRONE-1',
            role: 'AIR_DRONE',
            label: labelText || 'EXTERNAL STREAM'
        };
        drawTacticalHud(ctx, w, h, telemetry, true);
        if (isMirroredToMain) {
            renderMainviewMirror(sourceEl, telemetry);
        }
    }

    function startImageCanvasLoop(imgEl, labelText) {
        customStreamInterval = setInterval(() => {
            if (!imgEl || !imgEl.complete || !imgEl.naturalWidth) return;
            drawExternalFrameToQuadOrSingle(imgEl, labelText, 'MJPEG CAM');
        }, 80);
    }

    function startVideoCanvasLoop(videoEl, labelText) {
        customStreamInterval = setInterval(() => {
            if (!videoEl || videoEl.readyState < 2) return;
            drawExternalFrameToQuadOrSingle(videoEl, labelText, 'EXT STREAM');
        }, 66);
    }

    function loadHlsScript() {
        if (window.Hls) return Promise.resolve(true);
        return new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = './lib/hls.min.js';
            s.onload = () => resolve(!!window.Hls);
            s.onerror = () => resolve(false);
            document.head.appendChild(s);
        });
    }

    window.connectCustomStreamUrl = async function() {
        const input = document.getElementById('custom-stream-url-input');
        const rawUrl = input ? input.value.trim() : '';
        if (!rawUrl) {
            showToast('⚠️ Enter a stream URL first (e.g. .m3u8, .mp4, or rtsp://)');
            return;
        }

        localStorage.setItem('trc_custom_stream_url', rawUrl);
        stopCustomStreamConnector();
        window.switchIsrFeed('feed-drone-1');
        if (window.closeByodWizardModal) window.closeByodWizardModal();

        function launchAndroidNativePlayer(targetUrl) {
            showToast('📡 Launching native Android stream player...');
            const intentUrl = 'intent://play?url=' + encodeURIComponent(targetUrl) + '#Intent;scheme=trc-rtsp;package=tacticleRangeCardv.io;end';
            window.location.href = intentUrl;
        }

        const isLocalBridgeHost = (
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1' ||
            /^192\.168\.|^10\.|^172\./.test(window.location.hostname)
        );

        let playUrl = rawUrl;
        if (/^rtsp:\/\//i.test(rawUrl) || /^rtmp:\/\//i.test(rawUrl)) {
            if (/^rtsp:\/\//i.test(rawUrl) && /Android/i.test(navigator.userAgent || '') && !isLocalBridgeHost) {
                launchAndroidNativePlayer(rawUrl);
                return;
            }
            let bridged = false;
            if (isLocalBridgeHost) {
                try {
                    showToast('🔄 Bridging RTSP/RTMP via local FFmpeg server...');
                    const bridgeRes = await fetch('/api/rtsp_bridge?url=' + encodeURIComponent(rawUrl));
                    if (bridgeRes.ok) {
                        const bridgeData = await bridgeRes.json();
                        if (bridgeData && bridgeData.ok && bridgeData.hlsUrl) {
                            playUrl = bridgeData.hlsUrl;
                            bridged = true;
                        }
                    } else if (bridgeRes.status === 502) {
                        const errData = await bridgeRes.json().catch(() => ({}));
                        showToast('⚠️ RTSP bridge failed: ' + (errData.error ? errData.error.trim().split(/\r?\n/).pop().slice(0, 80) : 'stream unreachable'));
                        return;
                    }
                } catch (e) {}
            }

            if (!bridged) {
                if (/^rtsp:\/\//i.test(rawUrl) && /Android/i.test(navigator.userAgent || '')) {
                    launchAndroidNativePlayer(rawUrl);
                    return;
                }
                showToast('ℹ️ Browsers cannot decode raw RTSP directly—checking local MediaMTX HLS bridge (localhost:8888)...');
                playUrl = 'http://localhost:8888/live/index.m3u8';
            }
        } else if (/^http:\/\//i.test(rawUrl) && window.location.protocol === 'https:') {
            showToast('⚠️ Plain http:// streams are blocked on HTTPS pages — use https:// or rtsp://.');
            return;
        }

        const isHls = /\.m3u8(\?|#|$)/i.test(playUrl);
        const isVideoFile = /\.(mp4|webm|ogg|mov)(\?|$)/i.test(playUrl);
        const isLikelyMjpeg = !isHls && !isVideoFile && /(\/video(\?|$)|mjpg|mjpeg|shot\.jpg|videofeed)/i.test(playUrl);
        if (isLikelyMjpeg) {
            const img = document.createElement('img');
            img.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:2px;height:2px;opacity:0;pointer-events:none;';
            img.onload = () => {
                showToast('🟢 CONNECTED MJPEG STREAM TO AIR-1 DRONE');
                startImageCanvasLoop(img, 'MJPEG STREAM');
            };
            img.onerror = () => {
                showToast('⚠️ Could not load MJPEG stream URL.');
                stopCustomStreamConnector();
            };
            img.src = playUrl;
            document.body.appendChild(img);
            customStreamImg = img;
            return;
        }

        const video = document.createElement('video');
        video.dataset.trcExtStream = '1';
        video.muted = false;
        video.volume = 1.0;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.autoplay = true;
        video.preload = 'auto';
        video.style.cssText = 'position:fixed;top:0;left:0;width:16px;height:16px;opacity:0.01;pointer-events:none;z-index:-1;';
        document.body.appendChild(video);
        customStreamVideo = video;

        const onReady = () => {
            video.muted = false;
            video.play().catch(() => {
                video.muted = true;
                video.play().catch(() => {});
                const unmuteOnce = () => {
                    if (customStreamVideo === video) video.muted = false;
                };
                document.addEventListener('click', unmuteOnce, { once: true });
                document.addEventListener('touchstart', unmuteOnce, { once: true });
            });
            showToast('🟢 CONNECTED EXTERNAL STREAM TO AIR-1 DRONE');
            startVideoCanvasLoop(video, isHls ? 'HLS DRONE FEED' : 'EXT STREAM');
        };

        video.addEventListener('error', () => {
            if (customStreamVideo !== video) return;
            const errCode = video.error ? video.error.code : 'unknown';
            const errMsg = video.error && video.error.message ? ` (${video.error.message})` : '';
            const hlsSup = !!(window.Hls && window.Hls.isSupported());
            console.error('[ISR EXT VIDEO ERROR]', errCode, errMsg, playUrl, { isHls, hlsSup });
            if (/^rtsp:\/\//i.test(rawUrl) || /^rtmp:\/\//i.test(rawUrl)) {
                showToast('⚠️ No MediaMTX bridge detected on localhost:8888 for RTSP. Use HLS (.m3u8) or run MediaMTX.');
            } else {
                showToast(`⚠️ Stream error (code ${errCode}${errMsg}) [hls=${isHls}, sup=${hlsSup}] [${playUrl.slice(0, 55)}]`);
            }
            stopCustomStreamConnector();
        }, { once: true });

        if (isHls) {
            const loaded = await loadHlsScript();
            if (!loaded) {
                showToast('⚠️ Failed to load local ./lib/hls.min.js');
                stopCustomStreamConnector();
                return;
            }
        }

        if (isHls && window.Hls && window.Hls.isSupported()) {
            const hls = new window.Hls({
                manifestLoadingTimeOut: 20000,
                manifestLoadingMaxRetry: 3,
                levelLoadingTimeOut: 20000,
                fragLoadingTimeOut: 20000
            });
            customStreamHls = hls;
            let mediaRecovered = false;
            hls.loadSource(playUrl);
            hls.attachMedia(video);
            hls.on(window.Hls.Events.MANIFEST_PARSED, onReady);
            hls.on(window.Hls.Events.ERROR, (_, data) => {
                if (data && data.fatal) {
                    if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
                        mediaRecovered = true;
                        hls.recoverMediaError();
                        return;
                    }
                    console.error('[ISR HLS FATAL]', data.type, data.details, data);
                    const httpCode = (data.response && data.response.code !== undefined) ? ` HTTP ${data.response.code}` : '';
                    showToast(`⚠️ HLS stream failed (${data.details || 'check URL'}${httpCode}) [${playUrl.slice(0, 48)}].`);
                    stopCustomStreamConnector();
                }
            });
        } else {
            video.src = playUrl;
            video.load();
            video.play().catch(() => {
                video.muted = true;
                video.play().catch(() => {});
            });
            video.addEventListener('loadeddata', onReady, { once: true });
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initIsr);
    } else {
        initIsr();
    }

})();
