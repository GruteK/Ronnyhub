package se.ronnyhub.launcher;

import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Koppla plattan med en kod i stället för med Ronnys länk (Niklas 2026-12-27). Samma mönster som GK Launchers Parkoppling.kt.
 *  1. Plattan slumpar en hemlighet och anmäler sig till Savidden Hub. Koden räknas fram ur hemlighetens SHA-256 på båda ställena.
 *  2. Niklas godkänner raden med samma kod i Mobilkontroll. Hubben lämnar inte ut något, den vet bara att koden är godkänd.
 *  3. Plattan visar hemligheten för Ronnys backend (Koppla.gs), som frågar hubben om den är godkänd och då svarar med Ronnys nyckel.
 * Allt här görs utanför huvudtråden.
 */
final class Koppling {
    /** Hubbens publika adress (samma som i hubbens webbapp, ingen hemlighet) */
    static final String HUBB = "https://script.google.com/macros/s/AKfycbwJoIuH3Q32aQP6DGPucxxz2ViX4Yui18nTqiOOaPOZIso9iizkOOxlfh-BJnA_eUd8AA/exec";
    static final String SKRIPT = "https://script.google.com/macros/s/";
    /** Utan tecken som är lätta att läsa fel. Samma alfabet i hubbens backend/Mobil.js. */
    static final String TECKEN = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    /** Ett svar från servern som går att visa som det är */
    static final class Fel extends Exception { Fel(String text) { super(text); } }

    private Koppling() {}

    private static synchronized String hemlig(SharedPreferences sp) {
        String s = sp.getString("kopplaHemlig", "");
        if (!s.isEmpty()) return s;
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        s = hex(b);
        sp.edit().putString("kopplaHemlig", s).putString("kopplaId", UUID.randomUUID().toString()).commit();
        return s;
    }

    static void borjaOm(SharedPreferences sp) { sp.edit().remove("kopplaHemlig").remove("kopplaId").commit(); }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    static String kod(SharedPreferences sp) { return kodAv(hemlig(sp)); }

    /** T.ex. "K7M-2QX" */
    static String kodAv(String hemlig) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(hemlig.getBytes("UTF-8"));
            StringBuilder s = new StringBuilder();
            for (int i = 0; i < 6; i++) s.append(TECKEN.charAt((h[i] & 0xFF) % TECKEN.length()));
            return s.insert(3, '-').toString();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /** Anmäler plattan och frågar om koden är godkänd: "vantar", "nekad", "godkand" eller "gammal" (godkändes för mer än en timme sedan) */
    static String fraga(SharedPreferences sp, int bygge, boolean platta) throws Exception {
        String hemlig = hemlig(sp);
        String modell = Build.MODEL.toLowerCase().startsWith(Build.MANUFACTURER.toLowerCase()) ? Build.MODEL : Build.MANUFACTURER + " " + Build.MODEL;
        return svar(HUBB, new JSONObject().put("action", "parkoppla").put("typ", "ronny").put("id", sp.getString("kopplaId", "")).put("hemlig", hemlig)
                .put("modell", modell).put("platta", platta).put("bygge", bygge)).optString("status");
    }

    /** Ronnys nyckel, när koden är godkänd. Adressen till hans backend står i config.js, som sidan också använder. */
    static String hamta(SharedPreferences sp, boolean beta) throws Exception {
        String konf = las(MainActivity.BAS + "config.js?t=" + System.currentTimeMillis(), null);
        Matcher m = Pattern.compile("window\\." + (beta ? "RONNYHUB_BETA_URL" : "RONNYHUB_URL") + "\\s*=\\s*'(" + Pattern.quote(SKRIPT) + "[\\w-]+/exec)'").matcher(konf);
        if (!m.find()) throw new Fel("Hittar inte adressen till Ronnys sida.");
        String r = svar(m.group(1), new JSONObject().put("action", "koppla").put("hemlig", hemlig(sp)).put("beta", beta)).optString("r");
        if (!r.matches("[\\w-]{6,80}")) throw new Fel("Svaret från Ronnys sida saknar nyckel.");
        return r;
    }

    /** Hubben glömmer anmälan. Går det inte fram försvinner den av sig själv. */
    static void klar(SharedPreferences sp) {
        try { svar(HUBB, new JSONObject().put("action", "parkoppla").put("hemlig", hemlig(sp)).put("klar", true)); } catch (Exception ignored) {}
        borjaOm(sp);
    }

    private static JSONObject svar(String adress, JSONObject fraga) throws Exception {
        String t = las(adress, fraga.toString());
        // En backend utan doPost svarar med en webbsida i stället för JSON
        if (!t.trim().startsWith("{")) throw new Fel("Servern förstår inte koder än. Använd Ronnys länk i stället.");
        JSONObject o = new JSONObject(t);
        if (!o.optBoolean("ok")) throw new Fel(o.optString("error", "Okänt fel"));
        JSONObject d = o.optJSONObject("data");
        return d == null ? new JSONObject() : d;
    }

    /** Apps Script tar emot med POST och svarar med en omdirigering som hämtas med GET */
    private static String las(String adress, String kropp) throws Exception {
        URL u = new URL(adress);
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(15000);
                c.setReadTimeout(45000);
                c.setUseCaches(false);
                if (kropp != null) {
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
                    try (OutputStream ut = c.getOutputStream()) { ut.write(kropp.getBytes("UTF-8")); }
                    kropp = null;
                }
                int kod = c.getResponseCode();
                if (kod >= 300 && kod < 400) { u = new URL(u, c.getHeaderField("Location")); continue; }
                if (kod != 200) throw new Fel("Servern svarade " + kod + ". Försöker igen av sig själv.");
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] d = new byte[8192];
                    for (int n; (n = in.read(d)) > 0; ) b.write(d, 0, n);
                }
                return b.toString("UTF-8");
            } finally { c.disconnect(); }
        }
        throw new Fel("För många omdirigeringar.");
    }
}
