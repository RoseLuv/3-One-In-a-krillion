/** Matches a profile to a name on a session, ignoring case and extra spaces. */
export const speakerKey = (name: string) => name.trim().split(/\s+/).join(" ").toLocaleLowerCase();
