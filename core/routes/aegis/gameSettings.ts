const modulename = 'WebServer:AegisGameSettings';
import fsp from 'node:fs/promises';
import path from 'node:path';
import got from '@lib/got';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { describeChanges, parseDevToken, saveSchema } from '@lib/aegis/gameSettings';
import type { ApiToastResp } from '@shared/genericApiTypes';
import { guardedKeys } from '@shared/aegisSettings';
import { AEGIS_STAFF_RULES_PERMISSION, type AegisChange, type AegisGameSettingsResp, type AegisSetting } from '@shared/aegisApiTypes';
const console = consoleFactory(modulename);

const PERMISSION = 'aegis.settings';
const NO_PERMISSION = 'You don\'t have permission to manage game settings.';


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
    return got.extend({
        prefixUrl: `http://${child.netEndpoint}/Aegis`,
        headers: { 'x-aegis-dev': token },
        retry: { limit: 0 },
    });
};


export async function get(ctx: AuthedCtx) {
    const send = (data: AegisGameSettingsResp) => ctx.send(data);
    if (!ctx.admin.testPermission(PERMISSION, modulename)) return send({ error: NO_PERMISSION });

    try {
        const api = await getGameApi();
        const schema = await api.get('config/schema').json<Exclude<AegisGameSettingsResp, { error: string }>>();
        return send({ ...schema, serverCfg: txConfig.server.cfgPath });
    } catch (error) {
        return send({ error: (error as Error).message });
    }
}


export async function save(ctx: AuthedCtx) {
    const send = (type: ApiToastResp['type'], msg: string) => ctx.send<ApiToastResp>({ type, msg });
    if (!ctx.admin.testPermission(PERMISSION, modulename)) return send('error', NO_PERMISSION);

    const body = saveSchema.safeParse(ctx.request.body);
    if (!body.success) {
        return send('error', 'The changes are not well formed.');
    }
    const changes = body.data.changes as AegisChange[];

    try {
        const api = await getGameApi();
        if (!ctx.admin.hasPermission(AEGIS_STAFF_RULES_PERMISSION)) {
            const { settings } = await api.get('config/schema').json<{ settings: AegisSetting[] }>();
            const refused = guardedKeys(changes, settings);
            if (refused.length) {
                const blocked = changes.filter((change) => refused.includes(change.key));
                ctx.admin.logAction(`Refused game settings change without ${AEGIS_STAFF_RULES_PERMISSION}: ${describeChanges(blocked)}`);
                return send('error', `Nothing was saved. Changing ${refused.join(', ')} needs the permission "Aegis: Staff Rule Settings" (${AEGIS_STAFF_RULES_PERMISSION}).`);
            }
        }
        const resp = await api.post('config/batch', { json: { changes } })
            .json<{ ok: boolean; err?: string; key?: string; rev: number }>();
        if (!resp.ok) {
            const at = resp.key ? ` (${resp.key})` : '';
            return send('error', `Nothing was saved. The game refused: ${resp.err ?? 'unknown reason'}${at}.`);
        }
        ctx.admin.logAction(`Changed game settings, revision ${resp.rev}: ${describeChanges(changes)}`);
        return send('success', `Saved to the running server as revision ${resp.rev}.`);
    } catch (error) {
        console.error(`Failed to save game settings: ${(error as Error).message}`);
        return send('error', (error as Error).message);
    }
}
