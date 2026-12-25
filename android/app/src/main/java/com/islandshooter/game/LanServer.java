package com.islandshooter.game;

import android.content.res.AssetManager;
import com.getcapacitor.JSObject;
import fi.iki.elonen.NanoWSD;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

/** The phone's twin of electron/host.cjs: the packaged game over HTTP, and sockets whose frames the page answers. */
class LanServer extends NanoWSD {
    /** Tells the others that the host ended it; src/client/net/net.ts knows it. */
    static final int CLOSE_HOST = 4001;
    private static final int CLOSE_LEAVE = 4000;
    private static final int SOCKETS_MAX = 32;
    private static final int BODY_MAX = 4096;
    /** A client this many frames behind is gone or hopeless: cut it, it can come back. */
    private static final int BEHIND_MAX = 120;
    private static final Map<String, String> TYPES = Map.ofEntries(
        Map.entry("html", "text/html; charset=utf-8"), Map.entry("js", "text/javascript"), Map.entry("css", "text/css"),
        Map.entry("json", "application/json"), Map.entry("webp", "image/webp"), Map.entry("png", "image/png"),
        Map.entry("svg", "image/svg+xml"), Map.entry("glb", "model/gltf-binary"), Map.entry("m4a", "audio/mp4"),
        Map.entry("woff2", "font/woff2"), Map.entry("wasm", "application/wasm"), Map.entry("txt", "text/plain; charset=utf-8"));

    private final AssetManager assets;
    private final Consumer<JSObject> emit;
    private final AtomicInteger next = new AtomicInteger(1);
    private final Map<Integer, Client> clients = new ConcurrentHashMap<>();
    private final Map<Integer, CompletableFuture<JSObject>> waiting = new ConcurrentHashMap<>();
    /** The room people at '/' are sent to. */
    volatile String code = null;

    LanServer(int port, AssetManager assets, Consumer<JSObject> emit) {
        super("0.0.0.0", port);
        this.assets = assets;
        this.emit = emit;
    }

    @Override
    protected ClientHandler createClientHandler(Socket socket, InputStream in) {
        try {
            socket.setTcpNoDelay(true);
        } catch (SocketException e) { /* already closed: the handler finds out */ }
        return super.createClientHandler(socket, in);
    }

    private static JSObject event(String type, int id) {
        JSObject e = new JSObject();
        e.put("t", type);
        e.put("id", id);
        return e;
    }

    private static JSObject ask(IHTTPSession s, String body) {
        JSObject a = new JSObject();
        String query = s.getQueryParameterString();
        a.put("method", s.getMethod().name());
        a.put("url", s.getUri() + (query == null || query.isEmpty() ? "" : "?" + query));
        a.put("host", s.getHeaders().getOrDefault("host", ""));
        // Missing for tools; a browser always says where a page came from.
        String origin = s.getHeaders().get("origin");
        a.put("origin", origin == null ? JSObject.NULL : origin);
        a.put("body", body);
        return a;
    }

    @Override
    protected Response serveHttp(IHTTPSession s) {
        String path = s.getUri();
        if (path.startsWith("/api/")) return forward(s);
        if (s.getMethod() != Method.GET && s.getMethod() != Method.HEAD) return text(Response.Status.METHOD_NOT_ALLOWED, "");
        // Typing the bare address is enough: there is one room here.
        String room = code, query = s.getQueryParameterString();
        if (path.equals("/") && room != null && !s.getParameters().containsKey("room")) {
            Response to = text(Response.Status.TEMPORARY_REDIRECT, "");
            to.addHeader("Location", "/?" + (query == null || query.isEmpty() ? "" : query + "&") + "room=" + room);
            to.addHeader("Cache-Control", "no-store");
            return to;
        }
        return file(path.equals("/") ? "/index.html" : path);
    }

