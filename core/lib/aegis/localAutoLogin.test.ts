import { expect, test } from 'vitest';
import { isLocalAutoLoginOn, isLocalAutoLoginRequest, localAutoLoginBindError } from './localAutoLogin';

const headers = {
    host: '127.0.0.1:40120',
    'sec-fetch-dest': 'document',
    'sec-fetch-site': 'none',
};
const request = (extra: object = {}, remoteAddress = '127.0.0.1', method = 'GET') => ({
    method,
    socket: { remoteAddress },
    headers: { ...headers, ...extra },
});
const accepts = (req: ReturnType<typeof request>) => isLocalAutoLoginRequest(req, 40120);

test('the switch is off unless it is exactly 1', () => {
    expect(isLocalAutoLoginOn({})).toBe(false);
    expect(isLocalAutoLoginOn({ AEGIS_LOCAL_AUTOLOGIN: '0' })).toBe(false);
    expect(isLocalAutoLoginOn({ AEGIS_LOCAL_AUTOLOGIN: 'false' })).toBe(false);
    expect(isLocalAutoLoginOn({ AEGIS_LOCAL_AUTOLOGIN: '1' })).toBe(true);
});

test('accepts a page load typed into a browser on this machine', () => {
    expect(accepts(request())).toBe(true);
    expect(accepts(request({ host: 'localhost:40120', 'sec-fetch-site': 'same-origin' }))).toBe(true);
    expect(accepts(request({ host: '[::1]:40120' }, '::1'))).toBe(true);
});

test('trusts the socket address only, whatever the headers claim', () => {
    expect(accepts(request({}, '192.168.1.20'))).toBe(false);
    expect(accepts(request({ 'x-forwarded-for': '127.0.0.1' }, '192.168.1.20'))).toBe(false);
    expect(accepts(request({}, '::ffff:192.168.1.20'))).toBe(false);
});

test('refuses requests that came through a proxy or the in-game WebPipe', () => {
    for (const name of ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'x-real-ip', 'x-txadmin-token']) {
        expect(accepts(request({ [name]: '' })), name).toBe(false);
    }
});

test('refuses other host names, so DNS rebinding gets no session', () => {
    for (const host of ['evil.example:40120', 'localhost.evil.example:40120', '127.0.0.1.nip.io:40120', '127.0.0.1:80', undefined]) {
        expect(accepts(request({ host })), String(host)).toBe(false);
    }
});

test('refuses anything but a top-level page load started by the user or the site itself', () => {
    expect(accepts(request({ 'sec-fetch-site': 'cross-site' }))).toBe(false);
    expect(accepts(request({ 'sec-fetch-site': 'same-site' }))).toBe(false);
    expect(accepts(request({ 'sec-fetch-dest': 'iframe' }))).toBe(false);
    expect(accepts(request({ 'sec-fetch-dest': 'empty' }))).toBe(false);
    expect(accepts(request({ 'sec-fetch-dest': undefined, 'sec-fetch-site': undefined }))).toBe(false);
    expect(accepts(request({}, '127.0.0.1', 'POST'))).toBe(false);
});

test('refuses the self-redirect of a legacy page, which another site can trigger', () => {
    const from = (path: string) => request({ 'sec-fetch-site': 'same-origin', referer: `http://127.0.0.1:40120${path}` });
    expect(accepts(from('/legacy/cfgEditor'))).toBe(false);
    expect(accepts(from('/legacy/adminManager?x=1'))).toBe(false);
    expect(accepts(from('/admins'))).toBe(true);
});

test('the switch only starts on a loopback bind', () => {
    expect(localAutoLoginBindError(false, undefined)).toBeUndefined();
    expect(localAutoLoginBindError(false, '0.0.0.0')).toBeUndefined();
    expect(localAutoLoginBindError(true, '127.0.0.1')).toBeUndefined();
    expect(localAutoLoginBindError(true, '::1')).toBeUndefined();
    for (const netInterface of [undefined, '0.0.0.0', '::', '192.168.1.20', '127.0.0.1.nip.io']) {
        expect(localAutoLoginBindError(true, netInterface), String(netInterface)).toMatch(/AEGIS_LOCAL_AUTOLOGIN/);
    }
});
