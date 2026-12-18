package com.shwhat.kartotek;

import android.app.AlertDialog;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ManaVaultPlugin.class);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Never reuse a failed renderer. Let the user decide when to recreate
                // the bridge so a broken system WebView cannot cause a restart loop.
                if (view.getParent() instanceof ViewGroup parent) parent.removeView(view);
                if (bridge != null) {
                    bridge.onDestroy();
                    bridge = null;
                }
                view.destroy();
                if (!isFinishing() && !isDestroyed()) {
                    new AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.app_name)
                        .setMessage(R.string.renderer_lost)
                        .setPositiveButton(R.string.retry, (dialog, which) -> recreate())
                        .setNegativeButton(android.R.string.cancel, (dialog, which) -> finish())
                        .setOnCancelListener(dialog -> finish())
                        .show();
                }
                return true;
            }
        });
        super.onCreate(savedInstanceState);
    }
}
