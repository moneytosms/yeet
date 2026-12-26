# Multiplayer design

**Verdict:** Use one authoritative simulation in a small native host process, with WebSocket transport shared by native and browser clients.

**LAN first:** host on laptop or phone; join by QR/code, with direct IP entry as fallback.

**Solo:** run that same server simulation locally and connect the player client plus bot clients to it.

**Internet:** add a hosted relay/room server later; do not make peer hosting depend on public inbound ports.

## Comparison

| Option | LAN host / join | Internet | Fit |
|---|---|---|---|
| Native host + WebSocket | Laptop can listen on LAN; native phone may host with platform permission and lifecycle constraints. QR gives address; mDNS can advertise service. | Needs port forwarding or relay/tunnel. | **Recommend.** Simple protocol; browser compatible. |
| Browser page as host | Browser page alone cannot be a general listening server; a WebSocket server still must run in native code or elsewhere. | Hosted server required. | Browser as client only. |
| WebRTC data channels | Peer connections can work locally without internet if peers exchange offers/answers/candidates by QR/manual channel; no built-in discovery or signaling. | Signaling plus STUN; TURN relay when direct ICE fails. | Useful later for client-to-host paths, added complexity. |
| Godot high-level multiplayer | ENet works for native UDP; WebSocket/WebRTC peers cover web-oriented paths but create transport differences. | ENet needs reachable UDP or relay; WebRTC needs signaling and potentially TURN. | Good if Godot engine/editor workflow is preferred; web and native transport parity needs proof. |
| Colyseus / Cloudflare DO | Server still has to run on a reachable host for LAN. | Managed centralized rooms. Colyseus framework is MIT/free to self-host; Cloud starts $15/month/location, no free tier. Cloudflare DO usage is metered; Workers Free is limited to SQLite-backed DOs. | Hosted option, not LAN-hosting substitute. |
| Tailscale | Can route peers through a private tailnet, but each friend must join/share access. | Fallback for a small trusted group; Personal plan currently allows 6 users, so not enough for 10 friends. | Recovery path only. |

## Details

### Host and discovery

A web page is not itself a TCP/UDP listener. A laptop host should launch a small native server process bound to a LAN interface and expose a WebSocket endpoint; the web build connects as a client. A Capacitor shell does not automatically provide an inbound server: this would require a native plugin/server implementation. Tauri can bundle a native sidecar, which can own the listener. [Capacitor native plugin guide](https://capacitorjs.com/docs/plugins), [Tauri sidecar guide](https://v2.tauri.app/develop/sidecar/)

Show a QR code containing a short-lived room token and LAN URL; provide a short room code for hosted signaling or manual fallback. mDNS/Bonjour can advertise a service, but browser support and permissions vary, so it must not be the sole join method. Apple says local-network apps need `NSLocalNetworkUsageDescription`; Bonjour use also requires declared service types. [Apple local-network privacy](https://developer.apple.com/documentation/BundleResources/Information-Property-List/NSLocalNetworkUsageDescription), [Bonjour](https://developer.apple.com/bonjour/)

On iOS, local network access prompts apply to direct unicast and Bonjour; request only after the player taps Host/Join. [Apple WWDC local network privacy](https://developer.apple.com/videos/play/wwdc2020/10110/). A native host must also stay alive while hosting; background suspension behavior is platform-specific and **UNVERIFIED** for the proposed stack.

### Browser security and network reality

HTTPS pages normally cannot open insecure `ws://` connections, but current Chrome guidance exempts syntactically local WebSocket destinations (private IP literals, `.local`, localhost) from mixed-content blocking and gates them with Local Network Access permission. LNA requires a secure top-level context and a user gesture; Chrome 142 began rollout of the permission prompt. Use HTTPS for the game page and handle denial with a clear fallback. [Chrome LNA guide](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access), [Chrome rollout](https://developer.chrome.com/blog/local-network-access?hl=en), [MDN secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)

mDNS resolves names; QR/code only communicates the host endpoint and credential. Neither bypasses Wi-Fi client isolation, VLAN rules, captive portals, or firewall filtering. Isolated clients cannot communicate directly or use L2 discovery; campus/hotspot Wi-Fi may therefore require an internet relay or a personal hotspot with isolation disabled. [Meraki isolation behavior](https://documentation.meraki.com/Wireless/Operate_and_Maintain/How_Tos/Firewall_and_Traffic_Shaping/Wireless_Client_Isolation)

WebRTC data channels are transport, not matchmaking: peers need a signaling channel to exchange SDP and ICE candidates. On LAN, host-local candidates can connect without internet if signaling is handled locally (QR/manual transfer or local WebSocket). Across NAT, STUN helps discover candidates, but TURN is needed when direct paths fail; TURN means relay bandwidth and service cost. [MDN WebRTC connectivity](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Connectivity), [MDN signaling](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling)

### Engine and services

Godot's stable high-level API lists ENet, WebSocket, and WebRTC multiplayer peers; Android exports require the Internet permission. ENet is not the browser transport, so abstract gameplay messages above a transport interface if browser delivery is a hard requirement. [Godot high-level multiplayer](https://docs.godotengine.org/en/stable/tutorials/networking/high_level_multiplayer.html)

Colyseus is a standard Node.js authoritative room server and can be self-hosted for free; its managed hosting page currently says from $15/month per location and no free tier. [Colyseus pricing](https://colyseus.io/pricing/). Cloudflare Durable Objects support WebSockets, but are metered; Workers Free only permits SQLite-backed DOs, so model expected messages/duration before choosing it. [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/). **Rivet current multiplayer hosting free-tier limits: UNVERIFIED.**

Tailscale is a practical fallback for trusted tech-savvy friends, but requires app/account setup and is not one-click game discovery. Its current Personal pricing page lists up to six users. [Tailscale pricing](https://tailscale.com/pricing?plan=personal)

### Shooter netcode

Use an authoritative host simulation. Clients send timestamped inputs; host validates movement, firing, collisions, and damage. Predict only the local player's movement, then reconcile to host snapshots; interpolate remote players behind real time. For hitscan, retain a bounded history of player transforms and rewind to the shooter's reported shot time within a strict maximum window. These are standard patterns; exact tuning below is a starting design, not a sourced universal optimum.

Start at 30 simulation ticks/second and 20 snapshot updates/second; use sequenced unreliable movement snapshots plus reliable events for join/leave, round state, and inventory. Measure on target phones and LAN before raising rates. For 2–10 players, avoid lockstep: latency and packet loss should not stall everyone. Bots execute the same input interface as humans inside the authoritative simulation, so solo uses the same match rules and replication path.

## Risks

- Mobile OS backgrounding can stop a phone-hosted match; laptop host is the dependable first target. Phone-host lifecycle needs a device test.
- LAN browser joins are subject to browser permission prompts and compatibility; native clients avoid the browser LNA layer but still need OS local-network permission.
- Client isolation defeats direct LAN host discovery and connection; offer hosted relay as fallback.
- Internet play needs deployment, abuse controls, and relay bandwidth. No reviewed free tier guarantees production service.
