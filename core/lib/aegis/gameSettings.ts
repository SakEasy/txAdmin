import { z } from 'zod';
import type { AegisChange } from '@shared/aegisApiTypes';

const settingKey = z.string().max(96).regex(/^[a-z_]+\.[A-Za-z0-9_.]+$/, 'not a setting key');
const scalar = z.union([z.boolean(), z.number().finite(), z.string().max(1024)]);

export const saveSchema = z.object({
    changes: z.array(z.union([
        z.object({ key: settingKey, value: z.union([scalar, z.array(scalar).max(256)]) }).strict(),
        z.object({ key: settingKey, unset: z.literal(true) }).strict(),
    ])).min(1).max(2000),
}).strict();


/**
 * One short audit line for a saved batch
 */
export const describeChanges = (changes: AegisChange[]) => changes.map((change) => {
    const value = 'unset' in change ? 'default' : JSON.stringify(change.value);
    return `${change.key}=${value.length > 60 ? `${value.slice(0, 57)}...` : value}`;
}).join(', ');


export const parseDevToken = (cfg: string) => /^\s*set\s+aegis_dev_token\s+"?([A-Za-z0-9]+)/m.exec(cfg)?.[1];
