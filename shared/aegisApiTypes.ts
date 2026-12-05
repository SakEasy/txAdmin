export const aegisSlideFields = ['slideMilliseconds', 'cooldownSeconds', 'key'] as const;
export type AegisSlideField = typeof aegisSlideFields[number];
export type AegisSlideValues = {
    slideMilliseconds: number;
    cooldownSeconds: number;
    key: string;
};
export type AegisGameSettingsResp = { error: string } | {
    values: AegisSlideValues;
    defaults: AegisSlideValues;
    changed: AegisSlideField[];
};
export type AegisGameSettingsSaveReq = Partial<AegisSlideValues>;
