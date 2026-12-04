package io.zxcdeveloper.excuse;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final int EXPORT = 101;
    private WebView web;
    private String pendingText;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingText = state.getString("pendingText");
        getWindow().setStatusBarColor(Color.rgb(14,14,21));
        getWindow().setNavigationBarColor(Color.rgb(14,14,21));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(14,14,21));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new LocalBridge(), "ExcuseAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !HOME.equals(url);
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url)) return;
                view.evaluateJavascript("window.download=function(t,n){ExcuseAndroid.saveText(String(t),String(n))};window.copyText=function(t){ExcuseAndroid.copy(String(t))};", null);
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    private final class LocalBridge {
        @JavascriptInterface public void saveText(String text, String name) {
            if (text == null || text.length() > 2000000) return;
            runOnUiThread(() -> {
                if (pendingText != null) return;
                pendingText = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TITLE, name == null ? "EXCUSE.txt" : name.replaceAll("[^a-zA-Z0-9_.-]", "_"));
                try { startActivityForResult(i, EXPORT); }
                catch (Exception e) { pendingText = null; Toast.makeText(MainActivity.this,"Не удалось открыть сохранение",Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void copy(String text) {
            if (text == null || text.length() > 2000000) return;
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("EXCUSE", text));
                    Toast.makeText(MainActivity.this,"Текст скопирован",Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (pendingText != null && pendingText.length() < 100000) out.putString("pendingText",pendingText);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (request != EXPORT) return;
        String text = pendingText;
        pendingText = null;
        if (result != RESULT_OK || data == null || text == null) return;
        Uri uri = data.getData();
        if (uri == null) return;
        try (OutputStream out = getContentResolver().openOutputStream(uri,"w")) {
            if (out == null) throw new IllegalStateException();
            out.write(("\uFEFF"+text).getBytes(StandardCharsets.UTF_8));
            Toast.makeText(this,"TXT сохранён",Toast.LENGTH_SHORT).show();
        } catch (Exception e) { Toast.makeText(this,"Ошибка сохранения TXT",Toast.LENGTH_SHORT).show(); }
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (web != null) { web.removeJavascriptInterface("ExcuseAndroid"); web.destroy(); }
        super.onDestroy();
    }
}
