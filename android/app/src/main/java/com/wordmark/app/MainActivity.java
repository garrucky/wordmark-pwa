package com.wordmark.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLConnection;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private static final String APP_URL = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final String ASSET_PREFIX = "/assets/www/";
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final int CAMERA_PERMISSION_REQUEST = 1002;
    private static final int MAX_SAVE_BYTES = 100 * 1024 * 1024;

    private WebView webView;
    private ValueCallback<Uri[]> fileChooserCallback;
    private PermissionRequest pendingPermissionRequest;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(20, 32, 45));
        getWindow().setNavigationBarColor(Color.rgb(20, 32, 45));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(20, 32, 45));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(20, 32, 45));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        configureWebView();
        webView.loadUrl(APP_URL);
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " WordMarkAndroid/1.0");

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);

        webView.addJavascriptInterface(new NativeBridge(), "WordmarkNative");
        webView.setWebViewClient(new AssetWebViewClient());
        webView.setWebChromeClient(new WordMarkChromeClient());
        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url.startsWith("http://") || url.startsWith("https://")) {
                downloadWithManager(url, userAgent, contentDisposition, mimetype);
            } else {
                showToast("请使用页面中的保存按钮");
            }
        });
    }

    private final class AssetWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!"appassets.androidplatform.net".equals(uri.getHost())) {
                return null;
            }
            String path = uri.getPath();
            if (path == null) {
                return errorResponse(404, "Not Found");
            }
            try {
                path = URLDecoder.decode(path, "UTF-8");
            } catch (Exception ignored) {
                return errorResponse(400, "Bad Request");
            }
            if (!path.startsWith(ASSET_PREFIX)) {
                return errorResponse(404, "Not Found");
            }

            String assetPath = "www/" + path.substring(ASSET_PREFIX.length());
            if (assetPath.equals("www/")) {
                assetPath = "www/index.html";
            }
            if (assetPath.equals("www/sw.js")) {
                return errorResponse(404, "Service Worker disabled in Android shell");
            }
            if (assetPath.contains("..") || assetPath.contains("\\")) {
                return errorResponse(403, "Forbidden");
            }

            try {
                InputStream stream = getAssets().open(assetPath);
                String mime = mimeType(assetPath);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                headers.put("Access-Control-Allow-Origin", "*");
                headers.put("X-Content-Type-Options", "nosniff");
                return new WebResourceResponse(mime, null, 200, "OK", headers, stream);
            } catch (IOException exception) {
                return errorResponse(404, "Not Found");
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if ("https".equals(scheme) && "appassets.androidplatform.net".equals(uri.getHost())) {
                return false;
            }
            if ("blob".equals(scheme)) {
                return false;
            }
            if ("http".equals(scheme) || "https".equals(scheme)) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException exception) {
                    showToast("没有可用的浏览器");
                }
                return true;
            }
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(ANDROID_BRIDGE_SCRIPT, null);
        }
    }

    private final class WordMarkChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (fileChooserCallback != null) {
                fileChooserCallback.onReceiveValue(null);
            }
            fileChooserCallback = callback;
            try {
                Intent intent = params.createIntent();
                startActivityForResult(Intent.createChooser(intent, "选择图片或备份文件"), FILE_CHOOSER_REQUEST);
                return true;
            } catch (ActivityNotFoundException exception) {
                fileChooserCallback = null;
                callback.onReceiveValue(null);
                showToast("没有可用的文件选择器");
                return false;
            }
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                boolean needsCamera = false;
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                        needsCamera = true;
                        break;
                    }
                }
                if (!needsCamera) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    grantCameraResources(request);
                } else {
                    pendingPermissionRequest = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
                }
            });
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingPermissionRequest == request) {
                pendingPermissionRequest = null;
            }
        }
    }

    private void grantCameraResources(PermissionRequest request) {
        List<String> granted = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                granted.add(resource);
            }
        }
        if (granted.isEmpty()) {
            request.deny();
        } else {
            request.grant(granted.toArray(new String[0]));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != CAMERA_PERMISSION_REQUEST) {
            return;
        }
        PermissionRequest request = pendingPermissionRequest;
        pendingPermissionRequest = null;
        if (request == null) {
            return;
        }
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            grantCameraResources(request);
        } else {
            request.deny();
            showToast("未获得相机权限，可改用相册上传");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_CHOOSER_REQUEST) {
            return;
        }
        ValueCallback<Uri[]> callback = fileChooserCallback;
        fileChooserCallback = null;
        if (callback == null) {
            return;
        }
        if (resultCode == RESULT_OK) {
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        } else {
            callback.onReceiveValue(null);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "window.__wordmarkHandleBack ? window.__wordmarkHandleBack() : false",
                handled -> {
                    if ("true".equals(handled)) {
                        return;
                    }
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        finish();
                    }
                });
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript("if (typeof stopCamera === 'function') stopCamera();", null);
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (fileChooserCallback != null) {
            fileChooserCallback.onReceiveValue(null);
            fileChooserCallback = null;
        }
        if (pendingPermissionRequest != null) {
            pendingPermissionRequest.deny();
            pendingPermissionRequest = null;
        }
        if (webView != null) {
            webView.evaluateJavascript("if (typeof stopCamera === 'function') stopCamera();", null);
            webView.removeJavascriptInterface("WordmarkNative");
            webView.destroy();
            webView = null;
        }
        executor.shutdownNow();
        super.onDestroy();
    }

    private void downloadWithManager(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle(filename);
            request.setDescription("词刻下载");
            request.setMimeType(mimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.addRequestHeader("User-Agent", userAgent);
            request.setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS, "WordMark/" + safeFilename(filename));
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            manager.enqueue(request);
            showToast("已开始下载到 下载/WordMark");
        } catch (Exception exception) {
            showToast("下载失败，请检查网络或存储权限");
        }
    }

    private WebResourceResponse errorResponse(int status, String reason) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, headers,
                new java.io.ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mimeType(String path) {
        String extension = MimeTypeMapCompat.getFileExtensionFromUrl(path);
        String mime = URLConnection.guessContentTypeFromName(path);
        if (mime != null) {
            return mime;
        }
        if ("js".equals(extension)) {
            return "application/javascript";
        }
        if ("css".equals(extension)) {
            return "text/css";
        }
        if ("webmanifest".equals(extension)) {
            return "application/manifest+json";
        }
        return "application/octet-stream";
    }

    private static String safeFilename(String filename) {
        String name = filename == null ? "" : filename.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) {
            name = "wordmark-file";
        }
        if (name.length() > 120) {
            String extension = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0 && dot >= name.length() - 12) {
                extension = name.substring(dot);
                name = name.substring(0, dot);
            }
            name = name.substring(0, Math.max(1, 120 - extension.length())) + extension;
        }
        return name;
    }

    private void showToast(String message) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
    }

    public final class NativeBridge {
        private final Map<String, PendingSave> pendingSaves = new HashMap<>();

        @JavascriptInterface
        public synchronized String beginSave(String filename, String mimeType, int totalBytes) {
            if (totalBytes <= 0 || totalBytes > MAX_SAVE_BYTES) {
                return null;
            }
            String id = UUID.randomUUID().toString();
            pendingSaves.put(id, new PendingSave(safeFilename(filename), normalizeMime(mimeType, filename), totalBytes));
            return id;
        }

        @JavascriptInterface
        public synchronized boolean appendSave(String saveId, String base64Chunk) {
            PendingSave save = pendingSaves.get(saveId);
            if (save == null) {
                return false;
            }
            try {
                byte[] chunk = Base64.decode(base64Chunk, Base64.DEFAULT);
                if (save.content.size() + chunk.length > save.totalBytes) {
                    return false;
                }
                save.content.write(chunk);
                return true;
            } catch (Exception exception) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean finishSave(String saveId) {
            PendingSave save = pendingSaves.remove(saveId);
            if (save == null || save.content.size() != save.totalBytes) {
                return false;
            }
            byte[] bytes = save.content.toByteArray();
            executor.execute(() -> saveToDownloads(save.filename, save.mimeType, bytes));
            return true;
        }

        @JavascriptInterface
        public synchronized void cancelSave(String saveId) {
            pendingSaves.remove(saveId);
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "1.0.0";
        }
    }

    private static final class PendingSave {
        final String filename;
        final String mimeType;
        final int totalBytes;
        final ByteArrayOutputStream content;

        PendingSave(String filename, String mimeType, int totalBytes) {
            this.filename = filename;
            this.mimeType = mimeType;
            this.totalBytes = totalBytes;
            this.content = new ByteArrayOutputStream(Math.min(totalBytes, 1024 * 1024));
        }
    }

    private static String normalizeMime(String mimeType, String filename) {
        if (mimeType != null && !mimeType.isEmpty()) {
            return mimeType;
        }
        String guessed = URLConnection.guessContentTypeFromName(filename);
        return guessed == null ? "application/octet-stream" : guessed;
    }

    private void saveToDownloads(String filename, String mimeType, byte[] bytes) {
        Uri uri = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/WordMark");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IOException("Cannot create download");
            }
            try (OutputStream output = getContentResolver().openOutputStream(uri)) {
                if (output == null) {
                    throw new IOException("Cannot open download");
                }
                output.write(bytes);
            }
            ContentValues complete = new ContentValues();
            complete.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContentResolver().update(uri, complete, null, null);
            showToast("已保存到 下载/WordMark");
        } catch (Exception exception) {
            if (uri != null) {
                getContentResolver().delete(uri, null, null);
            }
            showToast("保存失败，请检查可用存储空间");
        }
    }

    private static final class MimeTypeMapCompat {
        static String getFileExtensionFromUrl(String url) {
            if (url == null) {
                return "";
            }
            int query = url.indexOf('?');
            if (query >= 0) {
                url = url.substring(0, query);
            }
            int dot = url.lastIndexOf('.');
            return dot >= 0 ? url.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        }
    }

    private static final String ANDROID_BRIDGE_SCRIPT = """
            (function () {
              if (window.__wordmarkAndroidBridgeInstalled) return;
              window.__wordmarkAndroidBridgeInstalled = true;
              window.__wordmarkAndroid = true;
              const nativeBridge = window.WordmarkNative;
              if (!nativeBridge) return;

              const originalClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function () {
                if (this.download && this.href && this.href.startsWith('blob:')) {
                  const href = this.href;
                  const filename = this.download;
                  (async function () {
                    let saveId = null;
                    try {
                      const response = await fetch(href);
                      const blob = await response.blob();
                      const bytes = new Uint8Array(await blob.arrayBuffer());
                      saveId = nativeBridge.beginSave(filename, blob.type || 'application/octet-stream', bytes.length);
                      if (!saveId) throw new Error('Cannot begin save');
                      const chunkSize = 192 * 1024;
                      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
                        const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
                        let binary = '';
                        for (let i = 0; i < chunk.length; i += 1) binary += String.fromCharCode(chunk[i]);
                        if (!nativeBridge.appendSave(saveId, btoa(binary))) throw new Error('Cannot append save');
                      }
                      if (!nativeBridge.finishSave(saveId)) throw new Error('Cannot finish save');
                    } catch (error) {
                      if (saveId) nativeBridge.cancelSave(saveId);
                      console.warn('WordMark Android save failed', error);
                      if (typeof window.showToast === 'function') window.showToast('保存失败，请检查可用存储空间');
                    }
                  })();
                  return;
                }
                return originalClick.call(this);
              };

              window.__wordmarkHandleBack = function () {
                const visibleModal = Array.from(document.querySelectorAll('.modal-backdrop')).some(function (modal) {
                  return !modal.hidden;
                });
                if (visibleModal) {
                  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
                  return true;
                }
                const active = document.querySelector('.nav-item.active');
                const home = document.querySelector('.nav-item[data-route="today"]');
                if (active && home && active.dataset.route !== 'today') {
                  home.click();
                  return true;
                }
                return false;
              };
            })();
            """;
}