    private Response file(String path) {
        String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1).toLowerCase());
        if (type == null || path.contains("..") || path.contains("\\") || path.contains("//")) return text(Response.Status.NOT_FOUND, "not found");
        try {
            InputStream in = assets.open("public" + path, AssetManager.ACCESS_STREAMING);
            // Asset streams know their whole length.
            Response r = newFixedLengthResponse(Response.Status.OK, type, in, in.available());
            // Names in assets/ change with their content.
            r.addHeader("Cache-Control", path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : type.startsWith("text/html") ? "no-store" : "public, max-age=600");
            r.addHeader("X-Content-Type-Options", "nosniff");
            r.addHeader("X-Frame-Options", "DENY");
            return r;
        } catch (IOException e) {
            return text(Response.Status.NOT_FOUND, "not found");
        }
    }

    /** Models and sounds are packed already, and squeezing them again costs the host its frames. */
    @Override
    protected boolean useGzipWhenAccepted(Response r) {
        return false;
    }

    private static Response text(Response.IStatus status, String body) {
        return newFixedLengthResponse(status, MIME_PLAINTEXT, body);
    }

    private Response forward(IHTTPSession s) {
        int id = next.getAndIncrement();
        CompletableFuture<JSObject> answer = new CompletableFuture<>();
        try {
            int size = Integer.parseInt(s.getHeaders().getOrDefault("content-length", "0"));
            if (size < 0 || size > BODY_MAX) return text(Response.Status.PAYLOAD_TOO_LARGE, "too large");
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            byte[] part = new byte[1024];
            for (int n; body.size() < size && (n = s.getInputStream().read(part, 0, Math.min(part.length, size - body.size()))) > 0; ) body.write(part, 0, n);
            waiting.put(id, answer);
            JSObject e = event("ask", id);
            e.put("ask", ask(s, new String(body.toByteArray(), StandardCharsets.UTF_8)));
            emit.accept(e);
            JSObject a = answer.get(5, TimeUnit.SECONDS);
            int status = a.getInteger("status", 500);
            Response r = newFixedLengthResponse(status(status), MIME_PLAINTEXT, a.getString("body", ""));
            JSObject headers = a.getJSObject("headers", new JSObject());
            for (java.util.Iterator<String> names = headers.keys(); names.hasNext(); ) {
                String name = names.next();
                if (name.equalsIgnoreCase("content-type")) r.setMimeType(headers.getString(name));
                else r.addHeader(name, headers.getString(name));
            }
            return r;
        } catch (Exception e) {
            return text(Response.Status.INTERNAL_ERROR, "no answer");
        } finally {
            waiting.remove(id);
        }
    }

    private static Response.IStatus status(int code) {
        return new Response.IStatus() {
            @Override public String getDescription() { return code + " " + (code < 400 ? "OK" : "Refused"); }
            @Override public int getRequestStatus() { return code; }
        };
    }

    void answer(int id, JSObject answer) {
        CompletableFuture<JSObject> to = waiting.get(id);
        if (to != null) to.complete(answer);
    }

    @Override
    protected WebSocket openWebSocket(IHTTPSession s) {
        return new Client(s);
    }

    void send(int id, WebSocketFrame frame) {
        Client c = clients.get(id);
        if (c != null) c.queue(frame);
    }

    static WebSocketFrame closing(int code, String reason) {
        byte[] why = reason.getBytes(StandardCharsets.UTF_8), all = new byte[why.length + 2];
        all[0] = (byte) (code >> 8);
        all[1] = (byte) code;
        System.arraycopy(why, 0, all, 2, why.length);
        return new WebSocketFrame(WebSocketFrame.OpCode.Close, true, all);
    }

    /** Says goodbye to everyone, then closes. */
    void end() {
        code = null;
        List<Client> left = List.copyOf(clients.values());
        clients.clear();
        for (Client c : left) c.queue(closing(CLOSE_HOST, "host left"));
        for (Client c : left) c.finish();
        stop();
    }

    private class Client extends WebSocket {
        private final int id = next.getAndIncrement();
        private final IHTTPSession session;
        private final BlockingQueue<WebSocketFrame> out = new LinkedBlockingQueue<>(BEHIND_MAX);
        /** Its own writer, so that one bad connection does not hold up the others. */
        private final Thread writer = new Thread(this::write, "lan-writer");

        Client(IHTTPSession session) {
            super(session);
            this.session = session;
        }

        private void write() {
            try {
                while (true) {
                    WebSocketFrame frame = out.take();
                    sendFrame(frame);
                    if (frame.getOpCode() == WebSocketFrame.OpCode.Close) return;
                }
            } catch (IOException | InterruptedException e) {
                over(1006);
            }
        }

        void queue(WebSocketFrame frame) {
            if (!out.offer(frame)) over(1006);
        }

        void finish() {
            try {
                writer.join(300);
            } catch (InterruptedException e) { /* closing anyway */ }
        }

        /** The page hears of it once. */
        private void over(int code) {
            writer.interrupt();
            if (clients.remove(id) == null) return;
            JSObject e = event("gone", id);
            e.put("code", code);
            emit.accept(e);
        }

        @Override
        protected void onOpen() {
            if (clients.size() >= SOCKETS_MAX || !session.getUri().matches("/api/rooms/[^/]+/ws")) {
                try {
                    sendFrame(closing(1013, "busy"));
                } catch (IOException e) { /* gone already */ }
                return;
            }
            clients.put(id, this);
            writer.start();
            JSObject e = event("open", id);
            e.put("ask", ask(session, ""));
            emit.accept(e);
        }

        @Override
        protected void onMessage(WebSocketFrame frame) {
            if (!clients.containsKey(id)) return;
            JSObject e = event("data", id);
            e.put("data", frame.getOpCode() == WebSocketFrame.OpCode.Text ? frame.getTextPayload() : "");
            emit.accept(e);
        }

        /** The library knows no codes of our own; the only one a client sends is the deliberate leave. */
        @Override
        protected void onClose(WebSocketFrame.CloseCode code, String reason, boolean byRemote) {
            over(code == null ? CLOSE_LEAVE : code.getValue());
        }

        @Override
        protected void onPong(WebSocketFrame frame) {}

        @Override
        protected void onException(IOException e) {
            over(1006);
        }
    }
}
