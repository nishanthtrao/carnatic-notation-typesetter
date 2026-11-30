/**
 * Which copy of the site this is. The stable site (main) is what everyone uses;
 * the dev site (the dev branch) is where changes are tried before they go to main.
 * Render builds the dev site with VITE_CHANNEL=dev (render.yaml).
 */
export const IS_DEV: boolean = import.meta.env.VITE_CHANNEL === 'dev';
