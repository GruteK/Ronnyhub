package se.ronnyhub.launcher;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.pm.PackageInstaller;
import android.content.pm.ActivityInfo;
import android.media.AudioManager;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.text.InputType;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ronnys launcher: en hemskärm som bara är en ram runt Ronnys sida (GitHub-sidan, som i sin tur visar Apps Script-sidan).
 * Allt innehåll och alla inställningar kommer från sidan. Appen själv kan bara:
 *  - visa sidan i helskärm och vara hemskärm (Hem-knappen leder hit),
 *  - berätta vilka appar som finns på plattan och starta de appar som superadmin har valt,
 *  - lyssna med mikrofonen (Androids taligenkänning) åt sidan,
 *  - visa de valda apparna även när internet är borta.
 * Sidan pratar med appen via window.RonnyLauncher (se index.html i repot).
 */
public class MainActivity extends Activity {

    static final String BAS = "https://grutek.github.io/Ronnyhub/";
    static final String VARD = "grutek.github.io";
    static final int MIK_FRAGA = 7;

    WebView web;
    FrameLayout rot;
    View reserv;                       // visas när sidan inte går att nå
    SharedPreferences sp;
    final Handler h = new Handler(Looper.getMainLooper());
    volatile boolean sidanOk = false;  // true när överst i webbvyn är vår egen sida (bara den får använda bryggan)
    PermissionRequest vantandeLov;
    boolean vantarTal;
    SpeechRecognizer tal;
    final Map<String, String> ikonCache = new HashMap<>();
    BroadcastReceiver appAndring;
    // Hemlig meny för Niklas: 5 snabba tryck i övre vänstra hörnet
    int hornTryck; long hornTid;

