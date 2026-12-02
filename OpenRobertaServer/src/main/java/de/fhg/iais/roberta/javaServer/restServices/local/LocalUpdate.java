package de.fhg.iais.roberta.javaServer.restServices.local;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Update of the installed BlockCore (Windows): downloads the installer of the latest release from GitHub and hands it over to the
 * launcher (BlockCore.exe). The launcher is told by the exit code {@link #EXIT_CODE_UPDATE} of the server; it closes the BlockCore
 * windows, starts the installer (it replaces the files of the running server, so the server must not run any more) and the installer
 * starts BlockCore again.<br>
 * <br>
 * Only the installer of the latest release of the BlockCore repository is downloaded; the URL comes from GitHub, not from the browser.
 * The update is offered only if the launcher passed the property <code>server.local.update.dir</code> (BlockCore was installed with the
 * installer, not unzipped).
 */
final class LocalUpdate {
    static final int EXIT_CODE_UPDATE = 42;
    private static final Logger LOG = LoggerFactory.getLogger(LocalUpdate.class);
    /**
     * The releases are read from the release feed, not from the GitHub API: without login the API answers only 60 requests per hour and
     * internet connection. A class room with many computers behind one connection uses that up quickly, and the update check failed silently.
     */
    private static final String RELEASES_FEED = "https://github.com/marvinramm/BlockCore/releases.atom";
    private static final String RELEASE_PAGE = "https://github.com/marvinramm/BlockCore/releases/tag/";
    private static final String DOWNLOAD_PREFIX = "https://github.com/marvinramm/BlockCore/releases/download/";
    private static final Pattern RELEASE_TAG = Pattern.compile("/marvinramm/BlockCore/releases/tag/([0-9A-Za-z.\\-]+)\"");
    private static final String INSTALLER = "BlockCore-Setup.exe";
    private static final String PENDING_FILE = "pending.txt";
    private static final Pattern VERSION = Pattern.compile("^v?(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.]+))?$");
    private static final Pattern VERSION_JSON = Pattern.compile("\"version\"\\s*:\\s*\"([^\"]*)\"");
    /** a found release is reused for 30 minutes (reloading the page does not ask GitHub again), a failed check is repeated after 2 minutes */
    private static final long CHECK_VALID_MILLIS = 30L * 60 * 1000;
    private static final long CHECK_RETRY_MILLIS = 2L * 60 * 1000;
    /** identifies this start of the server: the browser shows the note about an update once per start */
    private static final long STARTED = System.currentTimeMillis();
    private static final Object CHECK_LOCK = new Object();
    private static final Map<Boolean, JSONObject> CHECKED = new HashMap<>();
    private static final Map<Boolean, Long> CHECKED_AT = new HashMap<>();

    /** a release on GitHub with its installer */
    private static final class Release {
        final String tag;
        final String version;
        final String installerUrl;
        final long installerSize;

        Release(String tag, long installerSize) {
            this.tag = tag;
            this.version = tag.startsWith("v") ? tag.substring(1) : tag;
            this.installerUrl = DOWNLOAD_PREFIX + tag + "/" + INSTALLER;
            this.installerSize = installerSize;
        }
    }

    enum State {
        IDLE, DOWNLOADING, READY, FAILED
    }

    private static volatile State state = State.IDLE;
    private static volatile long done;
    private static volatile long total;
    private static volatile String version = "";
    private static volatile String message = "";

    private LocalUpdate() {
    }

    static JSONObject status(boolean canInstall) {
        JSONObject json = new JSONObject();
        json.put("canInstall", canInstall);
        json.put("state", state.name());
        json.put("percent", total > 0 ? Math.min(100, (int) (done * 100 / total)) : 0);
        json.put("version", version);
        json.put("message", message);
        return json;
    }

    /**
     * starts the download in the background (once)
     *
     * @param updateDir directory for the installer, from the launcher
     * @param staticResources directory of the web frontend (it contains the version of this BlockCore)
     * @param beta true: the newest release including pre-releases, false: the latest stable release
     */
    static synchronized void start(Path updateDir, Path staticResources, boolean beta) {
        if ( state == State.DOWNLOADING || state == State.READY ) {
            return;
        }
        state = State.DOWNLOADING;
        done = 0;
        total = 0;
        message = "";
        Thread thread = new Thread(() -> download(updateDir, staticResources, beta), "BlockCore update");
        thread.setDaemon(true);
        thread.start();
    }

    /**
     * the newest release on GitHub, compared with the installed version: {ok, newer, version, url, installed, started}. "ok" is false if GitHub
     * could not be reached. The answer is kept for a while (see {@link #CHECK_VALID_MILLIS}).
     *
     * @param staticResources directory of the web frontend (it contains the version of this BlockCore)
     * @param beta true: the newest release including pre-releases, false: the newest stable release
     */
    static JSONObject latest(Path staticResources, boolean beta) {
        synchronized ( CHECK_LOCK ) {
            long now = System.currentTimeMillis();
            JSONObject cached = CHECKED.get(beta);
            Long at = CHECKED_AT.get(beta);
            if ( cached != null && at != null && now - at < (cached.optBoolean("ok") ? CHECK_VALID_MILLIS : CHECK_RETRY_MILLIS) ) {
                return new JSONObject(cached.toString());
            }
            String installedText = currentVersion(staticResources);
            JSONObject json = new JSONObject();
            json.put("started", STARTED);
            json.put("installed", installedText);
            json.put("newer", false);
            try {
                Release release = findLatest(newClient(), beta);
                json.put("ok", true);
                if ( release != null ) {
                    Object[] installed = parse(installedText);
                    json.put("version", release.version);
                    json.put("url", RELEASE_PAGE + release.tag);
                    json.put("newer", installed != null && compare(parse(release.version), installed) > 0);
                }
            } catch ( Exception e ) {
                LOG.info("update check failed: {}", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
                json.put("ok", false);
            }
            CHECKED.put(beta, json);
            CHECKED_AT.put(beta, now);
            return new JSONObject(json.toString());
        }
    }

    private static HttpClient newClient() {
        return HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).connectTimeout(Duration.ofSeconds(15)).build();
    }

    /**
     * the newest release in the release feed whose installer can be downloaded (GitHub creates the release before the files are uploaded)
     *
     * @return the release or null, if there is none
     */
    private static Release findLatest(HttpClient client, boolean beta) throws IOException, InterruptedException {
        HttpResponse<String> feed =
            client.send(HttpRequest.newBuilder(URI.create(RELEASES_FEED)).timeout(Duration.ofSeconds(20)).build(), HttpResponse.BodyHandlers.ofString());
        if ( feed.statusCode() != 200 ) {
            throw new IOException("GitHub answered " + feed.statusCode());
        }
        // stable: releases without suffix (the branch next publishes "1.1.20-beta"); beta: all releases
        List<String> tags = new ArrayList<>();
        Matcher matcher = RELEASE_TAG.matcher(feed.body());
        while ( matcher.find() ) {
            Object[] version = parse(matcher.group(1));
            if ( version != null && (beta || ((String) version[3]).isEmpty()) && !tags.contains(matcher.group(1)) ) {
                tags.add(matcher.group(1));
            }
        }
        tags.sort((a, b) -> compare(parse(b), parse(a)));
        for ( int i = 0; i < tags.size() && i < 3; i++ ) {
            Release release = new Release(tags.get(i), 0);
            HttpResponse<Void> installer =
                client
                    .send(
                        HttpRequest.newBuilder(URI.create(release.installerUrl)).method("HEAD", HttpRequest.BodyPublishers.noBody()).timeout(Duration.ofSeconds(20)).build(),
                        HttpResponse.BodyHandlers.discarding());
            if ( installer.statusCode() == 200 ) {
                return new Release(release.tag, installer.headers().firstValueAsLong("Content-Length").orElse(0));
            }
        }
        return null;
    }

    private static void download(Path updateDir, Path staticResources, boolean beta) {
        try {
            HttpClient client = newClient();
            Release release = findLatest(client, beta);
            if ( release == null ) {
                throw new IOException("no release with an installer found");
            }
            Object[] installed = parse(currentVersion(staticResources));
            if ( installed != null && compare(parse(release.version), installed) <= 0 ) {
                throw new IOException("BlockCore is up to date");
            }
            String url = release.installerUrl;
            long size = release.installerSize;
            version = release.version;
            total = size;
            Files.createDirectories(updateDir);
            Path target = updateDir.resolve("BlockCore-Setup-" + version + ".exe");
            Path part = updateDir.resolve(target.getFileName() + ".part");
            HttpResponse<InputStream> answer =
                client.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMinutes(10)).build(), HttpResponse.BodyHandlers.ofInputStream());
            if ( answer.statusCode() != 200 ) {
                throw new IOException("download failed: " + answer.statusCode());
            }
            if ( total <= 0 ) {
                total = answer.headers().firstValueAsLong("Content-Length").orElse(0);
            }
            try (InputStream in = answer.body(); OutputStream out = Files.newOutputStream(part)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ( (read = in.read(buffer)) > 0 ) {
                    out.write(buffer, 0, read);
                    done += read;
                }
            }
            if ( total > 0 && Files.size(part) != total ) {
                throw new IOException("download incomplete");
            }
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
            Files.write(updateDir.resolve(PENDING_FILE), target.toAbsolutePath().toString().getBytes(StandardCharsets.UTF_8));
            state = State.READY;
            LOG.info("update {} downloaded to {}, the server stops for the installation", version, target);
            // give the browser time to show "installing", then hand over to the launcher
            Thread exit = new Thread(() -> {
                try {
                    Thread.sleep(2500);
                } catch ( InterruptedException e ) {
                    Thread.currentThread().interrupt();
                }
                System.exit(EXIT_CODE_UPDATE);
            }, "BlockCore update exit");
            exit.setDaemon(false);
            exit.start();
        } catch ( Exception e ) {
            LOG.warn("update failed", e);
            message = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            state = State.FAILED;
        }
    }

    static String currentVersion(Path staticResources) {
        try {
            String json = new String(Files.readAllBytes(staticResources.resolve("blockcore").resolve("version.json")), StandardCharsets.UTF_8);
            Matcher matcher = VERSION_JSON.matcher(json);
            return matcher.find() ? matcher.group(1) : "";
        } catch ( IOException | RuntimeException e ) {
            return "";
        }
    }

    static Path path(String directory) {
        return directory == null || directory.trim().isEmpty() ? null : Paths.get(directory.trim());
    }

    /** "1.1.20-beta" -> {1, 1, 20, "beta"}, "1.0.15" -> {1, 0, 15, ""}; null for anything else */
    static Object[] parse(String text) {
        Matcher matcher = VERSION.matcher(text == null ? "" : text.trim());
        if ( !matcher.matches() ) {
            return null;
        }
        return new Object[] {
            Integer.parseInt(matcher.group(1)), Integer.parseInt(matcher.group(2)), Integer.parseInt(matcher.group(3)), matcher.group(4) == null ? "" : matcher.group(4)
        };
    }

    /** the numbers decide; with equal numbers a stable version is newer than a pre-release */
    static int compare(Object[] a, Object[] b) {
        for ( int i = 0; i < 3; i++ ) {
            int result = Integer.compare((Integer) a[i], (Integer) b[i]);
            if ( result != 0 ) {
                return result;
            }
        }
        boolean aStable = ((String) a[3]).isEmpty();
        boolean bStable = ((String) b[3]).isEmpty();
        return aStable == bStable ? 0 : (aStable ? 1 : -1);
    }
}
