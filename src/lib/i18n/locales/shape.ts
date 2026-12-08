/** Every non-Arabic locale must provide exactly the same keys as the Arabic source. */
export type LocaleShape<T> = { [K in keyof T]: T[K] extends string ? string : LocaleShape<T[K]> };
