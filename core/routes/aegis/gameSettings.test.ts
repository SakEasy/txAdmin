import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthedAdmin } from '@modules/WebServer/authLogic';

const game = vi.hoisted(() => ({
    settings: [] as { key: string; guarded?: boolean }[],
    posted: [] as unknown[],
    asked: [] as string[],
}));
vi.mock('@lib/got', () => ({
    default: {
        extend: () => ({
            get: (url: string) => {
                game.asked.push(url);
                return { json: async () => ({ rev: 1, cloud: false, settings: game.settings }) };
            },
            post: (_url: string, options: { json: unknown }) => ({
                json: async () => {
                    game.posted.push(options.json);
                    return { ok: true, rev: 2 };
                },
            }),
        }),
    },
}));

import { save } from './gameSettings';

const audit: string[] = [];
const dataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'aegis-route-'));
fs.mkdirSync(path.join(dataPath, 'secrets'));
fs.writeFileSync(path.join(dataPath, 'secrets', 'dev.cfg'), 'set aegis_dev_token "abc123"');
afterAll(() => fs.rmSync(dataPath, { recursive: true, force: true }));
vi.stubGlobal('txConfig', { server: { dataPath, cfgPath: 'server.cfg' } });
vi.stubGlobal('txCore', {
    fxRunner: { child: { isAlive: true, netEndpoint: 'game' } },
    cacheStore: { get: () => undefined },
    logger: { admin: { write: (name: string, action: string) => audit.push(`${name}: ${action}`) } },
});

const send = async (permissions: string[], changes: unknown[], master = false) => {
    let answer: { type: string; msg: string } | undefined;
    await save({
        admin: new AuthedAdmin({ name: 'helper', master, permissions }),
        request: { body: { changes } },
        send: (data: any) => { answer = data; },
    } as any);
    return answer!;
};

beforeEach(() => {
    audit.length = 0;
    game.posted.length = 0;
    game.asked.length = 0;
    game.settings = [
        { key: 'demo.rank', guarded: true },
        { key: 'demo.speed', guarded: false },
        { key: 'demo.unmarked' },
    ];
});

it('refuses a staff rule from a holder of aegis.settings only, and audits it', async () => {
    const answer = await send(['aegis.settings'], [{ key: 'demo.speed', value: 2 }, { key: 'demo.rank', value: 0 }]);
    expect(answer.type).toBe('error');
    expect(answer.msg).toContain('aegis.settings.permissions');
    expect(answer.msg).toContain('demo.rank');
    expect(game.posted).toEqual([]);
    expect(audit).toEqual([expect.stringMatching(/^helper: Refused .*aegis\.settings\.permissions.*demo\.rank=0$/)]);
    //Only the refused key is named, and the decision came from the game's list
    expect(`${audit[0]} ${answer.msg}`).not.toContain('demo.speed');
    expect(game.asked).toEqual(['config/schema']);
});

it('treats a reset, an unmarked setting and an unknown key the same way', async () => {
    for (const change of [{ key: 'demo.rank', unset: true }, { key: 'demo.unmarked', value: 1 }, { key: 'demo.gone', unset: true }]) {
        expect((await send(['aegis.settings'], [change])).type, change.key).toBe('error');
    }
    expect(game.posted).toEqual([]);
    expect(audit).toHaveLength(3);
});

it('lets a plain holder change an ordinary setting', async () => {
    expect((await send(['aegis.settings'], [{ key: 'demo.speed', value: 2 }])).type).toBe('success');
    expect(game.posted).toHaveLength(1);
});

it('lets the extra permission, all permissions and the master change staff rules', async () => {
    const change = [{ key: 'demo.rank', value: 60 }];
    expect((await send(['aegis.settings', 'aegis.settings.permissions'], change)).type).toBe('success');
    expect((await send(['all_permissions'], change)).type).toBe('success');
    expect((await send([], change, true)).type).toBe('success');
    expect(game.posted).toHaveLength(3);
});

it('gives nothing to the extra permission without aegis.settings', async () => {
    expect((await send(['aegis.settings.permissions'], [{ key: 'demo.speed', value: 2 }])).type).toBe('error');
    expect(game.posted).toEqual([]);
});
