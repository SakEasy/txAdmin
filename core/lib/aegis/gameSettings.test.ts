import { expect, it } from 'vitest';
import { mergeSlideValues, parseDevToken, parseSlideDefaults, slideSaveSchema } from './gameSettings';

const lua = `
    point = {
        key = 'B',
    },

    slide = {
        key = 'H',
        force = { x = 0.0, y = 16.0, z = 0.8 },
        slideMilliseconds = 625,
        cooldownSeconds = 7,
    },
}, { client = true })
`;

it('reads the slide block, not the one before it', () => {
    expect(parseSlideDefaults(lua)).toEqual({ key: 'H', slideMilliseconds: 625, cooldownSeconds: 7 });
    expect(() => parseSlideDefaults('nothing here')).toThrow();
});

it('lays overrides over defaults, including the empty-table case', () => {
    const defaults = parseSlideDefaults(lua);
    expect(mergeSlideValues(defaults, [] as any)).toEqual({ values: defaults, changed: [] });
    expect(mergeSlideValues(defaults, { 'control.slide.cooldownSeconds': 3 })).toEqual({
        values: { ...defaults, cooldownSeconds: 3 },
        changed: ['cooldownSeconds'],
    });
});

it('refuses values and fields the page does not manage', () => {
    expect(slideSaveSchema.safeParse({ slideMilliseconds: 700, key: 'F5' }).success).toBe(true);
    for (const bad of [{ slideMilliseconds: 1.5 }, { cooldownSeconds: -1 }, { cooldownSeconds: '' }, { key: 'h"; quit' }, { command: 'x' }]) {
        expect(slideSaveSchema.safeParse(bad).success).toBe(false);
    }
});

it('reads the dev token', () => {
    expect(parseDevToken('set aegis_dev_token "abc123"\n')).toBe('abc123');
    expect(parseDevToken('set other "x"')).toBeUndefined();
});
