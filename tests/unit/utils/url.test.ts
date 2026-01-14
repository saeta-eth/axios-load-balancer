import type { InternalAxiosRequestConfig } from 'axios';
import { rewriteBaseURL, rewriteAbsoluteURL, extractPathAndQuery } from '../../../src/utils/url';

describe('rewriteBaseURL', () => {
  it('should set baseURL to target URL', () => {
    const config = { url: '/api/users' } as InternalAxiosRequestConfig;
    rewriteBaseURL(config, 'http://server1.example.com');
    expect(config.baseURL).toBe('http://server1.example.com');
  });

  it('should remove trailing slashes from target', () => {
    const config = { url: '/api/users' } as InternalAxiosRequestConfig;
    rewriteBaseURL(config, 'http://server1.example.com/');
    expect(config.baseURL).toBe('http://server1.example.com');
  });

  it('should remove multiple trailing slashes', () => {
    const config = { url: '/api/users' } as InternalAxiosRequestConfig;
    rewriteBaseURL(config, 'http://server1.example.com///');
    expect(config.baseURL).toBe('http://server1.example.com');
  });
});

describe('rewriteAbsoluteURL', () => {
  it('should join target URL with relative path', () => {
    const config = { url: '/api/users' } as InternalAxiosRequestConfig;
    rewriteAbsoluteURL(config, 'http://server1.example.com');
    expect(config.url).toBe('http://server1.example.com/api/users');
    expect(config.baseURL).toBeUndefined();
  });

  it('should handle path without leading slash', () => {
    const config = { url: 'api/users' } as InternalAxiosRequestConfig;
    rewriteAbsoluteURL(config, 'http://server1.example.com');
    expect(config.url).toBe('http://server1.example.com/api/users');
  });

  it('should handle empty path', () => {
    const config = { url: '' } as InternalAxiosRequestConfig;
    rewriteAbsoluteURL(config, 'http://server1.example.com');
    expect(config.url).toBe('http://server1.example.com');
  });

  it('should replace origin for absolute URLs', () => {
    const config = { url: 'http://original.example.com/api/users?foo=bar' } as InternalAxiosRequestConfig;
    rewriteAbsoluteURL(config, 'http://server1.example.com');
    expect(config.url).toBe('http://server1.example.com/api/users?foo=bar');
  });

  it('should remove trailing slash from target', () => {
    const config = { url: '/api/users' } as InternalAxiosRequestConfig;
    rewriteAbsoluteURL(config, 'http://server1.example.com/');
    expect(config.url).toBe('http://server1.example.com/api/users');
  });
});

describe('extractPathAndQuery', () => {
  it('should extract path and query from absolute URL', () => {
    const result = extractPathAndQuery('http://example.com/api/users?page=1');
    expect(result).toBe('/api/users?page=1');
  });

  it('should include hash fragment', () => {
    const result = extractPathAndQuery('http://example.com/page#section');
    expect(result).toBe('/page#section');
  });

  it('should return relative path as-is', () => {
    const result = extractPathAndQuery('/api/users');
    expect(result).toBe('/api/users');
  });
});