    /** Androids textstorlek på plattan (Ronnys är mycket större än testplattans). Launcherns egna skärmar (PIN-menyn, väljarna)
     *  ritas alltid med normal textstorlek, så att de ser likadana ut på båda plattorna. Värdet skickas med i rapporten. */
    static float systemText = 1f;
    @Override
    protected void attachBaseContext(Context bas) {
        super.attachBaseContext(bas);
        try {
            systemText = bas.getResources().getConfiguration().fontScale;
            // Bara textstorleken skrivs över (allt annat i den tomma konfigurationen är "odefinierat" och följer Android), även efter vridning
            android.content.res.Configuration k = new android.content.res.Configuration();
            k.fontScale = 1f;
            applyOverrideConfiguration(k);
        } catch (Exception e) {}
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        sp = getSharedPreferences("ronnyhub", MODE_PRIVATE);
        rot = new FrameLayout(this);
        rot.setBackgroundColor(Color.parseColor("#7cc0ef"));
        setContentView(rot);
        tillampaInst();
        if (lank().isEmpty()) visaUppstart();
        else startaWebb();
        oppnaPlayVid(getIntent());
        appAndring = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { js("window.rhApparAndrade&&rhApparAndrade()"); if (reserv != null) visaReserv(); }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED); f.addAction(Intent.ACTION_PACKAGE_REMOVED); f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(appAndring, f);
        h.postDelayed(nattKoll, 5 * 60000);
        // Appar med aviseringar: Ronnys sida får veta direkt när en avisering kommer eller försvinner
        Aviseringar.vidAndring = () -> js("window.rhAvisAndrade&&rhAvisAndrade()");
    }

    @Override
    protected void onDestroy() {
        Aviseringar.vidAndring = null;
        h.removeCallbacks(nattKoll);
        kopplaStopp();
        try { unregisterReceiver(appAndring); } catch (Exception ignored) {}
        try { if (installSvar != null) unregisterReceiver(installSvar); } catch (Exception ignored) {}
        try { if (tystSvar != null) unregisterReceiver(tystSvar); } catch (Exception ignored) {}
        if (tal != null) tal.destroy();
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }

    String lank() { return sp.getString("lank", ""); }

    /* ---------------- Omladdning varje natt ----------------
     * Ronnys sida laddas om en gång per dygn (standard 03:00, ändras under Inställningar → Launcher) så att
     * inget blir hängande eller gammalt. Väntar om någon har rört plattan de senaste 10 minuterna, eller om
     * menyn är öppen, och försöker igen var femte minut i upp till 4 timmar efter tiden. */
    long senastRord = System.currentTimeMillis();

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        senastRord = System.currentTimeMillis();
        if (slapper > 0) return true;   // rutan är på väg bort: inga dubbeltryck
        return super.dispatchTouchEvent(e);
    }

    /* ---------------- Sidan vilar när något täcker den ----------------
     * En webbgenväg eller menyn ligger ogenomskinlig ovanpå Ronnys sida. Landskapet bakom ritades ändå hela tiden och tog kraft från
     * det som syns. Sidan får veta det (rh-vila, LauncherRonny.html) och pausar bara det som rör sig. Webbvyn göms inte, för då
     * skulle sidan också sluta hämta fjärrkommandon. En äldre sida bryr sig inte om meddelandet. */
    boolean vilar = false;
    int slapper = 0;

    void vilaKoll() {
        boolean t = webbVy != null || menyVy != null;
        if (t == vilar) return;
        vilar = t;
        // Sidan ligger i Googles inre ramar, så meddelandet skickas till alla ramar
        js("(function(m){(function g(w){for(var i=0;i<w.length;i++){try{w[i].postMessage(m,'*')}catch(e){}g(w[i])}})(window)})({typ:'rh-vila',pa:" + t + "})");
    }
    final Runnable vilaSen = this::vilaKoll;
    /** Något har lagts över sidan: vänta tills det syns */
    void tackt() { h.removeCallbacks(vilaSen); h.postDelayed(vilaSen, 400); }
    /** Tar bort det som låg över. Vilar sidan får den en kort stund på sig att rita landskapet igen först, så att det inte blinkar. */
    void avtacka(Runnable taBort) {
        h.removeCallbacks(vilaSen);
        boolean vilade = vilar;
        vilaKoll();
        if (!vilade || vilar) { taBort.run(); return; }
        slapper++;
        h.postDelayed(() -> { slapper--; taBort.run(); }, 120);
    }

    final Runnable nattKoll = new Runnable() {
        @Override public void run() {
            h.removeCallbacks(this);
            h.postDelayed(this, 5 * 60000);
            try {
                if (lank().isEmpty()) return;   // inte kopplad än: utan nyckel skulle familjens sida visas
                JSONObject i = inst();
                if (!i.optBoolean("nattOm", true)) return;
                int tid = minuter(i.optString("nattOmTid", "03:00"), 3 * 60);
                Calendar c = Calendar.getInstance();
                c.set(Calendar.HOUR_OF_DAY, tid / 60); c.set(Calendar.MINUTE, tid % 60); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
                long nu = System.currentTimeMillis();
                if (c.getTimeInMillis() > nu) c.add(Calendar.DAY_OF_MONTH, -1);   // senaste tillfället som passerats
                long mal = c.getTimeInMillis();
                if (nu - mal > 4 * 3600000L) return;                    // för långt efter tiden: vänta till nästa natt
                if (sp.getLong("nattOmSenast", 0) >= mal) return;       // redan gjort för det här tillfället
                if (nu - senastRord < 10 * 60000 || menyVy != null) return;   // någon använder plattan: försök igen om 5 min
                sp.edit().putLong("nattOmSenast", nu).apply();
                stangWebb();
                if (web != null) web.reload(); else startaWebb();
            } catch (Exception ignored) {}
        }
    };

    /* ---------------- Inställningar från sidan ---------------- */

    JSONObject inst() {
        try { return new JSONObject(sp.getString("inst", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    void tillampaInst() {
        JSONObject i = inst();
        boolean natt = arNatt(i);
        // Natt med "släck skärmen": skärmen får slockna som vanligt (Androids skärmtidsgräns)
        boolean pa = i.optBoolean("skarmPa", true) && !(natt && i.optBoolean("nattSlack", false));
        if (pa) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        helskarm(i.optBoolean("helskarm", true));
        // Ljusstyrka: -1 = som Android säger, annars 1–100 % (gäller medan launchern syns)
        int ljus = natt ? i.optInt("nattLjus", -1) : i.optInt("ljus", -1);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        float nytt = ljus < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, Math.min(1f, ljus / 100f));
        if (lp.screenBrightness != nytt) { lp.screenBrightness = nytt; getWindow().setAttributes(lp); }
        // Skärmläge
        String lage = i.optString("lage", "auto");
        int o = "liggande".equals(lage) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : "staende".equals(lage) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        if (getRequestedOrientation() != o) setRequestedOrientation(o);
        // Lägsta volym på media (det som går till hörapparaten): höjs om den står lägre
        int min = i.optInt("volymMin", 0);
        if (min > 0) {
            try {
                AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
                int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                int mal = Math.round(max * Math.min(100, min) / 100f);
                if (am.getStreamVolume(AudioManager.STREAM_MUSIC) < mal) am.setStreamVolume(AudioManager.STREAM_MUSIC, mal, 0);
            } catch (Exception ignored) {}
        }
        kioskTillampa();
        kmdKoll(i);
        h.removeCallbacks(minutKoll);
        h.postDelayed(minutKoll, 60000);
    }

    /** Varje minut: nattläget börjar/slutar och volymen hålls uppe */
    final Runnable minutKoll = this::tillampaInst;

    static int minuter(String hhmm, int std) {
        try { String[] d = hhmm.split(":"); return Integer.parseInt(d[0]) * 60 + Integer.parseInt(d[1]); } catch (Exception e) { return std; }
    }

    boolean arNatt(JSONObject i) {
        if (!i.optBoolean("natt", false)) return false;
        Calendar c = Calendar.getInstance();
        int nu = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
        int fran = minuter(i.optString("nattFran", "22:00"), 22 * 60), till = minuter(i.optString("nattTill", "07:00"), 7 * 60);
        return fran <= till ? nu >= fran && nu < till : nu >= fran || nu < till;
    }

    /** Batteri och wifi till rapporten på familjesidan */
    void plattStatus(JSONObject o) {
        try {
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int niva = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), skala = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (niva >= 0 && skala > 0) o.put("batteri", Math.round(niva * 100f / skala));
                int st = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
                o.put("laddar", st != 0);
            }
        } catch (Exception ignored) {}
        try {
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            @SuppressWarnings("deprecation") int rssi = w.getConnectionInfo().getRssi();
            if (rssi > -127 && rssi < 0) o.put("wifi", rssi);
        } catch (Exception ignored) {}
    }

    Boolean senastHelskarm = null;

    /** Helskärm sätts bara när den faktiskt ändrats: varje omsättning får webbsidan att räkna om hela layouten (ryck i animationerna) */
    void helskarm(boolean pa) { helskarm(pa, false); }

    @SuppressWarnings("deprecation")
    void helskarm(boolean pa, boolean tvinga) {
        if (!tvinga && senastHelskarm != null && senastHelskarm == pa) return;
        senastHelskarm = pa;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (pa) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else c.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(pa
                    ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    : 0);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) helskarm(inst().optBoolean("helskarm", true), true);
    }

    /* ---------------- Webbvyn ---------------- */

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface", "ClickableViewAccessibility"})
    void startaWebb() {
        kopplaStopp();
        rot.removeAllViews();
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#7cc0ef"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setTextZoom(sp.getInt("textZoom", 100));   // Ronnys platta har stor systemtext – sidan sköter storleken själv (kan ändras i menyn: Text och ljud)
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        // Flyt: webbvyn får högsta prioritet (även när plattan har ont om minne) och ingen överrullningseffekt
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Brygga(), "RonnyLauncher");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (!r.isForMainFrame()) return false;
                String vard = r.getUrl().getHost();
                if (VARD.equals(vard)) return false;
                return true;   // inga andra sidor i ramen (Ronny ska inte hamna på någon annan sida)
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap ikon) {
                vilar = false;   // en ny sida börjar vaken
                sidanOk = url != null && url.startsWith(BAS);
            }
            @Override public void onPageFinished(WebView v, String url) {
                sidanOk = url != null && url.startsWith(BAS);
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                Uri u = r.getUrl();
                boolean ram = r.isForMainFrame();
                // Apps Script-sidan inne i ramen gick inte att ladda (oftast inget internet)
                boolean sida = "script.google.com".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/macros/") && u.getPath().endsWith("/exec");
                if (ram || sida) h.post(MainActivity.this::visaReserv);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest req) {
                h.post(() -> lov(req));
            }
        });
        web.setOnTouchListener((v, e) -> { hornKoll(e); return false; });
        rot.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(BAS + lank());
    }

    void js(String kod) {
        if (web == null) return;
        h.post(() -> { if (web != null) web.evaluateJavascript(kod, null); });
    }

    /** Sidan vill använda mikrofonen (röstmeddelanden). Bara vår egen sida får. */
    void lov(PermissionRequest req) {
        String o = String.valueOf(req.getOrigin());
        if (!o.startsWith("https://" + VARD)) { req.deny(); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            req.grant(req.getResources());
        } else {
            vantandeLov = req;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIK_FRAGA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int kod, String[] lov, int[] svar) {
        super.onRequestPermissionsResult(kod, lov, svar);
        if (kod != MIK_FRAGA) return;
        boolean ja = svar.length > 0 && svar[0] == PackageManager.PERMISSION_GRANTED;
        if (vantandeLov != null) {
            if (ja) vantandeLov.grant(vantandeLov.getResources()); else vantandeLov.deny();
            vantandeLov = null;
        }
        if (vantarTal) { vantarTal = false; if (ja) talStarta(); else talSvar("{\"fel\":\"not-allowed\"}"); }
    }

    /* ---------------- Hem- och tillbakaknappen ---------------- */

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Hem-knappen när Ronnys sida redan syns: stäng menyn och app-lådan och gå till startsidan
        stangMeny();
        stangWebb();
        js("window.rhHem&&rhHem()");
        oppnaPlayVid(intent);
    }

    /** Från Appstopp: Play Butik öppnas bara medan Niklas har öppnat för installation, oavsett vem som startar launchern */
    void oppnaPlayVid(Intent i) {
        if (i == null || !i.getBooleanExtra("appstopp", false)) return;
        i.removeExtra("appstopp");
        h.postDelayed(() -> { if (Appstopp.playOppen(this)) { kioskTillampa(); startaApp(Appstopp.PLAY); } }, 500);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        // Ronnys hemskärm ska aldrig stängas med Tillbaka. Sidan får frågan (t.ex. stänga app-lådan).
        if (menyVy != null) { stangMeny(); return; }
        if (webbVy != null) {
            if (blockVy != null) { if (BLOCK_SEK - blockKvar > BLOCK_KNAPP_SEK) blockStang(true); return; }
            if (webbW != null && webbW.canGoBack()) webbW.goBack(); else stangWebb();
            return;
        }
        js("window.rhTillbaka&&rhTillbaka()");
    }

    @Override
    protected void onPause() {
        super.onPause();
        synlig = false;
        try { CookieManager.getInstance().flush(); } catch (Exception ignored) {}   // inloggningar i genvägarna sparas till disk
    }

    @Override
    protected void onResume() {
        super.onResume();
        synlig = true;
        tillampaInst();
        js("window.rhAter&&rhAter()");
        if (kopplaKod != null) kopplaFraga();
    }

    /* ---------------- Kontrollerad webbvy för genvägar ----------------
     * Webbgenvägar öppnas här i stället för i en vanlig webbläsare. Ronny kan röra sig fritt
     * på genvägens egen webbplats (t.ex. allt på svt.se och dess underdomäner), men länkar till
     * andra webbplatser (reklam o.d.), popup-fönster, appar (intent:, market:) och nedladdningar
     * stoppas. Bara själva sidbytena begränsas, inte bilder/filmer som sidan hämtar från andra ställen. */

    View webbVy;
    WebView webbW;
    String webbBas;
    long webbStopp;

    /** Webbplatsens grunddomän: www.svt.se → svt.se, play.svt.se → svt.se, bbc.co.uk → bbc.co.uk */
    static String basDoman(String url) {
        try {
            String host = Uri.parse(url).getHost();
            if (host == null) return null;
            host = host.toLowerCase(java.util.Locale.ROOT);
            if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
            if (host.matches("[0-9.]+") || host.indexOf('.') < 0) return host;
            String[] d = host.split("\\.");
            int n = d.length;
            if (n >= 3 && d[n - 2].matches("co|com|org|net|gov|ac|edu|or|ne")) return d[n - 3] + "." + d[n - 2] + "." + d[n - 1];
            return d[n - 2] + "." + d[n - 1];
        } catch (Exception e) { return null; }
    }

    /* Webbplatser som hör ihop (Niklas 2026-12-19: Facebook fastnade på en vit sida). Facebook skickar inloggning, samtycken
     * och kontrollsteg via sina andra domäner (meta.com, fbsbx.com …); stoppas de blir sidan vit. */
    static final String[][] SYSKON = {
            {"facebook.com", "fb.com", "fbcdn.net", "fbsbx.com", "facebook.net", "meta.com", "messenger.com"},
            {"svt.se", "svtplay.se"},
    };

    boolean webbTillaten(Uri u) {
        if (u == null || webbBas == null) return false;
        String sch = u.getScheme(), host = u.getHost();
        if (sch == null || host == null) return false;
        if (!sch.equals("https") && !sch.equals("http")) return false;
        host = host.toLowerCase(java.util.Locale.ROOT);
        if (host.equals(webbBas) || host.endsWith("." + webbBas)) return true;
        for (String[] grupp : SYSKON) {
            if (!java.util.Arrays.asList(grupp).contains(webbBas)) continue;
            for (String d : grupp) if (host.equals(d) || host.endsWith("." + d)) return true;
        }
        return false;
    }

    /* ---- Blockerad sida (Niklas 2026-12-19) ----
     * När något på t.ex. Facebook försöker gå till en annan webbplats visas en egen varningssida över webbvyn i stället för
     * en vit sida: den säger att sidan är blockerad och går tillbaka till genvägens webbplats av sig själv efter 20 sekunder
     * (eller direkt med knappen). Facebooks länkomdirigering (l.facebook.com/l.php?u=…) avkodas först, så att den vita
     * mellansidan aldrig laddas. En sida som själv skickar vidare direkt (utan tryck) backas bort. */
    FrameLayout webbRam;
    View blockVy;
    int blockKvar;
    String webbSidUrl, webbStart; long webbSidStart;

    static String webbNamn(String bas) {
        if (bas == null) return "sidan";
        if (bas.equals("messenger.com")) return "Messenger";
        if (bas.equals("facebook.com")) return "Facebook";
        if (bas.equals("svt.se") || bas.equals("svtplay.se")) return "SVT";
        return bas;
    }

    /** Facebooks länkomdirigering: målet, eller null om det inte är en sådan länk */
    static Uri fbOmdirigering(Uri u) {
        try {
            String h = u.getHost(); if (h == null) return null;
            h = h.toLowerCase(java.util.Locale.ROOT);
            if (!(h.equals("l.facebook.com") || h.equals("lm.facebook.com") || ((h.endsWith(".facebook.com") || h.equals("facebook.com")) && "/l.php".equals(u.getPath())))) return null;
            String mal = u.getQueryParameter("u");
            return mal == null ? null : Uri.parse(mal);
        } catch (Exception e) { return null; }
    }

    /** backa: sidan som syns är en mellansida som skickade vidare av sig själv, den backas bort när varningen stängs */
    static final int BLOCK_SEK = 20, BLOCK_KNAPP_SEK = 8;   // Niklas: varningen står kvar så att Ronny hinner läsa

    /** Gult och svart varningsband med text */
    TextView varningsband() {
        TextView t = text("⚠️  VARNING  ⚠️  VARNING  ⚠️  VARNING  ⚠️  VARNING  ⚠️  VARNING  ⚠️  VARNING  ⚠️", 26, true);
        t.setTextColor(Color.parseColor("#111111"));
        t.setBackgroundColor(Color.parseColor("#ffd400"));
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        t.setPadding(0, dp(10), 0, dp(10));
        return t;
    }

    /** backa: sidan som syns är en mellansida som skickade vidare av sig själv, den backas bort när varningen stängs */
    void visaBlockerad(boolean backa) { visaBlockerad(backa, null); }
    void visaBlockerad(boolean backa, Uri adress) {
        if (webbRam == null || blockVy != null) return;
        String namn = webbNamn(webbBas);
        LinearLayout b = new LinearLayout(this);
        b.setOrientation(LinearLayout.VERTICAL);
        b.setBackgroundColor(Color.parseColor("#5c0f0f"));
        b.setClickable(true);
        b.addView(varningsband(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout mitt = new LinearLayout(this);
        mitt.setOrientation(LinearLayout.VERTICAL);
        mitt.setGravity(Gravity.CENTER);
        mitt.setPadding(dp(40), dp(16), dp(40), dp(16));
        // Stämpeln: röd ram, snett, som en stämpel på ett papper
        TextView stampel = text("⛔  BLOCKERAD  ⛔", 54, true);
        stampel.setTextColor(Color.parseColor("#ff3b30"));
        stampel.setGravity(Gravity.CENTER);
        stampel.setLetterSpacing(0.08f);
        GradientDrawable sr = new GradientDrawable();
        sr.setColor(Color.parseColor("#26ffffff"));
        sr.setStroke(dp(7), Color.parseColor("#ff3b30"));
        sr.setCornerRadius(dp(14));
        stampel.setBackground(sr);
        stampel.setPadding(dp(30), dp(10), dp(30), dp(10));
        stampel.setRotation(-7f);
        LinearLayout.LayoutParams sp1 = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sp1.bottomMargin = dp(26);
        mitt.addView(stampel, sp1);
        TextView rub = text("Den här sidan är blockerad", 42, true); rub.setGravity(Gravity.CENTER); rub.setPadding(0, 0, 0, dp(14)); mitt.addView(rub);
        TextView fork = text("Länken går till en annan webbplats än " + namn + ".\nSådana sidor är ofta reklam eller bedrägerier.\nTryck inte på okända länkar.", 28, false);
        fork.setGravity(Gravity.CENTER); fork.setTextColor(Color.parseColor("#ffe3e3")); fork.setLineSpacing(0, 1.15f); mitt.addView(fork);
        if (adress != null && adress.getHost() != null) {
            TextView ad = text("Blockerad adress: " + adress.getHost(), 18, false);
            ad.setGravity(Gravity.CENTER); ad.setTextColor(Color.parseColor("#c99a9a")); ad.setPadding(0, dp(12), 0, 0);
            mitt.addView(ad);
        }
        TextView rakna = text("", 28, true); rakna.setGravity(Gravity.CENTER); rakna.setTextColor(Color.parseColor("#ffd400")); rakna.setPadding(0, dp(24), 0, dp(18)); mitt.addView(rakna);
        Button kn = knapp("◀  Tillbaka till " + namn);
        kn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        GradientDrawable kb = new GradientDrawable(); kb.setColor(Color.parseColor("#2e7d32")); kb.setCornerRadius(dp(20));
        kn.setBackground(kb); kn.setTextColor(Color.WHITE); kn.setPadding(dp(36), dp(16), dp(36), dp(16));
        kn.setOnClickListener(v -> blockStang(backa));
        kn.setVisibility(View.INVISIBLE);   // knappen kommer först efter en stund, så att varningen hinner läsas
        mitt.addView(kn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(90)));
        android.widget.ScrollView sv = new android.widget.ScrollView(this);
        sv.setFillViewport(true);
        sv.addView(mitt, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        b.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        b.addView(varningsband(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        blockVy = b;
        webbRam.addView(b, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        // Stämpeln "slås" på: kommer in stor och landar, så att man ser att något hänt
        stampel.setScaleX(1.8f); stampel.setScaleY(1.8f); stampel.setAlpha(0f);
        stampel.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(350).start();
        blockKvar = BLOCK_SEK;
        Runnable tick = new Runnable() {
            @Override public void run() {
                if (blockVy != b) return;
                if (blockKvar <= 0) { blockStang(backa); return; }
                if (BLOCK_SEK - blockKvar >= BLOCK_KNAPP_SEK) kn.setVisibility(View.VISIBLE);
                rakna.setText("Du kommer tillbaka till " + namn + " om " + blockKvar + " sekunder …");
                blockKvar--;
                h.postDelayed(this, 1000);
            }
        };
        tick.run();
    }

    void blockStang(boolean backa) {
        if (blockVy == null) return;
        View v = blockVy; blockVy = null;
        try { ((ViewGroup) v.getParent()).removeView(v); } catch (Exception ignored) {}
        if (backa && webbW != null && webbW.canGoBack()) webbW.goBack();
    }

    /** Rensar genvägens webbplats (och dess syskondomäner) utom kakorna */
    void webbRensa() {
        try {
            java.util.List<String> dom = new java.util.ArrayList<>();
            dom.add(webbBas);
            for (String[] g : SYSKON) if (java.util.Arrays.asList(g).contains(webbBas)) for (String d : g) if (!dom.contains(d)) dom.add(d);
            android.webkit.WebStorage ws = android.webkit.WebStorage.getInstance();
            for (String d : dom) for (String p : new String[]{"", "www.", "m.", "web.", "mbasic.", "touch."}) ws.deleteOrigin("https://" + p + d);
            String nu = webbW != null ? webbW.getUrl() : null;
            if (nu != null && nu.startsWith("https://")) { Uri u = Uri.parse(nu); if (u.getHost() != null) ws.deleteOrigin("https://" + u.getHost()); }
        } catch (Exception ignored) {}
        try { if (webbW != null) { webbW.stopLoading(); webbW.clearCache(true); webbW.clearHistory(); } } catch (Exception ignored) {}
    }

    /* ---- Felsökning (Niklas 2026-12-19: Facebook vit) ----
     * Håll inne "Ladda om": en ruta visar adressen, hur mycket sidan innehåller och de senaste stoppade adresserna,
     * JS-felen och HTTP-felen. Därifrån kan man också logga ut från webbplatsen (kakorna rensas). */
    final java.util.ArrayDeque<String> webbLoggar = new java.util.ArrayDeque<>();
    static String kortUrl(String u) { return u == null ? "" : u.length() > 110 ? u.substring(0, 110) + "…" : u; }
    void webbLogg(String t) {
        h.post(() -> { webbLoggar.addFirst(new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date()) + " " + t); while (webbLoggar.size() > 14) webbLoggar.removeLast(); });
    }

    void webbDiagnos() {
        if (webbW == null) return;
        webbW.evaluateJavascript("(function(){try{var b=document.body;return JSON.stringify({t:document.title,h:document.documentElement.outerHTML.length,e:document.getElementsByTagName('*').length," +
                "txt:(b&&b.innerText||'').replace(/\\s+/g,' ').slice(0,200),sw:!!(navigator.serviceWorker&&navigator.serviceWorker.controller),rs:document.readyState})}catch(x){return 'fel '+x}})()", res -> {
            StringBuilder sb = new StringBuilder();
            sb.append("Adress: ").append(kortUrl(webbW == null ? "" : webbW.getUrl())).append("\nSida: ").append(res).append("\nVersion: ").append(version()).append("\n\nSenast:\n");
            for (String l : webbLoggar) sb.append(l).append("\n");
            if (webbLoggar.isEmpty()) sb.append("(inget stoppat eller fel)\n");
            String namn = webbNamn(webbBas);
            new AlertDialog.Builder(this)
                    .setTitle("🔎 Felsökning – " + namn)
                    .setMessage(sb.toString())
                    .setPositiveButton("Stäng", null)
                    .setNeutralButton("Logga ut från " + namn, (d, w) -> new AlertDialog.Builder(this)
                            .setTitle("Logga ut från " + namn + "?")
                            .setMessage("Allt som " + namn + " har sparat på plattan rensas, även inloggningen. Sedan behöver någon logga in igen.")
                            .setPositiveButton("Ja, logga ut", (d2, w2) -> { webbRensaKakor(); webbRensa(); sp.edit().remove("webbFel").apply(); rapporteraNu(); tomForsok = 0; if (webbW != null) webbW.loadUrl(webbStart); })
                            .setNegativeButton("Avbryt", null).show())
                    .show();
        });
    }

    /** Tar bort genvägens webbplats kakor (och syskondomänernas), så att den loggas ut och börjar om helt */
    void webbRensaKakor() {
        try {
            CookieManager cm = CookieManager.getInstance();
            java.util.List<String> dom = new java.util.ArrayList<>();
            dom.add(webbBas);
            for (String[] g : SYSKON) if (java.util.Arrays.asList(g).contains(webbBas)) for (String d : g) if (!dom.contains(d)) dom.add(d);
            for (String d : dom) for (String p : new String[]{"", "www.", "m."}) {
                String url = "https://" + p + d;
                String c = cm.getCookie(url);
                if (c == null) continue;
                for (String del : c.split(";")) {
                    String nm = del.split("=", 2)[0].trim();
                    if (nm.isEmpty()) continue;
                    cm.setCookie(url, nm + "=; Max-Age=0; Path=/");
                    cm.setCookie(url, nm + "=; Max-Age=0; Path=/; Domain=." + d);
                }
            }
            cm.flush();
        } catch (Exception ignored) {}
    }

    /* ---- Tom sida (Niklas 2026-12-19: "Ronny skulle inte klara den här processen") ----
     * Facebook kan börja svara med en helt tom sida (bara <html><head></head><body></body></html>). Launchern rättar det själv:
     * 1) rensar webbplatsens lagring och laddar om, 2) provar www.facebook.com i stället för m.facebook.com,
     * 3) visar en lugn ruta för Ronny ("fungerar inte just nu") och talar om det för familjen (rapporten → dagsloggen och
     * adminsidan), så att någon kan logga ut och in igen. Ronny loggas aldrig ut av sig själv: han kan inte logga in. */
    int tomForsok = 0;

    void tomKoll(WebView v) {
        if (webbW != v || blockVy != null) return;
        v.evaluateJavascript("(function(){try{var d=document.documentElement;return (d?d.outerHTML.length:0)+'|'+document.getElementsByTagName('*').length+'|'+document.readyState}catch(x){return '0|0|fel'}})()", res -> {
            if (webbW != v || res == null) return;
            String[] d = res.replace("\"", "").split("\\|");
            int len = 0, el = 0;
            try { len = Integer.parseInt(d[0]); el = Integer.parseInt(d[1]); } catch (Exception ignored) {}
            if (len > 300 || el > 8) { tomForsok = 0; return; }   // sidan har innehåll
            webbLogg("Tom sida (" + len + " tecken), försök " + (tomForsok + 1));
            if (tomForsok == 0) { tomForsok = 1; webbRensa(); v.loadUrl(webbStart); return; }
            if (tomForsok == 1 && "facebook.com".equals(webbBas) && !String.valueOf(v.getUrl()).startsWith("https://www.facebook.com")) { tomForsok = 2; v.loadUrl("https://www.facebook.com/"); return; }
            tomForsok = 3;
            try { sp.edit().putString("webbFel", new JSONObject().put("sida", webbNamn(webbBas)).put("t", System.currentTimeMillis()).toString()).apply(); } catch (Exception ignored) {}
            rapporteraNu();
            visaTomRuta();
        });
    }

    /** Lugn ruta för Ronny när webbplatsen inte går att få igång: inget att göra själv, familjen vet om det */
    void visaTomRuta() {
        if (webbRam == null || blockVy != null) return;
        String namn = webbNamn(webbBas);
        LinearLayout b = new LinearLayout(this);
        b.setOrientation(LinearLayout.VERTICAL);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(40), dp(30), dp(40), dp(30));
        b.setBackgroundColor(Color.parseColor("#1b2a3a"));
        b.setClickable(true);
        TextView ik = text("😴", 90, false); ik.setGravity(Gravity.CENTER); b.addView(ik);
        TextView rub = text(namn + " fungerar inte just nu", 40, true); rub.setGravity(Gravity.CENTER); rub.setPadding(0, dp(10), 0, dp(14)); b.addView(rub);
        TextView fork = text("Det är inget fel på plattan. Familjen har fått veta det och fixar det.", 28, false);
        fork.setGravity(Gravity.CENTER); fork.setTextColor(Color.parseColor("#d6e4f0")); fork.setPadding(0, 0, 0, dp(26)); b.addView(fork);
        Button kn = knapp("🏠  Tillbaka hem");
        kn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        GradientDrawable kb = new GradientDrawable(); kb.setColor(Color.parseColor("#2e7d32")); kb.setCornerRadius(dp(20));
        kn.setBackground(kb); kn.setTextColor(Color.WHITE); kn.setPadding(dp(36), dp(16), dp(36), dp(16));
        kn.setOnClickListener(v -> stangWebb());
        b.addView(kn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(90)));
        blockVy = b;
        webbRam.addView(b, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    void webbStoppad() {
        long nu = System.currentTimeMillis();
        if (nu - webbStopp < 2500) return;
        webbStopp = nu;
        Toast.makeText(this, "Den länken går till en annan webbplats och öppnas inte här.", Toast.LENGTH_SHORT).show();
    }

    @SuppressLint("SetJavaScriptEnabled")
    void visaWebb(String url, String bas) {
        stangWebb();
        // Messenger (Niklas 2026-12-19): Meta stängde messenger.com i april 2026, chattarna finns nu på facebook.com/messages.
        // Den sidan skickar mobiler vidare till vanliga Facebook (vill att man hämtar appen), så den visas i datorvarianten.
        boolean mess = false;
        try {
            Uri mu = Uri.parse(url);
            String mh = mu.getHost() == null ? "" : mu.getHost().toLowerCase();
            String mp = mu.getPath() == null ? "" : mu.getPath();
            if (mh.equals("messenger.com") || mh.endsWith(".messenger.com")) { mess = true; url = "https://www.facebook.com/messages/"; }
            else if ((mh.equals("facebook.com") || mh.endsWith(".facebook.com")) && mp.startsWith("/messages")) {
                // Bara en ren chattadress används (Niklas fick /messages/:// → "sidan är inte tillgänglig"); allt annat blir inkorgen.
                mess = true;
                url = mp.matches("/messages(/t/[A-Za-z0-9._-]+)?/?") ? "https://www.facebook.com" + mp : "https://www.facebook.com/messages/";
            }
        } catch (Exception ignored) {}
        webbBas = bas;
        webbStart = url;
        webbLoggar.clear();
        tomForsok = 0;
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(Color.parseColor("#0f0f0f"));
        l.setClickable(true);

        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.HORIZONTAL);
        list.setGravity(Gravity.CENTER_VERTICAL);
        list.setPadding(dp(14), dp(10), dp(14), dp(10));
        list.setBackgroundColor(Color.parseColor("#1b1b1b"));

        Button hem = new Button(this);
        hem.setText("🏠  Hem");
        hem.setAllCaps(false);
        hem.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        hem.setTypeface(Typeface.DEFAULT_BOLD);
        hem.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#2e7d32"));
        bg.setCornerRadius(dp(18));
        hem.setBackground(bg);
        hem.setPadding(dp(28), dp(12), dp(28), dp(12));
        hem.setOnClickListener(v -> stangWebb());
        list.addView(hem, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(76)));

        Button bak = new Button(this);
        bak.setText("◀  Tillbaka");
        bak.setAllCaps(false);
        bak.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        bak.setTextColor(Color.WHITE);
        GradientDrawable bg2 = new GradientDrawable();
        bg2.setColor(Color.parseColor("#333333"));
        bg2.setCornerRadius(dp(18));
        bak.setBackground(bg2);
        bak.setPadding(dp(22), dp(10), dp(22), dp(10));
        bak.setOnClickListener(v -> { if (blockVy != null) { if (BLOCK_SEK - blockKvar > BLOCK_KNAPP_SEK) blockStang(true); return; } if (webbW != null && webbW.canGoBack()) webbW.goBack(); else stangWebb(); });
        LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(68));
        lb.leftMargin = dp(14);
        list.addView(bak, lb);

        // Ladda om (Niklas 2026-12-19): om sidan har fastnat, t.ex. blivit vit
        Button om = new Button(this);
        om.setText("🔄  Ladda om");
        om.setAllCaps(false);
        om.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        om.setTextColor(Color.WHITE);
        GradientDrawable bg3 = new GradientDrawable();
        bg3.setColor(Color.parseColor("#333333"));
        bg3.setCornerRadius(dp(18));
        om.setBackground(bg3);
        om.setPadding(dp(22), dp(10), dp(22), dp(10));
        om.setOnClickListener(v -> {
            if (blockVy != null || webbW == null) return;
            // Niklas 2026-12-19: Facebook fastnade på en helt vit sida som inte gick att ladda om. Webbplatsens sparade
            // sidor och lagring (cache, lokal lagring, service worker) rensas, men inte kakorna, så inloggningen finns kvar.
            // Sedan börjar den om från genvägens adress.
            webbRensa();
            Toast.makeText(this, "Laddar om " + webbNamn(webbBas) + " från början …", Toast.LENGTH_SHORT).show();
            webbW.loadUrl(webbStart);
        });
        om.setOnLongClickListener(v -> { webbDiagnos(); return true; });   // håll inne: vad som händer på sidan (felsökning)
        list.addView(om, lb);

        TextView namn = new TextView(this);
        namn.setText(bas);
        namn.setTextColor(Color.parseColor("#bdbdbd"));
        namn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        namn.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        namn.setSingleLine(true);
        list.addView(namn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        l.addView(list, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(false);              // target=_blank laddas i samma vy (och kontrolleras)
        s.setJavaScriptCanOpenWindowsAutomatically(false); // inga popup-fönster
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(true);
        // Inloggningen (t.ex. Facebook) ska finnas kvar efter omstart: kakor sparas och skrivs till disk när vyn stängs.
        // "; wv" tas bort ur webbläsarnamnet så att sidan visar sin vanliga mobilsida i stället för att be om appen.
        try { s.setUserAgentString(s.getUserAgentString().replace("; wv", "")); } catch (Exception ignored) {}
        // Messenger (Niklas 2026-12-19): messenger.com visar bara "hämta appen" för mobiler, så den får datorvarianten
        // (plattan är stor nog). Inloggningen är densamma som på Facebook.
        if (mess || "messenger.com".equals(bas)) {
            try {
                String ua = s.getUserAgentString();
                java.util.regex.Matcher cm = java.util.regex.Pattern.compile("Chrome/[\\d.]+").matcher(ua);
                s.setUserAgentString("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " + (cm.find() ? cm.group() : "Chrome/131.0.0.0") + " Safari/537.36");
                s.setUseWideViewPort(true);
                s.setLoadWithOverviewMode(true);
            } catch (Exception ignored) {}
        }
        try { CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(w, true); } catch (Exception ignored) {}
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                // Facebooks länkomdirigering: gå direkt till målet om det är tillåtet, annars varningen (ingen vit mellansida)
                Uri fb = r.isForMainFrame() ? fbOmdirigering(u) : null;
                if (fb != null) {
                    if (webbTillaten(fb)) v.loadUrl(fb.buildUpon().scheme("https").build().toString());
                    else visaBlockerad(false, fb);
                    return true;
                }
                if (webbTillaten(u)) {
                    if ("http".equals(u.getScheme())) { v.loadUrl(u.buildUpon().scheme("https").build().toString()); return true; }
                    return false;
                }
                if (r.isForMainFrame()) {
                    String sch = u.getScheme();
                    boolean webb = "https".equals(sch) || "http".equals(sch);
                    // Sidan som syns skickade vidare av sig själv strax efter att den började laddas: en mellansida, backas bort
                    boolean mellan = !r.hasGesture() && webbSidUrl != null && webbSidUrl.equals(v.getUrl()) && System.currentTimeMillis() - webbSidStart < 5000;
                    // En omdirigering från servern till en annan webbplats: sidan laddades aldrig, så den lämnas kvar (ingen vit sida utan förklaring)
                    boolean omdir = webb && r.isRedirect();
                    if (r.hasGesture() || (webb && mellan) || omdir) visaBlockerad(!r.hasGesture() && !omdir, u);   // appar (intent:, fb:) utan tryck stoppas tyst
                }
                webbLogg("Stoppad " + (r.isForMainFrame() ? "sida" : "ram") + (r.hasGesture() ? " (tryck)" : "") + (r.isRedirect() ? " (omdir.)" : "") + ": " + kortUrl(u.toString()));
                return true; // allt annat stoppas
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap ikon) { webbSidUrl = url; webbSidStart = System.currentTimeMillis(); }
            @Override public void onPageFinished(WebView v, String url) {
                if (webbW != v || url == null || !url.startsWith("https://")) return;
                h.postDelayed(() -> tomKoll(v), 2500);   // sidan får rita klart först
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                webbLogg("Nätfel " + e.getErrorCode() + " " + e.getDescription() + ": " + kortUrl(r.getUrl().toString()));
                if (r.isForMainFrame() && webbW == v) namn.setText("⚠️ Sidan gick inte att nå (" + e.getErrorCode() + ") – tryck Ladda om");
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, android.webkit.WebResourceResponse e) {
                webbLogg("HTTP " + e.getStatusCode() + ": " + kortUrl(r.getUrl().toString()));
                if (r.isForMainFrame() && webbW == v) namn.setText("⚠️ Fel " + e.getStatusCode() + " från sidan – tryck Ladda om");
            }
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                if (webbW == v) h.post(MainActivity.this::stangWebb);   // webbsidan kraschade: tillbaka till Ronnys sida i stället för en vit ruta
                return true;
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gest, android.os.Message m) { return false; }
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public void onReceivedTitle(WebView v, String t) { if (t != null && !t.isEmpty() && webbW == v) namn.setText(t); }
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) webbLogg("JS-fel: " + String.valueOf(m.message()).replaceAll("\\s+", " ").substring(0, Math.min(160, String.valueOf(m.message()).length())));
                return true;
            }
        });
        w.setDownloadListener((u, a, c, m, len) -> webbStoppad());
        FrameLayout ram = new FrameLayout(this);
        ram.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        l.addView(ram, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        webbRam = ram;

        webbVy = l;
        webbW = w;
        rot.addView(l, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (menyVy != null) menyVy.bringToFront();
        w.loadUrl(url);
        tackt();
    }

    void stangWebb() {
        if (webbVy == null) return;
        View v = webbVy;
        WebView w = webbW;
        webbVy = null;
        webbW = null;
        webbBas = null;
        webbRam = null; blockVy = null; webbSidUrl = null;
        try { CookieManager.getInstance().flush(); } catch (Exception ignored) {}   // inloggningen sparas
        avtacka(() -> {
            rot.removeView(v);
            if (w != null) {
                try { w.stopLoading(); w.loadUrl("about:blank"); w.removeAllViews(); w.destroy(); } catch (Exception ignored) {}
            }
        });
    }

    /* ---------------- När sidan inte går att nå ---------------- */

    void visaReserv() {
        if (reserv != null) rot.removeView(reserv);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        l.setBackgroundColor(Color.parseColor("#24405a"));
        int p = dp(28);
        l.setPadding(p, dp(48), p, p);
        l.setClickable(true);
        TextView t = text("Ingen kontakt med internet just nu", 30, true);
        l.addView(t);
        TextView t2 = text("Ronnys Hub kommer tillbaka av sig själv.", 22, false);
        t2.setPadding(0, dp(10), 0, dp(26));
        l.addView(t2);
        GridLayout g = new GridLayout(this);
        g.setColumnCount(getResources().getConfiguration().orientation == 2 ? 5 : 3);
        for (String[] a : valdaAppar()) g.addView(appRuta(a[0], a[1]));
        l.addView(g);
        Button igen = knapp("Försök igen nu");
        igen.setOnClickListener(v -> forsokIgen());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(30);
        l.addView(igen, lp);
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        sv.setOnTouchListener((v, e) -> { hornKoll(e); return false; });
        reserv = sv;
        rot.addView(reserv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        h.removeCallbacks(igenTimer);
        h.postDelayed(igenTimer, 20000);
    }

    final Runnable igenTimer = this::forsokIgen;

    void forsokIgen() {
        if (reserv == null) return;
        rot.removeView(reserv); reserv = null;
        h.removeCallbacks(igenTimer);
        if (web != null) web.loadUrl(BAS + lank()); else startaWebb();
    }

    View appRuta(String pkg, String namn) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        r.setGravity(Gravity.CENTER);
        r.setPadding(dp(10), dp(12), dp(10), dp(12));
        ImageView iv = new ImageView(this);
        try { iv.setImageDrawable(getPackageManager().getApplicationIcon(pkg)); } catch (Exception ignored) {}
        r.addView(iv, new LinearLayout.LayoutParams(dp(84), dp(84)));
        TextView t = text(namn, 20, true);
        t.setMaxLines(2);
        t.setGravity(Gravity.CENTER);
        r.addView(t, new LinearLayout.LayoutParams(dp(150), ViewGroup.LayoutParams.WRAP_CONTENT));
        r.setOnClickListener(v -> startaApp(pkg));
        return r;
    }

    /** De appar superadmin har valt, i ordning, som finns installerade. [paket, namn] */
    List<String[]> valdaAppar() {
        List<String[]> ut = new ArrayList<>();
        JSONArray a = inst().optJSONArray("appar");
        if (a == null) return ut;
        PackageManager pm = getPackageManager();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            String pkg = o.optString("pkg");
            Intent start = pm.getLaunchIntentForPackage(pkg);
            if (start == null) continue;
            String namn = o.optString("namn");
            if (namn.isEmpty()) {
                try { namn = String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0))); } catch (Exception e) { namn = pkg; }
            }
            ut.add(new String[]{pkg, namn});
        }
        return ut;
    }

    boolean playStoppad(String pkg) { return pkg.equals(Appstopp.PLAY) && arAgare() && !Appstopp.playOppen(this); }
    boolean startaApp(String pkg) {
        // Play Butik öppnas aldrig från Ronnys sida, bara medan spärren för nya appar är öppen
        if (playStoppad(pkg)) return false;
        try {
            Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
            if (i == null) return false;
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }

    /* ---------------- Första start: koppla med kod, eller Ronnys länk ----------------
     * Plattan visar en kod som godkänns i Savidden Hub (Mobilkontroll → Nya enheter). Sedan hämtar den Ronnys nyckel själv,
     * se Koppling.java. Länken fungerar som förut. En platta som redan är kopplad frågar inget förrän man trycker på knappen,
     * och behåller sin gamla länk tills en ny nyckel har kommit. */
    TextView kopplaKod, kopplaText;   // null = kodrutan syns inte eller är inte igång
    Button kopplaNy;
    boolean kopplaBeta, kopplaPagar;
    long kopplaStart;
    final Runnable kopplaTimer = this::kopplaFraga;

    void kopplaStopp() { h.removeCallbacks(kopplaTimer); kopplaKod = null; }

    void kopplaIgang(LinearLayout ruta) {
        ruta.removeAllViews();
        ruta.addView(text("Godkänn koden i Savidden Hub, under Mobilkontroll och Nya enheter. Kontrollera att det är samma kod.", 19, false));
        TextView kod = text(Koppling.kod(sp), 72, true);
        kod.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        kod.setPadding(0, dp(14), 0, dp(6));
        ruta.addView(kod);
        kopplaText = text("Ansluter …", 18, false);
        kopplaText.setTextColor(Color.parseColor("#cfe0ee"));
        ruta.addView(kopplaText);
        kopplaNy = knapp("Visa en ny kod");
        kopplaNy.setVisibility(View.GONE);
        kopplaNy.setOnClickListener(v -> { Koppling.borjaOm(sp); kopplaIgang(ruta); });
        ruta.addView(kopplaNy, marginal(12));
        android.widget.CheckBox test = new android.widget.CheckBox(this);
        test.setText("Testplatta (beta, egna data)");
        test.setTextColor(Color.WHITE);
        test.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        test.setButtonTintList(android.content.res.ColorStateList.valueOf(Color.WHITE));
        test.setChecked(kopplaBeta);
        test.setOnCheckedChangeListener((v, pa) -> kopplaBeta = pa);
        ruta.addView(test, marginal(14));
        kopplaKod = kod;
        kopplaStart = System.currentTimeMillis();
        kopplaFraga();
    }

    /** Frågar hubben var 10:e sekund, efter en halvtimme en gång i minuten. Bara medan kodrutan syns. */
    void kopplaFraga() {
        h.removeCallbacks(kopplaTimer);
        final TextView min = kopplaKod;
        if (min == null || !synlig) return;
        h.postDelayed(kopplaTimer, System.currentTimeMillis() - kopplaStart > 30 * 60000 ? 60000 : 10000);
        if (kopplaPagar) return;
        kopplaPagar = true;
        final boolean beta = kopplaBeta;
        final int bygge = versionKod();
        new Thread(() -> {
            String nyckel = null, besked;
            boolean slut = false, fick = true;
            try {
                String status = Koppling.fraga(sp, bygge, getResources().getConfiguration().smallestScreenWidthDp >= 600);
                slut = "nekad".equals(status) || "gammal".equals(status);
                if ("godkand".equals(status)) nyckel = Koppling.hamta(sp, beta);
                besked = "nekad".equals(status) ? "Koden nekades i Mobilkontroll." : slut ? "Godkännandet har gått ut." : "Väntar på att koden godkänns …";
            } catch (Koppling.Fel e) {
                besked = e.getMessage();
                fick = false;
            } catch (Exception e) {
                besked = "Når inte Savidden Hub. Kontrollera wifi. Försöker igen av sig själv.";
            }
            final String q = nyckel == null ? null : tolkaLank(nyckel), visa = besked;
            final boolean nej = slut, fel = !fick;
            h.post(() -> {
                kopplaPagar = false;
                if (kopplaKod != min) return;   // en länk klistrades in, eller en ny kod visas
                if (q != null) {
                    sp.edit().putString("lank", q + (beta ? "&beta=1" : "")).commit();
                    new Thread(() -> Koppling.klar(sp)).start();
                    startaWebb();
                    return;
                }
                kopplaText.setText(visa);
                kopplaNy.setVisibility(nej ? View.VISIBLE : View.GONE);
                if (nej || fel) h.removeCallbacks(kopplaTimer);
                if (fel) h.postDelayed(kopplaTimer, 30000);   // servern svarade med ett fel: ligg inte på
            });
        }).start();
    }

    LinearLayout.LayoutParams marginal(int topp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(topp);
        return lp;
    }

    LinearLayout.LayoutParams helBredd(int topp) { LinearLayout.LayoutParams lp = marginal(topp); lp.width = ViewGroup.LayoutParams.MATCH_PARENT; return lp; }

    void visaUppstart() {
        kopplaStopp();
        rot.removeAllViews();
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(28);
        l.setPadding(p, dp(40), p, p);
        l.setBackgroundColor(Color.parseColor("#24405a"));
        l.addView(text("Ronnys Hub – hemskärm", 30, true));
        String gammal = lank(), urklipp = "";
        if (gammal.isEmpty()) {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                ClipData c = cm.getPrimaryClip();
                if (c != null && c.getItemCount() > 0) {
                    String t = String.valueOf(c.getItemAt(0).coerceToText(this));
                    if (t.contains("?r=")) urklipp = t.trim();
                }
            } catch (Exception ignored) {}
        }
        LinearLayout kodruta = new LinearLayout(this);
        kodruta.setOrientation(LinearLayout.VERTICAL);
        l.addView(kodruta, helBredd(12));
        // Länken: framme när plattan redan är kopplad eller när en länk är kopierad, annars bakom en knapp
        LinearLayout lankruta = new LinearLayout(this);
        lankruta.setOrientation(LinearLayout.VERTICAL);
        Button visaLank = knapp("Använd Ronnys länk i stället");
        visaLank.setOnClickListener(v -> { visaLank.setVisibility(View.GONE); lankruta.setVisibility(View.VISIBLE); });
        boolean framme = !gammal.isEmpty() || !urklipp.isEmpty();
        visaLank.setVisibility(framme ? View.GONE : View.VISIBLE);
        lankruta.setVisibility(framme ? View.VISIBLE : View.GONE);
        l.addView(visaLank, marginal(20));
        l.addView(lankruta, helBredd(20));
        TextView info = text("Klistra in Ronnys länk (finns under Admin → Användare på familjesidan, den som börjar med https://grutek.github.io/Ronnyhub/?r=). Det går också att klistra in bara nyckeln.", 19, false);
        info.setPadding(0, 0, 0, dp(16));
        lankruta.addView(info);
        EditText in = new EditText(this);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        in.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        in.setTextColor(Color.WHITE);
        in.setHint("https://grutek.github.io/Ronnyhub/?r=…");
        in.setHintTextColor(Color.parseColor("#9fb6cc"));
        if (!gammal.isEmpty()) in.setText(BAS + gammal);
        else if (!urklipp.isEmpty()) in.setText(urklipp);
        lankruta.addView(in);
        TextView fel = text("", 18, false);
        fel.setTextColor(Color.parseColor("#ffb4a8"));
        lankruta.addView(fel);
        Button spara = knapp("Ronnys platta – starta");
        spara.setOnClickListener(v -> sparaLank(String.valueOf(in.getText()), false, fel));
        lankruta.addView(spara, marginal(18));
        // Testläge: samma länk men på beta, som har egna data. Inget av det man gör syns i Ronnys statistik eller ändrar hans launcher.
        Button test = knapp("Testplatta (beta) – starta");
        test.setOnClickListener(v -> sparaLank(String.valueOf(in.getText()), true, fel));
        lankruta.addView(test, marginal(12));
        TextView testInfo = text("Testplattan kör betasidan. Den har egna data och egna launcher-inställningar, så Ronnys statistik och hans platta påverkas inte.", 16, false);
        testInfo.setPadding(0, dp(6), 0, 0);
        lankruta.addView(testInfo);
        Button hem = knapp("Gör till hemskärm …");
        hem.setOnClickListener(v -> oppnaHemInstallning());
        l.addView(hem, marginal(12));
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Color.parseColor("#24405a"));
        sv.addView(l);
        rot.addView(sv);
        if (gammal.isEmpty()) kopplaIgang(kodruta);
        else {
            Button om = knapp("Koppla om med kod");
            om.setOnClickListener(v -> { kopplaBeta = arTest(); kopplaIgang(kodruta); });
            kodruta.addView(om, marginal(0));
        }
    }

    void sparaLank(String text, boolean beta, TextView fel) {
        String q = tolkaLank(text);
        if (q == null) { fel.setText("Det där ser inte ut som Ronnys länk."); return; }
        q = q.replaceAll("&beta=1(?=&|$)", "");
        if (beta) q += "&beta=1";
        sp.edit().putString("lank", q).apply();
        startaWebb();
    }

    boolean arTest() { return lank().matches(".*[?&]beta=1(&.*)?"); }

    /** "https://grutek.github.io/Ronnyhub/?r=abc&beta=1" → "?r=abc&beta=1". Bara nyckeln → "?r=nyckel". */
    static String tolkaLank(String s) {
        s = s == null ? "" : s.trim();
        int i = s.indexOf('?');
        if (i >= 0) {
            String q = s.substring(i);
            if (q.matches("\\?(.*&)?r=[\\w-]{6,}.*") && !q.contains("#")) return q;
            return null;
        }
        if (s.matches("[\\w-]{6,80}")) return "?r=" + s;
        return null;
    }

    void oppnaHemInstallning() {
        try { startActivity(new Intent(Settings.ACTION_HOME_SETTINGS)); }
        catch (Exception e) { try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception ignored) {} }
    }

    /* ---------------- Hemlig meny (5 tryck i övre vänstra hörnet) ---------------- */

    void hornKoll(MotionEvent e) {
        if (e.getActionMasked() != MotionEvent.ACTION_DOWN) return;
        if (e.getX() > dp(90) || e.getY() > dp(90)) { hornTryck = 0; return; }
        long nu = System.currentTimeMillis();
        if (nu - hornTid > 3000) hornTryck = 0;
        hornTid = nu;
        if (++hornTryck >= 5) { hornTryck = 0; visaMeny("hörnet"); }
    }

    /* PIN-kod först (standard 0050, kan ändras under Inställningar → Launcher), sedan en egen menyskärm i appen */
    View menyVy;
    int felPin; long lastTill;
    // PIN-försök loggas i dagsloggen (via Ronnys sida): antal fel, om det blev rätt och varifrån menyn öppnades
    int pinForsok; boolean pinPagar; String pinFran = "";
    // Fel i rad (över spärrarna); vid 10 skickas en varning från "IT Avdelningen" till Ronnys Meddelanden, en gång per omgång.
    // Nollas vid rätt kod eller efter 30 minuter utan försök. Plattan låser sig inte (bara den vanliga minuten).
    int pinFelRad; long pinFelTid;
    static final String PIN_VARNING = "Sluta tryck in pinkoden, ett misslyckat försök till så låser sig systemet";
    final Runnable menyTimeout = this::stangMeny;

    // Admin-koden fungerar alltid (även när veckokoden bytts och när plattan är offline). Bara en hash ligger i appen.
    static final String ADMIN_HASH = "157fe161efb8a87256a6529a2d12bc895d75c56a21d3df64d0a24ba1b8e871bd";
    static boolean arAdminKod(String kod) {
        try {
            byte[] h = java.security.MessageDigest.getInstance("SHA-256").digest(("ronnyhub-admin:" + kod).getBytes("UTF-8"));
            StringBuilder s = new StringBuilder();
            for (byte b : h) s.append(String.format("%02x", b));
            return s.toString().equals(ADMIN_HASH);
        } catch (Exception e) { return false; }
    }
    boolean pinAdmin;

    String pin() {
        String p = inst().optString("pin", "");
        return p.matches("\\d{4,8}") ? p : "0050";
    }

    void stangMeny() {
        h.removeCallbacks(menyTimeout);
        if (pinPagar && pinForsok > 0) pinLogg("avbröt");
        pinPagar = false;
        if (menyVy != null) { View m = menyVy; menyVy = null; avtacka(() -> rot.removeView(m)); }
        helskarm(inst().optBoolean("helskarm", true));
    }

    /** Stänger menyn av sig själv efter en minut utan tryck, så att Ronny aldrig blir kvar i den */
    void menyAktiv() { h.removeCallbacks(menyTimeout); h.postDelayed(menyTimeout, 60000); }

    void visaMenyVy(View innehall) {
        if (menyVy != null) rot.removeView(menyVy);
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(Color.parseColor("#0f0f0f"));
        f.setClickable(true);
        f.setOnTouchListener((v, e) -> { menyAktiv(); return false; });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        f.addView(innehall, lp);
        menyVy = f;
        rot.addView(menyVy, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        menyAktiv();
        tackt();
    }

    GradientDrawable ruta(String farg, int radie) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.parseColor(farg));
        g.setCornerRadius(dp(radie));
        return g;
    }

    TextView stangKnapp() {
        TextView x = text("✕  Stäng", 18, true);
        x.setPadding(dp(20), dp(12), dp(20), dp(12));
        x.setBackground(ruta("#2a2a2a", 14));
        x.setOnClickListener(v -> stangMeny());
        return x;
    }

    void visaMeny(String fran) {
        pinFran = fran; pinForsok = 0;
        if (System.currentTimeMillis() < lastTill) { pinPagar = false; pinLogg("spärrad"); visaPin("Fel kod för många gånger. Vänta en stund."); return; }
        pinPagar = true;
        visaPin(null);
    }

    void pinLogg(String utfall) {
        try {
            JSONObject o = new JSONObject().put("utfall", utfall).put("fel", pinForsok).put("fran", pinFran).put("admin", pinAdmin);
            js("window.rhLauncherPin&&rhLauncherPin(" + JSONObject.quote(o.toString()) + ")");
        } catch (Exception ignored) {}
    }

    void visaPin(String meddelande) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(dp(24), dp(24), dp(24), dp(24));
        TextView rub = text("🔒  Hjälp Ronny med plattan", 30, true);
        rub.setGravity(Gravity.CENTER);
        l.addView(rub);
        TextView info = text(meddelande != null ? meddelande : "Skriv PIN-koden för att öppna menyn", 18, false);
        info.setTextColor(Color.parseColor(meddelande != null ? "#ff8a80" : "#b4b4b4"));
        info.setGravity(Gravity.CENTER);
        info.setPadding(0, dp(8), 0, dp(18));
        l.addView(info);
        final StringBuilder kod = new StringBuilder();
        final TextView prickar = text("", 34, true);
        prickar.setGravity(Gravity.CENTER);
        prickar.setLetterSpacing(0.4f);
        prickar.setMinHeight(dp(48));
        l.addView(prickar);
        Runnable rita = () -> {
            StringBuilder p = new StringBuilder();
            for (int i = 0; i < Math.max(4, kod.length()); i++) p.append(i < kod.length() ? "●" : "○");
            prickar.setText(p);
        };
        rita.run();
        GridLayout g = new GridLayout(this);
        g.setColumnCount(3);
        String[] tangenter = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"};
        for (String t : tangenter) {
            TextView k = text(t, t.length() == 1 && Character.isDigit(t.charAt(0)) ? 34 : 24, true);
            k.setGravity(Gravity.CENTER);
            k.setBackground(ruta(t.equals("OK") ? "#3d3d3d" : "#1b1b1b", 20));
            GridLayout.LayoutParams gp = new GridLayout.LayoutParams();
            gp.width = dp(110); gp.height = dp(88);
            gp.setMargins(dp(7), dp(7), dp(7), dp(7));
            k.setLayoutParams(gp);
            k.setOnClickListener(v -> {
                if (t.equals("⌫")) { if (kod.length() > 0) kod.setLength(kod.length() - 1); }
                else if (t.equals("OK")) { provaPin(kod.toString()); return; }
                else if (kod.length() < 8) kod.append(t);
                rita.run();
                if ((kod.length() == pin().length() && kod.toString().equals(pin())) || (kod.length() == 4 && arAdminKod(kod.toString()))) provaPin(kod.toString());
            });
            g.addView(k);
        }
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        glp.topMargin = dp(12);
        l.addView(g, glp);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(22);
        l.addView(stangKnapp(), slp);
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.addView(l);
        visaMenyVy(sv);
    }

    void provaPin(String kod) {
        if (System.currentTimeMillis() < lastTill && !arAdminKod(kod)) { visaPin("Fel kod för många gånger. Vänta en stund."); return; }
        boolean admin = !kod.equals(pin()) && arAdminKod(kod);
        if (kod.equals(pin()) || admin) { felPin = 0; pinFelRad = 0; lastTill = 0; pinAdmin = admin; if (pinPagar) pinLogg("rätt"); pinPagar = false; pinAdmin = false; visaMenyval(); return; }
        pinForsok++;
        long nuF = System.currentTimeMillis();
        if (nuF - pinFelTid > 30 * 60000) pinFelRad = 0;
        pinFelTid = nuF;
        if (++pinFelRad == 10) {
            // Bara ett meddelande (Niklas): ingen spärr, man kan fortsätta skriva
            pinLogg("varning");
            pinForsok = 0;
            visaPin(PIN_VARNING);
            return;
        }
        visaPin("Fel kod, försök igen.");
    }

    /* Menyn är till för familjen på plats som hjälper Ronny: stora rutor, en kort förklaring på varje,
     * familjesidans mörkgrå utseende (#0f0f0f, kort #1b1b1b, ljus text, grå hjälptext). */
    /* ---------------- Kioskläge (Niklas 2026-12-19) ----------------
     * Plattan låses till launchern och apparna som superadmin har valt (Androids "Lock Task"). Rullgardinen, översikten
     * och andra appar går inte att nå. Går BARA när launchern är enhetsägare (device owner), som ställs in en gång med adb
     * från en dator. Utan det (t.ex. Niklas testplatta) gör inget här någonting.
     *  - inst.kiosk (familjesidan) slår på/av. kioskStrom: strömmenyn (stäng av/starta om), kioskInfo: klocka/batteri upptill,
     *    kioskAvis: rullgardinen med aviseringar. Tillåtna appar = inst.appar + inst.kioskExtra (paketnamn).
     *  - Paus: sp kioskPaus (tidpunkt). PIN-menyn pausar 10 min när man öppnar Androids inställningar eller en annan app,
     *    familjesidan kan pausa på distans. Kioskläget kommer tillbaka när pausen är slut och Ronnys sida syns.
     *  - Fjärrkommandon: inst.kmd {id, typ, min, t} från familjesidan (apiLauncherKommando). Körs en gång (sp kmdSenast),
     *    inte om det är äldre än 30 min. Svaret (sp kmdSvar) följer med rapporten. */
    static final String AGARE_KOMMANDO = "adb shell dpm set-device-owner se.ronnyhub.launcher/.Admin";

    DevicePolicyManager dpm() { return (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE); }
    ComponentName adminKomp() { return new ComponentName(this, Admin.class); }
    boolean arAgare() { try { return dpm().isDeviceOwnerApp(getPackageName()); } catch (Exception e) { return false; } }
    boolean kioskValt() { return arAgare() && inst().optBoolean("kiosk", false); }
    long kioskPausTill() { return sp.getLong("kioskPaus", 0); }
    boolean kioskPausad() { return kioskPausTill() > System.currentTimeMillis(); }
    boolean kioskPa() { return kioskValt() && !kioskPausad(); }
    boolean iLasTask() {
        try { return ((android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE)).getLockTaskModeState() != android.app.ActivityManager.LOCK_TASK_MODE_NONE; } catch (Exception e) { return false; }
    }
    /** "" = inte enhetsägare, av, paus, pa (låst), vantar (påslaget men inte låst än, t.ex. när en annan app syns) */
    String kioskStatus() {
        if (!arAgare()) return "";
        if (!inst().optBoolean("kiosk", false)) return "av";
        if (kioskPausad()) return "paus";
        return iLasTask() ? "pa" : "vantar";
    }

    boolean synlig = false;
    String kioskNyckel = null, kioskSenast = null;

    /** Lägger på eller tar bort kioskläget enligt inställningarna. Körs när launchern startar, syns, varje minut och när inställningarna kommer. */
    void kioskTillampa() {
        if (!Appstopp.tillampa(this)) return;   // inte enhetsägare. Spärren för nya appar gäller även när kioskläget är av.
        JSONObject i = inst();
        boolean valt = i.optBoolean("kiosk", false), pa = kioskPa();
        try {
            DevicePolicyManager d = dpm(); ComponentName a = adminKomp();
            List<String> p = new ArrayList<>();
            if (pa) {
                p.add(getPackageName());
                for (String k : new String[]{"appar", "kioskExtra"}) {
                    JSONArray ap = i.optJSONArray(k);
                    for (int n = 0; ap != null && n < ap.length(); n++) {
                        Object o = ap.opt(n);
                        String pkg = o instanceof JSONObject ? ((JSONObject) o).optString("pkg") : String.valueOf(o);
                        if (pkg.matches("[\\w.]+") && !pkg.equals(Appstopp.PLAY) && !p.contains(pkg)) p.add(pkg);
                    }
                }
                if (Appstopp.playOppen(this)) p.add(Appstopp.PLAY);
            }
            int f = 0;
            if (Build.VERSION.SDK_INT >= 28) {
                f = DevicePolicyManager.LOCK_TASK_FEATURE_HOME;
                if (i.optBoolean("kioskStrom", true)) f |= DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS;
                if (i.optBoolean("kioskInfo", false)) f |= DevicePolicyManager.LOCK_TASK_FEATURE_SYSTEM_INFO;
                if (i.optBoolean("kioskAvis", false)) f |= DevicePolicyManager.LOCK_TASK_FEATURE_NOTIFICATIONS | DevicePolicyManager.LOCK_TASK_FEATURE_SYSTEM_INFO;
            }
            String nyckel = valt + "|" + p + "|" + f;
            if (!nyckel.equals(kioskNyckel)) {
                kioskNyckel = nyckel;
                if (Build.VERSION.SDK_INT >= 28 && pa) d.setLockTaskFeatures(a, f);
                d.setLockTaskPackages(a, p.toArray(new String[0]));   // tom lista = ingen får låsa (av eller paus)
                if (valt) {
                    // Hem-knappen leder alltid till Ronnys sida, ingen kan välja en annan hemskärm
                    IntentFilter hf = new IntentFilter(Intent.ACTION_MAIN);
                    hf.addCategory(Intent.CATEGORY_HOME); hf.addCategory(Intent.CATEGORY_DEFAULT);
                    d.addPersistentPreferredActivity(a, hf, new ComponentName(this, MainActivity.class));
                } else d.clearPackagePersistentPreferredActivities(a, getPackageName());
            }
        } catch (Exception ignored) {}
        try {
            if (pa && synlig && !iLasTask() && dpm().isLockTaskPermitted(getPackageName())) startLockTask();
            else if (!pa && iLasTask()) stopLockTask();
        } catch (Exception ignored) {}
        String st = kioskStatus();
        if (!st.equals(kioskSenast)) { boolean forst = kioskSenast == null; kioskSenast = st; if (!forst) rapporteraNu(); }
    }

    /** Ronnys sida skickar en ny rapport direkt (kioskläget ändrades eller ett kommando kördes) */
    void rapporteraNu() { h.postDelayed(() -> js("window.rhLauncherStatus&&rhLauncherStatus()"), 800); }

    void kioskPaus(int min) {
        sp.edit().putLong("kioskPaus", System.currentTimeMillis() + min * 60000L).apply();
        kioskNyckel = null;
        kioskTillampa();
    }
    void kioskAter() {
        sp.edit().remove("kioskPaus").apply();
        kioskNyckel = null;
        kioskTillampa();
    }
    /** PIN-menyn öppnar något utanför launchern (Androids inställningar, en app som inte är vald): kioskläget pausas 10 min */
    void kioskLossa() { kioskLossa(null); }
    void kioskLossa(String pkg) {
        if (!kioskPa()) return;
        if (pkg != null && kioskTillaten(pkg)) return;
        kioskPaus(10);
        Toast.makeText(this, "Kioskläget pausas i 10 minuter", Toast.LENGTH_SHORT).show();
    }
    boolean kioskTillaten(String pkg) {
        if (pkg.equals(Appstopp.PLAY)) return Appstopp.playOppen(this);
        JSONObject i = inst();
        for (String k : new String[]{"appar", "kioskExtra"}) {
            JSONArray ap = i.optJSONArray(k);
            for (int n = 0; ap != null && n < ap.length(); n++) {
                Object o = ap.opt(n);
                if (pkg.equals(o instanceof JSONObject ? ((JSONObject) o).optString("pkg") : String.valueOf(o))) return true;
            }
        }
        return false;
    }

    /* ---- Fjärrkommandon från familjesidan ---- */
    void kmdKoll(JSONObject i) {
        JSONObject k = i.optJSONObject("kmd");
        if (k == null) return;
        String id = k.optString("id", "");
        if (id.isEmpty() || id.equals(sp.getString("kmdSenast", ""))) return;
        sp.edit().putString("kmdSenast", id).apply();   // sparas först: en omstart körs aldrig två gånger
        String typ = k.optString("typ", "");
        if (Math.abs(System.currentTimeMillis() - k.optLong("t", 0)) > 30 * 60000L) { kmdSvar(id, typ, false, "För gammalt, kördes inte (plattan var inte ansluten)"); return; }
        try {
            switch (typ) {
                case "ladda":
                    kmdSvar(id, typ, true, "Ronnys sida laddades om");
                    stangMeny(); stangWebb();
                    if (web != null) web.reload();
                    break;
                case "paus":
                    if (!kioskValt()) { kmdSvar(id, typ, false, "Kioskläget är inte på"); break; }
                    int min = Math.max(1, Math.min(24 * 60, k.optInt("min", 30)));
                    kioskPaus(min);
                    kmdSvar(id, typ, true, "Kioskläget pausat i " + min + " min");
                    break;
                case "ater":
                    kioskAter();
                    kmdSvar(id, typ, true, kioskValt() ? "Kioskläget på igen" : "Ingen paus (kioskläget är av)");
                    break;
                case "skarmAv":
                    if (!arAgare()) { kmdSvar(id, typ, false, "Kräver enhetsägare"); break; }
                    dpm().lockNow();
                    kmdSvar(id, typ, true, "Skärmen släcktes");
                    break;
                case "omstart":
                    if (!arAgare()) { kmdSvar(id, typ, false, "Kräver enhetsägare"); break; }
                    kmdSvar(id, typ, true, "Plattan startades om");
                    h.postDelayed(() -> { try { dpm().reboot(adminKomp()); } catch (Exception e) { kmdSvar(id, typ, false, "Gick inte att starta om: " + e.getMessage()); } }, 1500);
                    break;
                case "uppdatera":
                    if (!arAgare()) { kmdSvar(id, typ, false, "Kräver enhetsägare (annars i PIN-menyn)"); break; }
                    tystUppdatera(id);
                    break;
                default:
                    kmdSvar(id, typ, false, "Okänt kommando (uppdatera launchern)");
            }
        } catch (Exception e) { kmdSvar(id, typ, false, "Fel: " + e.getMessage()); }
    }

    void kmdSvar(String id, String typ, boolean ok, String text) {
        try { sp.edit().putString("kmdSvar", new JSONObject().put("id", id).put("typ", typ).put("ok", ok).put("text", text).put("t", System.currentTimeMillis()).toString()).apply(); } catch (Exception ignored) {}
        rapporteraNu();
    }

    /** Senaste releasen för plattan: {versionsnummer N i 1.0.N, apk-adress}, eller null. Körs i en bakgrundstråd. */
    String[] senasteRelease() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(REL_API + (arTest() ? "tags/launcher-test" : "latest")).openConnection();
            c.setRequestProperty("Accept", "application/vnd.github+json");
            c.setConnectTimeout(8000); c.setReadTimeout(8000);
            StringBuilder sb = new StringBuilder();
            try (InputStream in = c.getInputStream()) { byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) sb.append(new String(b, 0, n, "UTF-8")); }
            JSONObject r = new JSONObject(sb.toString());
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("1\\.0\\.(\\d+)").matcher(r.optString("name") + " " + r.optString("body"));
            if (!m.find()) return null;
            String url = null;
            JSONArray as = r.optJSONArray("assets");
            for (int i = 0; as != null && i < as.length(); i++) if (as.getJSONObject(i).optString("name").endsWith(".apk")) url = as.getJSONObject(i).optString("browser_download_url");
            return url == null ? null : new String[]{m.group(1), url};
        } catch (Exception e) { return null; }
    }

    static final String INSTALL_TYST = "se.ronnyhub.launcher.INSTALL_TYST";
    BroadcastReceiver tystSvar;

    /** Enhetsägare: ny version installeras utan att någon behöver trycka (Android frågar inte enhetsägaren) */
    void tystUppdatera(String id) {
        if (tystSvar == null) {
            tystSvar = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) {
                    int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99);
                    String kid = i.getStringExtra("kmd");
                    if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) kmdSvar(kid, "uppdatera", false, "Android ville att någon tryckte Installera (inte enhetsägare?)");
                    else if (st != PackageInstaller.STATUS_SUCCESS) { String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE); kmdSvar(kid, "uppdatera", false, "Uppdateringen gick inte: " + (m != null ? m : st)); }
                }
            };
            IntentFilter f = new IntentFilter(INSTALL_TYST);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(tystSvar, f, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(tystSvar, f);
        }
        new Thread(() -> {
            String[] r = senasteRelease();
            if (r == null) { h.post(() -> kmdSvar(id, "uppdatera", false, "Hittade ingen ny version")); return; }
            int ny = Integer.parseInt(r[0]);
            if (ny <= versionKod()) { h.post(() -> kmdSvar(id, "uppdatera", true, "Har redan senaste versionen (1.0." + versionKod() + ")")); return; }
            try {
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp2 = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp2.setAppPackageName(getPackageName());
                int sid = Appstopp.egenSession(this, pi, sp2);
                try (PackageInstaller.Session s = pi.openSession(sid)) {
                    HttpURLConnection c = (HttpURLConnection) new URL(r[1]).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(15000); c.setReadTimeout(30000);
                    try (InputStream in = c.getInputStream(); OutputStream ut = s.openWrite("launcher.apk", 0, -1)) {
                        byte[] b = new byte[65536]; int n;
                        while ((n = in.read(b)) > 0) ut.write(b, 0, n);
                        s.fsync(ut);
                    }
                    // Svaret sparas innan appen byts ut; rapporten efter omstarten visar den nya versionen
                    h.post(() -> kmdSvar(id, "uppdatera", true, "Installerar 1.0." + ny + " (startar om launchern)"));
                    Intent i = new Intent(INSTALL_TYST).setPackage(getPackageName()).putExtra("kmd", id);
                    PendingIntent pend = PendingIntent.getBroadcast(this, sid, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
                    s.commit(pend.getIntentSender());
                }
            } catch (Exception e) { h.post(() -> kmdSvar(id, "uppdatera", false, "Kunde inte ladda ner: " + e.getMessage())); }
        }).start();
    }

    /* ---- PIN-menyn ---- */
    LinearLayout kioskRuta() {
        String st = kioskStatus();
        String rub, txt, farg = "#1b1b1b";
        if (st.isEmpty()) { rub = "Kioskläge"; txt = "Lås plattan till Ronnys sida och de valda apparna. Ställs in en gång med en dator, tryck för att se hur."; }
        else if (st.equals("av")) { rub = "Kioskläge – av"; txt = "Plattan är förberedd (enhetsägare). Slås på från familjesidan: Inställningar → Launcher."; }
        else if (st.equals("paus")) { rub = "Kioskläge – pausat"; txt = "Pausat till " + new java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault()).format(new java.util.Date(kioskPausTill())) + ". Tryck för att slå på igen nu."; farg = "#24405a"; }
        else { rub = "Kioskläge – på"; txt = "Ronny når bara sin sida och de valda apparna. Tryck för att pausa en stund."; }
        return menyRuta(st.equals("pa") || st.equals("vantar") ? "🔒" : "🔓", rub, txt, farg, this::kioskVal);
    }

    /** Stopp för nya appar (Appstopp.java): öppnas en stund härifrån när någon ska installera eller uppdatera appar */
    LinearLayout appstoppRuta() {
        if (Appstopp.oppen(this)) return menyRuta("○", "Öppet för nya appar",
                "Stängs av sig själv " + new java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault()).format(new java.util.Date(Appstopp.till(this))) + ". Tryck för att stänga nu.",
                "#24405a", () -> { Appstopp.stang(this); kioskTillampa(); visaMenyval(); });
        return menyRuta("＋", "Installera appar", "Nya appar är stoppade. Tryck för att öppna Play Butik i 30 minuter.", "#1b1b1b",
                () -> { stangMeny(); Appstopp.oppna(this, 30, true); });
    }

    void kioskVal() {
        menyAktiv();
        if (!arAgare()) {
            new AlertDialog.Builder(this)
                    .setTitle("🔒 Kioskläge")
                    .setMessage("I kioskläget kommer Ronny bara åt sin sida och apparna som är valda på familjesidan. Rullgardinen, översikten och andra appar är spärrade. " +
                            "Android tillåter det bara för en app som är \"enhetsägare\". Det ställs in en gång med en dator:\n\n" +
                            "1. Ta bort alla konton på plattan (Inställningar → Användare och konton), även Google och OnePlus. De läggs till igen efteråt.\n" +
                            "2. Slå på USB-felsökning (Inställningar → Om enheten → tryck 7 gånger på Byggnummer, sedan Systeminställningar → Utvecklaralternativ → USB-felsökning).\n" +
                            "3. Koppla plattan till datorn och kör:\n\n" + AGARE_KOMMANDO + "\n\n" +
                            "4. Lägg tillbaka kontona och stäng av USB-felsökningen.\n" +
                            "5. Slå på kioskläget på familjesidan: Inställningar → Launcher → Kioskläge.\n\n" +
                            "Utan steg 3 händer ingenting, plattan fungerar som vanligt.")
                    .setPositiveButton("Kopiera kommandot", (d, w) -> {
                        try { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("adb", AGARE_KOMMANDO)); } catch (Exception ignored) {}
                        Toast.makeText(this, "Kommandot är kopierat", Toast.LENGTH_SHORT).show();
                    })
                    .setNegativeButton("Stäng", null)
                    .show();
            return;
        }
        String st = kioskStatus();
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("🔒 Kioskläge").setNegativeButton("Stäng", null);
        if (st.equals("av")) b.setMessage("Plattan är enhetsägare men kioskläget är avslaget. Slå på det på familjesidan: Inställningar → Launcher → Kioskläge.");
        else if (st.equals("paus")) b.setMessage("Kioskläget är pausat och kommer tillbaka av sig själv.").setPositiveButton("Slå på igen nu", (d, w) -> { kioskAter(); visaMenyval(); });
        else b.setMessage("Ronny når bara sin sida och de valda apparna. Pausa en stund om du behöver komma åt något annat på plattan.")
                .setPositiveButton("Pausa 15 min", (d, w) -> { kioskPaus(15); visaMenyval(); })
                .setNeutralButton("Pausa 1 timme", (d, w) -> { kioskPaus(60); visaMenyval(); });
        b.show();
    }

    /** Sist i menyn, rödmarkerad: tar bort enhetsägaren helt (kioskläget går inte att slå på igen utan datorn) */
    void kioskTaBort() {
        new AlertDialog.Builder(this)
                .setTitle("Ta bort enhetsägare?")
                .setMessage("Kioskläget stängs av och launchern slutar vara enhetsägare. För att få tillbaka kioskläget behövs datorn och adb igen.")
                .setPositiveButton("Ja, ta bort", (d, w) -> {
                    try { stopLockTask(); } catch (Exception ignored) {}
                    try { dpm().setLockTaskPackages(adminKomp(), new String[0]); } catch (Exception ignored) {}
                    try { dpm().clearPackagePersistentPreferredActivities(adminKomp(), getPackageName()); } catch (Exception ignored) {}
                    Appstopp.taBort(this);
                    try { dpm().clearDeviceOwnerApp(getPackageName()); } catch (Exception ignored) {}
                    kioskNyckel = null;
                    rapporteraNu();
                    visaMenyval();
                })
                .setNegativeButton("Avbryt", null)
                .show();
    }

    /* Hemskärmens rutor (widgetar) på/av för den här plattan. Sparas på servern (apiWidgetPa via Ronnys sida, samma som
     * Inställningar → Hemskärmens rutor på familjesidan). inst.wpa = det som gäller nu (från apiLauncher). */
    LinearLayout widgetRuta() {
        boolean pa = inst().optBoolean("wpa", true);
        return menyRuta("🧩", pa ? "Widgetar – på" : "Widgetar – av",
                pa ? "Rutorna på hemskärmen (väder, Färjestad, hälsningar …) syns. Tryck för att stänga av dem på den här plattan."
                   : "Rutorna på hemskärmen är avstängda på den här plattan. Tryck för att slå på dem.",
                "#1b1b1b", () -> {
                    boolean ny = !inst().optBoolean("wpa", true);
                    try { JSONObject i = inst(); i.put("wpa", ny); sp.edit().putString("inst", i.toString()).apply(); } catch (Exception ignored) {}
                    js("window.rhLauncherWidgetar&&rhLauncherWidgetar(" + ny + ")");
                    android.widget.Toast.makeText(this, ny ? "Widgetarna slås på. Ronnys sida visar dem om en liten stund." : "Widgetarna stängs av. De försvinner från Ronnys sida om en liten stund.", android.widget.Toast.LENGTH_LONG).show();
                    visaMenyval();
                });
    }

    LinearLayout menyRuta(String ikon, String rubrik, String forklaring, String bakgrund, Runnable r) {
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.HORIZONTAL);
        k.setGravity(Gravity.CENTER_VERTICAL);
        k.setPadding(dp(22), dp(22), dp(22), dp(22));
        GradientDrawable g = ruta(bakgrund, 22);
        g.setStroke(dp(1), Color.parseColor("#2a2a2a"));
        k.setBackground(g);
        k.setMinimumHeight(dp(116));
        TextView ik = text(ikon, 38, false);
        ik.setGravity(Gravity.CENTER);
        k.addView(ik, new LinearLayout.LayoutParams(dp(64), ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setPadding(dp(16), 0, 0, 0);
        TextView n = text(rubrik, 21, true);
        n.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        t.addView(n);
        TextView f = text(forklaring, 15, false);
        f.setTextColor(Color.parseColor("#b4b4b4"));
        f.setPadding(0, dp(4), 0, 0);
        t.addView(f);
        k.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        k.setOnClickListener(x -> r.run());
        return k;
    }

    /** Rödmarkerad ruta (hela knappen): för val som inte bör ändras */
    LinearLayout farligRuta(LinearLayout k) {
        GradientDrawable g = ruta("#4a1212", 22);
        g.setStroke(dp(3), Color.parseColor("#e5484d"));
        k.setBackground(g);
        return k;
    }

    /** Ronnys länk och testläge: en extra fråga innan uppstartsskärmen visas, så att ingen byter länk av misstag */
    void bekraftaLank() {
        menyAktiv();
        new AlertDialog.Builder(this)
                .setTitle("⚠️ Ändra inte om du inte är säker")
                .setMessage("Här byts länken till Ronnys sida, eller plattan växlas mellan Ronnys platta och testplatta. Blir det fel ser Ronny inte sin sida.\n\nVill du verkligen fortsätta?")
                .setNegativeButton("Nej, tillbaka", null)
                .setPositiveButton("Ja, ändra", (d, w) -> { stangMeny(); web = null; visaUppstart(); })
                .show();
    }

    TextView chip(String s) {
        TextView c = text(s, 15, false);
        c.setTextColor(Color.parseColor("#e6e6e6"));
        c.setPadding(dp(14), dp(7), dp(14), dp(7));
        c.setBackground(ruta("#1b1b1b", 999));
        return c;
    }

    void visaMenyval() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(36), dp(32), dp(36), dp(36));
        LinearLayout topp = new LinearLayout(this);
        topp.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout rubriker = new LinearLayout(this);
        rubriker.setOrientation(LinearLayout.VERTICAL);
        TextView rub = text("Hjälp Ronny med plattan", 30, true);
        rub.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        rubriker.addView(rub);
        TextView under = text("Tryck på det du vill göra. Menyn stängs av sig själv efter en minut.", 16, false);
        under.setTextColor(Color.parseColor("#b4b4b4"));
        under.setPadding(0, dp(4), 0, 0);
        rubriker.addView(under);
        topp.addView(rubriker, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        topp.addView(stangKnapp());
        l.addView(topp);

        // Läget just nu
        LinearLayout chips = new LinearLayout(this);
        chips.setPadding(0, dp(18), 0, dp(24));
        JSONObject st = new JSONObject();
        plattStatus(st);
        String[] cs = {
                "Version " + version(),
                arTest() ? "Testplatta (beta)" : "Ronnys platta",
                arHem() ? "Hemskärm ✓" : "Inte hemskärm",
                st.has("batteri") ? "🔋 " + st.optInt("batteri") + " %" + (st.optBoolean("laddar") ? " laddar" : "") : null,
                avisPa() ? "Aviseringar ✓" : "Aviseringar av",
                kioskStatus().equals("pa") ? "Kioskläge 🔒" : kioskStatus().equals("paus") ? "Kioskläge pausat" : null,
                !arAgare() ? null : Appstopp.oppen(this) ? "Öppet för nya appar" : "Nya appar stoppade"
        };
        for (String c : cs) {
            if (c == null) continue;
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            cp.rightMargin = dp(10);
            chips.addView(chip(c), cp);
        }
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        hs.addView(chips);
        l.addView(hs);

        // Uppdatering: syns överst när en nyare version finns
        LinearLayout uppd = new LinearLayout(this);
        uppd.setOrientation(LinearLayout.VERTICAL);
        l.addView(uppd);
        sokUppdatering(uppd);

        GridLayout g = new GridLayout(this);
        boolean liggande = getResources().getConfiguration().orientation == 2;
        int kol = liggande ? 2 : 1;
        g.setColumnCount(kol);
        int bredd = (getResources().getDisplayMetrics().widthPixels - dp(72) - dp(16) * kol) / kol;
        View[] rutor = {
                menyRuta("🔄", "Ladda om Ronnys sida", "Om något har fastnat eller ser konstigt ut", "#1b1b1b", () -> { stangMeny(); if (web != null) web.reload(); else startaWebb(); }),
                menyRuta("📱", "Alla appar", "Öppna vilken app som helst på plattan", "#1b1b1b", this::visaAllaAppar),
                menyRuta("🔠", "Text och ljud", "Testa ljudet i hörapparaten, textstorlek och volym för röstmeddelanden", "#1b1b1b", this::visaTextLjud),
                widgetRuta(),
                menyRuta("🌄", "Bakgrund", "Landskap, gradient eller stillbild, och vad som rör sig i landskapet", "#1b1b1b", () -> { bgUtkast = null; visaBakgrund(); }),
                menyRuta("🗂️", "Välj appar och mappar", "Vilka appar Ronny ser, i dockan, i app-lådan eller i en mapp", "#1b1b1b", () -> { lokal = null; visaValjAppar(); }),
                menyRuta("📶", "Wi-Fi och internet", "Om Ronnys sida inte kommer fram", "#1b1b1b", () -> { stangMeny(); kioskLossa(); try { startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS)); } catch (Exception e) { try { startActivity(new Intent(Settings.ACTION_WIRELESS_SETTINGS)); } catch (Exception ignored) {} } }),
                menyRuta("🔊", "Ljud och Bluetooth", "Hörapparaten och volymen", "#1b1b1b", () -> { stangMeny(); kioskLossa(); try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception ignored) {} }),
                menyRuta("⚙️", "Androids inställningar", "Allt annat på plattan", "#1b1b1b", () -> { stangMeny(); kioskLossa(); try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception ignored) {} }),
                menyRuta("🏠", "Välj hemskärm", "Om Hem-knappen inte leder till Ronnys sida", "#1b1b1b", () -> { stangMeny(); kioskLossa(); oppnaHemInstallning(); }),
                menyRuta("🔔", avisPa() ? "Aviseringar i dockan – på" : "Slå på aviseringar i dockan",
                        avisPa() ? "En app med avisering (t.ex. Facebook) syns i dockan tills aviseringen är borta" :
                                "Slå på \"Ronnys Hub\". Går det inte: Appinfo för Ronnys Hub → ⋮ → Tillåt begränsade inställningar",
                        avisPa() ? "#1b1b1b" : "#24405a", () -> { stangMeny(); kioskLossa(); oppnaAvisInstallning(); }),
                kioskRuta(),
                farligRuta(menyRuta("🔗", "Ronnys länk och testläge", "⚠️ Bör inte ändras! Byt bara länk eller växla mellan Ronnys platta och testplatta om du vet vad du gör.", "#4a1212", () -> bekraftaLank())),
        };
        if (arAgare()) {
            View[] med = java.util.Arrays.copyOf(rutor, rutor.length + 2);
            med[rutor.length] = appstoppRuta();
            med[rutor.length + 1] = farligRuta(menyRuta("⛔", "Ta bort enhetsägare", "⚠️ Stänger av kioskläget för gott. Det går bara att få tillbaka med datorn och adb.", "#4a1212", this::kioskTaBort));
            rutor = med;
        }
        for (View k : rutor) {
            GridLayout.LayoutParams gp = new GridLayout.LayoutParams();
            gp.width = bredd;
            gp.setMargins(dp(8), dp(8), dp(8), dp(8));
            g.addView(k, gp);
        }
        l.addView(g);
        TextView sida = text("Sida: " + BAS + lank().replaceAll("r=([\\w-]{4})[\\w-]+", "r=$1…"), 14, false);
        sida.setTextColor(Color.parseColor("#7a7a7a"));
        sida.setPadding(dp(8), dp(22), 0, 0);
        l.addView(sida);
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        visaMenyVy(sv);
    }

    /* ---------------- Självuppdatering ----------------
     * Ronnys platta: senaste releasen på main. Testplattan: testreleasen. Versionen står i releasens namn eller text ("1.0.N").
     * Installeras med Androids paketinstallerare; Android frågar en gång om launchern får installera appar. */
    static final String REL_API = "https://api.github.com/repos/GruteK/Ronnyhub/releases/";

    int versionKod() {
        try { return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); } catch (Exception e) { return 0; }
    }

    void sokUppdatering(LinearLayout plats) {
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(REL_API + (arTest() ? "tags/launcher-test" : "latest")).openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                StringBuilder sb = new StringBuilder();
                try (InputStream in = c.getInputStream()) { byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) sb.append(new String(b, 0, n, "UTF-8")); }
                JSONObject r = new JSONObject(sb.toString());
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("1\\.0\\.(\\d+)").matcher(r.optString("name") + " " + r.optString("body"));
                if (!m.find()) return;
                int ny = Integer.parseInt(m.group(1));
                String url = null;
                JSONArray as = r.optJSONArray("assets");
                for (int i = 0; as != null && i < as.length(); i++) if (as.getJSONObject(i).optString("name").endsWith(".apk")) url = as.getJSONObject(i).optString("browser_download_url");
                if (ny <= versionKod() || url == null) return;
                final String u = url;
                h.post(() -> {
                    if (menyVy == null) return;
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    lp.setMargins(dp(8), 0, dp(8), dp(16));
                    plats.addView(menyRuta("⬇️", "Uppdatera launchern till 1.0." + ny, "En ny version finns. Tryck och sedan Installera.", "#24405a", () -> installera(u, plats)), lp);
                });
            } catch (Exception ignored) {}
        }).start();
    }

    static final String INSTALL_KLAR = "se.ronnyhub.launcher.INSTALL_KLAR";
    BroadcastReceiver installSvar;

    void installera(String url, LinearLayout plats) {
        if (!arAgare() && !getPackageManager().canRequestPackageInstalls()) {
            // Första gången: Android vill att man tillåter att launchern installerar appar
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
            return;
        }
        plats.removeAllViews();
        TextView t = text("Laddar ner den nya versionen …", 18, true);
        t.setPadding(dp(8), 0, 0, dp(16));
        plats.addView(t);
        if (installSvar == null) {
            installSvar = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) {
                    int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99);
                    if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                        @SuppressWarnings("deprecation") Intent fraga = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
                        if (fraga != null) { fraga.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(fraga); }
                    } else if (st != PackageInstaller.STATUS_SUCCESS) {
                        String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                        t.setText("Uppdateringen gick inte: " + (m != null ? m : st) + (st == PackageInstaller.STATUS_FAILURE_CONFLICT || st == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ? "\nDen gamla appen är signerad med en annan nyckel: avinstallera den och installera den nya från Drive." : ""));
                    }
                }
            };
            IntentFilter f = new IntentFilter(INSTALL_KLAR);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(installSvar, f, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(installSvar, f);
        }
        new Thread(() -> {
            try {
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp2 = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp2.setAppPackageName(getPackageName());
                int id = Appstopp.egenSession(this, pi, sp2);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(15000); c.setReadTimeout(30000);
                    try (InputStream in = c.getInputStream(); OutputStream ut = s.openWrite("launcher.apk", 0, -1)) {
                        byte[] b = new byte[65536]; int n;
                        while ((n = in.read(b)) > 0) ut.write(b, 0, n);
                        s.fsync(ut);
                    }
                    Intent i = new Intent(INSTALL_KLAR).setPackage(getPackageName());
                    PendingIntent pend = PendingIntent.getBroadcast(this, id, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
                    s.commit(pend.getIntentSender());
                }
                h.post(() -> t.setText("Tryck Uppdatera/Installera i rutan som kommer upp."));
            } catch (Exception e) {
                h.post(() -> t.setText("Kunde inte ladda ner uppdateringen: " + e.getMessage()));
            }
        }).start();
    }

    void visaAllaAppar() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(28), dp(28), dp(28), dp(28));
        LinearLayout topp = new LinearLayout(this);
        topp.setGravity(Gravity.CENTER_VERTICAL);
        TextView tillbaka = text("←  Tillbaka", 18, true);
        tillbaka.setPadding(dp(20), dp(12), dp(20), dp(12));
        tillbaka.setBackground(ruta("#2a2a2a", 14));
        tillbaka.setOnClickListener(v -> visaMenyval());
        topp.addView(tillbaka);
        TextView rub = text("   Alla appar", 26, true);
        topp.addView(rub, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        topp.addView(stangKnapp());
        l.addView(topp);
        GridLayout g = new GridLayout(this);
        int kol = Math.max(3, getResources().getDisplayMetrics().widthPixels / dp(150));
        g.setColumnCount(kol);
        int bredd = (getResources().getDisplayMetrics().widthPixels - dp(56)) / kol - dp(8);
        for (String[] a : allaAppar()) {
            LinearLayout k = new LinearLayout(this);
            k.setOrientation(LinearLayout.VERTICAL);
            k.setGravity(Gravity.CENTER_HORIZONTAL);
            k.setPadding(dp(6), dp(14), dp(6), dp(14));
            ImageView iv = new ImageView(this);
            try { iv.setImageDrawable(getPackageManager().getApplicationIcon(a[0])); } catch (Exception ignored) {}
            k.addView(iv, new LinearLayout.LayoutParams(dp(64), dp(64)));
            TextView n = text(a[1], 15, false);
            n.setGravity(Gravity.CENTER);
            n.setMaxLines(2);
            n.setPadding(0, dp(6), 0, 0);
            k.addView(n);
            k.setOnClickListener(x -> {
                stangMeny();
                if (playStoppad(a[0])) { Toast.makeText(this, "Play Butik är stängd. Välj Installera appar i menyn.", Toast.LENGTH_LONG).show(); return; }
                kioskLossa(a[0]); startaApp(a[0]);
            });
            GridLayout.LayoutParams gp = new GridLayout.LayoutParams();
            gp.width = bredd;
            gp.setMargins(dp(4), dp(4), dp(4), dp(4));
            g.addView(k, gp);
        }
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        glp.topMargin = dp(20);
        l.addView(g, glp);
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        visaMenyVy(sv);
    }

    /* ---------------- Välj appar och mappar direkt på plattan ----------------
     * Samma val som under Inställningar → Launcher på familjesidan, ifall nätet bråkar. Sparas direkt i appen och skickas
     * sedan via Ronnys sida till servern (rhLauncherLokal i index.html), så att familjesidan ser samma sak. */
    JSONObject lokal;
    boolean lokalSys = false;
    static final String[] MAPP_IKONER = {"📁", "📺", "🎵", "🎮", "📷", "💬", "📰", "⭐", "🏒", "🎬"};

    JSONArray lokArr(String k) { JSONArray a = lokal.optJSONArray(k); if (a == null) { a = new JSONArray(); try { lokal.put(k, a); } catch (Exception ignored) {} } return a; }

    JSONObject lokApp(String pkg) {
        JSONArray a = lokArr("appar");
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && pkg.equals(o.optString("pkg"))) return o; }
        return null;
    }

    String lokPlats(String pkg) {
        JSONObject o = lokApp(pkg);
        if (o == null) return "Visas inte";
        if (o.optBoolean("dock")) return "I dockan";
        String m = o.optString("mapp", "");
        if (!m.isEmpty()) { JSONObject mp = lokMapp(m); if (mp != null) return mp.optString("ikon", "📁") + " " + mp.optString("namn", "Mapp"); }
        return "App-lådan";
    }

    JSONObject lokMapp(String id) {
        JSONArray a = lokArr("mappar");
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && id.equals(o.optString("id"))) return o; }
        return null;
    }

    /** plats: "" = visas inte, "lada", "dock" eller en mapps id */
    void lokSattPlats(String pkg, String plats) {
        try {
            JSONArray a = lokArr("appar");
            if (plats.isEmpty()) {
                JSONArray ny = new JSONArray();
                for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && !pkg.equals(o.optString("pkg"))) ny.put(o); }
                lokal.put("appar", ny);
                return;
            }
            JSONObject o = lokApp(pkg);
            if (o == null) { o = new JSONObject().put("pkg", pkg).put("namn", ""); a.put(o); }
            o.put("dock", "dock".equals(plats));
            o.put("mapp", "dock".equals(plats) || "lada".equals(plats) ? "" : plats);
        } catch (Exception ignored) {}
    }

    AlertDialog.Builder dialog() { menyAktiv(); return new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert); }

    void visaValjAppar() {
        if (lokal == null) lokal = inst();
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(28), dp(28), dp(28), dp(40));
        LinearLayout topp = new LinearLayout(this);
        topp.setGravity(Gravity.CENTER_VERTICAL);
        TextView tillbaka = text("←  Tillbaka", 18, true);
        tillbaka.setPadding(dp(20), dp(12), dp(20), dp(12));
        tillbaka.setBackground(ruta("#2a2a2a", 14));
        tillbaka.setOnClickListener(v -> { lokal = null; visaMenyval(); });
        topp.addView(tillbaka);
        TextView rub = text("   Välj appar och mappar", 26, true);
        topp.addView(rub, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView spara = text("💾  Spara", 18, true);
        spara.setPadding(dp(24), dp(12), dp(24), dp(12));
        spara.setBackground(ruta("#2f8a4a", 14));
        spara.setOnClickListener(v -> lokalSpara());
        topp.addView(spara);
        l.addView(topp);
        TextView info = text("Tryck på en app för att välja var den ska synas. Det sparas på plattan direkt och skickas till familjesidan när nätet fungerar.", 16, false);
        info.setTextColor(Color.parseColor("#b4b4b4"));
        info.setPadding(0, dp(10), 0, dp(8));
        l.addView(info);

        // Mappar
        l.addView(rubrik("Mappar i dockan"));
        JSONArray mappar = lokArr("mappar");
        LinearLayout mRad = new LinearLayout(this);
        mRad.setOrientation(LinearLayout.HORIZONTAL);
        for (int i = 0; i < mappar.length(); i++) {
            JSONObject m = mappar.optJSONObject(i); if (m == null) continue;
            TextView t = text(m.optString("ikon", "📁") + "  " + m.optString("namn", "Mapp"), 18, true);
            t.setPadding(dp(20), dp(14), dp(20), dp(14));
            t.setBackground(ruta("#1b1b1b", 16));
            t.setOnClickListener(v -> mappMeny(m));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(10);
            mRad.addView(t, lp);
        }
        TextView ny = text("＋  Ny mapp", 18, true);
        ny.setPadding(dp(20), dp(14), dp(20), dp(14));
        ny.setBackground(ruta("#24405a", 16));
        ny.setOnClickListener(v -> mappNamn(null));
        mRad.addView(ny);
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(this);
        hs.addView(mRad);
        l.addView(hs);

        // Sidans egna kort (Meddelanden, Spel …) kan ligga i dockan, i app-lådan eller i en mapp
        {
            l.addView(rubrik("Sidans egna kort"));
            for (String[] k : SIDANS_KORT) {
                LinearLayout rad = new LinearLayout(this);
                rad.setGravity(Gravity.CENTER_VERTICAL);
                rad.setPadding(dp(16), dp(14), dp(16), dp(14));
                String mid = kortMapp(k[0]);
                boolean iLada = mid.isEmpty() && kortILada(k[0]);
                rad.setBackground(ruta(mid.isEmpty() && !iLada ? "#1b1b1b" : "#1f2a36", 16));
                rad.addView(text(k[1], 18, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
                JSONObject mp = mid.isEmpty() ? null : lokMapp(mid);
                TextView p = text(iLada ? "I app-lådan" : mp == null ? "I dockan" : mp.optString("ikon", "📁") + " " + mp.optString("namn", "Mapp"), 16, true);
                p.setTextColor(Color.parseColor("#9fd0ff"));
                p.setPadding(dp(16), dp(8), dp(16), dp(8));
                p.setBackground(ruta("#2a2a2a", 12));
                rad.addView(p);
                rad.setOnClickListener(v -> valjKortPlats(k[0], k[1]));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = dp(8);
                l.addView(rad, lp);
            }
        }

        // Apparna
        l.addView(rubrik("Appar på plattan"));
        TextView sys = text(lokalSys ? "☑  Visar systemappar" : "☐  Visa systemappar", 16, false);
        sys.setPadding(0, dp(4), 0, dp(10));
        sys.setOnClickListener(v -> { lokalSys = !lokalSys; visaValjAppar(); });
        l.addView(sys);
        for (String[] a : allaAppar()) {
            if ("1".equals(a[2]) && !lokalSys && lokApp(a[0]) == null) continue;
            LinearLayout rad = new LinearLayout(this);
            rad.setGravity(Gravity.CENTER_VERTICAL);
            rad.setPadding(dp(16), dp(10), dp(16), dp(10));
            rad.setBackground(ruta(lokApp(a[0]) != null ? "#1f2a36" : "#1b1b1b", 16));
            ImageView iv = new ImageView(this);
            try { iv.setImageDrawable(getPackageManager().getApplicationIcon(a[0])); } catch (Exception ignored) {}
            rad.addView(iv, new LinearLayout.LayoutParams(dp(48), dp(48)));
            TextView n = text("   " + a[1], 18, true);
            rad.addView(n, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            String plats = lokPlats(a[0]);
            TextView p = text(plats, 16, true);
            p.setTextColor(Color.parseColor("Visas inte".equals(plats) ? "#8a8a8a" : "#9fd0ff"));
            p.setPadding(dp(16), dp(8), dp(16), dp(8));
            p.setBackground(ruta("#2a2a2a", 12));
            rad.addView(p);
            rad.setOnClickListener(v -> valjPlats(a[0], a[1]));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(8);
            l.addView(rad, lp);
        }
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        visaMenyVy(sv);
    }

    static final String[][] SIDANS_KORT = {{"medd", "💌 Meddelanden"}, {"fbk", "🏒 Färjestad"}, {"spel", "🎲 Spel"}, {"fler", "📚 Quiz"}, {"bilder", "🖼️ Bilder"},
            {"positiva", "❤️ Fina ord"}, {"veckans", "🔍 Veckans bild"}, {"kameror", "📹 Kameror"}, {"dagfraga", "❓ Dagens fråga"}, {"karta", "🗺️ Kartan"}};

    /** Mappen som sidans kort ligger i, "" = i dockan */
    String kortMapp(String k) {
        JSONArray a = lokArr("mappar");
        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.optJSONObject(i); if (m == null) continue;
            JSONArray ko = m.optJSONArray("kort");
            if (ko != null) for (int j = 0; j < ko.length(); j++) if (k.equals(ko.optString(j))) return m.optString("id");
        }
        return "";
    }

    /** Sidans kort som ligger i app-lådan (lokal.ladKort) */
    boolean kortILada(String k) { JSONArray a = lokArr("ladKort"); for (int i = 0; i < a.length(); i++) if (k.equals(a.optString(i))) return true; return false; }
    void kortSattMapp(String k, String mid) {
        try {
            // "lad" = i app-lådan; annars bort ur lådan
            JSONArray la = lokArr("ladKort"), nyLa = new JSONArray();
            for (int i = 0; i < la.length(); i++) if (!k.equals(la.optString(i))) nyLa.put(la.optString(i));
            if ("lad".equals(mid)) { nyLa.put(k); mid = ""; }
            lokal.put("ladKort", nyLa);
            JSONArray a = lokArr("mappar");
            for (int i = 0; i < a.length(); i++) {
                JSONObject m = a.optJSONObject(i); if (m == null) continue;
                JSONArray ko = m.optJSONArray("kort"), ny = new JSONArray();
                if (ko != null) for (int j = 0; j < ko.length(); j++) if (!k.equals(ko.optString(j))) ny.put(ko.optString(j));
                if (mid.equals(m.optString("id"))) ny.put(k);
                m.put("kort", ny);
            }
        } catch (Exception ignored) {}
    }

    void valjKortPlats(String k, String namn) {
        JSONArray mappar = lokArr("mappar");
        List<String> etiketter = new ArrayList<>(), varden = new ArrayList<>();
        etiketter.add("I dockan som vanligt"); varden.add("");
        etiketter.add("I app-lådan (lyfts upp i dockan när det finns något nytt)"); varden.add("lad");
        for (int i = 0; i < mappar.length(); i++) {
            JSONObject m = mappar.optJSONObject(i); if (m == null) continue;
            etiketter.add("I mappen " + m.optString("ikon", "📁") + " " + m.optString("namn", "Mapp")); varden.add(m.optString("id"));
        }
        dialog().setTitle(namn).setItems(etiketter.toArray(new String[0]), (d, i) -> {
            menyAktiv();
            kortSattMapp(k, varden.get(i));
            visaValjAppar();
        }).show();
    }

    TextView rubrik(String s) {
        TextView t = text(s, 20, true);
        t.setPadding(0, dp(22), 0, dp(10));
        return t;
    }

    void valjPlats(String pkg, String namn) {
        JSONArray mappar = lokArr("mappar");
        List<String> etiketter = new ArrayList<>(), varden = new ArrayList<>();
        etiketter.add("Visas inte"); varden.add("");
        etiketter.add("App-lådan"); varden.add("lada");
        etiketter.add("I dockan (eget kort)"); varden.add("dock");
        for (int i = 0; i < mappar.length(); i++) {
            JSONObject m = mappar.optJSONObject(i); if (m == null) continue;
            etiketter.add("I mappen " + m.optString("ikon", "📁") + " " + m.optString("namn", "Mapp")); varden.add(m.optString("id"));
        }
        etiketter.add("＋ I en ny mapp …"); varden.add("+");
        dialog().setTitle(namn).setItems(etiketter.toArray(new String[0]), (d, i) -> {
            menyAktiv();
            String v = varden.get(i);
            if ("+".equals(v)) { mappNamn(pkg); return; }
            lokSattPlats(pkg, v);
            visaValjAppar();
        }).show();
    }

    /** Ny mapp (pkg = appen som ska läggas i den, eller null) eller byt namn (finns = mappen) */
    void mappNamn(String pkg) { mappNamn(pkg, null); }

    void mappNamn(String pkg, JSONObject finns) {
        android.widget.EditText e = new android.widget.EditText(this);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        e.setSingleLine(true);
        e.setHint("T.ex. TV");
        if (finns != null) e.setText(finns.optString("namn"));
        FrameLayout f = new FrameLayout(this);
        f.setPadding(dp(24), dp(8), dp(24), 0);
        f.addView(e);
        dialog().setTitle(finns == null ? "Namn på den nya mappen" : "Byt namn på mappen").setView(f)
                .setPositiveButton("OK", (d, w) -> {
                    menyAktiv();
                    String namn = e.getText().toString().trim();
                    if (namn.isEmpty()) return;
                    if (namn.length() > 24) namn = namn.substring(0, 24);
                    try {
                        if (finns != null) { finns.put("namn", namn); visaValjAppar(); return; }
                        JSONArray mappar = lokArr("mappar");
                        if (mappar.length() >= 10) return;
                        String id = "m" + Long.toString(System.currentTimeMillis(), 36);
                        JSONObject m = new JSONObject().put("id", id).put("namn", namn).put("ikon", namn.toLowerCase().contains("tv") ? "📺" : "📁");
                        mappar.put(m);
                        if (pkg != null) lokSattPlats(pkg, id);
                        mappIkon(m);
                    } catch (Exception ignored) {}
                })
                .setNegativeButton("Avbryt", null).show();
    }

    void mappIkon(JSONObject m) {
        dialog().setTitle("Ikon för " + m.optString("namn")).setItems(MAPP_IKONER, (d, i) -> {
            menyAktiv();
            try { m.put("ikon", MAPP_IKONER[i]); } catch (Exception ignored) {}
            visaValjAppar();
        }).setOnCancelListener(d -> visaValjAppar()).show();
    }

    void mappMeny(JSONObject m) {
        String[] val = {"Byt namn", "Byt ikon", "Ta bort mappen (apparna flyttas till app-lådan)"};
        dialog().setTitle(m.optString("ikon", "📁") + " " + m.optString("namn")).setItems(val, (d, i) -> {
            menyAktiv();
            if (i == 0) mappNamn(null, m);
            else if (i == 1) mappIkon(m);
            else {
                try {
                    String id = m.optString("id");
                    JSONArray mappar = lokArr("mappar"), ny = new JSONArray();
                    for (int k = 0; k < mappar.length(); k++) { JSONObject o = mappar.optJSONObject(k); if (o != null && !id.equals(o.optString("id"))) ny.put(o); }
                    lokal.put("mappar", ny);
                    JSONArray a = lokArr("appar");
                    for (int k = 0; k < a.length(); k++) { JSONObject o = a.optJSONObject(k); if (o != null && id.equals(o.optString("mapp"))) o.put("mapp", ""); }
                } catch (Exception ignored) {}
                visaValjAppar();
            }
        }).show();
    }

    void lokalSpara() {
        try {
            JSONObject x = inst();
            x.put("appar", lokArr("appar"));
            x.put("mappar", lokArr("mappar"));
            x.put("ladKort", lokArr("ladKort"));
            sp.edit().putString("inst", x.toString()).apply();
            JSONObject skicka = new JSONObject().put("appar", lokArr("appar")).put("mappar", lokArr("mappar")).put("ladKort", lokArr("ladKort"));
            js("window.rhLauncherLokal&&rhLauncherLokal(" + JSONObject.quote(skicka.toString()) + ")");
            if (reserv != null) visaReserv();
        } catch (Exception ignored) {}
        lokal = null;
        stangMeny();
        android.widget.Toast.makeText(this, "Sparat. Ronnys sida visar det nu.", android.widget.Toast.LENGTH_LONG).show();
    }

    /* ---------------- Bakgrund (samma inställningar som Inställningar → Bakgrund på familjesidan) ----------------
     * Nuvarande värden kommer med launcherns inställningar (inst.bg från apiLauncher). Spara skickas via Ronnys sida
     * (rhLauncherBakgrund → apiLauncherBakgrund) och gäller den sida plattan kör (beta eller live). */
    JSONObject bgUtkast;

    static final String[][] BG_TYP = {{"animerad", "🏡 Levande landskap"}, {"levande", "🌈 Levande gradient"}, {"bild", "🖼️ Stillbild"}};
    static final String[][] BG_MORK = {{"0", "Inte alls"}, {"20", "20 %"}, {"40", "40 %"}, {"60", "60 %"}, {"80", "80 %"}};
    static final String[][] BG_MILJO = {{"auto", "Byts varje vecka"}, {"dag", "Byts varje dag"}, {"norrtalje", "Norrtälje"}, {"hav", "Havet"},
            {"skog", "Skogen"}, {"bergigt", "Bergigt"}, {"stockholm", "Stockholm"}, {"norge", "Norge"}};
    static final String[][] BG_TAKT = {{"aldrig", "Aldrig"}, {"sallan", "Sällan"}, {"ibland", "Ibland"}, {"ofta", "Ofta"}};
    static final String[][] BG_RONNY = {{"aldrig", "Aldrig"}, {"sallan", "Sällan"}, {"ibland", "Ibland"}, {"ofta", "Ofta"}, {"jamt", "Jämt"}};
    static final String[][] BG_NORRSKEN = {{"aldrig", "Aldrig"}, {"sallan", "Sällan"}, {"ibland", "Ibland"}, {"ofta", "Ofta"}, {"alltid", "Alltid"}};
    static final String[][] BG_PAAV = {{"true", "På"}, {"false", "Av"}};

    void visaBakgrund() {
        if (bgUtkast == null) {
            JSONObject b = inst().optJSONObject("bg");
            try { bgUtkast = b != null ? new JSONObject(b.toString()) : new JSONObject(); } catch (Exception e) { bgUtkast = new JSONObject(); }
            // Växlande bilder och hur ofta de byts gäller den här plattan (inst.bgBilder / inst.bgByt)
            try {
                org.json.JSONArray vb = inst().optJSONArray("bgBilder");
                bgUtkast.put("bgBilder", vb != null ? new org.json.JSONArray(vb.toString()) : new org.json.JSONArray());
                bgUtkast.put("bgByt", inst().optInt("bgByt", 10));
            } catch (Exception ignored) {}
        }
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(28), dp(28), dp(28), dp(40));
        LinearLayout topp = new LinearLayout(this);
        topp.setGravity(Gravity.CENTER_VERTICAL);
        TextView tillbaka = text("←  Tillbaka", 18, true);
        tillbaka.setPadding(dp(20), dp(12), dp(20), dp(12));
        tillbaka.setBackground(ruta("#2a2a2a", 14));
        tillbaka.setOnClickListener(v -> { bgUtkast = null; visaMenyval(); });
        topp.addView(tillbaka);
        topp.addView(text("   Bakgrund", 26, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView spara = text("💾  Spara", 18, true);
        spara.setPadding(dp(24), dp(12), dp(24), dp(12));
        spara.setBackground(ruta("#2f8a4a", 14));
        spara.setOnClickListener(v -> bgSpara());
        topp.addView(spara);
        l.addView(topp);
        boolean harBg = inst().optJSONObject("bg") != null;
        TextView info = text(harBg ? "Samma inställningar som under Inställningar → Bakgrund på familjesidan. Ronnys sida byter inom en minut efter att du sparat."
                : "Ronnys sida har inte skickat bakgrundsinställningarna än (den behöver ha laddats med den nya koden). Det du väljer sparas ändå.", 16, false);
        info.setTextColor(Color.parseColor("#b4b4b4"));
        info.setPadding(0, dp(10), 0, dp(4));
        l.addView(info);

        String typ = bgUtkast.optString("bakgrundTyp", "animerad");
        bgVal(l, "Typ av bakgrund", "bakgrundTyp", BG_TYP, "animerad");
        if (typ.equals("bild")) bgBilder(l);
        if (!typ.equals("animerad")) bgVal(l, "Tona ner bakgrunden (så att korten syns bättre)", "bakgrundMork", BG_MORK, "20");
        if (typ.equals("animerad")) {
            bgVal(l, "Landskap", "miljo", BG_MILJO, "auto");
            bgVal(l, "Rådjur och harar", "djur", BG_TAKT, "ibland");
            bgVal(l, "Ronny själv i bakgrunden", "ronnyRorelser", BG_RONNY, "ibland");
            bgVal(l, "Norrsken på natten", "norrsken", BG_NORRSKEN, "ibland");
            bgVal(l, "Vädret (regn, snö, moln)", "vaderBakgrund", BG_PAAV, "true");
            bgVal(l, "Högtider (jul, midsommar …)", "hogtider", BG_PAAV, "true");
            bgVal(l, "Folk som pysslar runt stugan", "gardsfolk", BG_PAAV, "true");
            bgVal(l, "Fiskebåt och Finlandsfärjan", "batar", BG_PAAV, "true");
            bgVal(l, "Fåglar kommer när man knackar på samma ställe", "faglarMat", BG_PAAV, "true");
        } else {
            TextView t = text("Landskapets inställningar (djur, väder, landskap …) visas när Levande landskap är valt.", 15, false);
            t.setTextColor(Color.parseColor("#8a8a8a"));
            t.setPadding(0, dp(18), 0, 0);
            l.addView(t);
        }
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.addView(l);
        visaMenyVy(sv);
    }

    /* Familjens bilder (bildalbumen) som stillbild bakgrund (Niklas 2026-12-16). Listan kommer från servern (inst.bilder, apiLauncher).
     * Väljs en bild tonas den ner minst 40 % så att korten och ikonerna går att läsa. Miniatyrerna sparas i minnet medan launchern körs. */
    static final Map<String, Bitmap> BG_MINI = new HashMap<>();
    void bgBilder(LinearLayout l) {
        l.addView(rubrik("Familjens bilder"));
        org.json.JSONArray b = inst().optJSONArray("bilder");
        if (b == null || b.length() == 0) {
            TextView t = text("Inga bilder än. Bilderna kommer från familjens bildalbum (Ronnys sida behöver ha laddats med den nya koden). En egen bild kan också laddas upp under Inställningar → Bakgrund på familjesidan.", 15, false);
            t.setTextColor(Color.parseColor("#8a8a8a"));
            l.addView(t);
            return;
        }
        // Valda bilder (i ordning). Flera valda = bakgrunden växlar mellan dem (Niklas 2026-12-16).
        List<String> valda = bgValda();
        TextView hj = text("Tryck på en eller flera bilder, eller på ett helt album. Med flera valda byts bakgrunden mjukt med jämna mellanrum.", 15, false);
        hj.setTextColor(Color.parseColor("#b4b4b4"));
        hj.setPadding(0, 0, 0, dp(8));
        l.addView(hj);

        // Hela album
        Map<String, List<String>> album = new java.util.LinkedHashMap<>();
        for (int n = 0; n < b.length(); n++) {
            org.json.JSONObject x = b.optJSONObject(n);
            if (x == null) continue;
            String id = x.optString("id"), a = x.optString("a", "Album");
            if (!id.matches("[\\w-]{10,100}")) continue;
            if (!album.containsKey(a)) album.put(a, new ArrayList<>());
            album.get(a).add(id);
        }
        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        for (Map.Entry<String, List<String>> e : album.entrySet()) {
            boolean alla = valda.containsAll(e.getValue());
            TextView c = text((alla ? "✓  " : "🖼️  ") + e.getKey() + "  (" + e.getValue().size() + ")", 17, alla);
            c.setPadding(dp(18), dp(12), dp(18), dp(12));
            GradientDrawable cb = ruta(alla ? "#2e5e3a" : "#1b1b1b", 22);
            cb.setStroke(dp(alla ? 2 : 1), Color.parseColor(alla ? "#5fd07f" : "#2a2a2a"));
            c.setBackground(cb);
            c.setOnClickListener(v -> {
                menyAktiv();
                List<String> nu = bgValda();
                if (nu.containsAll(e.getValue())) nu.removeAll(e.getValue());
                else for (String id : e.getValue()) if (!nu.contains(id)) nu.add(id);
                bgSattValda(nu);
                visaBakgrund();
            });
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            cp.rightMargin = dp(10);
            chips.addView(c, cp);
        }
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        hs.addView(chips);
        hs.setPadding(0, 0, 0, dp(8));
        l.addView(hs);

        GridLayout g = new GridLayout(this);
        boolean liggande = getResources().getConfiguration().orientation == 2;
        int kol = liggande ? 5 : 3;
        g.setColumnCount(kol);
        int bredd = (getResources().getDisplayMetrics().widthPixels - dp(56) - dp(12) * kol) / kol;
        for (int n = 0; n < b.length(); n++) {
            org.json.JSONObject x = b.optJSONObject(n);
            if (x == null) continue;
            String id = x.optString("id");
            if (!id.matches("[\\w-]{10,100}")) continue;
            int plats = valda.indexOf(id);
            boolean ar = plats >= 0;
            FrameLayout ram = new FrameLayout(this);
            GradientDrawable kant = ruta("#1b1b1b", 14);
            kant.setStroke(dp(ar ? 5 : 1), Color.parseColor(ar ? "#5fd07f" : "#2a2a2a"));
            ram.setBackground(kant);
            ram.setPadding(dp(ar ? 5 : 1), dp(ar ? 5 : 1), dp(ar ? 5 : 1), dp(ar ? 5 : 1));
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setBackgroundColor(Color.parseColor("#262626"));
            ram.addView(iv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            if (ar) {
                TextView bock = text(valda.size() > 1 ? String.valueOf(plats + 1) : "✓", 20, true);
                bock.setGravity(Gravity.CENTER);
                bock.setBackground(ruta("#2f8a4a", 40));
                FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(dp(38), dp(38), Gravity.TOP | Gravity.END);
                bp.setMargins(0, dp(6), dp(6), 0);
                ram.addView(bock, bp);
            }
            Bitmap c = BG_MINI.get(id);
            if (c != null) iv.setImageBitmap(c);
            else new Thread(() -> {
                Bitmap bm = null;
                try {
                    HttpURLConnection k = (HttpURLConnection) new URL("https://drive.google.com/thumbnail?id=" + id + "&sz=w400").openConnection();
                    k.setConnectTimeout(10000); k.setReadTimeout(15000); k.setInstanceFollowRedirects(true);
                    try (java.io.InputStream in = k.getInputStream()) { bm = android.graphics.BitmapFactory.decodeStream(in); }
                } catch (Exception ignored) {}
                if (bm == null) return;
                final Bitmap fb = bm;
                h.post(() -> { BG_MINI.put(id, fb); iv.setImageBitmap(fb); });
            }).start();
            ram.setOnClickListener(v -> {
                menyAktiv();
                List<String> nu = bgValda();
                if (nu.contains(id)) nu.remove(id); else nu.add(id);
                bgSattValda(nu);
                visaBakgrund();
            });
            GridLayout.LayoutParams gp = new GridLayout.LayoutParams();
            gp.width = bredd;
            gp.height = bredd * 3 / 4;
            gp.setMargins(dp(6), dp(6), dp(6), dp(6));
            g.addView(ram, gp);
        }
        l.addView(g);
        if (valda.size() > 1) bgVal(l, "Byt bild (" + valda.size() + " valda)", "bgByt", BG_BYT, "10");
        TextView t = text("Bilden tonas ner minst 40 % så att korten och ikonerna går att läsa. Ändra toningen här under.", 15, false);
        t.setTextColor(Color.parseColor("#8a8a8a"));
        t.setPadding(0, dp(8), 0, 0);
        l.addView(t);
    }
    static final String[][] BG_BYT = {{"5", "Var 5:e minut"}, {"10", "Var 10:e minut"}, {"15", "Var 15:e minut"}, {"30", "Varje halvtimme"}, {"60", "Varje timme"}, {"0", "Byt inte"}};
    List<String> bgValda() {
        List<String> ut = new ArrayList<>();
        org.json.JSONArray a = bgUtkast.optJSONArray("bgBilder");
        if (a != null) for (int n = 0; n < a.length(); n++) { String id = a.optString(n); if (!id.isEmpty() && !ut.contains(id)) ut.add(id); }
        if (ut.isEmpty() && "bild".equals(bgUtkast.optString("bakgrundTyp")) && !bgUtkast.optString("bakgrundBild").isEmpty()) ut.add(bgUtkast.optString("bakgrundBild"));
        return ut;
    }
    void bgSattValda(List<String> valda) {
        try {
            bgUtkast.put("bgBilder", new org.json.JSONArray(valda));
            if (!valda.isEmpty()) {
                bgUtkast.put("bakgrundTyp", "bild");
                if (!valda.contains(bgUtkast.optString("bakgrundBild"))) bgUtkast.put("bakgrundBild", valda.get(0));
                if (bgUtkast.optInt("bakgrundMork", 0) < 40) bgUtkast.put("bakgrundMork", 40);   // toning så att korten syns
            }
        } catch (Exception ignored) {}
    }

    void bgVal(LinearLayout l, String rub, String nyckel, String[][] val, String std) {
        l.addView(rubrik(rub));
        Object o = bgUtkast.opt(nyckel);
        String nu = o == null ? std : String.valueOf(o);
        GridLayout g = new GridLayout(this);
        boolean liggande = getResources().getConfiguration().orientation == 2;
        int kol = liggande ? 4 : 2;
        g.setColumnCount(kol);
        int bredd = (getResources().getDisplayMetrics().widthPixels - dp(56) - dp(12) * kol) / kol;
        for (String[] v : val) {
            boolean vald = v[0].equals(nu);
            TextView k = text((vald ? "✓  " : "") + v[1], 17, vald);
            k.setGravity(Gravity.CENTER);
            k.setPadding(dp(10), dp(14), dp(10), dp(14));
            GradientDrawable bg = ruta(vald ? "#2e5e3a" : "#1b1b1b", 16);
            bg.setStroke(dp(vald ? 2 : 1), Color.parseColor(vald ? "#5fd07f" : "#2a2a2a"));
            k.setBackground(bg);
            k.setOnClickListener(x -> {
                try {
                    if (v[0].equals("true") || v[0].equals("false")) bgUtkast.put(nyckel, v[0].equals("true"));
                    else if (nyckel.equals("bakgrundMork") || nyckel.equals("bgByt")) bgUtkast.put(nyckel, Integer.parseInt(v[0]));
                    else bgUtkast.put(nyckel, v[0]);
                } catch (Exception ignored) {}
                visaBakgrund();
            });
            GridLayout.LayoutParams gp = new GridLayout.LayoutParams();
            gp.width = bredd;
            gp.setMargins(dp(6), dp(6), dp(6), dp(6));
            g.addView(k, gp);
        }
        l.addView(g);
    }

    void bgSpara() {
        try {
            JSONObject x = inst();
            x.put("bg", bgUtkast);
            if (bgUtkast.has("bgBilder")) x.put("bgBilder", bgUtkast.optJSONArray("bgBilder"));
            if (bgUtkast.has("bgByt")) x.put("bgByt", bgUtkast.optInt("bgByt", 10));
            sp.edit().putString("inst", x.toString()).apply();
            js("window.rhLauncherBakgrund&&rhLauncherBakgrund(" + JSONObject.quote(bgUtkast.toString()) + ")");
        } catch (Exception ignored) {}
        bgUtkast = null;
        stangMeny();
        android.widget.Toast.makeText(this, "Sparat. Ronnys bakgrund byts inom en minut.", android.widget.Toast.LENGTH_LONG).show();
    }

    /* ---------------- Text och ljud ----------------
     * Lokalt på plattan (gäller just den här plattan och hörapparaten): textZoom för Ronnys sida, meddVolym (% av
     * mediavolymen medan ett röstmeddelande spelas, -1 = rör inte) och ett testljud (svensk talsyntes) i hörapparaten. */
    android.speech.tts.TextToSpeech tts;
    int meddVolymFore = -1;

    static final int[][] TEXT_VAL = {{90}, {100}, {115}, {130}, {150}, {175}};
    static final int[] MEDD_VAL = {-1, 50, 70, 85, 100};

    AudioManager ljud() { return (AudioManager) getSystemService(AUDIO_SERVICE); }

    int mediaProcent() {
        AudioManager am = ljud();
        int max = Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        return Math.round(am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max);
    }

    String ljudVag() {
        try {
            for (android.media.AudioDeviceInfo d : ljud().getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                int t = d.getType();
                if (t == android.media.AudioDeviceInfo.TYPE_HEARING_AID) return "🦻 Hörapparaten (" + d.getProductName() + ")";
                if (t == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return "🎧 Bluetooth: " + d.getProductName();
            }
        } catch (Exception ignored) {}
        return "🔈 Plattans högtalare (ingen hörapparat ansluten)";
    }

    void meddVolymNu(boolean pa) {
        int mal = sp.getInt("meddVolym", -1);
        AudioManager am = ljud();
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        try {
            if (pa && mal > 0) {
                if (meddVolymFore < 0) meddVolymFore = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * mal / 100f), 0);
            } else if (!pa && meddVolymFore >= 0) {
                am.setStreamVolume(AudioManager.STREAM_MUSIC, meddVolymFore, 0);
                meddVolymFore = -1;
            }
        } catch (Exception ignored) {}
    }

    void spelaTestljud(TextView status) {
        String text = "Hej Ronny! Det här är ett test av ljudet. Hör du mig bra?";
        status.setText("▶  Spelar: \"" + text + "\"");
        Runnable spela = () -> {
            Bundle b = new Bundle();
            b.putInt(android.speech.tts.TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
            tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, b, "test");
        };
        if (tts != null) { spela.run(); return; }
        tts = new android.speech.tts.TextToSpeech(this, st -> {
            if (st != android.speech.tts.TextToSpeech.SUCCESS) { h.post(() -> status.setText("Talsyntesen fungerar inte på plattan.")); return; }
            tts.setLanguage(new java.util.Locale("sv", "SE"));
            h.post(spela);
        });
    }

    TextView valKnapp(String s, boolean vald) {
        TextView k = text((vald ? "✓  " : "") + s, 18, vald);
        k.setGravity(Gravity.CENTER);
        k.setPadding(dp(16), dp(14), dp(16), dp(14));
        GradientDrawable bg = ruta(vald ? "#2e5e3a" : "#1b1b1b", 16);
        bg.setStroke(dp(vald ? 2 : 1), Color.parseColor(vald ? "#5fd07f" : "#2a2a2a"));
        k.setBackground(bg);
        return k;
    }

    LinearLayout knappRad(View... v) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        for (View x : v) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(10);
            r.addView(x, lp);
        }
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        hs.addView(r);
        LinearLayout w = new LinearLayout(this);
        w.addView(hs);
        return w;
    }

    void visaTextLjud() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(28), dp(28), dp(28), dp(40));
        LinearLayout topp = new LinearLayout(this);
        topp.setGravity(Gravity.CENTER_VERTICAL);
        TextView tillbaka = text("←  Tillbaka", 18, true);
        tillbaka.setPadding(dp(20), dp(12), dp(20), dp(12));
        tillbaka.setBackground(ruta("#2a2a2a", 14));
        tillbaka.setOnClickListener(v -> visaMenyval());
        topp.addView(tillbaka);
        topp.addView(text("   Text och ljud", 26, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        l.addView(topp);
        TextView info = text("Gäller den här plattan och sparas direkt.", 16, false);
        info.setTextColor(Color.parseColor("#b4b4b4"));
        info.setPadding(0, dp(10), 0, 0);
        l.addView(info);

        // Testa ljudet
        l.addView(rubrik("🦻 Testa ljudet i hörapparaten"));
        TextView vag = text("Ljudet går till: " + ljudVag(), 17, false);
        vag.setPadding(0, 0, 0, dp(10));
        l.addView(vag);
        TextView status = text("", 16, false);
        status.setTextColor(Color.parseColor("#b4b4b4"));
        TextView spela = valKnapp("▶  Spela testljud", false);
        spela.setBackground(ruta("#2f8a4a", 16));
        spela.setOnClickListener(v -> { menyAktiv(); vag.setText("Ljudet går till: " + ljudVag()); spelaTestljud(status); });
        TextView volym = text("Volym nu: " + mediaProcent() + " %", 18, true);
        volym.setPadding(dp(16), dp(14), dp(8), dp(14));
        TextView minus = valKnapp("－  Lägre", false), plus = valKnapp("＋  Högre", false);
        minus.setOnClickListener(v -> { menyAktiv(); ljud().adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, 0); volym.setText("Volym nu: " + mediaProcent() + " %"); });
        plus.setOnClickListener(v -> { menyAktiv(); ljud().adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, 0); volym.setText("Volym nu: " + mediaProcent() + " %"); });
        l.addView(knappRad(spela, minus, plus, volym));
        status.setPadding(0, dp(8), 0, 0);
        l.addView(status);

        // Textstorlek
        l.addView(rubrik("🔠 Textstorlek på Ronnys sida"));
        int tz = sp.getInt("textZoom", 100);
        List<View> tv = new ArrayList<>();
        for (int[] v : TEXT_VAL) {
            int z = v[0];
            TextView k = valKnapp(z + " %" + (z == 100 ? " (vanlig)" : ""), z == tz);
            k.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18 * z / 100f);
            k.setOnClickListener(x -> {
                sp.edit().putInt("textZoom", z).apply();
                if (web != null && z != tz) { web.getSettings().setTextZoom(z); web.reload(); }   // laddas om bakom menyn så storleken slår igenom direkt
                visaTextLjud();
            });
            tv.add(k);
        }
        l.addView(knappRad(tv.toArray(new View[0])));
        TextView tinfo = text("Ronnys sida laddas om automatiskt när du byter textstorlek, så den nya storleken syns direkt. Sidan krymper själv rubriker som inte får plats.", 15, false);
        tinfo.setTextColor(Color.parseColor("#8a8a8a"));
        tinfo.setPadding(0, dp(8), 0, 0);
        l.addView(tinfo);

        // Volym för röstmeddelanden
        l.addView(rubrik("🎙️ Volym för röstmeddelanden"));
        int mv = sp.getInt("meddVolym", -1);
        List<View> mvv = new ArrayList<>();
        for (int v : MEDD_VAL) {
            TextView k = valKnapp(v < 0 ? "Som plattans volym" : v + " %", v == mv);
            k.setOnClickListener(x -> { sp.edit().putInt("meddVolym", v).apply(); visaTextLjud(); });
            mvv.add(k);
        }
        l.addView(knappRad(mvv.toArray(new View[0])));
        TextView minfo = text("Medan ett röstmeddelande från familjen spelas sätts volymen till det valda, sedan återgår den.", 15, false);
        minfo.setTextColor(Color.parseColor("#8a8a8a"));
        minfo.setPadding(0, dp(8), 0, 0);
        l.addView(minfo);

        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.addView(l);
        visaMenyVy(sv);
    }

    /* ---------------- Hjälp ---------------- */

    List<String[]> allaAppar() {
        PackageManager pm = getPackageManager();
        Intent i = new Intent(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> l = pm.queryIntentActivities(i, 0);
        List<String[]> ut = new ArrayList<>();
        java.util.HashSet<String> sedda = new java.util.HashSet<>();
        for (ResolveInfo r : l) {
            String pkg = r.activityInfo.packageName;
            if (pkg.equals(getPackageName()) || !sedda.add(pkg)) continue;
            boolean sys = (r.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
            ut.add(new String[]{pkg, String.valueOf(r.loadLabel(pm)), sys ? "1" : "0"});
        }
        Collections.sort(ut, (a, b) -> a[1].compareToIgnoreCase(b[1]));
        return ut;
    }

    String ikonData(String pkg) {
        String c = ikonCache.get(pkg);
        if (c != null) return c;
        try {
            Drawable d = getPackageManager().getApplicationIcon(pkg);
            int st = 144;
            Bitmap b = Bitmap.createBitmap(st, st, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(b);
            d.setBounds(0, 0, st, st);
            d.draw(cv);
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, o);
            c = "data:image/png;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { c = ""; }
        ikonCache.put(pkg, c);
        return c;
    }

    String version() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName;
        } catch (Exception e) { return "?"; }
    }

    /** Versionen av Android System WebView (en gammal WebView gör sidan seg; uppdateras i Play Butik) */
    String webviewVersion() {
        try { PackageInfo p = WebView.getCurrentWebViewPackage(); return p == null ? "" : p.versionName; } catch (Exception e) { return ""; }
    }

    /** Eget id för just den här installationen: två likadana plattor (Ronnys och testplattan) hålls isär på familjesidan */
    String enhetId() {
        String id = sp.getString("enhetId", "");
        if (id.isEmpty()) {
            id = java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            sp.edit().putString("enhetId", id).apply();
        }
        return id;
    }

    /** Har launchern fått "Åtkomst till aviseringar"? */
    boolean avisPa() {
        try {
            String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
            return s != null && s.contains(new ComponentName(this, Aviseringar.class).flattenToString());
        } catch (Exception e) { return false; }
    }

    void oppnaAvisInstallning() {
        Intent i = null;
        if (Build.VERSION.SDK_INT >= 30) {
            i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            i.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(this, Aviseringar.class).flattenToString());
        }
        try { if (i != null) { startActivity(i); return; } } catch (Exception ignored) {}
        try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (Exception ignored) {}
    }

    boolean arHem() {
        Intent i = new Intent(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_HOME);
        ResolveInfo r = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
        return r != null && r.activityInfo != null && getPackageName().equals(r.activityInfo.packageName);
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    TextView text(String s, int sp, boolean fet) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (fet) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    Button knapp(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        b.setTextColor(Color.parseColor("#24405a"));
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.WHITE);
        g.setCornerRadius(dp(16));
        b.setBackground(g);
        b.setPadding(dp(26), dp(14), dp(26), dp(14));
        return b;
    }

    /* ---------------- Taligenkänning (WebView saknar webkitSpeechRecognition) ---------------- */

    void talStarta() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            vantarTal = true;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIK_FRAGA);
            return;
        }
        if (tal != null) { tal.destroy(); tal = null; }
        tal = SpeechRecognizer.createSpeechRecognizer(this);
        final StringBuilder klart = new StringBuilder();
        tal.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { talSvar("{\"start\":true}"); }
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float v) {}
            @Override public void onBufferReceived(byte[] b) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onError(int fel) {
                talSvar(fel == SpeechRecognizer.ERROR_NO_MATCH || fel == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "{\"slut\":true}" : "{\"fel\":\"" + fel + "\"}");
                if (fel != SpeechRecognizer.ERROR_NO_MATCH && fel != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) talSvar("{\"slut\":true}");
            }
            @Override public void onResults(Bundle b) {
                ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (r != null && !r.isEmpty()) talSvar(textJson(r.get(0)));
                talSvar("{\"slut\":true}");
            }
            @Override public void onPartialResults(Bundle b) {
                ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (r != null && !r.isEmpty()) talSvar(textJson(r.get(0)));
            }
            @Override public void onEvent(int t, Bundle b) {}
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "sv-SE");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        // Ronny pratar långsamt: vänta längre på tystnad innan den slutar lyssna
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
        tal.startListening(i);
    }

    static String textJson(String t) {
        try { return new JSONObject().put("text", t).toString(); } catch (Exception e) { return "{}"; }
    }

    void talSvar(String json) { js("window.rhTal&&rhTal(" + json + ")"); }

    /* ---------------- Bryggan som sidan (index.html) använder ---------------- */

    class Brygga {
        @JavascriptInterface public String info() {
            if (!sidanOk) return "{}";
            try {
                JSONObject o = new JSONObject()
                        .put("version", version())
                        .put("modell", Build.MANUFACTURER + " " + Build.MODEL)
                        .put("android", Build.VERSION.RELEASE)
                        .put("hem", arHem())
                        .put("id", enhetId())
                        .put("talFinns", SpeechRecognizer.isRecognitionAvailable(MainActivity.this))
                        .put("avis", avisPa())
                        .put("webview", webviewVersion())
                        .put("text", Math.round(systemText * 100))
                        .put("dpi", getResources().getDisplayMetrics().densityDpi)
                        .put("agare", arAgare())
                        .put("kiosk", kioskStatus())
                        .put("appstopp", !arAgare() ? "" : Appstopp.oppen(MainActivity.this) ? "oppet" : "pa")
                        .put("kioskPaus", kioskPausad() ? kioskPausTill() : 0);
                try { o.put("kmdSvar", new JSONObject(sp.getString("kmdSvar", "{}"))); } catch (Exception ignored) {}
                try { o.put("webbFel", new JSONObject(sp.getString("webbFel", "{}"))); } catch (Exception ignored) {}
                plattStatus(o);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        /** Appar som har aviseringar just nu: {pkg: antal}. Bara vilken app, aldrig vad det står. */
        @JavascriptInterface public String aviseringar() {
            if (!sidanOk) return "{}";
            JSONObject o = new JSONObject();
            try { for (Map.Entry<String, Integer> e : Aviseringar.kopia().entrySet()) o.put(e.getKey(), e.getValue()); } catch (Exception ignored) {}
            return o.toString();
        }

        /** Alla appar som går att starta: [{pkg, namn, sys}] */
        @JavascriptInterface public String appar() {
            if (!sidanOk) return "[]";
            JSONArray a = new JSONArray();
            try {
                for (String[] x : allaAppar()) a.put(new JSONObject().put("pkg", x[0]).put("namn", x[1]).put("sys", "1".equals(x[2])));
            } catch (Exception ignored) {}
            return a.toString();
        }

        @JavascriptInterface public String ikon(String pkg) { return sidanOk ? ikonData(pkg) : ""; }

        @JavascriptInterface public boolean oppna(String pkg) {
            if (!sidanOk || !tillaten(pkg)) return false;
            return startaApp(pkg);
        }

        /** Genvägar: bara webbadresser (https) */
        @JavascriptInterface public boolean oppnaLank(String url) {
            if (!sidanOk || url == null || !url.startsWith("https://")) return false;
            String bas = basDoman(url);
            if (bas == null) return false;
            h.post(() -> visaWebb(url, bas));
            return true;
        }

        /** Sidan lämnar över inställningarna från servern; sparas så att de gäller även utan internet. */
        @JavascriptInterface public void sparaInst(String json) {
            if (!sidanOk) return;
            try { new JSONObject(json); } catch (Exception e) { return; }
            sp.edit().putString("inst", json).apply();
            h.post(MainActivity.this::tillampaInst);
        }

        @JavascriptInterface public String inst() { return sidanOk ? sp.getString("inst", "{}") : "{}"; }

        @JavascriptInterface public void talStart() { if (sidanOk) h.post(MainActivity.this::talStarta); }

        @JavascriptInterface public void talStopp() { h.post(() -> { if (tal != null) tal.stopListening(); }); }

        @JavascriptInterface public void meny() { if (sidanOk) h.post(() -> visaMeny("sidan")); }
        /** Inställningar-rutan i app-lådan: öppnar PIN-rutan */
        /** Röstmeddelande börjar (på) eller slutar (av) spela: volymen sätts till det som valts i Text och ljud och återställs sedan */
        @JavascriptInterface public void meddVolym(boolean pa) { if (sidanOk) h.post(() -> meddVolymNu(pa)); }
        @JavascriptInterface public void installningar() { if (sidanOk) h.post(() -> { stangWebb(); visaMeny("Inställningar i app-lådan"); }); }

        @JavascriptInterface public void hemInstallning() { if (sidanOk) h.post(MainActivity.this::oppnaHemInstallning); }

        /** Bara appar som superadmin har valt får startas från sidan */
        boolean tillaten(String pkg) {
            JSONArray a = MainActivity.this.inst().optJSONArray("appar");
            if (a == null || pkg == null) return false;
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o != null && pkg.equals(o.optString("pkg"))) return true;
            }
            return false;
        }
    }
}
