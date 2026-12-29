package com.shwhat.kartotek;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * The app's native features for the web interface: saved sign-in, text recognition on the phone,
 * the background Inbox check, saving files, and the Back button.
 */
@CapacitorPlugin(
    name = "ManaVault",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class ManaVaultPlugin extends Plugin {
    static final String EXTRA_OFFER = "com.shwhat.kartotek.OFFER";
    private TextRecognizer recognizer;
    private String launchOffer;
    private JSObject sharedFile;
    private ServerPictures pictures;

    @Override
    public void load() {
        pictures = new ServerPictures(getContext(), server -> {
            try {
                return Settings.get(getContext()).tokenFor(server);
            } catch (IllegalStateException error) {
                return "";
            }
        });
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse picture = pictures.answer(request);
                return picture != null ? picture : super.shouldInterceptRequest(view, request);
            }
        });
        try {
            useServer(Settings.get(getContext()).server());
        } catch (IllegalStateException error) {
            // Encrypted storage is unavailable: getSettings reports it, and mixed content stays blocked.
        }
        launchOffer = getActivity().getIntent().getStringExtra(EXTRA_OFFER);
        getActivity().getIntent().removeExtra(EXTRA_OFFER);
        sharedFile = readShared(getActivity().getIntent());
        getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                notifyListeners("backButton", new JSObject(), true);
            }
        });
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String offer = intent.getStringExtra(EXTRA_OFFER);
        if (offer != null) {
            JSObject data = new JSObject();
            data.put("offer", offer);
            notifyListeners("offer", data, true);
        }
        JSObject shared = readShared(intent);
        if (shared != null) {
            sharedFile = shared;
            notifyListeners("shared", new JSObject(), true);
        }
    }

    // ---------- files shared into the app (0.17.0): a CSV or text list to import, or a receipt ----------

    private static final int MAX_SHARED = 20 * 1024 * 1024;

    /** A file or text another app shared with Kartotek TCG, as name, type and base64 data; null for any other start. */
    private JSObject readShared(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        try {
            String type = intent.getType() == null ? "application/octet-stream" : intent.getType();
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            JSObject file = new JSObject();
            if (uri != null) {
                if (!"content".equals(uri.getScheme()) || uri.getAuthority() == null
                    || uri.getAuthority().equals(getContext().getPackageName() + ".fileprovider")) return null;
                String name = uri.getLastPathSegment() == null ? "shared" : uri.getLastPathSegment();
                try (android.database.Cursor cursor = getContext().getContentResolver().query(uri, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
                    if (input == null) return null;
                    byte[] buffer = new byte[8192];
                    for (int count; (count = input.read(buffer)) > 0;) {
                        out.write(buffer, 0, count);
                        if (out.size() > MAX_SHARED) return null;
                    }
                }
                file.put("name", name);
                file.put("type", type);
                file.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            } else {
                String text = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (text == null) return null;
                file.put("name", "shared.txt");
                file.put("type", "text/plain");
                file.put("data", Base64.encodeToString(text.getBytes(java.nio.charset.StandardCharsets.UTF_8), Base64.NO_WRAP));
            }
            intent.setAction(Intent.ACTION_MAIN);
            return file;
        } catch (Exception error) {
            return null;
        }
    }

    /** The file shared into the app, once. */
    @PluginMethod
    public void takeSharedFile(PluginCall call) {
        JSObject result = new JSObject();
        result.put("file", sharedFile);
        sharedFile = null;
        call.resolve(result);
    }

    // ---------- changes waiting for the server, sent in the background as soon as the phone is online (0.17.0) ----------

    @PluginMethod
    public void setPendingSync(PluginCall call) {
        String changes = call.getString("changes", "[]");
        Settings.get(getContext()).setPendingSync(changes);
        if (changes == null || changes.equals("[]")) SyncWorker.cancel(getContext());
        else SyncWorker.schedule(getContext());
        call.resolve();
    }

    // ---------- settings ----------

    @PluginMethod
    public void getSettings(PluginCall call) {
        Settings settings;
        try {
            settings = Settings.get(getContext());
        } catch (IllegalStateException error) {
            call.reject("Encrypted storage unavailable. Unlock this device and try again.");
            return;
        }
        JSObject result = new JSObject();
        result.put("server", settings.server());
        result.put("token", settings.token());
        result.put("user", settings.user());
        result.put("userId", settings.userId());
        result.put("notifications", settings.notifications());
        result.put("wifiOnly", settings.wifiOnly());
        call.resolve(result);
    }

    @PluginMethod
    public void setSettings(PluginCall call) {
        if (call.getData().has("server")) {
            if (!ServerAddress.isAllowed(call.getString("server", ""))) {
                call.reject(ServerAddress.REJECTED);
                return;
            }
        }
        try {
            Settings.get(getContext()).update(call.getData());
        } catch (IllegalStateException error) {
            call.reject("Encrypted storage unavailable. Unlock this device and try again.");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void clearSettings(PluginCall call) {
        Settings.get(getContext()).clear();
        InboxWorker.stop(getContext());
        SyncWorker.cancel(getContext());
        pictures.clear();
        getActivity().runOnUiThread(() -> {
            useServer("");
            call.resolve();
        });
    }

    /** Lets the web view reach a server before its address is saved, so the first-run screen can check it. */
    @PluginMethod
    public void allowServer(PluginCall call) {
        String server = call.getString("server", "");
        if (!ServerAddress.isAllowed(server)) {
            call.reject(ServerAddress.REJECTED);
            return;
        }
        getActivity().runOnUiThread(() -> {
            useServer(server);
            call.resolve();
        });
    }

    /**
     * The app's page is https://localhost, so the web view treats a plain HTTP server as mixed content.
     * Mixed content stays blocked unless the chosen server is a plain HTTP one on a home network. Pictures of
     * every server are read by ServerPictures. Runs on the UI thread.
     */
    private void useServer(String server) {
        boolean plain = ServerAddress.isPlainHttp(server);
        pictures.use(ServerAddress.isAllowed(server) ? server : "");
        getBridge().getWebView().getSettings().setMixedContentMode(
            plain ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    }

    @PluginMethod
    public void appInfo(PluginCall call) {
        JSObject result = new JSObject();
        result.put("version", BuildConfig.VERSION_NAME);
        result.put("android", Build.VERSION.RELEASE);
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        String model = Build.MODEL == null ? "Android phone" : Build.MODEL;
        result.put("device", model.toLowerCase().startsWith(maker.toLowerCase()) ? model : (maker + " " + model).trim());
        call.resolve(result);
    }

    // ---------- text recognition ----------

    @PluginMethod
    public void recognize(PluginCall call) {
        String image = call.getString("image");
        if (image == null || image.isEmpty()) {
            call.reject("No picture to read.");
            return;
        }
        Bitmap bitmap;
        try {
            byte[] bytes = Base64.decode(image, Base64.DEFAULT);
            bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException error) {
            bitmap = null;
        }
        if (bitmap == null) {
            call.reject("The picture could not be read.");
            return;
        }
        if (recognizer == null) recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        final boolean symbols = Boolean.TRUE.equals(call.getBoolean("symbols", false));
        final int width = bitmap.getWidth();
        final int height = bitmap.getHeight();
        recognizer.process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener(text -> {
                JSArray lines = new JSArray();
                for (Text.TextBlock block : text.getTextBlocks()) {
                    for (Text.Line line : block.getLines()) {
                        Rect box = line.getBoundingBox();
                        if (box == null) continue;
                        JSObject item = new JSObject();
                        putBox(item, line.getText(), box);
                        if (symbols) item.put("symbols", symbolsOf(line));
                        lines.put(item);
                    }
                }
                JSObject result = new JSObject();
                result.put("lines", lines);
                result.put("width", width);
                result.put("height", height);
                call.resolve(result);
            })
            .addOnFailureListener(error -> call.reject("Text recognition failed: " + error.getMessage()));
    }

    private static void putBox(JSObject item, String text, Rect box) {
        item.put("text", text);
        item.put("left", box.left);
        item.put("top", box.top);
        item.put("right", box.right);
        item.put("bottom", box.bottom);
    }

    /** The characters of a line with their places, for measuring the foil star. */
    private static JSArray symbolsOf(Text.Line line) {
        JSArray symbols = new JSArray();
        for (Text.Element element : line.getElements()) {
            for (Text.Symbol symbol : element.getSymbols()) {
                Rect box = symbol.getBoundingBox();
                if (box == null) continue;
                JSObject item = new JSObject();
                putBox(item, symbol.getText(), box);
                symbols.put(item);
            }
        }
        return symbols;
    }

    // ---------- notifications ----------

    @PluginMethod
    public void setNotifications(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        boolean wifiOnly = Boolean.TRUE.equals(call.getBoolean("wifiOnly", false));
        if (enabled && Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
            return;
        }
        applyNotifications(call, enabled, wifiOnly);
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        applyNotifications(call, granted, Boolean.TRUE.equals(call.getBoolean("wifiOnly", false)));
    }

    private void applyNotifications(PluginCall call, boolean enabled, boolean wifiOnly) {
        JSObject change = new JSObject();
        change.put("notifications", enabled);
        change.put("wifiOnly", wifiOnly);
        Settings.get(getContext()).update(change);
        if (enabled) InboxWorker.start(getContext(), wifiOnly);
        else InboxWorker.stop(getContext());
        JSObject result = new JSObject();
        result.put("granted", enabled || !Boolean.TRUE.equals(call.getBoolean("enabled", false)));
        call.resolve(result);
    }

    @PluginMethod
    public void takeLaunchOffer(PluginCall call) {
        JSObject result = new JSObject();
        result.put("offer", launchOffer);
        launchOffer = null;
        call.resolve(result);
    }

    // ---------- files and the app window ----------

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "kartotek-file");
        String mime = call.getString("mime", "application/octet-stream");
        String data = call.getString("data", "");
        try {
            File folder = new File(getContext().getCacheDir(), "exports");
            if (name.isEmpty() || name.equals(".") || name.equals("..")) throw new IllegalArgumentException("Invalid export name");
            if (!folder.exists() && !folder.mkdirs()) throw new IllegalStateException("No room for the file.");
            File file = new File(folder, name.replaceAll("[^A-Za-z0-9._-]", "_"));
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            }
            if (Boolean.TRUE.equals(call.getBoolean("choose", false))) {
                // Android keeps a waiting call while the other window is open, and has no room for the file's data in it
                call.getData().remove("data");
                call.getData().put("file", file.getName());
                Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                create.addCategory(Intent.CATEGORY_OPENABLE);
                create.setType(mime);
                create.putExtra(Intent.EXTRA_TITLE, name);
                // a phone without a window for choosing a place still has the share sheet
                try {
                    startActivityForResult(call, create, "placeChosen");
                    return;
                } catch (ActivityNotFoundException missing) {
                    call.getData().remove("file");
                }
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, name));
            call.resolve();
        } catch (Exception error) {
            call.reject("The file could not be saved: " + error.getMessage());
        }
    }

    /** Copies the waiting file to the place chosen for it. */
    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject answer = new JSObject();
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            answer.put("saved", false);
            call.resolve(answer);
            return;
        }
        File file = new File(new File(getContext().getCacheDir(), "exports"), new File(call.getString("file", "")).getName());
        try (InputStream in = new FileInputStream(file); OutputStream out = getContext().getContentResolver().openOutputStream(target)) {
            if (out == null) throw new IllegalStateException("The place cannot be written to.");
            byte[] part = new byte[16384];
            for (int count = in.read(part); count > 0; count = in.read(part)) out.write(part, 0, count);
            answer.put("saved", true);
            call.resolve(answer);
        } catch (Exception error) {
            call.reject("The file could not be saved: " + error.getMessage());
        }
    }

    /**
     * Turns the light of a back camera on or off, for phones whose camera in the web view does not offer the light.
     * Resolves with ok false when no back camera has a light or the phone refuses while the camera is in use.
     */
    @PluginMethod
    public void setTorch(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        JSObject result = new JSObject();
        try {
            CameraManager manager = (CameraManager) getContext().getSystemService(android.content.Context.CAMERA_SERVICE);
            String chosen = null;
            for (String id : manager.getCameraIdList()) {
                CameraCharacteristics info = manager.getCameraCharacteristics(id);
                Boolean flash = info.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = info.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(flash) && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
                    chosen = id;
                    break;
                }
            }
            if (chosen == null) {
                result.put("ok", false);
                result.put("reason", "none");
            } else {
                manager.setTorchMode(chosen, on);
                result.put("ok", true);
            }
        } catch (Exception error) {
            result.put("ok", false);
            result.put("reason", "busy");
        }
        call.resolve(result);
    }

    @PluginMethod
    public void minimize(PluginCall call) {
        getActivity().moveTaskToBack(true);
        call.resolve();
    }
}
