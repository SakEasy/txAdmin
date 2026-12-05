import { expect, it } from 'vitest';
import { describeChanges, parseDevToken, saveSchema } from './gameSettings';
import {
    buildChanges,
    controlFor,
    matchesSearch,
    parseText,
    sourcePath,
    toText,
} from '@shared/aegisSettings';
import type { AegisSetting } from '@shared/aegisApiTypes';

const setting = (patch: Partial<AegisSetting>): AegisSetting => ({
    key: 'demo.count',
    module: 'demo',
    kind: 'integer',
    default: 5,
    value: 5,
    changed: false,
    client: true,
    settable: true,
    ...patch,
});

it('picks a control by type', () => {
    expect(controlFor(setting({ kind: 'boolean', default: false }))).toBe('switch');
    expect(controlFor(setting({}))).toBe('number');
    expect(controlFor(setting({ kind: 'float', default: 0.5 }))).toBe('number');
    expect(controlFor(setting({ kind: 'string', default: 'hello' }))).toBe('text');
    expect(controlFor(setting({ kind: 'string', default: '#f97316' }))).toBe('colour');
    expect(controlFor(setting({ key: 'control.slide.key', kind: 'string', default: 'H' }))).toBe('key');
    expect(controlFor(setting({ key: 'commands.noclipKey', kind: 'string', default: 'CAPITAL' }))).toBe('key');
    expect(controlFor(setting({ key: 'demo.monkey', kind: 'string', default: 'banana' }))).toBe('text');
    expect(controlFor(setting({ kind: 'list', item: 'integer', default: [1] }))).toBe('list');
    expect(controlFor(setting({ kind: 'other', default: '[{}]' }))).toBe('readonly');
    expect(controlFor(setting({ settable: false }))).toBe('readonly');
});

it('reads typed text back by kind, refusing what the game would refuse', () => {
    expect(parseText(setting({}), '12')).toEqual({ value: 12 });
    expect(parseText(setting({}), '1.5')).toHaveProperty('error');
    expect(parseText(setting({}), '')).toHaveProperty('error');
    expect(parseText(setting({ kind: 'float' }), '1.5')).toEqual({ value: 1.5 });
    expect(parseText(setting({ kind: 'float' }), 'abc')).toHaveProperty('error');
    expect(parseText(setting({ kind: 'string' }), '')).toEqual({ value: '' });
    expect(parseText(setting({ kind: 'list', item: 'integer' }), '1\n2\n')).toEqual({ value: [1, 2] });
    expect(parseText(setting({ kind: 'list', item: 'integer' }), '1\nx')).toHaveProperty('error');
    expect(parseText(setting({ kind: 'list', item: 'string' }), 'a\n12')).toEqual({ value: ['a', '12'] });
    expect(parseText(setting({ kind: 'list', item: 'boolean' }), 'true\nfalse')).toEqual({ value: [true, false] });
    expect(parseText(setting({ kind: 'list', item: 'string' }), '')).toEqual({ value: [] });
    //An empty list does not say what it holds: use the current value, else keep the text as typed
    expect(parseText(setting({ kind: 'list', default: [], value: ['7'] }), '8')).toEqual({ value: ['8'] });
    expect(parseText(setting({ kind: 'list', default: [], value: [7] }), '8')).toEqual({ value: [8] });
    expect(parseText(setting({ kind: 'list', default: [], value: [] }), '001')).toEqual({ value: ['001'] });
    //Padding and empty items of a text list survive an edit; only the closing newline is dropped
    expect(parseText(setting({ kind: 'list', item: 'string' }), ' A \n\nb\n')).toEqual({ value: [' A ', '', 'b'] });
    expect(parseText(setting({}), '9007199254740993')).toHaveProperty('error');
    expect(controlFor(setting({ kind: 'list', item: 'string', default: ['a'], value: ['a\nb'] }))).toBe('readonly');
    expect(toText([1, 2])).toBe('1\n2');
    expect(toText(false)).toBe('false');
});

it('turns drafts into only the real changes', () => {
    const settings = [
        setting({ key: 'demo.same' }),
        setting({ key: 'demo.set' }),
        setting({ key: 'demo.reset', value: 9, changed: true }),
        setting({ key: 'demo.noReset' }),
        setting({ key: 'demo.flag', kind: 'boolean', default: false, value: false }),
        setting({ key: 'demo.bad' }),
    ];
    const { changes, errors } = buildChanges(settings, {
        'demo.same': '5',
        'demo.set': '7',
        'demo.reset': null,
        'demo.noReset': null,
        'demo.flag': 'true',
        'demo.bad': 'x',
    });
    expect(changes).toEqual([
        { key: 'demo.set', value: 7 },
        { key: 'demo.reset', unset: true },
        { key: 'demo.flag', value: true },
    ]);
    expect(Object.keys(errors)).toEqual(['demo.bad']);
});

it('searches names, keys, notes and values', () => {
    const slide = setting({ key: 'control.slide.cooldownSeconds', module: 'control', value: 7 });
    const label = { label: 'Slide cooldown', help: 'Wait before sliding again.' };
    for (const query of ['cooldown', 'SLIDE COOL', 'sliding again', 'control.slide', 'slide seconds']) {
        expect(matchesSearch(slide, label, 'Other controls', query)).toBe(true);
    }
    expect(matchesSearch(slide, undefined, 'Other controls', 'other controls')).toBe(true);
    expect(matchesSearch(slide, label, 'Other controls', 'weather')).toBe(false);
});

it('shows the declaring file without the resource marker', () => {
    expect(sourcePath('@@Aegis/modules/basic/control/server/config.lua'))
        .toBe('Aegis/modules/basic/control/server/config.lua');
    expect(sourcePath(undefined)).toBe('');
});

it('accepts only well formed changes', () => {
    const ok = { changes: [{ key: 'control.slide.key', value: 'H' }, { key: 'a_b.c.d', unset: true }, { key: 'demo.list', value: [1, 2] }] };
    expect(saveSchema.safeParse(ok).success).toBe(true);
    for (const change of [
        { key: 'Bad Key', value: 1 },
        { key: 'nodot', value: 1 },
        { key: 'demo.x', value: { a: 1 } },
        { key: 'demo.x', value: [[1]] },
        { key: 'demo.x', value: null },
        { key: 'demo.x' },
        { key: 'demo.x', unset: false },
        { key: 'demo.x', value: 1, command: 'x' },
    ]) {
        expect(saveSchema.safeParse({ changes: [change] }).success, JSON.stringify(change)).toBe(false);
    }
    expect(saveSchema.safeParse({ changes: [] }).success).toBe(false);
    //The game holds up to 2000 overrides, so one save may carry that many
    const many = Array.from({ length: 2000 }, (_, i) => ({ key: `demo.k${i}`, value: i }));
    expect(saveSchema.safeParse({ changes: many }).success).toBe(true);
});

it('writes one audit line for a save', () => {
    expect(describeChanges([{ key: 'a.b', value: 3 }, { key: 'a.c', unset: true }])).toBe('a.b=3, a.c=default');
    expect(describeChanges([{ key: 'a.b', value: 'x'.repeat(500) }]).length).toBeLessThan(80);
});

it('reads the dev token', () => {
    expect(parseDevToken('set aegis_dev_token "abc123"\n')).toBe('abc123');
    expect(parseDevToken('set other "x"')).toBeUndefined();
});
