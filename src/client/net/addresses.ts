// Which of a device's addresses friends can reach, and reading the ones they type.
export interface Net { name: string; address: string }

export const LAN_PORT = 7777

/** VPNs, containers, virtual machines and the mobile network: nobody on the Wi-Fi gets through those. */
const HIDDEN = /tailscale|zerotier|wireguard|hamachi|vpn|docker|virtual|vethernet|vmware|vmnet|vbox|host-only|loopback|^(lo|tun|tap|utun|wg|zt|ppp|ipsec|br-|veth|virbr|podman|lxc|cni|flannel|incus|bridge0|awdl|llw|anpi|rmnet|r_rmnet|ccmni|pdp|v4-|clat|dummy|p2p)/i
const SPOT = /^(ap|swlan|softap|wlan1|wl_ap)/i
const WIRELESS = /^wl|wi-?fi|^ath|airport/i

function rank({ name, address }: Net) {
  // A device's own hotspot gives itself the first address, or has a name of its own.
  if (SPOT.test(name) || (/\.1$/.test(address) && WIRELESS.test(name)) || address === '192.168.137.1') return 0
  return WIRELESS.test(name) ? 1 : 2
}

/** Best guess first, all of them if there are several. */
export function reachable(nets: Net[]): string[] {
  const good = nets.filter((n) => !HIDDEN.test(n.name) && /^\d+(\.\d+){3}$/.test(n.address)
    // This device, unconfigured, carrier or Tailscale (100.64/10), and the mobile translation range.
    && !/^(127\.|0\.|169\.254\.|192\.0\.0\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(n.address))
  return [...new Set(good.sort((a, b) => rank(a) - rank(b)).map((n) => n.address))]
}

/** '192.168.43.1', '192.168.43.1:7778' or the whole link as a server address, or null. */
export function parseAddress(text: string): string | null {
  const m = /^(?:http:\/\/)?((?:\d{1,3}\.){3}\d{1,3})(?::(\d{1,5}))?(?:[/?].*)?$/i.exec(text.trim())
  if (!m || m[1].split('.').some((n) => Number(n) > 255)) return null
  const port = Number(m[2] ?? LAN_PORT)
  return port > 0 && port < 65536 ? `http://${m[1]}:${port}` : null
}
