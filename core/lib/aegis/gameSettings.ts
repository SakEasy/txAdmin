import { z } from 'zod';
import { aegisSlideFields, type AegisSlideValues } from '@shared/aegisApiTypes';

export const slideSaveSchema = z.object({
    slideMilliseconds: z.number().int().min(100).max(5000),
    cooldownSeconds: z.number().int().min(0).max(3600),
    key: z.string().regex(/^[A-Z0-9_]{1,16}$/, 'use a FiveM key name such as H or F5'),
}).partial().strict();


/**
 * The game only reports changed values, so the defaults are read from the module's config.lua
 * shortcut: reads three literals, replace with a game route once more settings are managed here
 */
export const parseSlideDefaults = (lua: string): AegisSlideValues => {
    const start = lua.search(/^ {4}slide = \{/m);
    const block = start < 0 ? '' : lua.slice(start);
    const key = /\bkey = '([^']+)'/.exec(block)?.[1];
    const slideMilliseconds = /\bslideMilliseconds = (\d+)/.exec(block)?.[1];
    const cooldownSeconds = /\bcooldownSeconds = (\d+)/.exec(block)?.[1];
    if (!key || !slideMilliseconds || !cooldownSeconds) {
        throw new Error('Could not read the Slide defaults from the control module.');
    }
    return {
        key,
        slideMilliseconds: Number(slideMilliseconds),
        cooldownSeconds: Number(cooldownSeconds),
    };
};


/**
 * Merges the game's overrides (an empty Lua table arrives as []) over the defaults
 */
export const mergeSlideValues = (defaults: AegisSlideValues, overrides: Record<string, unknown>) => {
    const changed = aegisSlideFields.filter((field) => overrides[`control.slide.${field}`] !== undefined);
    const values = { ...defaults } as Record<string, unknown>;
    for (const field of changed) {
        values[field] = overrides[`control.slide.${field}`];
    }
    return { values: values as AegisSlideValues, changed };
};


export const parseDevToken = (cfg: string) => /^\s*set\s+aegis_dev_token\s+"?([A-Za-z0-9]+)/m.exec(cfg)?.[1];
