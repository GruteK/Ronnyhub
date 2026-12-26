package se.ronnyhub.launcher;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.UserManager;
import android.provider.Settings;

/**
 * Stopp för nya appar på Ronnys platta (Niklas 2026-12-26: skadliga appar installerades via annonser).
 * När launchern är enhetsägare kan ingenting installeras, varken från Play Butik, webbläsare, andra appbutiker eller datorn,
 * oavsett om kioskläget är på. Android stoppar då även enhetsägaren själv, så spärren öppnas en kort stund för
 *  - launcherns egen uppdatering (egenSession, bara i ögonblicket då den påbörjas),
 *  - Niklas, från PIN-menyn eller Fjärrhjälp. Då går även Play Butik att öppna i kioskläget (playOppen).
 * Spärren stängs när tiden går ut, vid omstart och när launchern har uppdaterats. Utan enhetsägare gör inget här någonting.
 *
 * Fjärrhjälp och datorn styr med adb. Mottagaren kräver behörigheten DUMP, som bara adb och systemet har:
 *   adb shell am broadcast -n se.ronnyhub.launcher/.Appstopp -a se.ronnyhub.launcher.APPSTOPP --ei min 10 --ez play true
 * min 0 stänger. Utan play lämnas Play Butik som den är. Varje anrop ersätter tiden, så Fjärrhjälp kan förlänga med korta tider medan någon hjälper till.
 */
public class Appstopp extends BroadcastReceiver {
    static final String STYR = "se.ronnyhub.launcher.APPSTOPP", TID_UTE = "se.ronnyhub.launcher.APPSTOPP_SLUT";
    static final String PLAY = "com.android.vending";
    static final int MAX_MIN = 60;
    static final String[] SPARRAR = {UserManager.DISALLOW_INSTALL_APPS, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY};

    @Override
    public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction());
        if (a.equals(STYR)) {
            if (!agare(c)) { svar(0, "Ronnys Hub är inte enhetsägare, inget är spärrat"); return; }
            int min = Math.max(0, Math.min(MAX_MIN, i.getIntExtra("min", 0)));
            boolean play = i.getBooleanExtra("play", playOppen(c));
            if (min > 0) oppna(c, min, play); else stang(c);
            svar(1, oppen(c) ? "Öppet för installation i " + min + " min" : "Stängt för installation");
            return;
        }
        // Kioskläget släpper när launchern uppdateras: visa den igen, så att det låser utan att någon trycker på Hem
        if (tillampa(c) && a.equals(Intent.ACTION_MY_PACKAGE_REPLACED) && sp(c).getString("inst", "").contains("\"kiosk\":true")) hem(c);
    }

    private void svar(int kod, String text) { if (isOrderedBroadcast()) setResult(kod, text, null); }

    static SharedPreferences sp(Context c) { return c.getSharedPreferences("ronnyhub", Context.MODE_PRIVATE); }
    static DevicePolicyManager dpm(Context c) { return (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE); }
    static ComponentName admin(Context c) { return new ComponentName(c, Admin.class); }
    static boolean agare(Context c) { try { return dpm(c).isDeviceOwnerApp(c.getPackageName()); } catch (Exception e) { return false; } }
    static int start(Context c) { return Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, 0); }

    /** Öppnad av Niklas. Tiden gäller bara till nästa omstart, och aldrig längre än MAX_MIN om klockan ställs om. */
    static boolean oppen(Context c) {
        long kvar = till(c) - System.currentTimeMillis();
        return kvar > 0 && kvar <= MAX_MIN * 60000L && sp(c).getInt("appstoppStart", -1) == start(c);
    }
    static boolean playOppen(Context c) { return oppen(c) && sp(c).getBoolean("appstoppPlay", false); }
    static long till(Context c) { return sp(c).getLong("appstoppTill", 0); }

    static void oppna(Context c, int min, boolean play) {
        boolean redan = playOppen(c);   // en förlängning ska inte byta skärm mitt i sökningen
        sp(c).edit().putLong("appstoppTill", System.currentTimeMillis() + min * 60000L).putBoolean("appstoppPlay", play).putInt("appstoppStart", start(c)).commit();
        tillampa(c);
        if (play != redan) hem(c);   // launchern släpper fram Play Butik i kioskläget och öppnar den, eller tar bort den
    }

    static void stang(Context c) {
        sp(c).edit().putLong("appstoppTill", 0).commit();
        tillampa(c);
    }

    /**
     * Påbörjar launcherns egen uppdatering. Android prövar spärren bara när installationen påbörjas, så den stängs direkt igen
     * och nedladdningen sker med spärren på. Låset hindrar att spärren läggs på mitt emellan.
     */
    static synchronized int egenSession(Context c, PackageInstaller pi, PackageInstaller.SessionParams p) throws java.io.IOException {
        if (agare(c)) dpm(c).clearUserRestriction(admin(c), UserManager.DISALLOW_INSTALL_APPS);
        try { return pi.createSession(p); } finally { tillampa(c); }
    }

    /** Lägger på eller öppnar spärren efter läget. false = inte enhetsägare. */
    static synchronized boolean tillampa(Context c) {
        if (!agare(c)) return false;
        boolean oppen = oppen(c);
        boolean stangPlay = !oppen && sp(c).getBoolean("appstoppPlay", false);
        if (!oppen && sp(c).contains("appstoppTill")) sp(c).edit().remove("appstoppTill").remove("appstoppPlay").commit();
        try {
            android.os.Bundle nu = dpm(c).getUserRestrictions(admin(c));
            satt(c, nu, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY, true);   // behövs aldrig öppet: adb, Play och enhetsägaren berörs inte
            satt(c, nu, UserManager.DISALLOW_INSTALL_APPS, !oppen);
        } catch (Exception ignored) {}
        larm(c, oppen ? till(c) : 0);
        if (stangPlay) hem(c);   // tar bort Play Butik från skärmen
        return true;
    }

    private static void satt(Context c, android.os.Bundle nu, String sparr, boolean pa) {
        if (nu.getBoolean(sparr, false) == pa) return;
        if (pa) dpm(c).addUserRestriction(admin(c), sparr); else dpm(c).clearUserRestriction(admin(c), sparr);
    }

    /** Stänger även om launchern inte är igång när tiden går ut */
    private static void larm(Context c, long till) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(TID_UTE).setClass(c, Appstopp.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (till <= 0) { am.cancel(p); return; }
        try { am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, till + 1000, p); }   // ett vanligt larm kan dröja 20 minuter
        catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, till + 1000, p); }
    }

    /** Launchern visas och räknar om vilka appar kioskläget tillåter */
    private static void hem(Context c) {
        try { c.startActivity(new Intent(c, MainActivity.class).putExtra("appstopp", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) {}
    }

    /** Innan launchern slutar vara enhetsägare */
    static void taBort(Context c) {
        for (String s : SPARRAR) try { dpm(c).clearUserRestriction(admin(c), s); } catch (Exception ignored) {}
        sp(c).edit().remove("appstoppTill").remove("appstoppPlay").commit();
        larm(c, 0);
    }
}
