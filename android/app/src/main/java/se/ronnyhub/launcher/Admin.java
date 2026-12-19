package se.ronnyhub.launcher;

import android.app.admin.DeviceAdminReceiver;

/**
 * Enhetsägare (device owner) för Ronnys platta, för kioskläget (Niklas 2026-12-19).
 * Ställs in en gång från en dator, på en platta utan konton:
 *   adb shell dpm set-device-owner se.ronnyhub.launcher/.Admin
 * Utan det (t.ex. Niklas testplatta) gör kioskläget ingenting. Tas bort i PIN-menyn (🔒 Kioskläge → Ta bort enhetsägare).
 */
public class Admin extends DeviceAdminReceiver {
}
