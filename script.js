/* =========================================================================
   गीतों का गुलशन — script.js
   =========================================================================

   HOW LOGIN WORKS HERE:

   Spotify requires every app to register a free Client ID — there's no way
   around that, but you no longer need to edit this file to do it. Click the
   gear icon next to "Connect Spotify" in the page itself; it walks you
   through creating the app at developer.spotify.com/dashboard and lets you
   paste the Client ID right there. It's saved in this browser's storage.

   Two real Spotify limits to know about, no matter how the Client ID gets in:
   - A brand-new Spotify app only works for up to 25 Spotify accounts you
     manually add under "User Management" in the dashboard, until you
     request "Extended Quota Mode" (needs Spotify's app review) to open it
     to any visitor.
   - Actually playing audio (not just showing track info) uses Spotify's Web
     Playback SDK, which requires the logged-in listener to have Spotify
     PREMIUM, and works in desktop Chrome/Edge/Firefox/Opera (not Safari's
     restricted autoplay / iOS browsers).

   Everything below runs entirely in the browser (Authorization Code with
   PKCE) — no server, no client secret needed.
   ========================================================================= */

const LS_CLIENT_ID = "gg_spotify_client_id";

function getConfiguredClientId() {
  return (window.SPOTIFY_CONFIG && window.SPOTIFY_CONFIG.clientId || "").trim();
}

function getClientId() {
  // Priority: config.js (real deployment, same for every visitor) first,
  // then a locally-saved override (only used for on-this-device testing
  // via the gear-icon panel).
  return getConfiguredClientId() || localStorage.getItem(LS_CLIENT_ID) || "";
}

function isUsingLocalOverride() {
  return !getConfiguredClientId() && !!localStorage.getItem(LS_CLIENT_ID);
}

const REDIRECT_URI = window.location.origin + window.location.pathname;

const SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "playlist-read-private",
  "playlist-read-collaborative"
].join(" ");

const LS_KEYS = {
  verifier: "gg_pkce_verifier",
  access: "gg_access_token",
  refresh: "gg_refresh_token",
  expires: "gg_expires_at"
};

/* ---------------------------------------------------------------------
   DOM references
   --------------------------------------------------------------------- */
const el = {
  connectBtn: document.getElementById("connectBtn"),
  connectDot: document.getElementById("connectDot"),
  connectLabel: document.getElementById("connectLabel"),
  playlistForm: document.getElementById("playlistForm"),
  playlistInput: document.getElementById("playlistInput"),
  playlistList: document.getElementById("playlistList"),
  trackName: document.getElementById("trackName"),
  artistName: document.getElementById("artistName"),
  marquee: document.querySelector(".marquee"),
  albumArt: document.getElementById("albumArt"),
  disc: document.getElementById("disc"),
  discLabel: document.getElementById("discLabel"),
  eq: document.getElementById("eq"),
  prevBtn: document.getElementById("prevBtn"),
  nextBtn: document.getElementById("nextBtn"),
  playPauseBtn: document.getElementById("playPauseBtn"),
  playIcon: document.getElementById("playIcon"),
  pauseIcon: document.getElementById("pauseIcon"),
  knob: document.getElementById("knob"),
  knobRing: document.getElementById("knobRing"),
  statusLine: document.getElementById("statusLine"),
  settingsBtn: document.getElementById("settingsBtn"),
  settingsOverlay: document.getElementById("settingsOverlay"),
  settingsCancelBtn: document.getElementById("settingsCancelBtn"),
  settingsSaveBtn: document.getElementById("settingsSaveBtn"),
  clientIdField: document.getElementById("clientIdField"),
  redirectUriField: document.getElementById("redirectUriField"),
  copyRedirectBtn: document.getElementById("copyRedirectBtn")
};

/* ---------------------------------------------------------------------
   Tiny synthesized click sound (no external audio file needed)
   --------------------------------------------------------------------- */
let audioCtx;
function playClick(kind = "tap") {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(kind === "tap" ? 850 : 550, t0);
    osc.frequency.exponentialRampToValueAtTime(120, t0 + 0.08);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.1);
  } catch (e) { /* audio not available yet, ignore */ }
}

function pressAnimate(button) {
  button.classList.add("is-pressed");
  setTimeout(() => button.classList.remove("is-pressed"), 130);
}

