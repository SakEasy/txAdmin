import { memo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SettingItem, SettingItemDesc } from "@/pages/Settings/settingsItems";
import { controlFor, sourcePath, toText, type AegisDraft } from "@shared/aegisSettings";
import { AEGIS_STAFF_RULES_PERMISSION, type AegisSetting, type AegisSettingLabel } from "@shared/aegisApiTypes";

//Browser KeyboardEvent.code to FiveM key mapper names; anything else can still be typed
const KEY_NAMES: Record<string, string> = {
    ControlLeft: 'LCONTROL', ControlRight: 'RCONTROL', ShiftLeft: 'LSHIFT', ShiftRight: 'RSHIFT',
    AltLeft: 'LMENU', AltRight: 'RMENU', Space: 'SPACE', Tab: 'TAB', CapsLock: 'CAPITAL', Enter: 'RETURN',
    Backspace: 'BACK', Backquote: 'GRAVE', Minus: 'MINUS', Equal: 'EQUALS', BracketLeft: 'LBRACKET',
    BracketRight: 'RBRACKET', Semicolon: 'SEMICOLON', Quote: 'APOSTROPHE', Comma: 'COMMA', Period: 'PERIOD',
    Slash: 'SLASH', Backslash: 'BACKSLASH', Insert: 'INSERT', Delete: 'DELETE', Home: 'HOME', End: 'END',
    PageUp: 'PAGEUP', PageDown: 'PAGEDOWN', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
};
const keyName = (code: string) => KEY_NAMES[code]
    ?? (/^Key([A-Z])$/.exec(code)?.[1])
    ?? (/^Digit(\d)$/.exec(code)?.[1])
    ?? (/^F\d{1,2}$/.test(code) ? code : undefined)
    ?? (/^Numpad(\d)$/.test(code) ? code.toUpperCase() : undefined);


function KeyCapture({ onPick, disabled }: { onPick: (name: string) => void; disabled: boolean }) {
    const [armed, setArmed] = useState(false);
    return (
        <Button
            variant="outline"
            size="xs"
            disabled={disabled}
            onClick={() => setArmed(true)}
            onBlur={() => setArmed(false)}
            onKeyDown={(e) => {
                if (!armed) return;
                e.preventDefault();
                setArmed(false);
                const name = keyName(e.code);
                if (e.code !== 'Escape' && name) onPick(name);
            }}
            //Space and Enter would otherwise click the button again on key up
            onKeyUp={(e) => e.preventDefault()}
        >
            {armed ? 'Press a key (Esc cancels)' : 'Press a key'}
        </Button>
    );
}


type SettingRowProps = {
    setting: AegisSetting;
    label: AegisSettingLabel | undefined;
    draft: AegisDraft | undefined;
    error: string | undefined;
    disabled: boolean;
    //The setting is a staff rule and this account may only read it
    locked: boolean;
    onDraft: (key: string, draft: AegisDraft | undefined) => void;
};

function SettingRow({ setting, label, draft, error, disabled: isBusy, locked, onDraft }: SettingRowProps) {
    const disabled = isBusy || locked;
    const id = `aegis-${setting.key}`;
    const control = controlFor(setting);
    const name = label?.label ?? setting.key.slice(setting.key.lastIndexOf('.') + 1);
    const saved = toText(setting.value);
    const fallback = toText(setting.default);
    const text = draft === null ? fallback : draft ?? saved;
    const pending = draft === null ? setting.changed : draft !== undefined && draft !== saved;
    const canReset = !locked && control !== 'readonly' && draft !== null && (setting.changed || text !== fallback);
    const set = (value: string) => onDraft(setting.key, value);
    const lines = text.split('\n').length;

    let field;
    if (control === 'readonly') {
        field = (
            <pre className="max-h-32 overflow-auto rounded-md border bg-muted/50 p-2 text-xs whitespace-pre-wrap break-all">
                {setting.kind === 'other' ? fallback : saved}
            </pre>
        );
    } else if (control === 'switch') {
        field = (
            <div className="flex items-center gap-2">
                <Switch id={id} checked={text === 'true'} disabled={disabled} onCheckedChange={(on) => set(String(on))} />
                <span className="text-sm text-muted-foreground">{text === 'true' ? 'On' : 'Off'}</span>
            </div>
        );
    } else if (control === 'list' || (control === 'text' && (fallback.length > 80 || /\n/.test(fallback + saved)))) {
        field = (
            <Textarea
                id={id}
                className="font-mono text-sm"
                rows={Math.min(8, Math.max(2, lines))}
                value={text}
                disabled={disabled}
                onChange={(e) => set(e.target.value)}
            />
        );
    } else {
        field = (
            <div className="flex flex-wrap items-center gap-2">
                {control === 'colour' && (
                    <input
                        type="color"
                        aria-label={`${name} colour`}
                        className="h-10 w-12 cursor-pointer rounded-md border bg-background p-1"
                        value={/^#[0-9a-f]{6}$/i.test(text) ? text : '#000000'}
                        disabled={disabled}
                        onChange={(e) => set(e.target.value)}
                    />
                )}
                <Input
                    id={id}
                    className={control === 'text' ? 'max-w-xl' : 'max-w-48'}
                    type={control === 'number' ? 'number' : 'text'}
                    step={setting.kind === 'float' ? 'any' : 1}
                    value={text}
                    disabled={disabled}
                    onChange={(e) => set(e.target.value)}
                />
                {control === 'key' && <KeyCapture disabled={disabled} onPick={set} />}
            </div>
        );
    }

    return (
        <div data-setting={setting.key}>
            <SettingItem label={name} htmlFor={id}>
                {field}
                {error && <div className="text-sm text-destructive-inline">{error}</div>}
                <SettingItemDesc className="break-words">
                    {label?.help && <div>{label.help}</div>}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <code className="break-all">{setting.key}</code>
                        {setting.changed && <Badge variant="secondary">Changed</Badge>}
                        {pending && <Badge variant="outline" className="text-warning-inline">Not saved</Badge>}
                        {label?.live === false && <Badge variant="outline" className="text-info-inline">Needs restart or rejoin</Badge>}
                        {setting.client && <span title="This value is sent to players' games">Sent to players</span>}
                        {control === 'readonly' && <span>Read only: this table can only be changed in its file</span>}
                        {locked && (
                            <span className="text-warning-inline">
                                Read only: needs the permission {AEGIS_STAFF_RULES_PERMISSION}
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        {control !== 'readonly' && (
                            <span className="break-all">
                                Default: {fallback === '' ? '(empty)' : fallback.replace(/\n/g, ', ').slice(0, 120)}
                            </span>
                        )}
                        {canReset && (
                            <button
                                type="button"
                                className="underline hover:text-primary"
                                disabled={disabled}
                                onClick={() => onDraft(setting.key, setting.changed ? null : undefined)}
                            >
                                Reset to default
                            </button>
                        )}
                        {draft !== undefined && (
                            <button
                                type="button"
                                className="underline hover:text-primary"
                                disabled={disabled}
                                onClick={() => onDraft(setting.key, undefined)}
                            >
                                Undo edit
                            </button>
                        )}
                        {setting.source && <span className="break-all opacity-70">{sourcePath(setting.source)}</span>}
                    </div>
                </SettingItemDesc>
            </SettingItem>
        </div>
    );
}

export default memo(SettingRow);
