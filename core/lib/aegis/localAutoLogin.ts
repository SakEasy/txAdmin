/**
 * Local auto-login (Aegis): decides when a page load may be signed in as the master account without a password.
 * OFF unless AEGIS_LOCAL_AUTOLOGIN=1. Read aegis/README.md before turning it on.
 */
const loopbackAddresses = ['127.0.0.1', '::1'];

//Their presence only ever denies: a request that went through a proxy or the WebPipe is not "this machine"
const relayHeaders = ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'x-real-ip', 'x-txadmin-token'];

type AutoLoginRequest = {
    method?: string;
    socket: { remoteAddress?: string };
    headers: Record<string, string | string[] | undefined>;
};

export const isLocalAutoLoginOn = (env: Record<string, string | undefined> = process.env) => {
    return env.AEGIS_LOCAL_AUTOLOGIN === '1';
};

export const localAutoLoginBindError = (isOn: boolean, netInterface: string | undefined) => {
    if (!isOn || loopbackAddresses.includes(netInterface ?? '')) return;
    return `AEGIS_LOCAL_AUTOLOGIN needs TXHOST_INTERFACE=127.0.0.1, but it is ${netInterface ?? 'not set (0.0.0.0)'}.`;
};

export const isLocalAutoLoginRequest = ({ method, socket, headers }: AutoLoginRequest, port: number) => {
    //Exact host names stop DNS rebinding, the sec-fetch pair stops other sites and pages from triggering it
    return method === 'GET'
        && loopbackAddresses.includes(socket.remoteAddress ?? '')
        && relayHeaders.every((name) => headers[name] === undefined)
        && [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(headers.host as string)
        && headers['sec-fetch-dest'] === 'document'
        && ['none', 'same-origin'].includes(headers['sec-fetch-site'] as string)
        //The legacy logout page redirects itself, which would turn another site's visit into a same-origin one
        && !String(headers.referer ?? '').includes('/legacy/');
};
