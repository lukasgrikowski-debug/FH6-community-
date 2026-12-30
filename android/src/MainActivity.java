package de.fh6community.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Build;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;

/** Zeigt die mitgelieferte Seite an. Alles andere öffnet sich im normalen Browser. */
public class MainActivity extends Activity {
  private static final String HOST = "app.fh6community.invalid";
  private static final String SERVER = "goqatddksjrfcwadyoft.supabase.co";
  private static final int PICK = 1, ASK = 2;
  /** Schließt ein offenes Fenster oder die Profilseite und meldet, ob es etwas zu schließen gab. */
  private static final String CLOSE_SHEET = "(function(){try{return appBack()}catch(e){}return false})()";
  private FrameLayout root;
  private WebView web;
  private View full;
  private WebChromeClient.CustomViewCallback fullDone;
  private ValueCallback<Uri[]> picked;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    root = new FrameLayout(this);
    web = new WebView(this);
    web.setBackgroundColor(0xFF0D1430);
    root.addView(web, fill());
    setContentView(root);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setTextZoom(100);

    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        String scheme = u.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        if ("https".equals(scheme) && SERVER.equals(u.getHost())) return null; // einzige erlaubte Verbindung
        String path = u.getPath();
        if (HOST.equals(u.getHost()) && ("/index.html".equals(path) || "/datenschutz.html".equals(path) || "/impressum.html".equals(path) || "/regeln.html".equals(path) || "/".equals(path))) {
          try { return new WebResourceResponse("text/html", "utf-8", getAssets().open("/".equals(path) ? "index.html" : path.substring(1))); }
          catch (IOException e) { /* unten leer antworten */ }
        }
        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (HOST.equals(u.getHost())) return false;
        if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme())) {
          try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { /* keine passende App */ }
        }
        return true;
      }
    });

    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picked != null) picked.onReceiveValue(null);
        picked = cb;
        ArrayList<String> types = new ArrayList<String>();
        for (String a : p.getAcceptTypes()) for (String t : a.split(",")) if (t.trim().contains("/")) types.add(t.trim());
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(types.size() == 1 ? types.get(0) : "*/*");
        if (types.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, PICK); }
        catch (RuntimeException e) { picked = null; return false; }
        return true;
      }
      @Override public void onShowCustomView(View view, CustomViewCallback cb) {
        if (full != null) { cb.onCustomViewHidden(); return; }
        full = view; fullDone = cb;
        root.addView(full, fill());
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
      }
      @Override public void onHideCustomView() { closeFull(); }
    });

    web.addJavascriptInterface(new Bridge(), "FHPush");
    PushJob.plan(this);
    web.loadUrl("https://" + HOST + "/index.html");
  }

  /** Für js/push.js. In der WebView läuft nur die mitgelieferte Seite. */
  private class Bridge {
    @JavascriptInterface public boolean isOn() { return PushJob.prefs(MainActivity.this).getBoolean("on", false) && allowed(); }
    @JavascriptInterface public String secret() { return PushJob.secret(MainActivity.this); }
    @JavascriptInterface public void off() { PushJob.prefs(MainActivity.this).edit().putBoolean("on", false).apply(); PushJob.plan(MainActivity.this); }
    @JavascriptInterface public void ask(String key, String lang) {
      PushJob.prefs(MainActivity.this).edit().putString("key", key).putString("lang", lang).apply();
      runOnUiThread(new Runnable() { @Override public void run() {
        if (!allowed() && Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ASK);
        else answer();
      }});
    }
  }
  private boolean allowed() { return ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled(); }
  private void answer() {
    boolean ok = allowed();
    PushJob.prefs(this).edit().putBoolean("on", ok).apply();
    PushJob.plan(this);
    web.evaluateJavascript("try{Push.answer(" + ok + ")}catch(e){}", null);
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    super.onRequestPermissionsResult(code, names, results);
    if (code == ASK) answer();
  }

  private static ViewGroup.LayoutParams fill() {
    return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
  }

  private void closeFull() {
    if (full == null) return;
    root.removeView(full);
    full = null;
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    WebChromeClient.CustomViewCallback cb = fullDone;
    fullDone = null;
    if (cb != null) cb.onCustomViewHidden();
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != PICK || picked == null) return;
    ArrayList<Uri> out = new ArrayList<Uri>();
    if (result == RESULT_OK && data != null) {
      ClipData c = data.getClipData();
      if (c != null) for (int i = 0; i < c.getItemCount(); i++) out.add(c.getItemAt(i).getUri());
      else if (data.getData() != null) out.add(data.getData());
    }
    picked.onReceiveValue(out.isEmpty() ? null : out.toArray(new Uri[0]));
    picked = null;
  }

  @Override public void onBackPressed() {
    if (full != null) { closeFull(); return; }
    web.evaluateJavascript(CLOSE_SHEET, new ValueCallback<String>() {
      @Override public void onReceiveValue(String closed) {
        if ("true".equals(closed)) return;
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
      }
    });
  }
  @Override protected void onPause() { super.onPause(); PushJob.visible = false; web.onPause(); }
  @Override protected void onResume() { super.onResume(); PushJob.visible = true; web.onResume(); }
}
