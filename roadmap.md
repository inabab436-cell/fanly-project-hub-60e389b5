# Roadmap
- [ ] Chat: guest matching and live chat verified on the real backend. Still unverified: report and block in the app.
- [ ] Google sign-in (the only way to save an account or sign in): built, waiting on the user to enable the Google provider and manual linking in their Supabase project and list the app URLs under Redirect URLs; then test saving a guest and signing in.
- [ ] User must add .env to the platform-managed .gitignore; .dev.vars is already ignored.

- [ ] Artist portraits: the 11 pictures stayed in the original project's storage; add them once the user uploads them (map in src/lib/artist-photos.ts).
