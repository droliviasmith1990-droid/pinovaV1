import ipaddr from 'ipaddr.js';
import dns from 'dns';
import { promisify } from 'util';

const lookup = promisify(dns.lookup);

/**
 * Validates if a URL is safe to fetch (prevents SSRF).
 * Checks if the hostname resolves to a public IP address.
 */
export async function isSafeUrl(url: string): Promise<boolean> {
    try {
        const parsedUrl = new URL(url);

        // Only allow http/https
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            return false;
        }

        const hostname = parsedUrl.hostname;

        // If hostname is an IP literal, validate directly
        if (ipaddr.isValid(hostname)) {
            return isPublicIp(hostname);
        }

        // Resolve hostname to IP
        const { address } = await lookup(hostname);

        // Check if resolved IP is public
        return isPublicIp(address);

    } catch (error) {
        console.error('SSRF Validation Error:', error);
        return false;
    }
}

/**
 * Checks if an IP address is public and safe to access.
 * Blocks private ranges, loopback, and link-local addresses.
 */
function isPublicIp(ip: string): boolean {
    if (!ipaddr.isValid(ip)) {
        return false;
    }

    const addr = ipaddr.parse(ip);

    // Check for IPv4 mapped IPv6 addresses
    if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) {
        const ipv4 = (addr as ipaddr.IPv6).toIPv4Address();
        return isPublicIPv4(ipv4);
    }

    if (addr.kind() === 'ipv4') {
        return isPublicIPv4(addr as ipaddr.IPv4);
    }

    if (addr.kind() === 'ipv6') {
        return isPublicIPv6(addr as ipaddr.IPv6);
    }

    return false;
}

function isPublicIPv4(addr: ipaddr.IPv4): boolean {
    // Check ranges manually or use range() method
    const range = addr.range();

    // Safe ranges: 'unicast' (public)
    // Unsafe ranges: 'loopback', 'private', 'linkLocal', 'carrierGradeNat', etc.

    // ipaddr.js ranges for IPv4:
    // unicast, loopback, private, carrierGradeNat, linkLocal, broadcast, reserved, multicast

    // We only want 'unicast' generally, but let's be explicit about what we block
    const unsafeRanges = [
        'loopback',         // 127.0.0.0/8
        'private',          // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
        'carrierGradeNat',  // 100.64.0.0/10
        'linkLocal',        // 169.254.0.0/16
        'reserved',         // 0.0.0.0/8, 240.0.0.0/4, etc
        'multicast',        // 224.0.0.0/4
        'broadcast'         // 255.255.255.255
    ];

    if (unsafeRanges.includes(range)) {
        return false;
    }

    return true;
}

function isPublicIPv6(addr: ipaddr.IPv6): boolean {
    const range = addr.range();

    // ipaddr.js ranges for IPv6:
    // unicast, unspecified, linkLocal, multicast, loopback, uniqueLocal, ipv4Mapped, rfc6145, rfc6052, 6to4, teredo

    const unsafeRanges = [
        'unspecified', // ::
        'loopback',    // ::1
        'linkLocal',   // fe80::/10
        'uniqueLocal', // fc00::/7 (local private)
        'multicast',
        'ipv4Mapped',  // Handled before, but if we get here it's unsafe
        'discard',
        'reserved'
    ];

    if (unsafeRanges.includes(range)) {
        return false;
    }

    return true;
}
