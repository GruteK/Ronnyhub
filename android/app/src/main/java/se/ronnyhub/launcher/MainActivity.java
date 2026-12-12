package se.ronnyhub.launcher;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.ClipData;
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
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
        appAndring = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { js("window.rhApparAndrade&&rhApparAndrade()"); if (reserv != null) visaReserv(); }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED); f.addAction(Intent.ACTION_PACKAGE_REMOVED); f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(appAndring, f);
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(appAndring); } catch (Exception ignored) {}
        if (tal != null) tal.destroy();
        super.onDestroy();
    }

    String lank() { return sp.getString("lank", ""); }

    /* ---------------- Inställningar från sidan ---------------- */

    JSONObject inst() {
        try { return new JSONObject(sp.getString("inst", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    void tillampaInst() {
        JSONObject i = inst();
        if (i.optBoolean("skarmPa", true)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        helskarm(i.optBoolean("helskarm", true));
    }

    @SuppressWarnings("deprecation")
    void helskarm(boolean pa) {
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
        if (hasFocus) helskarm(inst().optBoolean("helskarm", true));
    }

    /* ---------------- Webbvyn ---------------- */

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface", "ClickableViewAccessibility"})
    void startaWebb() {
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
        s.setTextZoom(100);   // Ronnys platta har stor systemtext – sidan sköter storleken själv
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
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
        // Hem-knappen när Ronnys sida redan syns: stäng app-lådan och gå till startsidan
        js("window.rhHem&&rhHem()");
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        // Ronnys hemskärm ska aldrig stängas med Tillbaka. Sidan får frågan (t.ex. stänga app-lådan).
        js("window.rhTillbaka&&rhTillbaka()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        tillampaInst();
        js("window.rhAter&&rhAter()");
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

    boolean startaApp(String pkg) {
        try {
            Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
            if (i == null) return false;
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }

    /* ---------------- Första start: Ronnys länk ---------------- */

    void visaUppstart() {
        rot.removeAllViews();
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(28);
        l.setPadding(p, dp(40), p, p);
        l.setBackgroundColor(Color.parseColor("#24405a"));
        l.addView(text("Ronnys Hub – hemskärm", 30, true));
        TextView info = text("Klistra in Ronnys länk (finns under Admin → Användare på familjesidan, den som börjar med https://grutek.github.io/Ronnyhub/?r=). Det går också att klistra in bara nyckeln.", 19, false);
        info.setPadding(0, dp(12), 0, dp(16));
        l.addView(info);
        EditText in = new EditText(this);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        in.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        in.setTextColor(Color.WHITE);
        in.setHint("https://grutek.github.io/Ronnyhub/?r=…");
        in.setHintTextColor(Color.parseColor("#9fb6cc"));
        String gammal = lank();
        if (!gammal.isEmpty()) in.setText(BAS + gammal);
        else {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                ClipData c = cm.getPrimaryClip();
                if (c != null && c.getItemCount() > 0) {
                    String t = String.valueOf(c.getItemAt(0).coerceToText(this));
                    if (t.contains("?r=")) in.setText(t.trim());
                }
            } catch (Exception ignored) {}
        }
        l.addView(in);
        TextView fel = text("", 18, false);
        fel.setTextColor(Color.parseColor("#ffb4a8"));
        l.addView(fel);
        Button spara = knapp("Ronnys platta – starta");
        spara.setOnClickListener(v -> sparaLank(String.valueOf(in.getText()), false, fel));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(18);
        l.addView(spara, lp);
        // Testläge: samma länk men på beta, som har egna data. Inget av det man gör syns i Ronnys statistik eller ändrar hans launcher.
        Button test = knapp("Testplatta (beta) – starta");
        test.setOnClickListener(v -> sparaLank(String.valueOf(in.getText()), true, fel));
        LinearLayout.LayoutParams lpT = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpT.topMargin = dp(12);
        l.addView(test, lpT);
        TextView testInfo = text("Testplattan kör betasidan. Den har egna data och egna launcher-inställningar, så Ronnys statistik och hans platta påverkas inte.", 16, false);
        testInfo.setPadding(0, dp(6), 0, 0);
        l.addView(testInfo);
        Button hem = knapp("Gör till hemskärm …");
        hem.setOnClickListener(v -> oppnaHemInstallning());
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp2.topMargin = dp(12);
        l.addView(hem, lp2);
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        rot.addView(sv);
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
        if (++hornTryck >= 5) { hornTryck = 0; visaMeny(); }
    }

    void visaMeny() {
        String[] val = {"Ladda om Ronnys sida", "Alla appar på plattan", "Androids inställningar", "Välj hemskärm", "Ändra Ronnys länk / testläge", "Om launchern"};
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Launcher-menyn")
                .setItems(val, (d, i) -> {
                    if (i == 0) { if (web != null) web.reload(); }
                    else if (i == 1) visaAllaAppar();
                    else if (i == 2) { try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception ignored) {} }
                    else if (i == 3) oppnaHemInstallning();
                    else if (i == 4) { web = null; visaUppstart(); }
                    else new AlertDialog.Builder(this).setTitle("Ronnys launcher").setMessage("Version " + version() + "\nLäge: " + (arTest() ? "testplatta (beta)" : "Ronnys platta (live)") + "\nHemskärm: " + (arHem() ? "ja" : "nej") + "\nSida: " + BAS + lank()).setPositiveButton("OK", null).show();
                })
                .setNegativeButton("Stäng", null)
                .show();
    }

    void visaAllaAppar() {
        List<String[]> alla = allaAppar();
        String[] namn = new String[alla.size()];
        for (int i = 0; i < namn.length; i++) namn[i] = alla.get(i)[1];
        new AlertDialog.Builder(this).setTitle("Alla appar").setItems(namn, (d, i) -> startaApp(alla.get(i)[0])).setNegativeButton("Stäng", null).show();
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
                return new JSONObject()
                        .put("version", version())
                        .put("modell", Build.MANUFACTURER + " " + Build.MODEL)
                        .put("android", Build.VERSION.RELEASE)
                        .put("hem", arHem())
                        .put("talFinns", SpeechRecognizer.isRecognitionAvailable(MainActivity.this))
                        .toString();
            } catch (Exception e) { return "{}"; }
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
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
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

        @JavascriptInterface public void meny() { if (sidanOk) h.post(MainActivity.this::visaMeny); }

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
