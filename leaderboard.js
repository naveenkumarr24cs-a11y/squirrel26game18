/**
 * SQUIRREL GAME — Real-Time Leaderboard Service
 * Hybrid adapter: Firebase Realtime Database (live global sync) + localStorage fallback.
 *
 * Loaded as a classic script before game.js so window.LeaderboardService is always ready.
 * Uses dynamic ES module imports for Firebase ONLY when FIREBASE_CONFIG is filled in.
 *
 * To enable GLOBAL real-time sync across all players:
 * 1. Create a free Firebase project at https://console.firebase.google.com/
 * 2. Build -> Authentication -> Sign-in method -> enable "Anonymous"
 * 3. Build -> Realtime Database -> Create Database
 * 4. Realtime Database -> Rules -> paste contents of database.rules.json and Publish
 * 5. Project Settings -> Your apps -> Web app -> copy config into FIREBASE_CONFIG below
 */
(function () {
    'use strict';

    // Paste your Firebase Web App config here to activate global real-time sync.
    // Leaving apiKey/databaseURL empty runs smoothly in instant LOCAL mode.
    const FIREBASE_CONFIG = {
        apiKey: 'AIzaSyBv8H12fMk3uoa4n5MVBaf-uKNAX4DL0I0',
        authDomain: 'squirrel26game.firebaseapp.com',
        databaseURL: 'https://squirrel26game-default-rtdb.asia-southeast1.firebasedatabase.app',
        projectId: 'squirrel26game',
        storageBucket: 'squirrel26game.firebasestorage.app',
        messagingSenderId: '1030163162140',
        appId: '1:1030163162140:web:baa40133c47e51b5422bd9'
    };

    const FIREBASE_SDK_VERSION = '10.12.5';
    const ALLOWED_HATS = ['none', 'top_hat', 'aviators', 'crown'];
    const MAX_SCORE = 100000;
    const MAX_ENTRIES = 100;
    const PULSE_DURATION_MS = 2600;

    const STORAGE_UID_KEY = 'squirrelgame_lb_uid';
    const STORAGE_NAME_KEY = 'squirrelgame_player_name';
    const STORAGE_CACHE_KEY = 'squirrelgame_lb_local_v1';

    let mode = 'local'; // 'live' | 'connecting' | 'local'
    let onChangeCallback = null;
    let initialized = false;

    // Identity
    let localUid = getOrCreateLocalUid();
    let activeUid = localUid;
    let playerName = loadOrCreatePlayerName();

    // Cached raw maps { [uid]: { uid, name, score, hat, updatedAt } }
    let rawAllMap = {};
    let rawDailyMap = {};
    let cachedDayKey = getTodayKey();

    // Sorted arrays ready for Canvas rendering
    let sortedAll = [];
    let sortedDaily = [];

    // Tracks recent score/join updates for glow pulse animation
    const recentUpdates = new Map();
    let hasInitialAllSnapshot = false;
    let hasInitialDailySnapshot = false;

    // Firebase runtime handles (populated only when configured)
    let fbDb = null;
    let fbRef = null;
    let fbGet = null;
    let fbSet = null;
    let fbUpdate = null;
    let fbServerTimestamp = null;
    let fbReady = false;
    let fbUnsubAll = null;
    let fbUnsubDaily = null;
    let fbUnsubConn = null;
    let fbDailySubscribedDay = '';

    // ─── Helpers ─────────────────────────────────────────────────────────────
    function getTodayKey() {
        return new Date().toISOString().slice(0, 10); // UTC YYYY-MM-DD
    }

    function getOrCreateLocalUid() {
        try {
            let uid = localStorage.getItem(STORAGE_UID_KEY);
            if (!uid) {
                uid = 'loc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
                localStorage.setItem(STORAGE_UID_KEY, uid);
            }
            return uid;
        } catch (e) {
            return 'loc_guest';
        }
    }

    function sanitizeName(input) {
        if (typeof input !== 'string') return '';
        return input
            .toUpperCase()
            .replace(/[^A-Z0-9 _-]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 12);
    }

    function sanitizeHat(hat) {
        return ALLOWED_HATS.includes(hat) ? hat : 'none';
    }

    function sanitizeScore(score) {
        const n = Math.floor(Number(score) || 0);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(MAX_SCORE, n);
    }

    function loadOrCreatePlayerName() {
        try {
            const saved = sanitizeName(localStorage.getItem(STORAGE_NAME_KEY) || '');
            if (saved) return saved;
            const rand = Math.floor(1000 + Math.random() * 9000);
            const fallback = `SQUIRREL${rand}`.slice(0, 12);
            localStorage.setItem(STORAGE_NAME_KEY, fallback);
            return fallback;
        } catch (e) {
            return 'SQUIRREL';
        }
    }

    function isFirebaseConfigured() {
        return Boolean(
            FIREBASE_CONFIG &&
            typeof FIREBASE_CONFIG.apiKey === 'string' &&
            FIREBASE_CONFIG.apiKey.trim().length > 0 &&
            !FIREBASE_CONFIG.apiKey.includes('YOUR_') &&
            typeof FIREBASE_CONFIG.databaseURL === 'string' &&
            FIREBASE_CONFIG.databaseURL.trim().length > 0 &&
            !FIREBASE_CONFIG.databaseURL.includes('YOUR_')
        );
    }

    // ─── Local Cache Persistence ─────────────────────────────────────────────
    function loadLocalCache() {
        const today = getTodayKey();
        cachedDayKey = today;
        try {
            const raw = localStorage.getItem(STORAGE_CACHE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                rawAllMap = (parsed && parsed.all && typeof parsed.all === 'object') ? parsed.all : {};
                rawDailyMap = (parsed && parsed.daily && parsed.daily[today] && typeof parsed.daily[today] === 'object')
                    ? parsed.daily[today]
                    : {};
            }
        } catch (e) {
            rawAllMap = {};
            rawDailyMap = {};
        }

        // Seed existing personal high score so returning players see their best immediately
        try {
            const existingHi = sanitizeScore(localStorage.getItem('squirrelgame_hi') || '0');
            const existingHat = sanitizeHat(localStorage.getItem('squirrelgame_selected_hat') || 'none');
            if (existingHi > 0 && !rawAllMap[localUid]) {
                rawAllMap[localUid] = {
                    uid: localUid,
                    name: playerName,
                    score: existingHi,
                    hat: existingHat,
                    updatedAt: Date.now()
                };
                saveLocalCache();
            }
        } catch (e) {
            // Safe ignore
        }

        rebuildSorted();
    }

    function saveLocalCache() {
        const today = getTodayKey();
        try {
            const payload = {
                all: trimMap(rawAllMap),
                daily: {
                    [today]: trimMap(rawDailyMap)
                }
            };
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(payload));
        } catch (e) {
            // Safe ignore (quota / private mode)
        }
    }

    function trimMap(mapObj) {
        const arr = Object.values(mapObj)
            .filter(entry => entry && entry.uid && typeof entry.score === 'number')
            .sort((a, b) => b.score - a.score || (a.updatedAt || 0) - (b.updatedAt || 0))
            .slice(0, MAX_ENTRIES);
        const out = {};
        for (const item of arr) {
            out[item.uid] = item;
        }
        return out;
    }

    function buildSortedList(mapObj) {
        const items = Object.entries(mapObj || {})
            .map(([key, val]) => {
                if (!val || typeof val !== 'object') return null;
                const uid = val.uid || key;
                const score = sanitizeScore(val.score);
                if (score <= 0) return null;
                return {
                    uid,
                    name: sanitizeName(val.name || 'PLAYER') || 'PLAYER',
                    score,
                    hat: sanitizeHat(val.hat),
                    updatedAt: Number(val.updatedAt) || 0,
                    isMe: uid === activeUid || uid === localUid
                };
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score || a.updatedAt - b.updatedAt);

        // Deduplicate if both localUid and Firebase activeUid briefly appear during upgrade
        const seen = new Set();
        const deduped = [];
        for (const entry of items) {
            if (entry.isMe) {
                if (seen.has('__ME__')) continue;
                seen.add('__ME__');
            }
            deduped.push(entry);
        }

        return deduped.map((entry, idx) => ({
            ...entry,
            rank: idx + 1
        }));
    }

    function rebuildSorted() {
        sortedAll = buildSortedList(rawAllMap);
        sortedDaily = buildSortedList(rawDailyMap);
        notifyChange();
    }

    function notifyChange() {
        if (typeof onChangeCallback === 'function') {
            try {
                onChangeCallback({
                    mode,
                    all: sortedAll,
                    today: sortedDaily
                });
            } catch (e) {
                console.error('Leaderboard listener error:', e);
            }
        }
    }

    function markUpdatedEntries(prevMap, nextMap) {
        const now = performance.now();
        for (const [uid, entry] of Object.entries(nextMap || {})) {
            const prev = prevMap ? prevMap[uid] : null;
            if (!prev || entry.score > prev.score) {
                recentUpdates.set(uid, now);
            }
        }
    }

    function ensureDayFresh() {
        const today = getTodayKey();
        if (today !== cachedDayKey) {
            cachedDayKey = today;
            rawDailyMap = {};
            hasInitialDailySnapshot = false;
            rebuildSorted();
            if (fbReady && fbDailySubscribedDay !== today) {
                subscribeDailyFirebase(today);
            }
        }
    }

    // ─── Firebase Real-Time Connection ───────────────────────────────────────
    async function initFirebase() {
        if (!isFirebaseConfigured()) {
            mode = 'local';
            notifyChange();
            return;
        }

        mode = 'connecting';
        notifyChange();

        try {
            const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
            const [appMod, authMod, dbMod] = await Promise.all([
                import(`${base}/firebase-app.js`),
                import(`${base}/firebase-auth.js`),
                import(`${base}/firebase-database.js`)
            ]);

            const app = appMod.initializeApp(FIREBASE_CONFIG);
            const auth = authMod.getAuth(app);
            const db = dbMod.getDatabase(app);

            fbDb = db;
            fbRef = dbMod.ref;
            fbGet = dbMod.get;
            fbSet = dbMod.set;
            fbUpdate = dbMod.update;
            fbServerTimestamp = dbMod.serverTimestamp;

            // Sign in anonymously so Database Rules can enforce auth.uid === $uid
            let user = auth.currentUser;
            if (!user) {
                const cred = await authMod.signInAnonymously(auth);
                user = cred.user;
            }
            activeUid = user.uid;
            fbReady = true;

            // Track live WebSocket connectivity state
            const connRef = dbMod.ref(db, '.info/connected');
            fbUnsubConn = dbMod.onValue(connRef, (snap) => {
                const connected = snap.val() === true;
                mode = connected ? 'live' : 'local';
                notifyChange();
            });

            // Real-time All-Time top 100 subscription
            const allQuery = dbMod.query(
                dbMod.ref(db, 'scores'),
                dbMod.orderByChild('score'),
                dbMod.limitToLast(MAX_ENTRIES)
            );
            fbUnsubAll = dbMod.onValue(
                allQuery,
                (snap) => {
                    const data = snap.val() || {};
                    const nextMap = {};
                    for (const [uid, val] of Object.entries(data)) {
                        if (val && typeof val === 'object') {
                            nextMap[uid] = { uid, ...val };
                        }
                    }
                    if (hasInitialAllSnapshot) {
                        markUpdatedEntries(rawAllMap, nextMap);
                    }
                    hasInitialAllSnapshot = true;
                    rawAllMap = nextMap;
                    rebuildSorted();
                },
                (err) => {
                    console.warn('Leaderboard all-time sync error:', err.message);
                    mode = 'local';
                    notifyChange();
                }
            );

            // Real-time Today top 100 subscription
            subscribeDailyFirebase(getTodayKey(), dbMod);

            // If user already had a higher local best before connecting, sync it up once
            const localBest = sanitizeScore(localStorage.getItem('squirrelgame_hi') || '0');
            if (localBest > 0) {
                const existingHat = sanitizeHat(localStorage.getItem('squirrelgame_selected_hat') || 'none');
                syncRecordToFirebase(`scores/${activeUid}`, localBest, existingHat).catch(() => {});
            }
        } catch (err) {
            console.warn('Firebase unavailable, staying in LOCAL leaderboard mode:', err);
            mode = 'local';
            fbReady = false;
            notifyChange();
        }
    }

    function subscribeDailyFirebase(dayKey, dbModRef) {
        if (!fbDb) return;
        const doSubscribe = async () => {
            const dbMod = dbModRef || await import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-database.js`);
            if (fbUnsubDaily) {
                try { fbUnsubDaily(); } catch (e) {}
                fbUnsubDaily = null;
            }
            fbDailySubscribedDay = dayKey;
            const dailyQuery = dbMod.query(
                dbMod.ref(fbDb, `daily/${dayKey}`),
                dbMod.orderByChild('score'),
                dbMod.limitToLast(MAX_ENTRIES)
            );
            fbUnsubDaily = dbMod.onValue(
                dailyQuery,
                (snap) => {
                    const data = snap.val() || {};
                    const nextMap = {};
                    for (const [uid, val] of Object.entries(data)) {
                        if (val && typeof val === 'object') {
                            nextMap[uid] = { uid, ...val };
                        }
                    }
                    if (hasInitialDailySnapshot) {
                        markUpdatedEntries(rawDailyMap, nextMap);
                    }
                    hasInitialDailySnapshot = true;
                    rawDailyMap = nextMap;
                    rebuildSorted();
                },
                (err) => {
                    console.warn('Leaderboard daily sync error:', err.message);
                }
            );
        };
        doSubscribe().catch(() => {});
    }

    async function syncRecordToFirebase(path, score, hat) {
        if (!fbReady || !fbDb || score <= 0) return false;
        const nodeRef = fbRef(fbDb, path);
        let prevScore = 0;
        try {
            const snap = await fbGet(nodeRef);
            if (snap.exists()) {
                prevScore = sanitizeScore(snap.val().score);
            }
        } catch (e) {
            // Proceed cautiously; DB rules protect against lowering scores
        }
        if (score > prevScore) {
            await fbSet(nodeRef, {
                name: playerName,
                score,
                hat: sanitizeHat(hat),
                updatedAt: fbServerTimestamp()
            });
            return true;
        }
        return false;
    }

    // ─── Public API ──────────────────────────────────────────────────────────
    const api = {
        init(onChange) {
            if (typeof onChange === 'function') {
                onChangeCallback = onChange;
            }
            if (initialized) {
                notifyChange();
                return;
            }
            initialized = true;
            loadLocalCache();
            initFirebase();
        },

        getMode() {
            return mode;
        },

        getPlayerName() {
            return playerName;
        },

        getEntries(tab) {
            ensureDayFresh();
            return tab === 'today' ? sortedDaily : sortedAll;
        },

        getMyStatus(tab) {
            const list = this.getEntries(tab);
            const total = list.length;
            const me = list.find(entry => entry.isMe);
            if (!me) {
                return {
                    rank: null,
                    score: 0,
                    total,
                    nextGap: total > 0 ? list[total - 1].score + 1 : 0,
                    name: playerName
                };
            }
            const nextAbove = me.rank > 1 ? list[me.rank - 2] : null;
            return {
                rank: me.rank,
                score: me.score,
                total,
                nextGap: nextAbove ? Math.max(0, nextAbove.score - me.score + 1) : 0,
                name: playerName
            };
        },

        isRecentUpdate(uid) {
            const ts = recentUpdates.get(uid);
            if (!ts) return false;
            if (performance.now() - ts > PULSE_DURATION_MS) {
                recentUpdates.delete(uid);
                return false;
            }
            return true;
        },

        async submitScore(rawScore, rawHat) {
            ensureDayFresh();
            const score = sanitizeScore(rawScore);
            const hat = sanitizeHat(rawHat);
            const today = getTodayKey();

            if (score <= 0) {
                const st = this.getMyStatus('all');
                return {
                    rank: st.rank,
                    total: st.total,
                    isNewBest: false,
                    isTop5: Boolean(st.rank && st.rank <= 5),
                    score: st.score
                };
            }

            const uid = fbReady ? activeUid : localUid;
            const prevAll = rawAllMap[uid] || rawAllMap[localUid];
            const prevDaily = rawDailyMap[uid] || rawDailyMap[localUid];
            let isNewBest = false;

            // Update local cache right away for instant zero-lag feedback
            if (!prevAll || score > prevAll.score) {
                isNewBest = true;
                rawAllMap[uid] = {
                    uid,
                    name: playerName,
                    score,
                    hat,
                    updatedAt: Date.now()
                };
                recentUpdates.set(uid, performance.now());
            }
            if (!prevDaily || score > prevDaily.score) {
                rawDailyMap[uid] = {
                    uid,
                    name: playerName,
                    score,
                    hat,
                    updatedAt: Date.now()
                };
            }

            saveLocalCache();
            rebuildSorted();

            // Push to Firebase Realtime Database in the background
            if (fbReady) {
                try {
                    const [allWrote] = await Promise.all([
                        syncRecordToFirebase(`scores/${activeUid}`, score, hat),
                        syncRecordToFirebase(`daily/${today}/${activeUid}`, score, hat)
                    ]);
                    if (allWrote) isNewBest = true;
                } catch (err) {
                    console.warn('Could not sync score to Firebase (kept locally):', err.message);
                }
            }

            const st = this.getMyStatus('all');
            return {
                rank: st.rank,
                total: st.total,
                isNewBest,
                isTop5: Boolean(st.rank && st.rank <= 5),
                score
            };
        },

        async updateName(newName) {
            const clean = sanitizeName(newName);
            if (!clean) return false;
            playerName = clean;
            try {
                localStorage.setItem(STORAGE_NAME_KEY, playerName);
            } catch (e) {}

            // Update cached local entries immediately
            const uids = [activeUid, localUid];
            for (const uid of uids) {
                if (rawAllMap[uid]) rawAllMap[uid] = { ...rawAllMap[uid], name: playerName };
                if (rawDailyMap[uid]) rawDailyMap[uid] = { ...rawDailyMap[uid], name: playerName };
            }
            saveLocalCache();
            rebuildSorted();

            // Propagate rename to existing Firebase records (allowed by score >= oldScore rule)
            if (fbReady && fbDb) {
                const today = getTodayKey();
                const updatePath = async (path) => {
                    const nodeRef = fbRef(fbDb, path);
                    const snap = await fbGet(nodeRef);
                    if (snap.exists()) {
                        await fbUpdate(nodeRef, {
                            name: playerName,
                            updatedAt: fbServerTimestamp()
                        });
                    }
                };
                try {
                    await Promise.all([
                        updatePath(`scores/${activeUid}`),
                        updatePath(`daily/${today}/${activeUid}`)
                    ]);
                } catch (err) {
                    console.warn('Could not sync player rename to Firebase:', err.message);
                }
            }
            return true;
        },

        sanitizeName,
        isConfigured: isFirebaseConfigured
    };

    window.LeaderboardService = api;
})();