package com.shwhat.kartotek;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * The server's pictures. They need the phone's sign-in, which an image element cannot send, and the web view never loads an
 * image from an http:// IP address into its https://localhost page. So the page asks for /_server/... on its own address
 * (see serverFile in platform.ts) and the app reads the picture here.
 *
 * The web view asks on a few threads of its own, which other requests need too. So a card picture is answered at once
 * with a stream, and is downloaded on this class's threads, several at a time over connections that stay open.
 */
final class ServerPictures {
    static final String PREFIX = "/_server";
    /** Only the server's picture addresses. */
    private static final Pattern ALLOWED = Pattern.compile("/(pictures|api/custom|api/set-symbols|api/art|api/notes/files)/[A-Za-z0-9_/.-]+");
    private static final String SCRYFALL = "cards.scryfall.io";
    private static final int TIMEOUT_MS = 15_000;
    private static final int DOWNLOADS = 8;
    private static final int MAX_BYTES = 20 * 1024 * 1024;
    private static final long MAX_KEPT_BYTES = 200L * 1024 * 1024;
    private static final Map<String, String> HEADERS = Map.of(
        "Cache-Control", "private, max-age=604800",
        "X-Content-Type-Options", "nosniff",
        "Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");

    private final File folder;
    private final ExecutorService downloads = Executors.newFixedThreadPool(DOWNLOADS, task -> {
        Thread thread = new Thread(task, "picture-download");
        thread.setDaemon(true);
        return thread;
    });
    private final Function<String, String> signIn;
    private volatile String server = "";

    /** signIn gives the phone's sign-in for a server address, or an empty text when it is signed in to another server or none. */
    ServerPictures(Context context, Function<String, String> signIn) {
        this.signIn = signIn;
        // read once, when the first connection is kept; Android keeps 5 for each server by default
        if (System.getProperty("http.maxConnections") == null) System.setProperty("http.maxConnections", String.valueOf(DOWNLOADS));
        folder = new File(context.getCacheDir(), "pictures");
        new Thread(this::trim, "picture-trim").start();
    }

    /** The server to read from, or an empty text for none. */
    void use(String address) {
        server = address;
    }

    /** Answers a request for a server picture; null for every other request. Runs on a web view background thread. */
    WebResourceResponse answer(WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        if (!"https".equals(url.getScheme()) || !"localhost".equals(url.getHost()) || path == null || !path.startsWith(PREFIX + "/")) return null;
        String from = server;
        path = path.substring(PREFIX.length());
        if (from.isEmpty() || !"GET".equals(request.getMethod()) || path.contains("..") || !ALLOWED.matcher(path).matches()) return missing();
        String query = url.getEncodedQuery();
        String address = from + path + (query == null ? "" : "?" + query);
        String token = signIn.apply(from);
        // a card picture's address changes with the picture, so a kept copy stays right
        File kept = path.startsWith("/pictures/") ? new File(folder, name(address)) : null;
        try {
            if (kept != null) {
                // the address says what kind of picture it is, so the answer need not wait for the picture
                String type = path.endsWith(".png") ? "image/png" : "image/jpeg";
                if (kept.isFile()) return picture(type, new ByteArrayInputStream(Files.readAllBytes(kept.toPath())));
                return picture(type, new Pending(downloads.submit(() -> {
                    Loaded loaded = load(address, token);
                    keep(kept, loaded.data);
                    return loaded.data;
                })));
            }
            Loaded loaded = load(address, token);
            return picture(loaded.type, new ByteArrayInputStream(loaded.data));
        } catch (IOException error) {
            return missing();
        }
    }

    private static final class Loaded {
        final String type;
        final byte[] data;

        Loaded(String type, byte[] data) {
            this.type = type;
            this.data = data;
        }
    }

    /** A picture that is still being downloaded. Reading waits for it; closing it (scrolled past) drops it if it has not started. */
    private static final class Pending extends InputStream {
        private final Future<byte[]> download;
        private ByteArrayInputStream data;

        Pending(Future<byte[]> download) {
            this.download = download;
        }

        private ByteArrayInputStream data() throws IOException {
            if (data == null) {
                try {
                    data = new ByteArrayInputStream(download.get());
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                    throw new IOException(error);
                } catch (ExecutionException | CancellationException error) {
                    throw new IOException(error);
                }
            }
            return data;
        }

        @Override
        public int read() throws IOException {
            return data().read();
        }

        @Override
        public int read(byte[] target, int offset, int length) throws IOException {
            return data().read(target, offset, length);
        }

        @Override
        public void close() {
            download.cancel(false);
        }
    }

    private static Loaded load(String address, String token) throws IOException {
        HttpURLConnection connection = open(address, token);
        boolean finished = false;
        try {
            int status = connection.getResponseCode();
            if (status == 302) {
                // a picture the server has not downloaded is sent on to Scryfall, which never gets the sign-in
                URL next = new URL(new URL(address), String.valueOf(connection.getHeaderField("Location")));
                if (!"https".equals(next.getProtocol()) || !SCRYFALL.equals(next.getHost())) throw new IOException("Unexpected redirect");
                read(connection.getInputStream());
                connection = open(next.toString(), "");
                status = connection.getResponseCode();
            }
            String type = connection.getContentType();
            type = type == null ? "" : type.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (status != 200 || !type.startsWith("image/")) throw new IOException("No picture");
            byte[] data = read(connection.getInputStream());
            finished = true;
            return new Loaded(type, data);
        } finally {
            // disconnecting closes the connection; one that was read to its end is used again for the next picture
            if (!finished) connection.disconnect();
        }
    }

    private static HttpURLConnection open(String address, String token) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setRequestProperty("Accept", "image/*");
        if (!token.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + token);
        return connection;
    }

    private static byte[] read(InputStream source) throws IOException {
        try (InputStream input = source) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16 * 1024];
            for (int count = input.read(buffer); count >= 0; count = input.read(buffer)) {
                if (out.size() + count > MAX_BYTES) throw new IOException("Picture too large");
                out.write(buffer, 0, count);
            }
            return out.toByteArray();
        }
    }

    /** Keeps a copy on the phone. A full or unavailable cache only means the picture is read again next time. */
    private void keep(File target, byte[] data) {
        try {
            if (!folder.isDirectory() && !folder.mkdirs()) return;
            File partial = File.createTempFile("part", null, folder);
            try (FileOutputStream out = new FileOutputStream(partial)) {
                out.write(data);
            }
            if (!partial.renameTo(target)) partial.delete();
        } catch (IOException error) {
            // shown without being kept
        }
    }

    /** Removes the oldest copies until the rest fit the limit. */
    private void trim() {
        File[] files = folder.listFiles();
        if (files == null) return;
        Arrays.sort(files, Comparator.comparingLong(File::lastModified).reversed());
        long total = 0;
        for (File file : files) {
            total += file.length();
            if (total > MAX_KEPT_BYTES) file.delete();
        }
    }

    /** Removes every kept picture (used when signing out). */
    void clear() {
        File[] files = folder.listFiles();
        if (files != null) for (File file : files) file.delete();
    }

    private static String name(String address) {
        try {
            StringBuilder text = new StringBuilder();
            for (byte part : MessageDigest.getInstance("SHA-256").digest(address.getBytes(java.nio.charset.StandardCharsets.UTF_8))) {
                text.append(String.format(Locale.ROOT, "%02x", part));
            }
            return text.toString();
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    private static WebResourceResponse picture(String type, InputStream data) {
        return new WebResourceResponse(type, null, 200, "OK", HEADERS, data);
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
    }
}
