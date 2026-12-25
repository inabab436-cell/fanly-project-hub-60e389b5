# Roadmap
- [ ] Chat backend: chat now goes browser → app server → database (service_role only). Waiting on the user to run fanly_chat_v3.sql in their Supabase SQL Editor; then run the two-fan test (match, live messages, history, report, block) and check email save/sign-in.
- [ ] User must add .env to the platform-managed .gitignore; .dev.vars is already ignored.

- [ ] Artist portraits: the 11 pictures stayed in the original project's storage; add them once the user uploads them (map in src/lib/artist-photos.ts).
