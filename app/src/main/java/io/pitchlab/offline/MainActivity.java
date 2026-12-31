package io.pitchlab.offline;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String DOMAIN = "appassets.androidplatform.net";
    private static final String START = "https://" + DOMAIN + "/index.html";
    private static final int MICROPHONE = 42;
    private static final String POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data:; media-src 'self' blob:; manifest-src 'self'; "
            + "connect-src 'none'; worker-src 'none'; frame-src 'none'; frame-ancestors 'none'; "
            + "base-uri 'none'; form-action 'none'";

    private WebView web;
    private boolean resumed;
    private boolean systemPrompt;
    private PermissionRequest pending;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xfff3f5fa);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new LocalOnly());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] wanted = request.getResources();
                if (!resumed || pending != null || systemPrompt || !trusted(request.getOrigin())
                        || !START.equals(web.getUrl()) || wanted.length != 1
                        || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(wanted[0])) {
                    request.deny();
                    return;
                }
                pending = request;
                if (hasMicrophone()) {
                    resolvePending(true);
                } else {
                    // The Android permission dialog itself can pause this Activity.
                    systemPrompt = true;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE);
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pending == request) pending = null;
            }
        });
        web.loadUrl(START);
    }

    private static boolean trusted(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && DOMAIN.equals(uri.getEncodedAuthority());
    }

    private boolean hasMicrophone() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void resolvePending(boolean grant) {
        PermissionRequest request = pending;
        pending = null;
        if (request == null) return;
        if (grant && resumed && !isFinishing() && hasMicrophone() && START.equals(web.getUrl())) {
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            request.deny();
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code != MICROPHONE) return;
        systemPrompt = false;
        boolean allowed = results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (!allowed || resumed) resolvePending(allowed);
        // Successful results can arrive before onResume. Only grant to the foreground page.
    }

    private final class LocalOnly extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !request.isForMainFrame() || !START.equals(request.getUrl().toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!trusted(uri) || !"GET".equals(request.getMethod()) || uri.getQuery() != null
                    || (request.isForMainFrame() && !START.equals(uri.toString()))) return blocked();

            // Serve only the root-level app files. No decoded paths, subdirectories or network fallback.
            String path = uri.getEncodedPath();
            if (path == null || !path.matches("/[A-Za-z0-9_-]+\\.[a-z]+")) return blocked();
            String mime;
            if (path.equals("/index.html")) mime = "text/html";
            else if (path.endsWith(".js") && !path.equals("/sw.js")) mime = "application/javascript";
            else if (path.endsWith(".png")) mime = "image/png";
            else if (path.endsWith(".css")) mime = "text/css";
            else if (path.endsWith(".webmanifest")) mime = "application/manifest+json";
            else return blocked();
            try {
                InputStream data = getAssets().open(path.substring(1));
                Map<String, String> headers = new HashMap<>();
                headers.put("Content-Security-Policy", POLICY);
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Cache-Control", "no-store");
                return new WebResourceResponse(mime, mime.equals("image/png") ? null : "UTF-8",
                        200, "OK", headers, data);
            } catch (IOException missing) {
                return blocked();
            }
        }
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void stopPractice() {
        web.evaluateJavascript("window.dispatchEvent(new Event('pagehide'));"
                + "document.querySelectorAll('audio,video').forEach(function(el){el.pause()});", null);
    }

    @Override protected void onPause() {
        resumed = false;
        if (!systemPrompt) stopPractice();
        web.onPause();
        super.onPause();
    }

    @Override protected void onStop() {
        resolvePending(false);
        if (systemPrompt) stopPractice();
        super.onStop();
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        web.onResume();
        if (!systemPrompt) resolvePending(true);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');"
                + "if(d){d.close();return true;}return false;})()", closed -> {
            if (resumed && !"true".equals(closed)) finish();
        });
    }

    @Override protected void onDestroy() {
        resolvePending(false);
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
