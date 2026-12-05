import { txHostConfig } from '@core/globalData';
import consoleFactory from '@lib/console';
import { isLocalAutoLoginOn, isLocalAutoLoginRequest } from '@lib/aegis/localAutoLogin';
import { AuthedAdmin, PassSessAuthType } from './authLogic';
import type { CtxWithVars } from './ctxTypes';
const console = consoleFactory('Aegis:AutoLogin');

/**
 * Opens the same session a password login would, as the master account, when the switch and the request allow it
 */
export default function aegisAutoLogin(ctx: CtxWithVars): AuthedAdmin | false {
    if (!isLocalAutoLoginOn() || !isLocalAutoLoginRequest(ctx.req, txHostConfig.txaPort)) return false;
    const master = txCore.adminStore.getAdminsList().find((admin: { master: boolean }) => admin.master);
    const vaultAdmin = master && txCore.adminStore.getAdminByName(master.name);
    if (!vaultAdmin) {
        console.warn('Local auto-login found no master account.');
        return false;
    }

    const sessData = {
        type: 'password',
        username: vaultAdmin.name,
        password_hash: vaultAdmin.password_hash,
        expiresAt: false,
        csrfToken: txCore.adminStore.genCsrfToken(),
    } satisfies PassSessAuthType;
    ctx.sessTools.set({ auth: sessData });

    const authedAdmin = new AuthedAdmin(vaultAdmin, sessData.csrfToken);
    authedAdmin.logAction(`logged in from ${ctx.req.socket.remoteAddress} via local auto-login`);
    return authedAdmin;
}
