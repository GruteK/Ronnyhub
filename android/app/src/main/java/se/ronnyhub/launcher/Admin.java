package se.ronnyhub.launcher;

import android.app.admin.DeviceAdminReceiver;

/**
 * Enhetsägare (device owner) för Ronnys platta. Gör att launchern kan stänga av notisfältet helt
 * (DevicePolicyManager.setStatusBarDisabled). Ställs in en gång från en dator:
 *   adb shell dpm set-device-owner se.ronnyhub.launcher/.Admin
 * Tas bort igen i PIN-menyn (🔒 Notisfältet → Ta bort enhetsägare).
 */
public class Admin extends DeviceAdminReceiver {
}
