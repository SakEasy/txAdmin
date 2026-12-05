import { useState } from "react";
import useSWR from "swr";
import { Gamepad2Icon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import CardContentOverlay from "@/components/CardContentOverlay";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useBackendApi } from "@/hooks/fetch";
import { SettingItem, SettingItemDesc } from "@/pages/Settings/settingsItems";
import type { ApiToastResp } from "@shared/genericApiTypes";
import {
    aegisSlideFields,
    type AegisGameSettingsResp,
    type AegisGameSettingsSaveReq,
    type AegisSlideField,
} from "@shared/aegisApiTypes";

const slideItems: Record<AegisSlideField, { label: string; unit?: string; min?: number; max?: number; help: string }> = {
    slideMilliseconds: {
        label: 'Length',
        unit: 'ms',
        min: 100,
        max: 5000,
        help: 'How long a slide lasts before the exit animation starts. Applies at once.',
    },
    cooldownSeconds: {
        label: 'Cooldown',
        unit: 'seconds',
        min: 0,
        max: 3600,
        help: 'How long players wait before sliding again. Applies at once.',
    },
    key: {
        label: 'Default key',
        help: 'A FiveM key name such as H or F5. Not applied live: it is only the starting key, and players who already have a binding keep it.',
    },
};


export default function AegisGameSettingsPage() {
    //Only the fields the user typed in, so a save never rewrites the others
    const [draft, setDraft] = useState<Partial<Record<AegisSlideField, string>>>({});
    const [isSaving, setIsSaving] = useState(false);

    const getApi = useBackendApi<AegisGameSettingsResp>({ method: 'GET', path: '/aegis/gameSettings' });
    const saveApi = useBackendApi<ApiToastResp, AegisGameSettingsSaveReq>({ method: 'POST', path: '/aegis/gameSettings' });

    const swr = useSWR('/aegis/gameSettings', async () => {
        const data = await getApi({});
        if (!data) throw new Error('empty_response');
        if ('error' in data) throw new Error(data.error);
        return data;
    }, { revalidateOnFocus: false });

    const data = swr.data;
    const pending = data
        ? aegisSlideFields.filter((f) => draft[f] !== undefined && draft[f] !== String(data.values[f]))
        : [];

    const handleSave = () => {
        const changes: Record<string, string | number> = {};
        for (const field of pending) {
            const raw = draft[field]!.trim();
            //An empty number box must be refused by the server, not saved as 0
            changes[field] = field === 'key' ? raw.toUpperCase() : raw === '' ? raw : Number(raw);
        }
        setIsSaving(true);
        saveApi({
            data: changes as AegisGameSettingsSaveReq,
            toastLoadingMessage: 'Saving game settings...',
            success: async (resp) => {
                if (resp.type !== 'success') return;
                await swr.mutate();
                setDraft({});
            },
            finally: () => setIsSaving(false),
        });
    };

    return (
        <div className="w-full">
            <PageHeader title="Game Settings" icon={<Gamepad2Icon />} />
            <div className="px-0 xs:px-3 md:px-0">
                {!data || swr.error ? (
                    <div className="w-full h-64 relative">
                        <CardContentOverlay
                            error={swr.error?.message}
                            loading={swr.isValidating ? 'Loading...' : false}
                            className="bg-transparent dark:bg-transparent"
                        />
                    </div>
                ) : (
                    <Card className="bg-transparent">
                        <div className="bg-muted/50 border-b p-4 flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground tracking-wide">
                            Slide Settings
                            {pending.length > 0 && <span className="text-warning-inline italic">(unsaved changes)</span>}
                        </div>
                        <CardContent className="space-y-6 pt-6">
                            {aegisSlideFields.map((field) => {
                                const item = slideItems[field];
                                return (
                                    <SettingItem key={field} label={item.label} htmlFor={`slide-${field}`}>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                id={`slide-${field}`}
                                                className="max-w-40"
                                                type={field === 'key' ? 'text' : 'number'}
                                                min={item.min}
                                                max={item.max}
                                                value={draft[field] ?? String(data.values[field])}
                                                disabled={isSaving}
                                                onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                                            />
                                            <span className="text-sm text-muted-foreground">{item.unit}</span>
                                        </div>
                                        <SettingItemDesc>
                                            {item.help} Default: {data.defaults[field]}{item.unit && ` ${item.unit}`}
                                            {data.changed.includes(field) && ' (changed on this server)'}.
                                        </SettingItemDesc>
                                    </SettingItem>
                                );
                            })}
                            <Button size="xs" disabled={!pending.length || isSaving} onClick={handleSave}>
                                Save Slide Settings
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
    );
}
