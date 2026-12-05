import type { AegisChange, AegisSetting, AegisSettingLabel, AegisValue } from './aegisApiTypes';

export type AegisControl = 'switch' | 'number' | 'text' | 'colour' | 'key' | 'list' | 'readonly';
//A typed string, or null for "reset to default"
export type AegisDraft = string | null;


export const controlFor = (setting: AegisSetting): AegisControl => {
    if (!setting.settable || setting.kind === 'other') return 'readonly';
    if (setting.kind === 'boolean') return 'switch';
    if (setting.kind === 'integer' || setting.kind === 'float') return 'number';
    if (setting.kind === 'list') {
        //One line per item cannot hold an item that has a line break of its own
        const broken = [setting.value, setting.default].some((list) => Array.isArray(list)
            && list.some((item) => typeof item === 'string' && item.includes('\n')));
        return broken ? 'readonly' : 'list';
    }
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
        if (kind === 'integer' && !Number.isSafeInteger(value)) return { error: 'This number is too large to send exactly.' };
        return { value };
    }
    return { value: text };
};


//A list that is empty by default does not say what it holds: follow its current value, else keep text
const listItemKind = (setting: AegisSetting): AegisSetting['item'] => {
    if (setting.item) return setting.item;
    const sample = Array.isArray(setting.value) ? setting.value[0] : undefined;
    if (typeof sample === 'number') return 'float';
    return typeof sample === 'boolean' ? 'boolean' : 'string';
};


export const parseText = (setting: AegisSetting, text: string): { value: AegisValue } | { error: string } => {
    if (setting.kind !== 'list') {
        return parseScalar(setting.kind === 'other' ? undefined : setting.kind, text);
    }
    const kind = listItemKind(setting);
    let lines = text.split('\n');
    if (kind === 'string') {
        if (lines[lines.length - 1] === '') lines.pop();
    } else {
        lines = lines.map((line) => line.trim()).filter((line) => line !== '');
    }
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


//Anything the game has not marked as open needs the staff rules permission, unknown keys included
export const guardedKeys = (changes: AegisChange[], settings: Pick<AegisSetting, 'key' | 'guarded'>[]) => {
    const open = new Set(settings.filter((setting) => setting.guarded === false).map((setting) => setting.key));
    return changes.map((change) => change.key).filter((key) => !open.has(key));
};
