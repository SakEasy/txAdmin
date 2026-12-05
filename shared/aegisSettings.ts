import type { AegisChange, AegisSetting, AegisSettingLabel, AegisValue } from './aegisApiTypes';

export type AegisControl = 'switch' | 'number' | 'text' | 'colour' | 'key' | 'list' | 'readonly';
//A typed string, or null for "reset to default"
export type AegisDraft = string | null;


export const controlFor = (setting: AegisSetting): AegisControl => {
    if (!setting.settable || setting.kind === 'other') return 'readonly';
    if (setting.kind === 'boolean') return 'switch';
    if (setting.kind === 'integer' || setting.kind === 'float') return 'number';
    if (setting.kind === 'list') return 'list';
    if (typeof setting.default === 'string' && /^#[0-9a-f]{6}$/i.test(setting.default)) return 'colour';
    return /(^|\.)key$|Key$/.test(setting.key) ? 'key' : 'text';
};


export const toText = (value: AegisValue | undefined) => {
    if (value === undefined) return '';
    return Array.isArray(value) ? value.join('\n') : String(value);
};


const parseScalar = (kind: AegisSetting['item'], text: string) => {
    if (kind === 'boolean') {
        if (text !== 'true' && text !== 'false') return { error: 'Enter true or false.' };
        return { value: text === 'true' };
    }
    if (kind === 'integer' || kind === 'float') {
        const value = Number(text);
        if (!text.trim() || !Number.isFinite(value)) return { error: 'Enter a number.' };
        if (kind === 'integer' && !Number.isInteger(value)) return { error: 'Enter a whole number.' };
        return { value };
    }
    return { value: text };
};


const listItemKind = (setting: AegisSetting, lines: string[]): AegisSetting['item'] => {
    if (setting.item) return setting.item;
    const current = Array.isArray(setting.value) ? setting.value[0] : undefined;
    const sample = current ?? (lines.every((line) => Number.isFinite(Number(line))) ? 0 : '');
    if (typeof sample === 'number') return 'float';
    return typeof sample === 'boolean' ? 'boolean' : 'string';
};


export const parseText = (setting: AegisSetting, text: string): { value: AegisValue } | { error: string } => {
    if (setting.kind !== 'list') {
        return parseScalar(setting.kind === 'other' ? undefined : setting.kind, text);
    }
    const lines = text.split('\n').map((line) => line.trim()).filter((line) => line !== '');
    const kind = listItemKind(setting, lines);
    const values: (boolean | number | string)[] = [];
    for (const [index, line] of lines.entries()) {
        const parsed = parseScalar(kind, line);
        if ('error' in parsed) return { error: `Line ${index + 1}: ${parsed.error}` };
        values.push(parsed.value as boolean | number | string);
    }
    return { value: values };
};


export const buildChanges = (settings: AegisSetting[], drafts: Record<string, AegisDraft>) => {
    const changes: AegisChange[] = [];
    const errors: Record<string, string> = {};
    for (const setting of settings) {
        const draft = drafts[setting.key];
        if (draft === undefined) continue;
        if (draft === null) {
            if (setting.changed) changes.push({ key: setting.key, unset: true });
            continue;
        }
        if (draft === toText(setting.value)) continue;
        const parsed = parseText(setting, draft);
        if ('error' in parsed) {
            errors[setting.key] = parsed.error;
        } else if (JSON.stringify(parsed.value) !== JSON.stringify(setting.value)) {
            changes.push({ key: setting.key, value: parsed.value });
        }
    }
    return { changes, errors };
};


//Every word of the query has to appear somewhere in the row
export const matchesSearch = (
    setting: AegisSetting,
    label: AegisSettingLabel | undefined,
    moduleName: string,
    query: string,
) => {
    const haystack = [setting.key, label?.label, label?.help, moduleName, toText(setting.value)].join(' ').toLowerCase();
    return query.toLowerCase().split(/\s+/).every((word) => haystack.includes(word));
};


export const sourcePath = (source: string | undefined) => (source ?? '').replace(/^@+/, '');
