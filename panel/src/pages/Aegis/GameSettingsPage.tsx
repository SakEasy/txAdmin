import { useCallback, useDeferredValue, useMemo, useState } from "react";
import useSWR from "swr";
import { Link } from "wouter";
import { Gamepad2Icon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import CardContentOverlay from "@/components/CardContentOverlay";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TabsVertical, TabsVerticalList, TabsVerticalTrigger } from "@/components/ui/tabs-vertical";
import { useAdminPerms } from "@/hooks/auth";
import { useOpenConfirmDialog } from "@/hooks/dialogs";
import { useBackendApi } from "@/hooks/fetch";
import { setUrlHash } from "@/lib/navigation";
import { buildChanges, matchesSearch, toText, type AegisDraft } from "@shared/aegisSettings";
import type { ApiToastResp } from "@shared/genericApiTypes";
import { AEGIS_STAFF_RULES_PERMISSION, type AegisGameSettingsResp, type AegisGameSettingsSaveReq, type AegisSetting } from "@shared/aegisApiTypes";
import SettingRow from "./SettingRow";

//A search for one letter would otherwise draw every row of every module at once
const SEARCH_LIMIT = 150;


export default function AegisGameSettingsPage() {
    //Only the settings the user touched, so a save never rewrites the others
    const [drafts, setDrafts] = useState<Record<string, AegisDraft>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [picked, setPicked] = useState(() => window.location.hash.slice(1));
    const [query, setQuery] = useState('');
    const [changedOnly, setChangedOnly] = useState(false);
    const search = useDeferredValue(query.trim());
    const { hasPerm } = useAdminPerms();
    const openConfirmDialog = useOpenConfirmDialog();

    const getApi = useBackendApi<AegisGameSettingsResp>({ method: 'GET', path: '/aegis/gameSettings' });
    const saveApi = useBackendApi<ApiToastResp, AegisGameSettingsSaveReq>({ method: 'POST', path: '/aegis/gameSettings' });

    const swr = useSWR('/aegis/gameSettings', async () => {
        const data = await getApi({});
        if (!data) throw new Error('empty_response');
        if ('error' in data) throw new Error(data.error);
        return data;
    }, { revalidateOnFocus: false, revalidateOnReconnect: false });
    const data = swr.data;

    const onDraft = useCallback((key: string, draft: AegisDraft | undefined) => {
        setDrafts((current) => {
            const next = { ...current };
            if (draft === undefined) {
                delete next[key];
            } else {
                next[key] = draft;
            }
            return next;
        });
    }, []);

    //An empty Lua table arrives as [], which reads the same as an empty object here
    const labels = data?.labels?.settings ?? {};
    const moduleName = useCallback((id: string) => data?.labels?.modules?.[id] ?? id, [data]);
    const modules = useMemo(() => {
        const map = new Map<string, AegisSetting[]>();
        for (const setting of data?.settings ?? []) {
            const list = map.get(setting.module) ?? [];
            list.push(setting);
            map.set(setting.module, list);
        }
        return [...map.entries()].sort(([a], [b]) => moduleName(a).localeCompare(moduleName(b)));
    }, [data, moduleName]);
    const { changes, errors } = useMemo(() => buildChanges(data?.settings ?? [], drafts), [data, drafts]);

    const current = modules.find(([id]) => id === picked)?.[0] ?? modules[0]?.[0];
    const filtering = search !== '' || changedOnly;
    const matches = filtering
        ? (data?.settings ?? []).filter((s) => (!changedOnly || s.changed || drafts[s.key] !== undefined)
            && (search === '' || matchesSearch(s, labels[s.key], moduleName(s.module), search)))
        : modules.find(([id]) => id === current)?.[1] ?? [];
    const shown = matches.slice(0, filtering ? SEARCH_LIMIT : undefined);

    //Rows under one heading per module and nested table
    const groups = new Map<string, AegisSetting[]>();
    //A module's own settings come before its nested tables
    for (const setting of [...shown].sort((a, b) => Number(a.key.split('.').length > 2) - Number(b.key.split('.').length > 2))) {
        const path = setting.key.split('.').slice(1, -1).join(' / ');
        const heading = [filtering ? moduleName(setting.module) : '', path].filter(Boolean).join(' / ')
            || moduleName(setting.module);
        const list = groups.get(heading) ?? [];
        list.push(setting);
        groups.set(heading, list);
    }

    const restartCount = data?.settings.filter((s) => labels[s.key]?.live === false).length ?? 0;
    const uncheckedCount = data?.settings.filter((s) => labels[s.key]?.live === undefined).length ?? 0;
    const errorKeys = Object.keys(errors);
    const readOnly = isSaving || !!data?.cloud;
    const mayChangeStaffRules = hasPerm(AEGIS_STAFF_RULES_PERMISSION);

    const save = () => {
        setIsSaving(true);
        saveApi({
            data: { changes },
            toastLoadingMessage: 'Saving game settings...',
            success: async (resp) => {
                if (resp.type !== 'success') return;
                await swr.mutate();
                setDrafts({});
            },
            finally: () => setIsSaving(false),
        });
    };

    const confirmSave = () => {
        const before = new Map(data!.settings.map((s) => [s.key, s]));
        const show = (text: string) => text.replace(/\n/g, ', ').slice(0, 60) || '(empty)';
        openConfirmDialog({
            title: `Save ${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`,
            actionLabel: 'Save',
            message: (
                <div className="max-h-64 overflow-auto space-y-1 text-sm">
                    {changes.map((change) => {
                        const setting = before.get(change.key)!;
                        const next = 'unset' in change ? setting.default : change.value;
                        return (
                            <div key={change.key} className="break-all">
                                <code>{change.key}</code>: {show(toText(setting.value))} → {show(toText(next))}
                                {'unset' in change && ' (default)'}
                            </div>
                        );
                    })}
                </div>
            ),
            onConfirm: save,
        });
    };

    if (!data || swr.error) {
        return (
            <div className="w-full">
                <PageHeader title="Game Settings" icon={<Gamepad2Icon />} />
                <div className="w-full h-64 relative">
                    <CardContentOverlay
                        error={swr.error?.message}
                        loading={swr.isValidating ? 'Loading...' : false}
                        className="bg-transparent dark:bg-transparent"
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="w-full mb-10">
            <PageHeader title="Game Settings" icon={<Gamepad2Icon />} />
            <div className="px-0 xs:px-3 md:px-0 space-y-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Input
                        type="search"
                        aria-label="Search all settings"
                        placeholder="Search all settings..."
                        className="max-w-md"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <label className="flex items-center gap-2 text-sm">
                        <Switch checked={changedOnly} onCheckedChange={setChangedOnly} />
                        Changed only
                    </label>
                    <span className="text-sm text-muted-foreground">
                        {data.settings.length} settings in {modules.length} modules,
                        {' '}{data.settings.filter((s) => s.changed).length} changed, revision {data.rev}
                    </span>
                </div>

                <div className="text-sm text-muted-foreground">
                    Saved changes apply to the running server at once, except the {restartCount} marked
                    "Needs restart or rejoin". {uncheckedCount} settings have not been checked for this yet.
                    They are stored by the game server and are not written into files; each row names the file that
                    holds its default. Server startup settings are in <code>{data.serverCfg ?? 'server.cfg'}</code>:{' '}
                    {hasPerm('server.cfg.editor')
                        ? <Link href="/server/cfg-editor" className="underline hover:text-primary">open the CFG Editor</Link>
                        : 'your account cannot open the CFG Editor'}.
                </div>
                {data.cloud && (
                    <div className="text-sm text-warning-inline">
                        This server pulls its settings from a remote URL, so they are read only here.
                    </div>
                )}

                <div className="flex flex-col md:flex-row gap-3 items-start">
                    <TabsVertical
                        value={filtering ? '' : current}
                        onValueChange={(id) => {
                            setPicked(id);
                            setQuery('');
                            setChangedOnly(false);
                            setUrlHash(id);
                        }}
                        className="w-full md:w-56 shrink-0 md:sticky md:top-navbarvh"
                    >
                        <TabsVerticalList className="w-full flex-row flex-wrap md:flex-col md:flex-nowrap md:justify-start md:max-h-[75vh] md:overflow-y-auto">
                            {modules.map(([id, list]) => (
                                <TabsVerticalTrigger key={id} value={id} className="w-auto md:w-full md:justify-between gap-2 shrink-0">
                                    <span className="truncate">{moduleName(id)}</span>
                                    <span className="text-xs opacity-60">{list.length}</span>
                                </TabsVerticalTrigger>
                            ))}
                        </TabsVerticalList>
                    </TabsVertical>

                    <div className="flex-1 min-w-0 w-full space-y-3">
                        {filtering && (
                            <div className="text-sm text-muted-foreground">
                                {matches.length} matching settings
                                {matches.length > shown.length && `, showing the first ${shown.length}: type more to narrow it down`}
                            </div>
                        )}
                        {[...groups.entries()].map(([heading, list]) => (
                            <Card key={heading} className="bg-transparent">
                                <div className="bg-muted/50 border-b p-4 text-sm text-muted-foreground tracking-wide">
                                    {heading}
                                </div>
                                <CardContent className="space-y-6 pt-6">
                                    {list.map((setting) => (
                                        <SettingRow
                                            key={setting.key}
                                            setting={setting}
                                            label={labels[setting.key]}
                                            draft={drafts[setting.key]}
                                            error={errors[setting.key]}
                                            disabled={readOnly}
                                            locked={!mayChangeStaffRules && setting.guarded !== false}
                                            onDraft={onDraft}
                                        />
                                    ))}
                                </CardContent>
                            </Card>
                        ))}

                        {(changes.length > 0 || errorKeys.length > 0) && (
                            <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 shadow-lg">
                                <span className="text-sm">
                                    {changes.length} unsaved {changes.length === 1 ? 'change' : 'changes'}
                                </span>
                                {errorKeys.length > 0 && (
                                    <span className="text-sm text-destructive-inline break-all">
                                        Fix first: {errorKeys.join(', ')}
                                    </span>
                                )}
                                <Button
                                    size="xs"
                                    className="ml-auto"
                                    variant="outline"
                                    disabled={isSaving}
                                    onClick={() => setDrafts({})}
                                >
                                    Discard
                                </Button>
                                <Button size="xs" disabled={readOnly || !changes.length || errorKeys.length > 0} onClick={confirmSave}>
                                    Save Changes
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
