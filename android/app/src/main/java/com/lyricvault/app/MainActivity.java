package com.lyricvault.app;

import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final OnBackPressedCallback backCallback = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(
                    "(function(){ return Boolean(window.__lyricVaultHandleBack && window.__lyricVaultHandleBack()); })()",
                    value -> {
                        if (!"true".equals(value)) {
                            backCallback.setEnabled(false);
                            getOnBackPressedDispatcher().onBackPressed();
                        }
                    }
                );
            } else {
                backCallback.setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean isLight = nightMask != Configuration.UI_MODE_NIGHT_YES;
        applySystemBarAppearance(isLight);

        getOnBackPressedDispatcher().addCallback(this, backCallback);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new ThemeBridge(), "LyricVaultTheme");
            this.bridge.getWebView().addJavascriptInterface(new NavigationBridge(), "LyricVaultNav");
        }
    }

    private void applySystemBarAppearance(boolean isLight) {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLight);
            controller.setAppearanceLightNavigationBars(isLight);
        }
    }

    public class ThemeBridge {
        @JavascriptInterface
        public void setLightBars(final boolean isLight) {
            runOnUiThread(() -> applySystemBarAppearance(isLight));
        }
    }

    public class NavigationBridge {
        @JavascriptInterface
        public void setCanGoBack(final boolean canGoBack) {
            runOnUiThread(() -> backCallback.setEnabled(canGoBack));
        }
    }
}
