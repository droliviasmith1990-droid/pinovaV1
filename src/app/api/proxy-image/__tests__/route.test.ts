
import { GET } from '../route';
import { NextRequest } from 'next/server';

// Mock global fetch
global.fetch = jest.fn();

// Mock console.warn and console.error to avoid noise
global.console.warn = jest.fn();
global.console.error = jest.fn();

describe('GET /api/proxy-image', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('should return 400 if url is missing', async () => {
        const req = new NextRequest('http://localhost:3000/api/proxy-image');
        const res = await GET(req);
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.error).toBe('Missing url parameter');
    });

    it('should return 403 for invalid URL format', async () => {
        const req = new NextRequest('http://localhost:3000/api/proxy-image?url=invalid-url');
        const res = await GET(req);
        expect(res.status).toBe(403);
    });

    it('should return 403 for non-http/https protocols', async () => {
        const req = new NextRequest('http://localhost:3000/api/proxy-image?url=ftp://example.com/image.png');
        const res = await GET(req);
        expect(res.status).toBe(403);
    });

    it('should block internal IPs (SSRF Protection)', async () => {
        const internalUrl = 'http://127.0.0.1:8080/secret.png';
        const req = new NextRequest(`http://localhost:3000/api/proxy-image?url=${encodeURIComponent(internalUrl)}`);

        const res = await GET(req);

        expect(global.fetch).not.toHaveBeenCalled();
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.error).toBe('Invalid or unsafe URL');
    });

    it('should block cloud metadata IPs (SSRF Protection)', async () => {
        const metadataUrl = 'http://169.254.169.254/latest/meta-data/';
        const req = new NextRequest(`http://localhost:3000/api/proxy-image?url=${encodeURIComponent(metadataUrl)}`);

        const res = await GET(req);

        expect(global.fetch).not.toHaveBeenCalled();
        expect(res.status).toBe(403);
    });

    it('should allow public IPs', async () => {
        (global.fetch as jest.Mock).mockResolvedValue({
            ok: true,
            headers: new Headers({
                'content-length': '100',
                'content-type': 'image/png'
            }),
            arrayBuffer: async () => new ArrayBuffer(100)
        });

        // 8.8.8.8 is Google DNS, a public IP
        const publicUrl = 'http://8.8.8.8/image.png';
        const req = new NextRequest(`http://localhost:3000/api/proxy-image?url=${encodeURIComponent(publicUrl)}`);

        const res = await GET(req);

        expect(global.fetch).toHaveBeenCalledWith(publicUrl, expect.anything());
        expect(res.status).toBe(200);
    });
});
