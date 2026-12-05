export type AegisValue = boolean | number | string | (boolean | number | string)[];
export type AegisSetting = {
    key: string;
    module: string;
    kind: 'boolean' | 'integer' | 'float' | 'string' | 'list' | 'other';
    item?: 'boolean' | 'integer' | 'float' | 'string';
    //For kind "other" this is the table as JSON text, and there is no value
    default?: AegisValue;
    value?: AegisValue;
    changed: boolean;
    client: boolean;
    settable: boolean;
    //true when the setting decides who is staff or what staff may do; only an explicit false is open
    guarded?: boolean;
    source?: string;
};
//live: false means the value takes effect only after a restart or at the player's next join
export type AegisSettingLabel = { label?: string; help?: string; live?: boolean };
export type AegisLabels = {
    modules?: Record<string, string>;
    settings?: Record<string, AegisSettingLabel>;
};
export type AegisGameSettingsResp = { error: string } | {
    rev: number;
    cloud: boolean;
    settings: AegisSetting[];
    labels?: AegisLabels;
    serverCfg?: string;
};
export type AegisChange = { key: string; value: AegisValue } | { key: string; unset: true };
export const AEGIS_STAFF_RULES_PERMISSION = 'aegis.settings.permissions';
export type AegisGameSettingsSaveReq = { changes: AegisChange[] };
