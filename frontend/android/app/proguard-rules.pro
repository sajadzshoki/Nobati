# Keep Capacitor core, bridge, and plugins intact under R8 minification
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepclassmembers class * extends com.getcapacitor.Plugin { *; }
-keep class com.whitestein.securestorage.** { *; }

# Keep JS interfaces & WebView callbacks
-keepattributes *Annotation*,JavascriptInterface,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve line numbers for Crash/Stack traces
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
