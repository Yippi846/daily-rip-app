package com.dailyrip.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Downloads an update APK, checks its SHA-256 and opens the Android installer.
 * The user still confirms the install in the Android prompt.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    @PluginMethod
    public void installApk(PluginCall call) {
        String url = call.getString("url");
        String expected = call.getString("sha256");
        if (url == null || !url.startsWith("https://")) {
            call.resolve(result("error", "The update link is not valid."));
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getExternalFilesDir(null), "updates");
                if (!dir.exists() && !dir.mkdirs()) {
                    call.resolve(result("error", "Could not create the download folder."));
                    return;
                }
                File apk = new File(dir, "DailyRip-update.apk");
                download(url, apk);
                if (expected != null && !expected.isEmpty()) {
                    String actual = sha256(apk);
                    if (!actual.equalsIgnoreCase(expected.trim())) {
                        //noinspection ResultOfMethodCallIgnored
                        apk.delete();
                        call.resolve(result("error", "The downloaded file failed the security check (SHA-256 mismatch). Nothing was installed."));
                        return;
                    }
                }
                Activity activity = getActivity();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        && !activity.getPackageManager().canRequestPackageInstalls()) {
                    Intent settings = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName()));
                    settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(settings);
                    call.resolve(result("permission", null));
                    return;
                }
                Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                call.resolve(result("installer", null));
            } catch (Exception error) {
                String message = error.getMessage() == null ? "" : " " + error.getMessage();
                call.resolve(result("error", "The update could not be installed." + message));
            }
        }).start();
    }

    private JSObject result(String status, String message) {
        JSObject out = new JSObject();
        out.put("status", status);
        if (message != null) out.put("message", message);
        return out;
    }

    private void download(String urlText, File target) throws Exception {
        String current = urlText;
        for (int attempt = 0; attempt < 6; attempt += 1) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "DailyRip-Updater");
            try {
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == 307
                        || code == 308) {
                    String location = conn.getHeaderField("Location");
                    if (location == null) throw new Exception("Bad redirect.");
                    current = new URL(new URL(current), location).toString();
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    throw new Exception("Download failed (HTTP " + code + ").");
                }
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(target)) {
                    byte[] buffer = new byte[65536];
                    int read;
                    while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
                }
                return;
            } finally {
                conn.disconnect();
            }
        }
        throw new Exception("Too many redirects.");
    }

    private String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[65536];
            int read;
            while ((read = in.read(buffer)) > 0) digest.update(buffer, 0, read);
        }
        StringBuilder text = new StringBuilder();
        for (byte b : digest.digest()) text.append(String.format("%02x", b));
        return text.toString();
    }
}