function setStatus(text) {
  el.statusLine.textContent = text;
}

/* =========================================================================
   PKCE helpers
   ========================================================================= */
function randomString(length) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const values = crypto.getRandomValues(new Uint8Array(length));
  values.forEach((v) => (result += chars[v % chars.length]));
  return result;
}

async function sha256(plain) {
  const data = new TextEncoder().encode(plain);
  return crypto.subtle.digest("SHA-256", data);
}

function base64UrlEncode(buffer) {
  let str = "";
  const bytes = new Uint8Array(buffer);
  bytes.forEach((b) => (str += String.fromCharCode(b)));
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function beginSpotifyLogin() {
  if (window.location.protocol === "file:") {
    alert(
      "Spotify won't accept a file:/// address for login.\n\n" +
      "Serve this folder through a local server instead — e.g. run " +
      "`python -m http.server 5500` in this folder, then open " +
      "http://127.0.0.1:5500 in your browser — or deploy it to real " +
      "hosting (GitHub Pages, Netlify, etc.)."
    );
    return;
  }
  const clientId = getClientId();
  if (!clientId) {
    openSettingsModal();
    return;
  }
  const verifier = randomString(64);
  localStorage.setItem(LS_KEYS.verifier, verifier);
  const challenge = base64UrlEncode(await sha256(verifier));

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES,
    code_challenge_method: "S256",
    code_challenge: challenge,
    redirect_uri: REDIRECT_URI
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

async function exchangeCodeForToken(code) {
  const verifier = localStorage.getItem(LS_KEYS.verifier);
  const body = new URLSearchParams({
    client_id: getClientId(),
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier
  });

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!res.ok) throw new Error("token exchange failed");
  const data = await res.json();
  storeTokens(data);
}

async function refreshAccessToken() {
  const refreshToken = localStorage.getItem(LS_KEYS.refresh);
  if (!refreshToken) return null;
  const body = new URLSearchParams({
    client_id: getClientId(),
    grant_type: "refresh_token",
    refresh_token: refreshToken
  });
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!res.ok) return null;
  const data = await res.json();
  storeTokens(data);
  return data.access_token;
}

function storeTokens(data) {
  localStorage.setItem(LS_KEYS.access, data.access_token);
  if (data.refresh_token) localStorage.setItem(LS_KEYS.refresh, data.refresh_token);
  const expiresAt = Date.now() + data.expires_in * 1000;
  localStorage.setItem(LS_KEYS.expires, String(expiresAt));
}

async function getValidToken() {
  const expiresAt = Number(localStorage.getItem(LS_KEYS.expires) || 0);
  const access = localStorage.getItem(LS_KEYS.access);
  if (access && Date.now() < expiresAt - 30000) return access;
  return refreshAccessToken();
}

/* =========================================================================
   Boot: handle redirect back from Spotify, or show "Connect" state
   ========================================================================= */
let player = null;
let deviceId = null;
let currentTrackUris = [];

