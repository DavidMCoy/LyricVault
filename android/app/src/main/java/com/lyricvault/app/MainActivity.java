package com.lyricvault.app;

import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean isLight = nightMask != Configuration.UI_MODE_NIGHT_YES;
        applySystemBarAppearance(isLight);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new ThemeBridge(), "LyricVaultTheme");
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
}
