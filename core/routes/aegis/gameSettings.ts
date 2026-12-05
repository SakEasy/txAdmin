const modulename = 'WebServer:AegisGameSettings';
import fsp from 'node:fs/promises';
import path from 'node:path';
import got from '@lib/got';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { mergeSlideValues, parseDevToken, parseSlideDefaults, slideSaveSchema } from '@lib/aegis/gameSettings';
import type { ApiToastResp } from '@shared/genericApiTypes';
import type { AegisGameSettingsResp } from '@shared/aegisApiTypes';
const console = consoleFactory(modulename);

const PERMISSION = 'aegis.settings';
const NO_PERMISSION = 'You don\'t have permission to manage game settings.';
const SLIDE_CONFIG = 'resources/[aegis]/Aegis/modules/basic/control/server/config.lua';


/**
 * The running server's Aegis dev API. The token stays on this side, the browser never sees it.
 * Only servers with a dev token and integrity checks off answer on it.
 */
const getGameApi = async () => {
    const dataPath = txConfig.server.dataPath;
    const child = txCore.fxRunner.child;
    if (!dataPath || !child?.isAlive) throw new Error('The game server is not running.');
    const cfg = await fsp.readFile(path.join(dataPath, 'secrets', 'dev.cfg'), 'utf8').catch(() => '');
    const token = parseDevToken(cfg);
    if (!token) throw new Error('This server has no Aegis dev token, so its settings cannot be managed here.');
    return {
        dataPath,
        api: got.extend({
            prefixUrl: `http://${child.netEndpoint}/Aegis`,
            headers: { 'x-aegis-dev': token },
            retry: { limit: 0 },
        }),
    };
};


export async function get(ctx: AuthedCtx) {
    const send = (data: AegisGameSettingsResp) => ctx.send(data);
    if (!ctx.admin.testPermission(PERMISSION, modulename)) return send({ error: NO_PERMISSION });

    try {
        const { api, dataPath } = await getGameApi();
        const defaults = parseSlideDefaults(await fsp.readFile(path.join(dataPath, SLIDE_CONFIG), 'utf8'));
        const state = await api.get('config').json<{ values: Record<string, unknown> }>();
        return send({ defaults, ...mergeSlideValues(defaults, state.values) });
    } catch (error) {
        return send({ error: (error as Error).message });
    }
}


export async function save(ctx: AuthedCtx) {
    const send = (type: ApiToastResp['type'], msg: string) => ctx.send<ApiToastResp>({ type, msg });
    if (!ctx.admin.testPermission(PERMISSION, modulename)) return send('error', NO_PERMISSION);

    const body = slideSaveSchema.safeParse(ctx.request.body);
    if (!body.success) {
        const issue = body.error.issues[0];
        return send('error', `Invalid value ${issue.path.join('.')}: ${issue.message}`);
    }
    const entries = Object.entries(body.data);
    if (!entries.length) return send('info', 'Nothing to save.');

    const saved: string[] = [];
    try {
        const { api } = await getGameApi();
        for (const [field, value] of entries) {
            const resp = await api.post('config', { json: { key: `control.slide.${field}`, value } })
                .json<{ ok: boolean; err?: string }>();
            if (!resp.ok) throw new Error(`The game refused ${field}: ${resp.err ?? 'unknown reason'}.`);
            saved.push(`${field}=${value}`);
        }
        return send('success', 'Saved to the running server.');
    } catch (error) {
        console.error(`Failed to save game settings: ${(error as Error).message}`);
        const partial = saved.length ? ` Already saved: ${saved.join(', ')}.` : '';
        return send('error', (error as Error).message + partial);
    } finally {
        if (saved.length) ctx.admin.logAction(`Changed Slide settings: ${saved.join(', ')}`);
    }
}