async function boot() {
  // Hide the local-override gear icon once the site is properly configured —
  // regular visitors should never need to see or touch it.
  if (getConfiguredClientId()) {
    el.settingsBtn.style.display = "none";
  }

  if (window.location.protocol === "file:") {
    setStatus("open this via a local server, not by double-clicking the file");
  }

  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get("code");

  if (code) {
    setStatus("connecting to spotify…");
    try {
      await exchangeCodeForToken(code);
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (e) {
      setStatus("connection failed — try again");
      console.error(e);
      return;
    }
  }

  const token = await getValidToken();
  if (token) {
    markConnected();
    initPlayer();
  } else {
    setStatus("not connected");
  }
}

function markConnected() {
  el.connectDot.classList.add("is-connected");
  el.connectLabel.textContent = "Connected";
  el.playlistForm.classList.remove("hidden");
  setStatus("connected — paste a playlist link above");
}

/* =========================================================================
   Web Playback SDK
   ========================================================================= */
window.onSpotifyWebPlaybackSDKReady = () => {
  // SDK script has loaded; actual player is created once we have a token,
  // inside initPlayer() below (called from boot()).
};

function initPlayer() {
  if (player) return;

  const tryInit = () => {
    if (!window.Spotify) { setTimeout(tryInit, 200); return; }

    player = new Spotify.Player({
      name: "गीतों का गुलशन",
      getOAuthToken: (cb) => { getValidToken().then((t) => cb(t)); },
      volume: 0.6
    });

    player.addListener("ready", ({ device_id }) => {
      deviceId = device_id;
      setStatus("device ready — pick a track");
    });

    player.addListener("not_ready", () => {
      setStatus("device offline");
    });

    player.addListener("initialization_error", ({ message }) => {
      setStatus("playback init error");
      console.error(message);
    });

    player.addListener("authentication_error", ({ message }) => {
      setStatus("auth error — reconnect spotify");
      console.error(message);
    });

    player.addListener("account_error", ({ message }) => {
      setStatus("spotify premium required to play audio");
      console.error(message);
    });

    player.addListener("player_state_changed", (state) => {
      if (!state) return;
      updateNowPlaying(state);
    });

    player.connect();
  };

  tryInit();
}

function updateNowPlaying(state) {
  const track = state.track_window.current_track;
  if (!track) return;

  el.trackName.textContent = track.name;
  el.artistName.textContent = track.artists.map((a) => a.name).join(", ");

  const isLong = track.name.length > 24;
  el.marquee.classList.toggle("scrolling", isLong);

  const art = track.album.images[0]?.url;
  if (art) {
    el.albumArt.style.backgroundImage = `url(${art})`;
    el.albumArt.classList.add("has-art");
    el.discLabel.style.backgroundImage = `url(${art})`;
  }

  const playing = !state.paused;
  setPlayingUI(playing);

  highlightActiveTrack(track.uri);
}

function setPlayingUI(isPlaying) {
  el.playIcon.hidden = isPlaying;
  el.pauseIcon.hidden = !isPlaying;
  el.disc.classList.toggle("is-spinning", isPlaying);
  el.eq.classList.toggle("is-playing", isPlaying);
}

function highlightActiveTrack(uri) {
  [...el.playlistList.children].forEach((li) => {
    li.classList.toggle("is-active", li.dataset.uri === uri);
  });
}

/* =========================================================================
   Playlist loading — paste a Spotify playlist link
   ========================================================================= */
function extractPlaylistId(url) {
  const match = url.match(/playlist[/:]([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

async function loadPlaylist(url) {
  const id = extractPlaylistId(url.trim());
  if (!id) {
    setStatus("that doesn't look like a playlist link");
    return;
  }
  const token = await getValidToken();
  if (!token) { setStatus("connect spotify first"); return; }

  setStatus("loading playlist…");
  try {
    const res = await fetch(
      `https://api.spotify.com/v1/playlists/${id}/tracks?limit=50&fields=items(track(uri,name,artists(name),album(images)))`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) throw new Error("playlist fetch failed — is it public?");
    const data = await res.json();
    const tracks = data.items.map((i) => i.track).filter(Boolean);
    renderPlaylist(tracks);
    setStatus(`loaded ${tracks.length} tracks — tap one to play`);
  } catch (e) {
    console.error(e);
    setStatus("couldn't load that playlist");
  }
}

function renderPlaylist(tracks) {
  currentTrackUris = tracks.map((t) => t.uri);
  el.playlistList.innerHTML = "";

  if (!tracks.length) {
    el.playlistList.innerHTML = `<li class="playlist__empty">No playable tracks found</li>`;
    return;
  }

  tracks.forEach((track, index) => {
    const li = document.createElement("li");
    li.dataset.uri = track.uri;
    li.textContent = `${track.name} — ${track.artists.map((a) => a.name).join(", ")}`;
    li.addEventListener("click", () => playFromIndex(index));
    el.playlistList.appendChild(li);
  });
}

async function playFromIndex(index) {
  const token = await getValidToken();
  if (!token || !deviceId) { setStatus("player not ready yet"); return; }

  await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ uris: currentTrackUris, offset: { position: index } })
  });
}

/* =========================================================================
   Transport controls (SDK-backed)
   ========================================================================= */
async function togglePlayPause() {
  if (!player) return;
  await player.togglePlay();
}

async function nextTrack() {
  if (!player) return;
  await player.nextTrack();
}

async function prevTrack() {
  if (!player) return;
  await player.previousTrack();
}

/* =========================================================================
   Volume knob — drag to rotate, click center to play/pause
   ========================================================================= */
const KNOB_MIN_DEG = -135;
const KNOB_MAX_DEG = 135;
let knobDragging = false;

function angleToVolume(deg) {
  const clamped = Math.max(KNOB_MIN_DEG, Math.min(KNOB_MAX_DEG, deg));
  return (clamped - KNOB_MIN_DEG) / (KNOB_MAX_DEG - KNOB_MIN_DEG);
}

function volumeToAngle(vol) {
  return KNOB_MIN_DEG + vol * (KNOB_MAX_DEG - KNOB_MIN_DEG);
}

function setKnobAngle(deg) {
  el.knobRing.style.transform = `rotate(${deg}deg)`;
}

function pointerAngle(evt, centerEl) {
  const rect = centerEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const point = evt.touches ? evt.touches[0] : evt;
  const dx = point.clientX - cx;
  const dy = point.clientY - cy;
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90; // 0deg = top
  if (deg > 180) deg -= 360;
  if (deg < -180) deg += 360;
  return deg;
}

function handleKnobMove(evt) {
  if (!knobDragging) return;
  const deg = pointerAngle(evt, el.knob);
  setKnobAngle(Math.max(KNOB_MIN_DEG, Math.min(KNOB_MAX_DEG, deg)));
  const vol = angleToVolume(deg);
  if (player) player.setVolume(vol).catch(() => {});
}

el.knob.addEventListener("pointerdown", (e) => {
  if (e.target.closest("#playPauseBtn")) return; // let the center button handle taps
  knobDragging = true;
  el.knob.setPointerCapture(e.pointerId);
  handleKnobMove(e);
});
el.knob.addEventListener("pointermove", handleKnobMove);
el.knob.addEventListener("pointerup", () => { knobDragging = false; });
el.knob.addEventListener("pointercancel", () => { knobDragging = false; });

// init at ~60% volume
setKnobAngle(volumeToAngle(0.6));

/* =========================================================================
   Settings modal — where the Spotify Client ID gets entered
   ========================================================================= */
function openSettingsModal() {
  el.redirectUriField.value = REDIRECT_URI;
  el.clientIdField.value = getClientId();
  el.settingsOverlay.classList.remove("hidden");
  el.clientIdField.focus();
}

function closeSettingsModal() {
  el.settingsOverlay.classList.add("hidden");
}

el.settingsBtn.addEventListener("click", () => {
  playClick("tap");
  openSettingsModal();
});

el.settingsCancelBtn.addEventListener("click", () => {
  playClick("tap");
  closeSettingsModal();
});

el.settingsOverlay.addEventListener("click", (e) => {
  if (e.target === el.settingsOverlay) closeSettingsModal();
});

el.copyRedirectBtn.addEventListener("click", async () => {
  playClick("tap");
  el.redirectUriField.select();
  try {
    await navigator.clipboard.writeText(el.redirectUriField.value);
    el.copyRedirectBtn.textContent = "Copied!";
    setTimeout(() => (el.copyRedirectBtn.textContent = "Copy"), 1500);
  } catch (e) { /* clipboard blocked, selection still lets them Ctrl+C */ }
});

el.settingsSaveBtn.addEventListener("click", () => {
  playClick("deep");
  const id = el.clientIdField.value.trim();
  if (!id) {
    el.clientIdField.focus();
    return;
  }
  localStorage.setItem(LS_CLIENT_ID, id);
  closeSettingsModal();
  beginSpotifyLogin();
});

/* =========================================================================
   Wire up buttons
   ========================================================================= */
el.connectBtn.addEventListener("click", () => {
  playClick("tap");
  pressAnimate(el.connectBtn);
  beginSpotifyLogin();
});

el.playlistForm.addEventListener("submit", (e) => {
  e.preventDefault();
  playClick("tap");
  if (el.playlistInput.value.trim()) loadPlaylist(el.playlistInput.value);
});

el.playPauseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  playClick("deep");
  pressAnimate(el.playPauseBtn);
  el.playPauseBtn.classList.add("is-flash");
  setTimeout(() => el.playPauseBtn.classList.remove("is-flash"), 500);
  togglePlayPause();
});

el.nextBtn.addEventListener("click", () => {
  playClick("tap");
  pressAnimate(el.nextBtn);
  nextTrack();
});

el.prevBtn.addEventListener("click", () => {
  playClick("tap");
  pressAnimate(el.prevBtn);
  prevTrack();
});

boot();
