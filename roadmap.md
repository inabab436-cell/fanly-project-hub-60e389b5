# Roadmap
- [ ] Chat backend: guest sign-in works. Every chat call is refused (permission denied for schema public) until the user runs the GRANT statements in their Supabase SQL Editor; then re-run the two-fan test (match, live messages, history, report, block) and check email save/sign-in.
- [ ] User must add .env to the platform-managed .gitignore; .dev.vars is already ignored.

- [ ] Artist portraits: the 11 pictures stayed in the original project's storage; add them once the user uploads them (map in src/lib/artist-photos.ts).
