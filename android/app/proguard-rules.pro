# Keep WebView JavaScript bridge names stable.
-keepclassmembers class com.wordmark.app.MainActivity$NativeBridge {
    public *;
}
-keepattributes JavascriptInterface
