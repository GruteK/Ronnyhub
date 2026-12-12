package se.ronnyhub.launcher;

import android.app.Notification;
import android.os.Handler;
import android.os.Looper;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.HashMap;
import java.util.Map;

/**
 * Håller koll på vilka appar som har aviseringar just nu (t.ex. Facebook), så att Ronnys sida kan lyfta upp
 * en app från app-lådan till dockan medan aviseringen finns. Kräver att "Åtkomst till aviseringar" slås på
 * en gång i Androids inställningar (från PIN-menyn). Läser bara vilken app aviseringen kommer från, aldrig texten.
 */
public class Aviseringar extends NotificationListenerService {
    static final Map<String, Integer> antal = new HashMap<>();
    static volatile boolean ansluten = false;
    /** Sätts av MainActivity: körs (på huvudtråden) när listan ändrats */
    static volatile Runnable vidAndring;
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override public void onListenerConnected() { ansluten = true; rakna(); }
    @Override public void onListenerDisconnected() { ansluten = false; synchronized (antal) { antal.clear(); } meddela(); }
    @Override public void onNotificationPosted(StatusBarNotification sbn) { rakna(); }
    @Override public void onNotificationRemoved(StatusBarNotification sbn) { rakna(); }

    void rakna() {
        Map<String, Integer> ny = new HashMap<>();
        try {
            StatusBarNotification[] alla = getActiveNotifications();
            if (alla != null) for (StatusBarNotification s : alla) {
                if (s == null || s.isOngoing() || !s.isClearable()) continue;          // pågående (musik, laddning) räknas inte
                if (getPackageName().equals(s.getPackageName())) continue;
                Notification n = s.getNotification();
                if (n != null && (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) continue;   // sammanfattningen av en grupp räknas inte dubbelt
                Integer v = ny.get(s.getPackageName());
                ny.put(s.getPackageName(), v == null ? 1 : v + 1);
            }
        } catch (Exception ignored) {}
        boolean andrat;
        synchronized (antal) { andrat = !antal.equals(ny); antal.clear(); antal.putAll(ny); }
        if (andrat) meddela();
    }

    void meddela() { Runnable r = vidAndring; if (r != null) h.post(r); }

    static Map<String, Integer> kopia() { synchronized (antal) { return new HashMap<>(antal); } }
}
