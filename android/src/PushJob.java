package de.fh6community.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;
import org.json.JSONArray;
import org.json.JSONObject;

/** Fragt etwa alle 15 Minuten den Server, ob es Neues gibt, und zeigt dann eine Benachrichtigung. */
public class PushJob extends JobService {
  static final int ID = 7;
  static final String BASE = "https://goqatddksjrfcwadyoft.supabase.co";
  static volatile boolean visible = false;
  private static final String[] KIND = {"nl", "nc", "nr", "nf", "nm"};
  private static final String[] DE = {"gefällt dein Post", "hat deinen Post kommentiert", "hat deinen Post geteilt", "folgt dir jetzt", "hat dir geschrieben"};
  private static final String[] DE_N = {"gefällt dein Post", "haben deinen Post kommentiert", "haben deinen Post geteilt", "folgen dir jetzt", "haben dir geschrieben"};
  private static final String[] EN = {"liked your post", "commented on your post", "shared your post", "now follows you", "sent you a message"};
  private static final String[] EN_N = {"liked your post", "commented on your post", "shared your post", "now follow you", "sent you a message"};

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("push", MODE_PRIVATE); }

  static synchronized String secret(Context c) {
    String s = prefs(c).getString("secret", "");
    if (s.isEmpty()) {
      byte[] b = new byte[32];
      new SecureRandom().nextBytes(b);
      StringBuilder h = new StringBuilder();
      for (byte x : b) h.append(String.format("%02x", x & 255));
      s = h.toString();
      prefs(c).edit().putString("secret", s).apply();
    }
    return s;
  }

  static void plan(Context c) {
    JobScheduler js = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
    if (!prefs(c).getBoolean("on", false)) { js.cancel(ID); return; }
    if (js.getPendingJob(ID) != null) return;
    js.schedule(new JobInfo.Builder(ID, new ComponentName(c, PushJob.class)).setPeriodic(15 * 60 * 1000L)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
  }

  @Override public boolean onStartJob(final JobParameters p) {
    if (visible || !prefs(this).getBoolean("on", false)) return false;
    new Thread(new Runnable() {
      @Override public void run() {
        try { check(); } catch (Exception e) { /* kein Netz: beim nächsten Mal */ }
        jobFinished(p, false);
      }
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return false; }

  private void check() throws Exception {
    String key = prefs(this).getString("key", "");
    HttpURLConnection h = (HttpURLConnection) new URL(BASE + "/rest/v1/rpc/push_check").openConnection();
    try {
      h.setConnectTimeout(15000); h.setReadTimeout(15000);
      h.setRequestMethod("POST"); h.setDoOutput(true);
      h.setRequestProperty("Content-Type", "application/json");
      h.setRequestProperty("apikey", key);
      if (key.startsWith("ey")) h.setRequestProperty("Authorization", "Bearer " + key);
      h.getOutputStream().write(new JSONObject().put("secret", secret(this)).toString().getBytes("UTF-8"));
      if (h.getResponseCode() != 200) return;
      InputStream in = h.getInputStream();
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] b = new byte[4096];
      for (int n; (n = in.read(b)) > 0 && o.size() < 100000; ) o.write(b, 0, n);
      JSONArray l = new JSONObject(o.toString("UTF-8")).optJSONArray("new");
      for (int i = 0; l != null && i < l.length(); i++) show(l.getJSONObject(i));
    } finally { h.disconnect(); }
  }

  private void show(JSONObject x) {
    int k = -1;
    for (int i = 0; i < KIND.length; i++) if (KIND[i].equals(x.optString("k"))) k = i;
    if (k < 0) return;
    boolean de = !"en".equals(prefs(this).getString("lang", "de"));
    int more = x.optInt("n", 1) - 1;
    String who = x.optString("by") + (more < 1 ? "" : de ? " und " + more + (more == 1 ? " weiterer" : " weitere") : " and " + more + (more == 1 ? " other" : " others"));
    String text = who + " " + (de ? (more < 1 ? DE : DE_N) : (more < 1 ? EN : EN_N))[k];
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    nm.createNotificationChannel(new NotificationChannel("neu", de ? "Neuigkeiten" : "Activity", NotificationManager.IMPORTANCE_HIGH));
    PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    nm.notify(100 + k, new Notification.Builder(this, "neu").setSmallIcon(R.drawable.ic_note).setColor(0xFFE0202E)
        .setContentTitle("FH6 Community").setContentText(text).setContentIntent(open).setAutoCancel(true).build());
  }
}
