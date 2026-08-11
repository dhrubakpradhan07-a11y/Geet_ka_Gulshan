/* =========================================================================
   गीतों का गुलशन — config.js

   SITE OWNER: fill this in ONCE when you set up / deploy the site.
   Visitors to your site will never see or need this — they'll just click
   "Connect Spotify" and log in with their own Spotify account.

   -------------------------------------------------------------------------
   Step 1 — Host the site somewhere real.
   Spotify's login will NOT accept a redirect URI that starts with
   "file:///" (which is what you get by double-clicking index.html). It only
   accepts:
     - an https:// address (any real hosting: GitHub Pages, Netlify,
       Vercel, your own domain, etc.), or
     - http://127.0.0.1:PORT for local testing (e.g. running
       `python -m http.server 5500` in this folder, then opening
       http://127.0.0.1:5500 in your browser).

   Step 2 — Register the app.
   Go to https://developer.spotify.com/dashboard → Create app.
     - Redirect URI: enter the exact address from Step 1, e.g.
       https://yourdomain.com/  or  http://127.0.0.1:5500/
     - Check the "Web Playback SDK" box.
     - Save, open the app → Settings → copy the Client ID.

   Step 3 — Paste it below.
   ========================================================================= */

window.SPOTIFY_CONFIG = {
  clientId: "" // <-- paste your Client ID between these quotes
};

/* -------------------------------------------------------------------------
   Step 4 — About visitors (not just you):
   A brand-new Spotify app starts in "Development Mode", which only works
   for up to 25 Spotify accounts you've manually added under "User
   Management" in the dashboard. Anyone else who tries to log in will get
   an error from Spotify itself, not from this site.

   To open it to any visitor, go to your app's dashboard → Settings →
   request "Extended Quota Mode". Spotify reviews this manually; it's free
   but not instant.

   Also note: actually playing audio (not just showing track info) needs
   the logged-in visitor to have Spotify PREMIUM, and works in desktop
   Chrome/Edge/Firefox/Opera (Safari and mobile browsers restrict the
   Web Playback SDK).
   ------------------------------------------------------------------------- */
