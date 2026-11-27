/** Exact / recommended SI constants. Display conversion only; never mix into physics. */
export const G = 6.67430e-11;
export const AU = 149_597_870_700;
export const SOLAR_MASS = 1.98847e30;
export const SOLAR_RADIUS = 6.957e8;
export const EARTH_MASS = 5.9722e24;
export const EARTH_RADIUS = 6.371e6;
export const C = 299_792_458;
export const DAY = 86_400;
export const YEAR = 365.25 * DAY;
export const KM = 1_000;
export const schwarzschildRadius = (mass: number) => 2 * G * mass / (C * C);
