/** The address of a file of the public directory, under whatever path the app is served. */
export const publicUrl = (file: string): string => `${import.meta.env.BASE_URL}${file}`;
