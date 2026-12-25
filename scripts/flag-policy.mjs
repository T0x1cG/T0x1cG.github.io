// Text-only publication check; not a secret scanner for binaries or git history.
export function hasPublishedFlag(text) {
  return /\b(?:flag|ctf|htb|ddctf|aica)\{/i.test(String(text));
}
