package com.islandshooter.game;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.util.Base64;
import android.webkit.WebView;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import fi.iki.elonen.NanoWSD.WebSocketFrame;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;

/** Hosting on this phone's Wi-Fi or hotspot, and finding others who do. The page's side is src/client/net/native.ts. */
@CapacitorPlugin(name = "Lan", permissions = @Permission(alias = "lan", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }))
public class LanPlugin extends Plugin {
    private static final int BEACON_PORT = 47777;
    /** Frames that arrive within this many ms go to the page together. */
    private static final int GATHER_MS = 4;

    private final ScheduledExecutorService work = Executors.newSingleThreadScheduledExecutor();
    private final Object gate = new Object();
    private JSArray gathered = new JSArray();
    private boolean watching = false;
    private LanServer server = null;
    private ScheduledFuture<?> caller = null;
    private volatile DatagramSocket ear = null;
    private WifiManager.MulticastLock lock = null;

    private void emit(JSObject event) {
        synchronized (gate) {
            gathered.put(event);
            if (gathered.length() > 1) return;
        }
        work.schedule(() -> {
            JSObject out = new JSObject();
            synchronized (gate) {
                out.put("list", gathered);
                gathered = new JSArray();
            }
            notifyListeners("lan", out);
        }, GATHER_MS, TimeUnit.MILLISECONDS);
    }

    /** From Android 17 on, the local network needs the player's yes. */
    private boolean allowed() {
        return Build.VERSION.SDK_INT < 37 || getPermissionState("lan") == PermissionState.GRANTED;
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        if (!allowed()) call.reject("Yeet needs the Nearby devices permission to play on this Wi-Fi. Allow it in the phone's settings.");
        else if (call.getMethodName().equals("start")) start(call);
        else search(call);
    }

    private static List<InterfaceAddress> networks() {
        List<InterfaceAddress> all = new ArrayList<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
                if (n.isUp() && !n.isLoopback())
                    for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getAddress() instanceof Inet4Address) all.add(a);
        } catch (SocketException e) { /* none, then */ }
        return all;
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!allowed()) {
            requestPermissionForAlias("lan", call, "asked");
            return;
        }
        end();
        for (int port = 7777; server == null && port < 7787; port++) {
            LanServer s = new LanServer(port, getContext().getAssets(), this::emit);
            try {
                // The room drops silent players itself; without a limit here, a vanished phone would keep its thread.
                s.start(30_000, true);
                server = s;
            } catch (IOException e) { /* taken: try the next */ }
        }
        if (server == null) {
            call.reject("No free port to host on.");
            return;
        }
        JSArray nets = new JSArray();
        for (InterfaceAddress a : networks()) {
            JSObject net = new JSObject();
            try {
                net.put("name", NetworkInterface.getByInetAddress(a.getAddress()).getName());
            } catch (SocketException | NullPointerException e) {
                continue;
            }
            net.put("address", a.getAddress().getHostAddress());
            nets.put(net);
        }
        JSObject out = new JSObject();
        out.put("port", server.getListeningPort());
        out.put("nets", nets);
        call.resolve(out);
    }

    private void end() {
        if (caller != null) caller.cancel(false);
        caller = null;
        if (server == null) return;
        server.end();
        server = null;
    }

    @PluginMethod
    public void stop(PluginCall call) {
        end();
        call.resolve();
    }

    /** Calls the room out on every network, once a second, and sends newcomers at '/' to it. */
    @PluginMethod
    public void announce(PluginCall call) {
        JSObject info = call.getObject("call");
        if (server == null || info == null) {
            call.resolve();
            return;
        }
        server.code = info.getString("code");
        info.put("port", server.getListeningPort());
        byte[] text = info.toString().getBytes(StandardCharsets.UTF_8);
        if (caller != null) caller.cancel(false);
        caller = work.scheduleWithFixedDelay(() -> {
            try (DatagramSocket out = new DatagramSocket()) {
                out.setBroadcast(true);
                for (InterfaceAddress a : networks()) {
                    if (a.getBroadcast() == null) continue;
                    try {
                        out.send(new DatagramPacket(text, text.length, a.getBroadcast(), BEACON_PORT));
                    } catch (IOException e) { /* one network refusing must not keep the others from hearing it */ }
                }
            } catch (SocketException e) { /* next second */ }
        }, 0, 1000, TimeUnit.MILLISECONDS);
        call.resolve();
    }

    @PluginMethod
    public void answer(PluginCall call) {
        if (server != null) server.answer(call.getInt("id", 0), call.getObject("answer"));
        call.resolve();
    }

    /** [socket, text, base64] to send, with one of the two null, or [socket, code, reason] to close. */
    @PluginMethod
    public void frames(PluginCall call) throws JSONException {
        JSONArray list = call.getArray("list");
        LanServer s = server;
        for (int n = 0; s != null && n < list.length(); n++) {
            JSONArray f = list.getJSONArray(n);
            WebSocketFrame frame;
            if (f.get(1) instanceof Number) frame = LanServer.closing(f.getInt(1), f.getString(2));
            else if (f.isNull(1)) frame = new WebSocketFrame(WebSocketFrame.OpCode.Binary, true, Base64.decode(f.getString(2), Base64.DEFAULT));
            else frame = new WebSocketFrame(WebSocketFrame.OpCode.Text, true, f.getString(1).getBytes(StandardCharsets.UTF_8));
            s.send(f.getInt(0), frame);
        }
        call.resolve();
    }

    /** Listens for others calling. */
    @PluginMethod
    public void search(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
        if (on && !allowed()) {
            requestPermissionForAlias("lan", call, "asked");
            return;
        }
        deaf();
        if (on) {
            // Without this the Wi-Fi chip drops broadcasts to save power.
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            lock = wifi.createMulticastLock("yeet");
            lock.acquire();
            new Thread(this::listen, "lan-ear").start();
        }
        call.resolve();
    }

    private void listen() {
        try (DatagramSocket s = new DatagramSocket(null)) {
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(BEACON_PORT));
            ear = s;
            DatagramPacket p = new DatagramPacket(new byte[512], 512);
            while (true) {
                p.setLength(512);
                s.receive(p);
                InetAddress from = p.getAddress();
                JSObject e = new JSObject();
                e.put("t", "beacon");
                e.put("address", from.getHostAddress());
                e.put("text", new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8));
                emit(e);
            }
        } catch (IOException e) { /* closed by deaf(), or the port is taken: typing the address still works */ }
    }

    private void deaf() {
        DatagramSocket s = ear;
        ear = null;
        if (s != null) s.close();
        if (lock != null && lock.isHeld()) lock.release();
        lock = null;
    }

    /** The room lives in the page: when that is loaded again, it is gone. Not in load(), after which the bridge forgets listeners. */
    @Override
    protected void handleOnStart() {
        if (watching) return;
        watching = true;
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageStarted(WebView view) {
                execute(() -> {
                    end();
                    deaf();
                });
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        end();
        deaf();
        work.shutdownNow();
    }
}
