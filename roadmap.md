# Roadmap
- [ ] Chat backend: keys for the existing Supabase project are set and accepted. Guest matching fails because anonymous sign-ins are disabled there; waiting on the user to enable them, then re-test find-a-fan, chat and email sign-in.
- [ ] User must add .env to the platform-managed .gitignore; .dev.vars is already ignored.

- [ ] Artist portraits: the 11 pictures stayed in the original project's storage; add them once the user uploads them (map in src/lib/artist-photos.ts).
