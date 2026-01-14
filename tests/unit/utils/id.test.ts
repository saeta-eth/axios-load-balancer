import { generateTargetId } from '../../../src/utils/id';

describe('generateTargetId', () => {
  it('should generate ID from hostname and default port for http', () => {
    const id = generateTargetId('http://example.com');
    expect(id).toBe('example.com:80');
  });

  it('should generate ID from hostname and default port for https', () => {
    const id = generateTargetId('https://example.com');
    expect(id).toBe('example.com:443');
  });

  it('should include custom port in ID', () => {
    const id = generateTargetId('http://example.com:8080');
    expect(id).toBe('example.com:8080');
  });

  it('should include path hash for non-root paths', () => {
    const id = generateTargetId('http://example.com/api/v1');
    expect(id).toMatch(/^example\.com:80-[a-z0-9]+$/);
  });

  it('should generate consistent IDs for the same URL', () => {
    const id1 = generateTargetId('http://example.com/api');
    const id2 = generateTargetId('http://example.com/api');
    expect(id1).toBe(id2);
  });

  it('should generate different IDs for different paths', () => {
    const id1 = generateTargetId('http://example.com/api/v1');
    const id2 = generateTargetId('http://example.com/api/v2');
    expect(id1).not.toBe(id2);
  });

  it('should handle invalid URLs with fallback', () => {
    const id = generateTargetId('not-a-valid-url');
    expect(id).toMatch(/^target-[a-z0-9]+$/);
  });
});
